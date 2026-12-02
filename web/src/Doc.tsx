// Outline and document column.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Code, GripVertical, Maximize2, Minimize2, Plus, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import type { Block as BlockData, Section } from './types';
import {
  S, RICH_TYPES, block, call, editArea, finishEdit, openCompose, openMenu, pushCtx, refreshThreads, scheduleRichSave,
  reload, resolveConflict, rich, selectBlock, setCaret, startEdit, update,
} from './state';
import { RichBlock, useLiveBlock } from './RichEditor';
import { IconButton } from './IconButton';
import { useMermaid } from './mermaid';

function sectionStatus(s: Section): 'empty' | 'draft' | 'stale' | null {
  if (!s.blocks.length) return null;
  if (s.blocks.some((b) => b.status === 'stale')) return 'stale';
  if (s.blocks.every((b) => b.status === 'empty')) return 'empty';
  return 'draft';
}

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

interface OutlineNode { s: Section; children: OutlineNode[] }

const STATUS_COLOR = { empty: 'text-faint', stale: 'text-stale', draft: 'text-ink' } as const;

/** Nested ordered list: "4.1" goes under "4". Numbers stay text, because "A" is not a CSS counter. */
// A heading counts as the current section once its top passes this line (px from the window top):
// the sticky header plus a little room.
const SPY_LINE = 90;
// After a jump from the outline, the clicked section stays current while the smooth scroll runs.
let spyPausedUntil = 0;

/** The current section follows the scroll position and the address bar's hash (#sec-<id>). */
function useCurrentSection(): [string | null, (id: string) => void] {
  const [current, setCurrent] = useState<string | null>(null);
  const mark = (id: string) => {
    setCurrent(id);
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id); // no Back history for each scroll
  };
  useEffect(() => {
    const jump = (smooth: boolean) => {
      const id = decodeURIComponent(location.hash.slice(1));
      const el = id ? document.getElementById(id) : null;
      if (!el?.classList.contains('sec-head')) return false;
      spyPausedUntil = Date.now() + (smooth ? 1000 : 400);
      setCurrent(id);
      el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
      return true;
    };
    let frame = 0;
    const spy = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (Date.now() < spyPausedUntil) return;
        const heads = [...document.querySelectorAll<HTMLElement>('.sec-head')];
        if (!heads.length) return;
        let cur = heads[0];
        for (const h of heads) {
          if (h.getBoundingClientRect().top <= SPY_LINE) cur = h;
          else break;
        }
        // At the end of the page, the last headings never reach the line.
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) cur = heads[heads.length - 1];
        mark(cur.id);
      });
    };
    // Opened with #sec-<id>: go there. Rich blocks change height while they mount, so go again after that.
    if (jump(false)) setTimeout(() => jump(false), 300);
    else spy();
    const onHash = () => jump(true);
    window.addEventListener('scroll', spy, { passive: true });
    window.addEventListener('hashchange', onHash);
    return () => { window.removeEventListener('scroll', spy); window.removeEventListener('hashchange', onHash); cancelAnimationFrame(frame); };
  }, []);
  const go = (id: string) => {
    spyPausedUntil = Date.now() + 1000;
    mark(id);
    scrollTo(id);
  };
  return [current, go];
}

export function Outline() {
  const [current, go] = useCurrentSection();
  const nav = useRef<HTMLElement>(null);
  // Keep the current item in view. Scrolls only the outline, never the page.
  useEffect(() => {
    const n = nav.current;
    const a = n?.querySelector<HTMLElement>('a[aria-current]');
    if (!n || !a) return;
    const top = a.getBoundingClientRect().top - n.getBoundingClientRect().top + n.scrollTop;
    if (top < n.scrollTop + 8) n.scrollTop = top - 8;
    else if (top + a.offsetHeight > n.scrollTop + n.clientHeight - 8) n.scrollTop = top + a.offsetHeight - n.clientHeight + 8;
  }, [current]);
  const tree: OutlineNode[] = [];
  const stack: { depth: number; children: OutlineNode[] }[] = [{ depth: -1, children: tree }];
  for (const s of S.D!.sections) {
    if (!s.num) continue;
    const depth = s.num.split('.').length - 1;
    while (stack[stack.length - 1].depth >= depth) stack.pop();
    const node = { s, children: [] };
    stack[stack.length - 1].children.push(node);
    stack.push({ depth, children: node.children });
  }
  const list = (nodes: OutlineNode[], nested: boolean) => (
    <ol className={'m-0 list-none p-0' + (nested ? ' pl-4 text-[13px]' : '')}>
      {nodes.map(({ s, children }) => {
        const st = sectionStatus(s);
        const here = current === 'sec-' + s.id;
        return (
          <li key={s.id}>
            <a href={'#sec-' + s.id} title={st ? `Status: ${st}` : undefined} aria-current={here ? 'location' : undefined}
              className={`-mx-2 block rounded-lg px-2 py-1 no-underline hover:bg-soft ${st ? `st-${st} ${STATUS_COLOR[st]}` : 'text-ink'}${here ? ' bg-soft font-semibold' : ''}`}
              onClick={(e) => { e.preventDefault(); go('sec-' + s.id); }}>
              {s.num} {s.title}
            </a>
            {children.length > 0 && list(children, true)}
          </li>
        );
      })}
    </ol>
  );
  return (
    <nav ref={nav} id="outline" aria-label="Outline" className="sticky top-[58px] max-h-[calc(100vh-90px)] self-start overflow-auto p-6">
      {list(tree, false)}
    </nav>
  );
}

