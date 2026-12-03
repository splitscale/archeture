// Squiggles, as in VS Code: a wavy underline under the exact text that an issue of validate is about, inside
// a rich block. A test case field: its value (or its key when the value is empty). A stale cite: the text
// that mentions the cited code. An ID rule: the ID in the text. Anything else: the block's first line.
// Hovering a squiggle opens its card (Issues.tsx, IssueCard); Ctrl+. opens it from the caret.
import { createExtension, type ExtensionOptions } from '@blocknote/core';
import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { Issue } from './types';
import { S, subscribe, update } from './state';

type Range = [number, number];
const key = new PluginKey<DecorationSet>('issues');

/** The id of the hidden text that describes an issue, for aria-describedby. */
export const descId = (k: string) => 'issue-' + k.replace(/[^\w-]/g, '_');
/** The rule of an issue: "priority", "cite-x", "case-COND-01". */
export const ruleOf = (i: Issue) => i.key.slice(i.key.indexOf(':') + 1);
/** Issues the page shows (not ignored) of one block. */
export const openIssues = (block: string) => S.issues.filter((i) => i.block === block && !i.ignored);

/** The text of the first textblock in `node`, which starts at `pos`. */
function textOf(node: Node | null | undefined, pos: number): Range | null {
  let n = node, p = pos;
  while (n && !n.isTextblock) { n = n.firstChild; p++; }
  return n && n.content.size ? [p + 1, p + 1 + n.content.size] : null;
}

/** A field of a test case: the second cell of its row, or the line after its heading. */
function fieldRange(doc: Node, field: string): Range | null {
  let out: Range | null = null;
  doc.descendants((n, pos) => {
    if (out) return false;
    if (n.type.name === 'tableRow' && n.childCount > 1 && n.child(0).textContent.trim() === field) {
      out = textOf(n.child(1), pos + 1 + n.child(0).nodeSize) ?? textOf(n.child(0), pos + 1);
      return false;
    }
    if (n.type.name !== 'blockGroup') return true;
    n.forEach((c, offset, i) => {
      const head = c.firstChild;
      if (out || head?.type.name !== 'heading' || head.textContent.trim() !== field) return;
      const at = pos + 1 + offset, next = i + 1 < n.childCount ? n.child(i + 1) : null;
      const value = next?.firstChild?.type.name === 'heading' ? null : textOf(next?.firstChild, at + c.nodeSize + 1);
      out = value ?? textOf(head, at + 1);
    });
    return true;
  });
  return out;
}

/** Text that contains `needle`, or a link whose address contains it. */
function findText(doc: Node, needle: string): Range | null {
  let out: Range | null = null;
  doc.descendants((n, pos) => {
    if (out) return false;
    if (!n.isText) return true;
    if (n.marks.some((m) => String(m.attrs.href ?? '').includes(needle))) { out = [pos, pos + n.nodeSize]; return false; }
    const at = n.text!.indexOf(needle);
    if (at >= 0) out = [pos + at, pos + at + needle.length];
    return false;
  });
  return out;
}

function firstLine(doc: Node): Range | null {
  let out: Range | null = null;
  doc.descendants((n, pos) => {
    if (out) return false;
    if (n.isTextblock && n.textContent.trim()) { out = [pos + 1, pos + 1 + n.content.size]; return false; }
    return true;
  });
  return out;
}

/** Where an issue is in a block's text. */
export function rangeOf(doc: Node, i: Issue): Range | null {
  const rule = ruleOf(i);
  let r: Range | null = null;
  if (i.field) r = fieldRange(doc, i.field);
  else if (rule.startsWith('cite-')) {
    const cite = rule.slice(5);
    r = findText(doc, cite);
    // The text may name only a part of the cite, such as the function of "src/app.rs::call".
    for (const part of cite.split(/[^\w.-]+/).filter((p) => p.length > 3).sort((a, b) => b.length - a.length)) r ??= findText(doc, part);
  } else {
    const id = rule.match(/^(?:case|procedure)-(.+)$/)?.[1];
    if (id) r = findText(doc, id);
  }
  return r ?? firstLine(doc);
}

function build(doc: Node, block: string): DecorationSet {
  const at = new Map<string, Issue[]>();
  for (const i of openIssues(block)) {
    const r = rangeOf(doc, i);
    if (!r) continue;
    const k = r.join('-');
    at.set(k, [...(at.get(k) ?? []), i]);
  }
  const decos = [...at.entries()].map(([k, list]) => {
    const [from, to] = k.split('-').map(Number);
    const level = list.some((i) => i.level === 'error') ? 'error' : 'warning';
    const keys = list.map((i) => i.key);
    return Decoration.inline(from, to, {
      class: `squiggle squiggle-${level}`, 'data-issue': keys.join('|'), 'aria-describedby': keys.map(descId).join(' '),
    }, { keys });
  });
  return DecorationSet.create(doc, decos);
}

/** Opens the card of the squiggle at the caret. */
function openAtCaret(view: EditorView): boolean {
  const { from } = view.state.selection;
  const found = key.getState(view.state)?.find(from, from) ?? [];
  if (!found.length) return false;
  const c = view.coordsAtPos(from);
  S.issueCard = { keys: found.flatMap((d) => (d.spec as { keys: string[] }).keys), rect: { left: c.left, top: c.top, bottom: c.bottom }, kbd: true };
  update();
  return true;
}

export const issuesExtension = createExtension(({ options }: ExtensionOptions<{ id: string }>) => ({
  key: 'issues',
  prosemirrorPlugins: [new Plugin<DecorationSet>({
    key,
    state: {
      init: (_, state) => build(state.doc, options.id),
      apply: (tr, set) => (tr.docChanged || tr.getMeta(key) ? build(tr.doc, options.id) : set),
    },
    props: {
      decorations: (state) => key.getState(state),
      handleKeyDown: (view, e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === '.') { openAtCaret(view); e.preventDefault(); return true; }
        return false;
      },
    },
    // New issues from validate: draw the squiggles again.
    view: (view) => {
      let seen = S.issues;
      const stop = subscribe(() => {
        if (S.issues === seen) return;
        seen = S.issues;
        queueMicrotask(() => { if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true)); });
      });
      return { destroy: stop };
    },
  })],
}) as const);
