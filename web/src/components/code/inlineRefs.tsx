// Chips of linked code inside a rich block, each right under the line that names it: a symbol under the
// line that mentions it, a path under the line that writes it. A diagram's links go to the lines of its
// discussion, the block after it. Drawn as ProseMirror widgets, as the squiggles are.
import { createExtension, type ExtensionOptions } from '@blocknote/core';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import type { Node } from 'prosemirror-model';
import { createRoot, type Root } from 'react-dom/client';
import type { Block, CodeRef } from '@/types';
import { S, block, showCodeRefs, subscribe } from '@/state';
import { CodePeek, mentions, refState, refsNow, refsVersion } from './CodeRef';

const key = new PluginKey<DecorationSet>('code-refs');
const roots = new WeakMap<HTMLElement, Root>();
type Placed = { r: CodeRef; owner: string };

/** The block before `id` in its section. */
function before(id: string): Block | undefined {
  for (const s of S.D?.sections ?? []) {
    const i = s.blocks.findIndex((b) => b.id === id);
    if (i >= 0) return i > 0 ? s.blocks[i - 1] : undefined;
  }
}

/** The links the lines of block `id` may place: its own, and those of a diagram right before it. */
function pool(id: string): Placed[] {
  const own = refsNow(block(id) ?? undefined).map((r) => ({ r, owner: id }));
  const prev = before(id);
  const fromDiagram = prev && (prev.render_as === 'diagram' || prev.render_as === 'sequence') ? refsNow(prev).map((r) => ({ r, owner: prev.id })) : [];
  // A link both name is placed once, as the block's own.
  return [...own, ...fromDiagram].filter((p, i, all) => all.findIndex((q) => q.r.id === p.r.id) === i);
}

/** A row of chips for a widget. Its own React root, gone when the widget goes. */
function row(items: Placed[]) {
  return () => {
    const el = document.createElement('span');
    el.className = 'code-refs-inline';
    el.contentEditable = 'false';
    const root = createRoot(el);
    roots.set(el, root);
    root.render(<span className="flex flex-wrap items-center gap-1.5">{items.map(({ r, owner }) => <CodePeek key={r.id} codeRef={r} state={refState(owner, r)} block={owner} />)}</span>);
    return el;
  };
}

function build(doc: Node, id: string): DecorationSet {
  if (!showCodeRefs()) return DecorationSet.empty;
  const left = pool(id);
  if (!left.length) return DecorationSet.empty;
  const out: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!left.length) return false;
    if (!node.isTextblock) return true;
    const here = left.filter((p) => mentions(node.textContent, p.r));
    if (here.length) {
      here.forEach((p) => left.splice(left.indexOf(p), 1));
      const k = 'refs:' + here.map((p) => p.r.id + refState(p.owner, p.r)).join('|');
      out.push(Decoration.widget(pos + node.nodeSize - 1, row(here), { key: k, side: 1, ignoreSelection: true, destroy: (el) => roots.get(el as HTMLElement)?.unmount() }));
    }
    return false;
  });
  return DecorationSet.create(doc, out);
}

export const codeRefsExtension = createExtension(({ options }: ExtensionOptions<{ id: string }>) => ({
  key: 'code-refs',
  prosemirrorPlugins: [new Plugin<DecorationSet>({
    key,
    state: {
      init: (_, state) => build(state.doc, options.id),
      apply: (tr, set) => (tr.docChanged || tr.getMeta(key) ? build(tr.doc, options.id) : set.map(tr.mapping, tr.doc)),
    },
    props: { decorations: (state) => key.getState(state) },
    // Links that arrive, new problems (a link that changed) and the setting: place the chips again.
    view: (view) => {
      let seen = [refsVersion(), S.issues, showCodeRefs()] as const;
      const stop = subscribe(() => {
        const now = [refsVersion(), S.issues, showCodeRefs()] as const;
        if (now.every((x, i) => x === seen[i])) return;
        seen = now;
        queueMicrotask(() => { if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true)); });
      });
      return { destroy: stop };
    },
  })],
}) as const);