/** "4.1 Context view" -> {vp, concerns}, from the §3 table. */
function viewpoints(): Record<string, { vp: string; concerns: string }> {
  const s3 = S.D!.sections.find((s) => s.num === '3');
  const out: Record<string, { vp: string; concerns: string }> = {};
  if (!s3) return out;
  const rows = s3.blocks.map((b) => b.content).join('\n').split('\n')
    .filter((l) => l.trim().startsWith('|') && !l.includes('---'))
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
  const head = (rows[0] || []).map((h) => h.toLowerCase());
  const iv = head.findIndex((h) => h === 'view');
  const ic = head.findIndex((h) => h.startsWith('concern'));
  for (const r of rows.slice(1)) if (iv >= 0 && r[iv]) out[r[iv]] = { vp: r[0], concerns: ic >= 0 ? r[ic] : '' };
  return out;
}

const Note = ({ children }: { children: React.ReactNode }) => <div className="viewpoint mb-1.5 text-[13px] text-muted">{children}</div>;

export function Doc() {
  const vps = viewpoints();
  return (
    <main className="w-full max-w-[860px] min-w-0 px-10 pt-6 pb-20 pl-[60px]">
      <article id="doc" className="relative max-w-[760px]">
        <h1 className="mt-2 mb-4 border-b border-divider pb-3 text-[30px] font-bold">Software Architecture Document</h1>
        {S.D!.sections.map((s) => {
          const vp = vps[`${s.num} ${s.title}`];
          const sub = s.num.includes('.');
          return (
            <div key={s.id}>
              {s.num && (
                <div className="sec-head mt-7 mb-1.5 scroll-mt-[70px]" id={'sec-' + s.id}>
                  {sub ? <h3 className="m-0 text-[17px] font-semibold">{s.num} {s.title}</h3> : <h2 className="m-0 text-[21px] font-semibold">{s.num} {s.title}</h2>}
                </div>
              )}
              {vp && <Note>Viewpoint: {vp.vp} · concerns framed: {vp.concerns}</Note>}
              {s.num === '4' && <Note>One view for each viewpoint (IEEE 1016 design viewpoints)</Note>}
              {s.num === '7' && <Note>Viewpoint: Security · method: STRIDE per element</Note>}
              {s.blocks.map((b) => <Block key={b.id} b={b} />)}
            </div>
          );
        })}
      </article>
    </main>
  );
}

// A private data type, so drags from inside an editor (text, BlockNote blocks) never move archeture blocks.
const DRAG = 'application/x-archeture-block';

