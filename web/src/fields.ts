// Fields of a test case that have options: a dropdown in the text. The Markdown stays plain text.
import { createExtension, type BlockNoteEditor } from '@blocknote/core';
import type { Node } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { Block } from './types';
import { S, openMenu } from './state';

/** Options of each field. `add`: the user can add other values. */
export const FIELDS: Record<string, { options: string[]; add: boolean }> = {
  Priority: { options: ['No priority', 'Urgent', 'High', 'Medium', 'Low'], add: false },
  Status: { options: ['Todo', 'Passed', 'Failed', 'Blocked'], add: true },
};

/** A test case: a block of Section 5 of a Test Specification. */
export const isCase = (b: Block) => S.D!.doc?.kind === 'test-spec' && b.section === 's5' && b.render_as === 'keyvalue';

/** The value of a field in a test case: a row of its table, or the first line under its heading. */
function fieldOf(md: string, key: string): string {
  const row = md.match(new RegExp(`^\\|\\s*${key}\\s*\\|([^\\n]*)\\|\\s*$`, 'm'))?.[1];
  const under = md.match(new RegExp(`^#+ ${key}\\s*\\n+([^\\n#][^\\n]*)`, 'm'))?.[1];
  return (under ?? row ?? '').trim();
}

/** The options of a field, then the values that other cases of this document have. */
export function optionsOf(field: string): string[] {
  const { options, add } = FIELDS[field];
  if (!add) return options;
  const used = S.D!.sections.flatMap((s) => s.blocks).filter(isCase).map((b) => fieldOf(b.content, field));
  return [...new Set([...options, ...used.filter((v) => v && !/^[-*+] \[/.test(v))])];
}

interface Target { field: string; kind: 'text' | 'check' | 'none'; pos: number; node: Node; id?: string }

/** Where the values are: the second cell of a row, or the block after a heading. */
export function targets(doc: Node): Target[] {
  const out: Target[] = [];
  doc.descendants((n, pos) => {
    if (n.type.name === 'tableRow' && n.childCount > 1 && n.child(0).textContent.trim() in FIELDS) {
      out.push({ field: n.child(0).textContent.trim(), kind: 'text', pos: pos + 1 + n.child(0).nodeSize, node: n.child(1) });
    }
    if (n.type.name !== 'blockGroup') return;
    n.forEach((c, offset, i) => {
      const head = c.firstChild;
      if (head?.type.name !== 'heading' || !(head.textContent.trim() in FIELDS)) return;
      const field = head.textContent.trim();
      const at = pos + 1 + offset;
      const next = i + 1 < n.childCount ? n.child(i + 1) : null;
      const value = next?.firstChild;
      if (next && value && ['paragraph', 'checkListItem'].includes(value.type.name)) {
        out.push({ field, kind: value.type.name === 'paragraph' ? 'text' : 'check', pos: at + c.nodeSize + 1, node: value, id: next.attrs.id });
      } else out.push({ field, kind: 'none', pos: at + 1, node: head, id: c.attrs.id });
    });
  });
  return out;
}

function choose(editor: BlockNoteEditor, view: EditorView, field: string, value: string) {
  const t = targets(view.state.doc).find((x) => x.field === field);
  if (!t) return;
  if (t.kind === 'check') editor.updateBlock(t.id!, { type: 'paragraph', content: value });
  else if (t.kind === 'none') editor.insertBlocks([{ type: 'paragraph', content: value }], t.id!, 'after');
  else {
    let pos = t.pos, node = t.node; // down to the text of a cell
    while (!node.isTextblock && node.firstChild) { pos++; node = node.firstChild; }
    if (node.isTextblock) view.dispatch(view.state.tr.replaceWith(pos + 1, pos + 1 + node.content.size, view.state.schema.text(value)));
  }
}

/** Marks the values as dropdowns and opens their list: on a click, or Enter or Alt+Down with the caret in one. */
export const fieldsExtension = createExtension(({ editor }: { editor: BlockNoteEditor }) => {
  const open = (view: EditorView, el: HTMLElement | null | undefined) => {
    const field = el?.dataset.field;
    const id = el?.closest('.block')?.id;
    if (!el || !field || !id) return false;
    const t = targets(view.state.doc).find((x) => x.field === field)!;
    const value = t.kind === 'text' ? t.node.textContent.trim() : '';
    setTimeout(() => openMenu({ kind: 'field', id, field, value, rect: (el.querySelector('p') ?? el).getBoundingClientRect(), pick: (v) => { if (v) choose(editor, view, field, v); view.focus(); } }), 0);
    return true;
  };
  return {
    key: 'fields',
    prosemirrorPlugins: [new Plugin({
      props: {
        decorations: (state) => DecorationSet.create(state.doc, targets(state.doc).map((t) =>
          Decoration.node(t.pos, t.pos + t.node.nodeSize, { class: 'field-select' + (t.kind === 'text' && !t.node.textContent.trim() ? ' field-empty' : ''), 'data-field': t.field, title: `Choose the ${t.field.toLowerCase()}` }))),
        handleDOMEvents: {
          mousedown: (view, e) => {
            if (e.button !== 0 || !open(view, (e.target as HTMLElement).closest<HTMLElement>('.field-select'))) return false;
            e.preventDefault();
            return true;
          },
        },
        handleKeyDown: (view, e) => {
          if (!(e.key === 'Enter' && !e.shiftKey) && !(e.altKey && e.key === 'ArrowDown')) return false;
          const at = view.domAtPos(view.state.selection.from).node;
          return open(view, (at instanceof HTMLElement ? at : at.parentElement)?.closest<HTMLElement>('.field-select'));
        },
      },
    })],
  } as const;
});
