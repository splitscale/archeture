// BlockNote editor for one archeture rich block (prose, ADR, rows, cards). The block stays
// Markdown on disk; edits autosave through the store with the block's rev check.
import { useEffect, useMemo } from 'react';
import {
  BasicTextStyleButton,
  BlockTypeSelect,
  AddBlockButton,
  SideMenu,
  SideMenuController,
  CreateLinkButton,
  FormattingToolbar,
  FormattingToolbarController,
  NestBlockButton,
  SuggestionMenuController, TableHandlesController,
  UnnestBlockButton,
  getDefaultReactSlashMenuItems,
  useComponentsContext,
  useBlockNoteEditor,
  useCreateBlockNote,
  useExtension,
  useExtensionState,
} from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import { SideMenuExtension, filterSuggestionItems } from '@blocknote/core/extensions';
import { Selection } from 'prosemirror-state';
import { codeRefsExtension } from '@/components/code/inlineRefs';
import { GripVertical, MessageSquare, PenLine, Sparkles } from 'lucide-react';
import type { Anchor, Block } from './types';
import { TableExtendButton, TableHandle } from './TableHandle';
import { fieldsExtension, isCase } from './fields';
import { spellExtension } from './spell';
import { issuesExtension } from './squiggles';
import { S, invoke, isDark, setCaret, rich, update, scheduleRichSave, selectBlock, openMenu, showComposer, textRange, setTextContext, openCompose, openLink, sendMessage } from './state';

// Slash items whose result Markdown can store. Colors, media and toggles have no Markdown form.
const SLASH_KEEP = new Set(['heading', 'heading_2', 'heading_3', 'heading_4', 'paragraph', 'bullet_list', 'numbered_list', 'check_list', 'code_block', 'table', 'quote', 'divider']);
const ACTION_ICONS = { ask: Sparkles, comment: MessageSquare, rewrite: PenLine };

type BlockNote = ReturnType<typeof useCreateBlockNote>;
/** A toolbar action on the selected text. */
interface Action {
  id: keyof typeof ACTION_ICONS;
  label: string;
  run: (selected: string) => void;
}
export interface Handle {
  setMarkdown: (md: string) => void;
  getMarkdown: () => string;
  focus: () => void;
}

function ActionButton({ editor, action }: { editor: BlockNote; action: Action }) {
  const Components = useComponentsContext()!; // always set inside BlockNoteView
  const Icon = ACTION_ICONS[action.id];
  return (
    <Components.FormattingToolbar.Button
      mainTooltip={action.label}
      label={action.label}
      icon={<Icon size={16} />}
      onClick={() => action.run(editor.getSelectedText())}
    />
  );
}

// Drag to indent, as in tree lists (dnd-kit's sortable tree, Notion): after a line is dropped, the pointer's sideways
// distance from where the drag started decides its depth. INDENT to the right nests it under the line before it,
// INDENT to the left takes it out. One level only: a line that is already in, or has lines under it, does not go in.
const INDENT = 24;

/** The depth the drag points at, from the line's depth and the sideways distance. */
const depthFor = (now: 0 | 1, dx: number): 0 | 1 => (now + Math.round(dx / INDENT) >= 1 ? 1 : 0);

/** The handle beside a line: drag moves the line (and sideways, in or out), a click opens archeture's block menu. */
function HandleButton({ onBlockMenu }: { onBlockMenu: (rect?: Anchor) => void }) {
  const Components = useComponentsContext()!; // always set inside BlockNoteView
  const editor = useBlockNoteEditor();
  const sideMenu = useExtension(SideMenuExtension);
  const line = useExtensionState(SideMenuExtension, { selector: (state) => state?.block });
  if (!line) return null;
  const start = (e: React.DragEvent) => {
    const id = line.id, x0 = e.clientX, root = document.documentElement;
    const now: 0 | 1 = editor.getParentBlock(id) ? 1 : 0;
    let x = x0, dropped = false;
    // The drop line moves with the depth the drag points at.
    const over = (ev: DragEvent) => { x = ev.clientX || x; root.style.setProperty('--drop-shift', `${(depthFor(now, x - x0) - now) * INDENT}px`); };
    const drop = () => { dropped = true; };
    const end = () => {
      document.removeEventListener('dragover', over);
      document.removeEventListener('drop', drop, true);
      document.removeEventListener('dragend', end);
      root.style.removeProperty('--drop-shift');
      if (!dropped) return;
      setTimeout(() => {
        const b = editor.getBlock(id);
        if (!b) return;
        const depth = editor.getParentBlock(id) ? 1 : 0, want = depthFor(depth as 0 | 1, x - x0);
        if (want === depth) return;
        editor.setTextCursorPosition(b, 'end');
        if (want === 1 && !b.children.length && editor.getPrevBlock(id) && editor.canNestBlock()) editor.nestBlock();
        if (want === 0 && editor.canUnnestBlock()) editor.unnestBlock();
      }, 0);
    };
    document.addEventListener('dragover', over);
    document.addEventListener('drop', drop, true);
    document.addEventListener('dragend', end);
    sideMenu.blockDragStart(e, line);
  };
  return (
    <Components.SideMenu.Button label="Block actions, drag to move the line, or drag sideways to indent it" className="bn-button" draggable
      onDragStart={start} onDragEnd={() => sideMenu.blockDragEnd()}
      onClick={() => onBlockMenu(document.querySelector('.bn-side-menu')?.getBoundingClientRect())}
      icon={<GripVertical size={16} />} />
  );
}