function Block({ b }: { b: BlockData }) {
  const isRich = RICH_TYPES.includes(b.render_as);
  const selected = S.ctx.blocks.includes(b.id);
  const conflict = S.conflicts[b.id];
  const ref = useRef<HTMLDivElement>(null);
  return (
    <>
      <div
        ref={ref}
        id={b.id}
        className={'block group relative my-1 py-0.5' + (selected ? ' selected' : '')}
        onContextMenu={(e) => { e.preventDefault(); selectBlock(b.id, false); openMenu({ kind: 'block', id: b.id, rect: { left: e.clientX, top: e.clientY, bottom: e.clientY } }); }}
        onDragOver={(e) => { if (!e.dataTransfer.types.includes(DRAG)) return; e.preventDefault(); ref.current?.classList.add('drop-before'); }}
        onDragLeave={() => ref.current?.classList.remove('drop-before')}
        onDrop={async (e) => {
          if (!e.dataTransfer.types.includes(DRAG)) return;
          e.preventDefault();
          ref.current?.classList.remove('drop-before');
          const id = e.dataTransfer.getData(DRAG);
          if (id && id !== b.id && block(id)) { await call('move_block', { id, section: b.section, before: b.id }); await reload(); }
        }}
      >
        {!(isRich && rich.has(b.id)) && (
          <div className={'handle absolute top-1 -left-[46px] flex gap-0.5 transition-opacity duration-200 ' + (selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}>
            <IconButton icon={Plus} alt="Insert a block below" className="h-[22px] w-[22px] rounded-md"
              onClick={async () => { const id = await call<string>('insert_block', { after: b.id, render_as: 'prose' }); await reload(); startEdit(id); }} />
            <IconButton icon={GripVertical} alt="Block menu: select, drag, or open" className="h-[22px] w-[22px] cursor-grab rounded-md" draggable
              onDragStart={(e) => e.dataTransfer.setData(DRAG, b.id)}
              onClick={(e) => { e.stopPropagation(); selectBlock(b.id, e.shiftKey); openMenu({ kind: 'block', id: b.id, rect: e.currentTarget.getBoundingClientRect() }); }} />
          </div>
        )}
        {isRich ? (
          <div className={`body rich rt-${b.render_as} min-h-6 overflow-visible` + (rich.has(b.id) ? ' rich-mounted' : '') + (selected ? ' rounded-lg outline-2 outline-offset-4 outline-ink' : '')}>
            <RichBlock block={b} />
          </div>
        ) : b.render_as === 'code' ? (
          <CodeBlock b={b} selected={selected} />
        ) : S.editing === b.id ? (
          <SourceEditor b={b} />
        ) : (
          <SourceBody b={b} selected={selected} />
        )}
        {conflict && <ConflictBar id={b.id} fresh={conflict.fresh} />}
      </div>
      {S.composer?.block === b.id && <Composer />}
    </>
  );
}


const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

/** Diagram actions, at the top right of a diagram while the pointer is on its block. */
function DiagramBar({ b, wrap }: { b: BlockData; wrap: React.RefObject<HTMLDivElement | null> }) {
  const [full, setFull] = useState(false);
  // null: fit (the diagram's own size, shrunk to the column or the screen). A number: scale of the natural size.
  const [zoom, setZoom] = useState<number | null>(null);
  const svg = () => wrap.current?.querySelector<SVGSVGElement>('.body svg') ?? null;

  // Width from the viewBox, so the diagram stays sharp; the block scrolls when it is wider than the column.
  // Runs again when the SVG is replaced (a new rev) and in full screen, whose stylesheet rules need !important.
  useLayoutEffect(() => {
    const s = svg();
    if (!s) return;
    if (s.dataset.maxWidth === undefined) s.dataset.maxWidth = s.style.maxWidth;
    if (zoom === null) {
      s.style.removeProperty('width');
      s.style.removeProperty('height');
      s.style.setProperty('max-width', s.dataset.maxWidth);
      return;
    }
    s.style.setProperty('width', `${s.viewBox.baseVal.width * zoom}px`, 'important');
    s.style.setProperty('height', 'auto', 'important');
    s.style.setProperty('max-width', 'none', 'important');
  });

  const step = (dir: 1 | -1) => {
    const s = svg();
    if (!s) return;
    const now = zoom ?? s.getBoundingClientRect().width / (s.viewBox.baseVal.width || 1);
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > now + 0.01) : [...ZOOM_STEPS].reverse().find((z) => z < now - 0.01);
    if (next) setZoom(next);
  };
  const stepRef = useRef(step);
  stepRef.current = step;
  // Ctrl + wheel over the diagram zooms it, in place of zooming the page.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      stepRef.current(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === wrap.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const askAgent = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    S.ctx.blocks = [b.id];
    S.ctx.text = [];
    pushCtx();
    openCompose('Update this diagram so it matches the current code.');
  };
  return (
    <div role="toolbar" aria-label="Diagram actions"
      className={'diagram-bar absolute top-2 right-2 z-10 flex gap-0.5 rounded-xl border border-line bg-page p-1 shadow-soft transition-opacity duration-200 ease-[var(--ease-soft)] '
        + (full ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100')}>
      <IconButton icon={ZoomOut} alt="Zoom out (Ctrl + wheel)" onClick={() => step(-1)} />
      <button className="zoom-level flex h-7 min-w-11 items-center justify-center rounded-md border-0 bg-transparent px-1 font-mono text-xs text-muted hover:bg-soft hover:text-ink" title="Fit" aria-label="Zoom to fit" onClick={() => setZoom(null)}>
        {zoom === null ? 'Fit' : `${Math.round(zoom * 100)}%`}
      </button>
      <IconButton icon={ZoomIn} alt="Zoom in (Ctrl + wheel)" onClick={() => step(1)} />
      <span className="mx-0.5 my-1 w-px bg-divider" />
      {!full && <IconButton icon={Code} alt="Edit source" onClick={() => startEdit(b.id)} />}
      <IconButton icon={Sparkles} alt="Update with agent" onClick={askAgent} />
      <IconButton icon={full ? Minimize2 : Maximize2} alt={full ? 'Exit full screen (Esc)' : 'Full screen'}
        onClick={() => (full ? document.exitFullscreen() : wrap.current?.requestFullscreen())} />
    </div>
  );
}

function SourceBody({ b, selected }: { b: BlockData; selected: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const drawn = useMermaid(b);
  const ring = selected ? ' rounded-lg outline-2 outline-offset-4 outline-ink' : '';
  if (!b.html) {
    return (
      <div className={`body rt-${b.render_as} flex min-h-6 items-center gap-2 text-faint` + ring}>
        <span className="italic">Empty.</span>
        <button className="flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-muted" onClick={() => startEdit(b.id)}>
          <Code size={14} className="icon" /> Edit source
        </button>
        <span className="italic">or ask the agent.</span>
      </div>
    );
  }
  const body = (
    <div
      className={`body rt-${b.render_as} min-h-6 overflow-x-auto` + ring}
      // Mermaid.js in strict mode, or rendered in Rust: comrak with raw HTML off, or merman SVG.
      dangerouslySetInnerHTML={{ __html: drawn ?? b.html }}
      onMouseUp={() => setTimeout(() => onRenderedSelection(b), 0)}
    />
  );
  // The source editor opens only from the code icon, never from a click on the block.
  if (b.render_as !== 'diagram' && b.render_as !== 'sequence') {
    return (
      <div className="relative">
        {body}
        <div role="toolbar" aria-label="Block actions"
          className="source-bar absolute top-1 right-1 z-10 flex rounded-xl border border-line bg-page p-1 opacity-0 shadow-soft transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100">
          <IconButton icon={Code} alt="Edit source" onClick={() => startEdit(b.id)} />
        </div>
      </div>
    );
  }
  return (
    <div ref={wrap} className={'diagram relative' + (drawn ? ' drawn' : '')}>
      {body}
      <DiagramBar b={b} wrap={wrap} />
    </div>
  );
}

function onRenderedSelection(b: BlockData) {
  const sel = window.getSelection();
  if (!sel) return;
  const q = sel.toString().trim();
  if (!q || !sel.rangeCount || !document.getElementById(b.id)?.contains(sel.anchorNode)) return;
  const start = b.content.indexOf(q); // UTF-16 offsets, as the backend expects
  S.ctx.text = [{ block: b.id, start: start >= 0 ? start : null, end: start >= 0 ? start + q.length : null, quote: q }];
  S.selbar = { rect: sel.getRangeAt(0).getBoundingClientRect() };
  pushCtx();
}

/** Caret and selection in a block's textarea: the footer, the chat context and the selection bar follow it. */
function trackTextarea(b: BlockData, t: HTMLTextAreaElement) {
  const s = t.selectionStart, e = t.selectionEnd;
  const before = t.value.slice(0, s);
  const line = before.split('\n').length, col = s - before.lastIndexOf('\n');
  setCaret({ block: b.id, line, col });
  if (e > s) {
    S.ctx.text = [{ block: b.id, start: s, end: e, quote: t.value.slice(s, e) }];
    S.selbar = { rect: t.getBoundingClientRect() };
  } else S.selbar = null;
  pushCtx();
  return { line, col };
}

const fitTextarea = (t: HTMLTextAreaElement, min: number) => { t.style.height = 'auto'; t.style.height = Math.max(min, t.scrollHeight + 2) + 'px'; };

/** A code block is its own source: a code field that is always editable and saves while you type,
    like rich blocks (same rev checks and conflict bar). */
function CodeBlock({ b, selected }: { b: BlockData; selected: boolean }) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const register = useLiveBlock(b);
  useEffect(() => {
    const t = ta.current!;
    t.value = b.content;
    fitTextarea(t, 44);
    register({
      setMarkdown: (v) => { t.value = v; fitTextarea(t, 44); },
      getMarkdown: () => t.value,
      focus: () => t.focus(),
    });
  }, []);
  const track = () => trackTextarea(b, ta.current!);
  return (
    <div className={'body rt-code relative' + (selected ? ' rounded-xl outline-2 outline-offset-4 outline-ink' : '')}>
      {b.lang && <span className="pointer-events-none absolute top-2 right-3 font-mono text-[11px] text-faint">{b.lang}</span>}
      <textarea ref={ta} aria-label={`Code in block ${b.id}`} spellCheck={false} wrap="off"
        placeholder="Write code, or ask the agent."
        className="code-field block w-full resize-none overflow-x-auto rounded-xl border border-transparent bg-panel p-3 pr-16 font-mono text-[13px] leading-normal"
        onInput={() => { fitTextarea(ta.current!, 44); scheduleRichSave(b.id, ta.current!.value); }}
        onKeyUp={track} onClick={track} onSelect={track}
        onKeyDown={(e) => {
          if (e.key === 'Escape') ta.current!.blur();
          // Tab indents in code: two spaces at the caret.
          if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            const t = ta.current!, s = t.selectionStart;
            t.setRangeText('  ', s, t.selectionEnd, 'end');
            scheduleRichSave(b.id, t.value);
          }
        }} />
    </div>
  );
}

