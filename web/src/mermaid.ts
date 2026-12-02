// Diagrams on the page, drawn with Mermaid.js and the ELK layout. Display only: merman (Rust) still checks
// the source and draws the exports. Loaded on demand, because it is large. Labels are measured with the
// font that the browser draws, so boxes fit their text.
import { useEffect, useState } from 'react';
import type { Block } from './types';
import { isDark } from './state';

let lib: Promise<typeof import('mermaid').default> | undefined;
function load() {
  lib ??= Promise.all([import('mermaid'), import('@mermaid-js/layout-elk'), document.fonts.ready]).then(([m, elk]) => {
    m.default.registerLayoutLoaders(elk.default);
    return m.default;
  });
  lib.catch(() => { lib = undefined; }); // a failed load is tried again at the next diagram
  return lib;
}

// Flat and plain: no drop shadows.
const FLAT = '* { filter: none !important; box-shadow: none !important; }';

const cache = new Map<string, string>(); // theme + source -> SVG
let queue: Promise<unknown> = Promise.resolve(); // the theme is global in Mermaid, so one diagram at a time
let n = 0;

function draw(source: string, dark: boolean): Promise<string> {
  const run = queue.then(async () => {
    const key = `${dark}\n${source}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const mermaid = await load();
    // strict: the source comes from files and the agent, so no scripts, no click handlers, sanitized labels.
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, layout: 'elk', flowchart: { curve: 'linear' }, theme: dark ? 'dark' : 'neutral', look: 'classic', themeCSS: FLAT });
    const { svg } = await mermaid.render(`mermaid-${++n}`, source);
    if (cache.size > 200) cache.clear();
    cache.set(key, svg);
    return svg;
  });
  queue = run.catch(() => {});
  return run;
}

/** The block's SVG from Mermaid.js, or null while it draws or when it cannot (show merman's SVG then). */
export function useMermaid(b: Block): string | null {
  const dark = isDark();
  const wanted = (b.render_as === 'diagram' || b.render_as === 'sequence') && b.html && !b.html.includes('render-error') ? b.content : '';
  const [done, setDone] = useState<{ key: string; svg: string } | null>(null);
  const key = `${dark}\n${wanted}`;
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    draw(wanted, dark)
      .then((svg) => { if (live) setDone({ key, svg }); })
      .catch((e) => console.warn(`Mermaid.js cannot draw block ${b.id}; showing the built-in renderer.`, e));
    return () => { live = false; };
  }, [key]);
  return wanted ? (done?.key === key ? done.svg : cache.get(key) ?? null) : null;
}