/// Formatting toolbar with only the styles Markdown keeps, then archeture's actions.
function Toolbar({ editor, actions }: { editor: BlockNote; actions: Action[] }) {
  return (
    <FormattingToolbar>
      <BlockTypeSelect key="type" />
      <BasicTextStyleButton basicTextStyle="bold" key="bold" />
      <BasicTextStyleButton basicTextStyle="italic" key="italic" />
      <BasicTextStyleButton basicTextStyle="strike" key="strike" />
      <BasicTextStyleButton basicTextStyle="code" key="code" />
      <CreateLinkButton key="link" />
      <NestBlockButton key="nest" />
      <UnnestBlockButton key="unnest" />
      {actions.map((a) => <ActionButton key={a.id} editor={editor} action={a} />)}
    </FormattingToolbar>
  );
}

interface Mention { group: string; title: string; detail: string; label: string; href: string }
type EditorBlock = BlockNote['document'][number];
type Def = { term: string; defs: string[] } | { text: string };

/** A definition list: `Term`, then one or more `: definition`. Other text stays as it is, in its place. */
function parseDefinitions(md: string): Def[] {
  const lines = md.split('\n'), out: Def[] = [];
  const isDef = (l?: string) => /^:\s+\S/.test(l ?? '');
  const after = (i: number) => { let j = i + 1; while (j < lines.length && !lines[j].trim()) j++; return j; };
  let cur: { term: string; defs: string[] } | null = null, text: string[] = [];
  const flush = () => { if (text.join('').trim()) out.push({ text: text.join('\n').trim() }); text = []; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (cur && isDef(l)) cur.defs.push(l.replace(/^:\s+/, ''));
    else if (l.trim() && !isDef(l) && !/^\s/.test(l) && isDef(lines[after(i)]) && after(i) - i <= 2) {
      flush();
      cur = { term: l.trim(), defs: [] };
      out.push(cur);
    } else if (cur?.defs.length && l.trim() && (/^\s{2,}/.test(l) || lines[i - 1].trim())) {
      const d = cur.defs[cur.defs.length - 1]; // the definition goes on: the same line, unless a hard break ends it
      cur.defs[cur.defs.length - 1] = d + (d.endsWith('\\') ? '\n' : ' ') + l.trim();
    } else if (l.trim() || text.length) { cur = null; text.push(l); }
  }
  flush();
  return out;
}

const isItem = (b: EditorBlock) => b.type.endsWith('ListItem');
/** A list item with something other than list items under it, for example a step with a code block. */
const hasNestedText = (b: EditorBlock): boolean => (isItem(b) && b.children.some((c: EditorBlock) => !isItem(c))) || b.children.some(hasNestedText);

/** BlockNote's Markdown moves such a child out of the list, which restarts the numbers. Here it stays in its
    item, indented. `one` writes a block without children. */
function writeNested(blocks: EditorBlock[], one: (b: EditorBlock[]) => string): string {
  let out = '', n = 0;
  blocks.forEach((b, i) => {
    const numbered = b.type === 'numberedListItem';
    const start = (b.props as { start?: number }).start;
    n = !numbered ? 0 : n ? n + 1 : start ?? 1;
    let text = one([{ ...b, children: [] } as EditorBlock]).trim();
    if (numbered) text = text.replace(/^\d+\./, `${n}.`);
    if (b.children.length) {
      const pad = ' '.repeat(isItem(b) ? (text.match(/^(\d+\.|[-*])\s+/)?.[0].length ?? 2) : 2);
      const kids = writeNested(b.children, one).trimEnd().replace(/^(?=.)/gm, pad);
      text += (isItem(b.children[0]) ? '\n' : '\n\n') + kids;
    }
    const prev = blocks[i - 1];
    if (prev) out += isItem(prev) && prev.type === b.type && !hasNestedText(prev) ? '\n' : '\n\n';
    out += text;
  });
  return out + '\n';
}

