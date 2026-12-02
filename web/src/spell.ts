// The browser checks spelling only in the text the user is in: the lines that hold the caret or the
// selection, while the editor has focus. Code, mentions and the values of dropdown fields are never checked.
import { createExtension } from '@blocknote/core';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { targets } from './fields';

const key = new PluginKey<boolean>('spell');

export const spellExtension = createExtension(() => ({
  key: 'spell',
  prosemirrorPlugins: [new Plugin<boolean>({
    key,
    state: {
      init: () => false,
      apply: (tr, focused) => tr.getMeta(key) ?? focused,
    },
    props: {
      attributes: { spellcheck: 'false' },
      handleDOMEvents: {
        focus: (view) => { view.dispatch(view.state.tr.setMeta(key, true)); return false; },
        blur: (view) => { view.dispatch(view.state.tr.setMeta(key, false)); return false; },
      },
      decorations: (state) => {
        if (!key.getState(state)) return null;
        const { from, to } = state.selection;
        const fields = targets(state.doc).map((t) => [t.pos, t.pos + t.node.nodeSize]);
        const out: Decoration[] = [];
        state.doc.nodesBetween(from, to, (n, pos) => {
          if (!n.isTextblock) return true;
          if (n.type.spec.code || fields.some(([a, b]) => pos >= a && pos < b)) return false;
          out.push(Decoration.node(pos, pos + n.nodeSize, { spellcheck: 'true' }));
          n.forEach((c, offset) => { // a mention or inline code in the line
            if (c.marks.some((m) => m.type.name === 'link' || m.type.name === 'code')) {
              out.push(Decoration.inline(pos + 1 + offset, pos + 1 + offset + c.nodeSize, { spellcheck: 'false' }));
            }
          });
          return false;
        });
        return DecorationSet.create(state.doc, out);
      },
    },
  })],
}) as const);