function SourceEditor({ b }: { b: BlockData }) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const info = useRef<HTMLDivElement>(null);
  const fit = () => fitTextarea(ta.current!, 60);
  useEffect(() => {
    const t = ta.current!;
    editArea.current = t;
    t.value = b.content;
    fit();
    t.focus();
    return () => { if (editArea.current === t) editArea.current = null; };
  }, []);
  const onSel = () => {
    const { line, col } = trackTextarea(b, ta.current!);
    info.current!.textContent = `caret · Ln ${line}, Col ${col}`;
  };
  return (
    <div className="edit-box">
      <textarea ref={ta} aria-label={`Edit block ${b.id}`} spellCheck={b.render_as === 'prose'}
        className="editor min-h-[60px] w-full resize-y rounded-lg border border-line p-2.5 font-mono text-[13px] leading-normal"
        onInput={fit} onKeyUp={onSel} onClick={onSel} onSelect={onSel}
        onKeyDown={(e) => {
          if (e.key === 'Escape') finishEdit(b.id, true);
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') ta.current!.blur();
        }}
        onBlur={() => setTimeout(() => { if (S.editing === b.id && document.activeElement !== ta.current) finishEdit(b.id); }, 150)} />
      <div className="caret-info text-xs text-muted" ref={info} />
      <div className="conflict text-xs text-danger">{S.editNote}</div>
    </div>
  );
}