/** How a block type's Markdown becomes BlockNote blocks and back. A definition list is a term with its
    definitions indented under it: Tab indents a line, so it becomes a definition of the line above. */
function codec(editor: BlockNote, definitions: boolean) {
  const parse = (md: string) => editor.tryParseMarkdownToBlocks(toEditor(md));
  const lossy = (blocks: EditorBlock[]) => toMarkdown(editor.blocksToMarkdownLossy(blocks));
  const write = (blocks: EditorBlock[]) => (blocks.some(hasNestedText) ? writeNested(blocks, lossy) : lossy(blocks));
  if (!definitions) return { load: parse, save: () => write(editor.document) };
  return {
    load: (md: string) => parseDefinitions(md).flatMap((d) => {
      if ('text' in d) return parse(d.text);
      const term = parse(d.term)[0];
      return [{ ...term, children: d.defs.flatMap(parse) }];
    }),
    save: () => (editor.document as EditorBlock[]).map((b) => {
      const term = write([{ ...b, children: [] }]).trim();
      const defs = b.children.map((c: EditorBlock) => write([c]).trim()).filter(Boolean);
      if (!defs.length) return term;
      if (!term || b.type !== 'paragraph') return [term, ...defs].filter(Boolean).join('\n\n');
      return term.replace(/\\?\n/g, ' ') + defs.map((d: string) => '\n: ' + d.replace(/\n(?=.)/g, '\n  ')).join('');
    }).filter(Boolean).join('\n\n') + '\n',
  };
}

interface EditorProps {
  /** The archeture block: its issues are drawn as squiggles. */
  id: string;
  markdown: string;
  /** Fields with options, in a test case. */
  fields: boolean;
  definitions: boolean;
  onChange: (md: string) => void;
  actions: Action[];
  onBlockMenu: (rect?: Anchor) => void;
  onReady: (handle: Handle) => void;
  /** Caret moved: line is the paragraph or list item in the block, col the position in it (both from 1). */
  onCaret: (line: number, col: number, selected: string) => void;
}

/** Markdown for BlockNote to parse. It deletes text that looks like an HTML tag (List<T>), so escape each <
    outside code, except <br> and autolinks. */
function toEditor(md: string): string {
  return md.split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(/(?<!\\)<(?!br\s*\/?>|https?:|mailto:)/gi, '\\<')))
    .join('');
}

/** BlockNote writes a line break in a table cell as a backslash and a newline, which ends the row. */
function toMarkdown(md: string): string {
  return md.split(/(```[\s\S]*?```)/)
    .map((part, i) => {
      if (i % 2) return part;
      let out = part, before;
      do { before = out; out = out.replace(/^(\|.*)\\\n/gm, '$1<br>'); } while (out !== before);
      return out;
    })
    .join('');
}

