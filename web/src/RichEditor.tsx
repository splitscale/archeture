// BlockNote editor for one archeture rich block (prose, ADR, rows, cards). The block stays
// Markdown on disk; edits autosave through the store with the block's rev check.
import { useEffect, useMemo } from 'react';
import {
  BasicTextStyleButton,
  BlockTypeSelect,
  DragHandleMenu,
  RemoveBlockItem,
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
  useCreateBlockNote,
} from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import { filterSuggestionItems } from '@blocknote/core/extensions';
import { MessageSquare, PenLine, Sparkles } from 'lucide-react';
import type { Anchor, Block } from './types';
import { TableHandle } from './TableHandle';
import { S, isDark, setCaret, rich, update, scheduleRichSave, selectBlock, openMenu, showComposer, textRange, setTextContext, openCompose, sendMessage } from './state';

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

/// Drag handle menu item that opens archeture's own block menu next to the handle.
function BlockActionsItem({ onBlockMenu }: { onBlockMenu: (rect?: Anchor) => void }) {
  const Components = useComponentsContext()!; // always set inside BlockNoteView
  return (
    <Components.Generic.Menu.Item
      className="bn-menu-item"
      onClick={() => onBlockMenu(document.querySelector('.bn-side-menu')?.getBoundingClientRect())}
    >
      Block actions…
    </Components.Generic.Menu.Item>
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

interface EditorProps {
  markdown: string;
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

function Editor({ markdown, onChange, actions, onBlockMenu, onReady, onCaret }: EditorProps) {
  const editor = useCreateBlockNote();
  // Markdown the editor last loaded or reported. Equal output means no user change.
  const state = useMemo(() => ({ last: null as string | null, loading: false }), []);

  const load = (md: string) => {
    state.loading = true;
    editor.replaceBlocks(editor.document, editor.tryParseMarkdownToBlocks(toEditor(md || '')));
    state.last = toMarkdown(editor.blocksToMarkdownLossy());
    state.loading = false;
  };

  useEffect(() => {
    load(markdown);
    onReady({
      setMarkdown: load,
      getMarkdown: () => toMarkdown(editor.blocksToMarkdownLossy()),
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
        const md = toMarkdown(editor.blocksToMarkdownLossy());
        if (md !== state.last) {
          state.last = md;
          onChange(md);
        }
      }}
    >
      <FormattingToolbarController formattingToolbar={() => <Toolbar editor={editor} actions={actions} />} />
      <TableHandlesController tableHandle={TableHandle} />
      {/* No color item: Markdown cannot store block colors. */}
      <SideMenuController
        sideMenu={(props) => (
          <SideMenu
            {...props}
            dragHandleMenu={() => (
              <DragHandleMenu>
                <RemoveBlockItem>Delete</RemoveBlockItem>
                <BlockActionsItem onBlockMenu={onBlockMenu} />
              </DragHandleMenu>
            )}
          />
        )}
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

  const actions: Action[] = [
    { id: 'ask', label: 'Ask agent', run: (q) => { setTextContext(id, q); openCompose(); } },
    { id: 'comment', label: 'Comment', run: (q) => showComposer(id, q ? textRange(id, q) : null) },
    { id: 'rewrite', label: 'Rewrite', run: (q) => { setTextContext(id, q); sendMessage(`Rewrite the selected text in block ${id}. Keep the meaning.`); } },
  ];

  return (
    <Editor
      markdown={block.content}
      onChange={(md) => scheduleRichSave(id, md)}
      onCaret={(line, col, q) => setCaret({ block: id, line, col }, q ? textRange(id, q) : null)}
      actions={actions}
      // Next tick: the click that chose the item would otherwise close the menu at once.
      onBlockMenu={(rect) => setTimeout(() => { selectBlock(id, false); openMenu({ kind: 'block', id, rect: rect ?? document.getElementById(id)!.getBoundingClientRect() }); }, 0)}
      onReady={register}
    />
  );
}