function ConflictBar({ id, fresh }: { id: string; fresh: BlockData }) {
  return (
    <div className="rich-conflict mt-1.5 flex items-center gap-2 rounded-xl border border-danger px-3 py-2 text-[13px] animate-rise" role="alert">
      <span className="flex-1">{fresh.origin === 'user' ? 'This block' : 'The agent'} changed this block (rev {fresh.rev}) while you typed.</span>
      <button onClick={() => resolveConflict(id, true)}>Keep my text</button>
      <button onClick={() => resolveConflict(id, false)}>Use the new text</button>
    </div>
  );
}

function Composer() {
  const input = useRef<HTMLInputElement>(null);
  const { block: id, t } = S.composer!;
  useEffect(() => input.current?.focus(), []);
  const submit = async () => {
    const text = input.current!.value.trim();
    if (!text) return;
    await call('add_comment', { block: id, quote: t ? t.quote : '', start: t ? t.start : null, end: t ? t.end : null, text });
    S.composer = null;
    update();
    refreshThreads();
  };
  return (
    <div className="composer my-1.5 flex max-w-[380px] items-center gap-1.5 rounded-xl border border-line p-1.5 pl-2.5 shadow-soft animate-rise">
      <span className="inline-block h-[18px] w-[18px] rounded-full border border-faint" />
      <input ref={input} placeholder="Add a comment…" aria-label="Add a comment" className="flex-1 border-0 outline-none"
        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') { S.composer = null; update(); } }} />
      <IconButton icon={ArrowUp} alt="Submit comment" onClick={submit} />
    </div>
  );
}