function Editor({ id, markdown, fields, definitions, onChange, actions, onBlockMenu, onReady, onCaret }: EditorProps) {
  const editor = useCreateBlockNote({
    // No advanced tables (BlockNote's tables option): a Markdown table's first row is already a header row,
    // and headers: true makes the Markdown export pad every column. Merged cells and cell colours would be
    // lost in Markdown.
    extensions: fields ? [spellExtension(), fieldsExtension(), issuesExtension({ id }), codeRefsExtension({ id })] : [spellExtension(), issuesExtension({ id }), codeRefsExtension({ id })],
    links: {
      isValidLink: (href) => /^(https?:|mailto:|code:|#)/i.test(href),
      onClick: (e) => {
        const href = (e.target as HTMLElement).closest('a')?.getAttribute('href') ?? '';
        if (/^(#|code:)/.test(href)) openLink(href);
        else if (href) window.open(href, '_blank', 'noopener');
      },
    },
  });
  // Markdown the editor last loaded or reported. Equal output means no user change.
  const state = useMemo(() => ({ last: null as string | null, loading: false }), []);

  const format = codec(editor, definitions);
  const load = (md: string) => {
    state.loading = true;
    editor.replaceBlocks(editor.document, format.load(md || ''));
    // The load leaves the text cursor at the end. When the text ends with a link, the link toolbar would open on
    // every start. Park the cursor at the start, without focus.
    const view = editor.prosemirrorView;
    if (view) view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)));
    state.last = format.save();
    state.loading = false;
  };

  useEffect(() => {
    load(markdown);
    onReady({
      setMarkdown: load,
      getMarkdown: () => format.save(),
      focus: () => editor.focus(),
    });
  }, []);

  useEffect(() => editor.onSelectionChange(() => {
    if (!editor.isFocused()) return; // loads and remote changes also move the selection
    const { doc, selection } = editor.prosemirrorState;
    const at = selection.$from;
    let line = 0;
    doc.descendants((n, pos) => {
      if (pos > at.pos) return false;
      if (n.isTextblock) { line++; return false; }
      return true;
    });
    onCaret(Math.max(1, line), at.parentOffset + 1, selection.empty ? '' : editor.getSelectedText());
  }), []);

  return (
    <BlockNoteView
      editor={editor}
      theme={isDark() ? 'dark' : 'light'}
      formattingToolbar={false}
      slashMenu={false}
      sideMenu={false}
      tableHandles={false}
      onChange={() => {
        if (state.loading) return;
        const md = format.save();
        if (md !== state.last) {
          state.last = md;
          onChange(md);
        }
      }}
    >
      <FormattingToolbarController formattingToolbar={() => <Toolbar editor={editor} actions={actions} />} />
      <TableHandlesController tableHandle={TableHandle} extendButton={TableExtendButton} />
      {/* No color item: Markdown cannot store block colors. */}
      <SideMenuController
        sideMenu={(props) => (
          <SideMenu {...props}>
            <AddBlockButton />
            <HandleButton onBlockMenu={onBlockMenu} />
          </SideMenu>
        )}
      />
      <SuggestionMenuController
        triggerCharacter="@"
        shouldOpen={(tr) => !tr.selection.$from.parent.type.spec.code}
        getItems={async (q) => (await invoke<Mention[]>('mentions', { query: q }).catch(() => [])).map((m) => ({
          title: m.title, subtext: m.detail || undefined, group: m.group,
          onItemClick: () => editor.insertInlineContent([{ type: 'link', href: m.href, content: m.label }, ' ']),
        }))}
      />
      <SuggestionMenuController
        triggerCharacter="/"
        getItems={async (q) => filterSuggestionItems(getDefaultReactSlashMenuItems(editor).filter((i) => SLASH_KEEP.has((i as unknown as { key: string }).key)), q)}
      />
    </BlockNoteView>
  );
}

/// One rich block. Registers its editor handle with the store; applies text from other
/// writers in place, unless the user is typing in it, which raises a conflict instead.
/** A block edited in place (BlockNote, or the code field): saves while the user types, takes a new rev
    from someone else in place, or raises the conflict bar while the user is typing. Returns the function
    that registers the editor's handle once it is ready. */
export function useLiveBlock(block: Block) {
  const id = block.id;

  useEffect(() => () => {
    const r = rich.get(id);
    if (r?.saveTimer) clearTimeout(r.saveTimer);
    rich.delete(id);
  }, [id]);

  useEffect(() => {
    const r = rich.get(id);
    if (!r || r.knownRev === block.rev) return;
    if (document.getElementById(id)?.contains(document.activeElement)) {
      S.conflicts[id] = { fresh: block, mine: r.getMarkdown() };
      update();
    } else {
      r.knownRev = block.rev;
      r.setMarkdown(block.content);
    }
  }, [block.rev]);

  return (handle: Handle) => {
    rich.set(id, { ...handle, knownRev: block.rev, saveTimer: null });
    if (S.focusOnMount === id) { S.focusOnMount = null; handle.focus(); }
    update();
  };
}

export function RichBlock({ block }: { block: Block }) {
  const id = block.id;
  const register = useLiveBlock(block);
  const fields = isCase(block);

  const actions: Action[] = [
    { id: 'ask', label: 'Ask agent', run: (q) => { setTextContext(id, q); openCompose(); } },
    { id: 'comment', label: 'Comment', run: (q) => showComposer(id, q ? textRange(id, q) : null) },
    { id: 'rewrite', label: 'Rewrite', run: (q) => { setTextContext(id, q); sendMessage(`Rewrite the selected text in block ${id}. Keep the meaning.`); } },
  ];

  return (
    <Editor
      key={block.render_as === 'deflist' ? 'deflist' : String(fields)} // another format: a new editor
      id={id}
      markdown={block.content}
      fields={fields}
      definitions={block.render_as === 'deflist'}
      onChange={(md) => scheduleRichSave(id, md)}
      onCaret={(line, col, q) => setCaret({ block: id, line, col }, q ? textRange(id, q) : null)}
      actions={actions}
      // Next tick: the click that chose the item would otherwise close the menu at once.
      onBlockMenu={(rect) => setTimeout(() => { selectBlock(id, false); openMenu({ kind: 'block', id, rect: rect ?? document.getElementById(id)!.getBoundingClientRect() }); }, 0)}
      onReady={register}
    />
  );
}
