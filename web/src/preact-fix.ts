// Works around a Preact bug that hides BlockNote's popups (formatting toolbar, slash menu, side menu).
//
// Preact (11.2.0) diffs style objects with a loose comparison: `value[name] != oldValue[name]`. Floating UI
// fades a popup in by changing `opacity: 0` to `opacity: ''`, and `'' != 0` is false in JavaScript, so Preact
// never applies the change and the popup stays invisible. React compares strictly, so the libraries expect it.
// This hook turns '' style values into null before the diff: `null != 0` is true, and null clears the
// property just like ''.
import { options } from 'preact';

const prev = options.vnode;
options.vnode = (vnode) => {
  const style = (vnode.props as { style?: unknown } | null)?.style;
  if (style && typeof style == 'object') {
    const s = style as Record<string, unknown>;
    for (const k in s) if (s[k] === '') s[k] = null;
  }
  prev?.(vnode);
};
