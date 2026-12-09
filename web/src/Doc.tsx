// Outline and document column.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronRight, Code, GripVertical, Maximize2, MessageSquareText, Minimize2, Plus, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import type { Block as BlockData, Section } from './types';
import {
  S, RICH_TYPES, block, call, sectionOf, editArea, finishEdit, openCompose, openMenu, pushCtx, refreshThreads, scheduleRichSave,
  resolveConflict, rich, selectBlock, setCaret, startEdit, tableFits, update,
} from './state';
import { renameDoc, showCodeRefs, toast, writingOn } from './state';
import { CodeRefs } from '@/components/code/CodeRef';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { BlockIssues, IssueDescriptions, Squiggle, sectionIssues } from './Issues';
import { NotesDock, TakeNotesButton } from './Jot';
import { RichBlock, useLiveBlock } from './RichEditor';
import { IconButton } from './IconButton';
import { DocLookButton } from '@/components/LookPicker';
import { treeRow } from './Sidebar';
import { useMermaid } from './mermaid';
import { insertBelow, moveBlock } from './actions';
import { Keys } from './Keys';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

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
// a little room below the window top.
const SPY_LINE = 40;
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

/** The sections of a document as a tree under its row in the Explorer, indented one step. `current` marks the
    section in view; `go` goes to a section. */
export function SectionTree({ sections, current, go, shut, setShut, label }: {
  sections: Section[]; current: string | null; go: (id: string) => void; shut: Set<string>; setShut: (s: Set<string>) => void; label: string;
}) {
  const tree: OutlineNode[] = [];
  const stack: { depth: number; children: OutlineNode[] }[] = [{ depth: -1, children: tree }];
  for (const s of sections) {
    if (!s.num) continue;
    const depth = s.num.split('.').length - 1;
    while (stack[stack.length - 1].depth >= depth) stack.pop();
    const node = { s, children: [] };
    stack[stack.length - 1].children.push(node);
    stack.push({ depth, children: node.children });
  }
  const holds = (n: OutlineNode): boolean => current === 'sec-' + n.s.id || n.children.some(holds);
  const list = (nodes: OutlineNode[], depth: number) => (
    <ol className="m-0 list-none p-0">
      {nodes.map((n) => {
        const { s, children } = n;
        const st = sectionStatus(s);
        const isOpen = !shut.has(s.id);
        // A folded section stands for the current one inside it.
        const here = children.length && !isOpen ? holds(n) : current === 'sec-' + s.id;
        return (
          <li key={s.id}>
            <div className={treeRow(here)} style={{ paddingLeft: depth * 16 }}>
              {children.length > 0
                ? (
                  <button aria-label={`${isOpen ? 'Fold' : 'Unfold'} ${s.num} ${s.title}`} aria-expanded={isOpen} className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-0 bg-transparent p-0 text-muted-foreground"
                    onClick={() => { const x = new Set(shut); if (isOpen) x.add(s.id); else x.delete(s.id); setShut(x); }}>
                    <ChevronRight size={14} aria-hidden="true" className={'transition-transform duration-150 ' + (isOpen ? 'rotate-90' : '')} />
                  </button>
                )
                : <span className="w-6 shrink-0" />}
              <a href={'#sec-' + s.id} title={st ? `${s.num} ${s.title}. Status: ${st}` : undefined} aria-current={here ? 'location' : undefined}
                className={`min-w-0 flex-1 truncate no-underline ${st ? `st-${st} ${STATUS_COLOR[st]}` : 'text-ink'}`}
                onClick={(e) => { e.preventDefault(); go('sec-' + s.id); }}>
                {s.num} {s.title}
              </a>
            </div>
            {children.length > 0 && isOpen && list(children, depth + 1)}
          </li>
        );
      })}
    </ol>
  );
  return <nav aria-label={label} className="pl-4">{list(tree, 0)}</nav>;
}

/** The open document's sections. Stays mounted while its row is folded: it keeps the address on the section in view. */
export function Outline({ hidden, shut, setShut }: { hidden: boolean; shut: Set<string>; setShut: (s: Set<string>) => void }) {
  const [current, go] = useCurrentSection();
  const box = useRef<HTMLDivElement>(null);
  // Keep the current item in view. Scrolls only the side bar, never the page.
  useEffect(() => {
    const n = box.current?.closest<HTMLElement>('#side-panel');
    const a = box.current?.querySelector<HTMLElement>('a[aria-current]');
    if (!n || !a || hidden) return;
    const top = a.getBoundingClientRect().top - n.getBoundingClientRect().top + n.scrollTop;
    if (top < n.scrollTop + 8) n.scrollTop = top - 8;
    else if (top + a.offsetHeight > n.scrollTop + n.clientHeight - 8) n.scrollTop = top + a.offsetHeight - n.clientHeight + 8;
  }, [current, hidden]);
  return (
    <div ref={box} id="outline" hidden={hidden}>
      <SectionTree sections={S.D!.sections} current={current} go={go} shut={shut} setShut={setShut} label={`Contents of ${S.D!.doc!.title}`} />
    </div>
  );
}

/** "4.1 Context view" -> {vp, concerns}, from the §3 table. */
function viewpoints(): Record<string, { vp: string; concerns: string }> {
  const s3 = S.D!.sections.find((s) => s.num === '3');
  const out: Record<string, { vp: string; concerns: string }> = {};
  if (!s3 || S.D!.doc?.kind !== 'sad') return out;
  const rows = s3.blocks.map((b) => b.content).join('\n').split('\n')
    .filter((l) => l.trim().startsWith('|') && !l.includes('---'))
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
  const head = (rows[0] || []).map((h) => h.toLowerCase());
  const iv = head.findIndex((h) => h === 'view');
  const ic = head.findIndex((h) => h.startsWith('concern'));
  for (const r of rows.slice(1)) if (iv >= 0 && r[iv]) out[r[iv]] = { vp: r[0], concerns: ic >= 0 ? r[ic] : '' };
  return out;
}

const Note = ({ children }: { children: React.ReactNode }) => <div className="viewpoint mb-1.5 text-[13px] text-muted-foreground">{children}</div>;

export function Doc() {
  const vps = viewpoints();
  const sad = S.D!.doc?.kind === 'sad';
  // How far a wide table may overflow to the right: to the edge of the window. Wider ones scroll inside.
  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = article.current!;
    const set = () => el.style.setProperty('--table-room', `${Math.max(el.clientWidth, document.documentElement.clientWidth - el.getBoundingClientRect().left - 24)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el.parentElement!.parentElement!);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <main className="w-[860px] max-w-full min-w-0 px-10 pt-6 pb-20 pl-20">
      <article ref={article} id="doc" className="relative max-w-[760px]">
        <h1 className="mt-2 mb-4 flex items-center gap-2 border-b border-divider pb-3 text-[30px] font-bold">
          <HeaderLook />
          <DocTitle key={S.D!.doc!.id + S.D!.doc!.title} />
        </h1>
        {S.D!.sections.map((s) => {
          const vp = vps[`${s.num} ${s.title}`];
          const sub = s.num.includes('.');
          const issues = sectionIssues(s.id);
          return (
            <div key={s.id}>
              {s.num && (
                <div className="sec-head mt-7 mb-1.5 flex scroll-mt-[70px] items-center gap-2" id={'sec-' + s.id}>
                  {sub
                    ? <h3 className="m-0 text-[17px] font-semibold">{s.num} <Squiggle issues={issues}>{s.title}</Squiggle></h3>
                    : <h2 className="m-0 text-[21px] font-semibold">{s.num} <Squiggle issues={issues}>{s.title}</Squiggle></h2>}
                  <IssueDescriptions issues={issues} />
                  {s.title === 'Meeting notes' && <TakeNotesButton />}
                </div>
              )}
              {!s.num && issues.length > 0 && <><IssueDescriptions issues={issues} /><Squiggle issues={issues} className="text-[13px]">{s.title}: {issues.map((i) => i.text).join(' ')}</Squiggle></>}
              {vp && <Note>Viewpoint: {vp.vp} · concerns framed: {vp.concerns}</Note>}
              {sad && s.num === '4' && <Note>One view for each viewpoint (IEEE 1016 design viewpoints)</Note>}
              {sad && s.num === '7' && <Note>Viewpoint: Security · method: STRIDE per element</Note>}
              {s.blocks.map((b, i) => <Block key={b.id} b={b} next={s.blocks[i + 1]} />)}
            </div>
          );
        })}
      </article>
      <NotesDock />
    </main>
  );
}

// A private data type, so drags from inside an editor (text, BlockNote blocks) never move archeture blocks.
const DRAG = 'application/x-archeture-block';
// Drag to indent, as in tree lists (dnd-kit's sortable tree, Notion): the pointer's sideways distance from where the
// drag started, in steps of INDENT, moves the block in or out. One level only, and only under a block: the first
// block of a section stays out. The drop line starts where the block will start.
const INDENT = 24;
let dragging: { id: string; x0: number; indent: number } | null = null;

/** The block after `id` in its section, or null at the end. */
function nextOfIn(section: string, id: string): string | null {
  const bl = sectionOf(section)?.blocks ?? [];
  return bl[bl.findIndex((x) => x.id === id) + 1]?.id ?? null;
}

/** Where a drop on `target` puts the dragged block: before it (or, on itself, where it is), and how far in. */
function dropAt(target: BlockData, clientX: number): { before: string | null; indent: 0 | 1 } | null {
  if (!dragging || !block(dragging.id)) return null;
  const s = sectionOf(target.section);
  if (!s) return null;
  const self = target.id === dragging.id;
  const order = s.blocks.filter((x) => x.id !== dragging!.id);
  const at = self ? s.blocks.findIndex((x) => x.id === target.id) : order.findIndex((x) => x.id === target.id);
  const before = self ? (order[at]?.id ?? null) : target.id;
  const want = dragging.indent + Math.round((clientX - dragging.x0) / INDENT);
  const indent = (at > 0 && want >= 1 ? 1 : 0) as 0 | 1;
  return { before, indent };
}

/** Which columns of a fitted table may break inside a word: those with a word too long for a narrow column,
    such as a path. If that is not enough, all of them. Returned as CSS, because the editor owns the cells. */
function useFitCss(b: BlockData, fit: boolean): string {
  const [css, setCss] = useState('');
  useEffect(() => {
    if (!fit) { setCss(''); return; }
    const t = setTimeout(() => {
      const wrap = document.querySelector<HTMLElement>(`#${b.id} .tableWrapper`);
      if (!wrap) return;
      const long = new Set<number>();
      for (const tr of wrap.querySelectorAll('tr')) {
        [...tr.children].forEach((c, i) => { if ((c.textContent ?? '').split(/\s+/).some((w) => w.length > 18)) long.add(i + 1); });
      }
      const rule = (sel: string) => `#${b.id} .bn-editor ${sel} { overflow-wrap: anywhere; }`;
      const some = [...long].map((n) => rule(`tr > :nth-child(${n})`)).join('\n');
      setCss(some);
      setTimeout(() => { if (wrap.scrollWidth > wrap.clientWidth + 1) setCss(rule(':is(td, th)')); }, 60);
    }, 120);
    return () => clearTimeout(t);
  }, [fit, b.rev, rich.has(b.id)]);
  return css;
}

/** Over a block the agent is about to change: the scaffold (outline, moving hatch and sheen, in CSS on
    [data-writing]) and a tag that says so. The content stays readable under it. */
const Construction = ({ label }: { label: string }) => (
  <>
    <span aria-hidden="true" className="construction" />
    <Badge variant="secondary" className="construction-tag pointer-events-none absolute -top-2.5 right-1 z-10">
      <Sparkles data-icon="inline-start" aria-hidden="true" /><span className="shimmer">{label}</span>
    </Badge>
  </>
);

/** Where the agent adds a block: lines of the size of a paragraph, under the same scaffold, until it lands. */
const BlockSkeleton = () => (
  <div data-writing role="status" aria-label="The agent is adding a block" className="block relative my-1 py-1.5">
    <div className="flex flex-col gap-2 py-1">
      <Skeleton className="h-3 w-[92%] motion-reduce:animate-none" /><Skeleton className="h-3 w-[84%] motion-reduce:animate-none" /><Skeleton className="h-3 w-[58%] motion-reduce:animate-none" />
    </div>
    <Construction label="Adding a block" />
  </div>
);

/** The title of the open document, editable in place. Enter or leaving the field renames the document,
    Esc puts the title back. Its folder keeps its name, so links to it keep working. */
/** The open document's icon in its header, as in the Explorer: a click opens the icon and color picker. */
function HeaderLook() {
  const d = S.D!.docs.find((x) => x.id === S.D!.doc!.id);
  return d ? <DocLookButton doc={d} size={22} box="size-9 -ml-1.5" /> : null;
}

function DocTitle() {
  const doc = S.D!.doc!;
  const [text, setText] = useState(doc.title);
  const save = async (el: HTMLInputElement) => {
    const t = text.trim();
    if (!t || t === doc.title) { setText(doc.title); return; }
    try { await renameDoc(doc.id, t); } catch (e) { toast(String(e), 6000); setText(doc.title); el.focus(); }
  };
  return (
    <input aria-label="Document title" value={text} spellCheck={false} onInput={(e) => setText(e.currentTarget.value)}
      onBlur={(e) => save(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === 'Escape') { e.preventDefault(); setText(doc.title); requestAnimationFrame(() => (e.target as HTMLInputElement).blur()); }
      }}
      className="doc-title m-0 w-full rounded-md border-0 bg-transparent p-0 font-[inherit] text-[length:inherit] leading-tight text-ink outline-none focus-visible:shadow-none" />
  );
}

function Block({ b, next }: { b: BlockData; next?: BlockData }) {
  const fit = ['table', 'matrix', 'keyvalue'].includes(b.render_as) && tableFits(b.id);
  const fitCss = useFitCss(b, fit);
  const isRich = RICH_TYPES.includes(b.render_as);
  const selected = S.ctx.blocks.includes(b.id);
  const conflict = S.conflicts[b.id];
  const ref = useRef<HTMLDivElement>(null);
  const w = writingOn(b.id), busy = !!w && !w.add;
  return (
    <>
      <div
        ref={ref}
        id={b.id}
        data-writing={busy || undefined}
        aria-busy={busy || undefined}
        className={'block group relative my-1 py-0.5' + (selected ? ' selected' : '')}
        style={b.indent ? { marginLeft: INDENT } : undefined}
        onContextMenu={(e) => { e.preventDefault(); selectBlock(b.id, false); openMenu({ kind: 'block', id: b.id, rect: { left: e.clientX, top: e.clientY, bottom: e.clientY } }); }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(DRAG)) return;
          const d = dropAt(b, e.clientX);
          if (!d) return;
          e.preventDefault();
          // The line starts where the dropped block will start, relative to this block's own left edge.
          ref.current?.style.setProperty('--drop-x', `${(d.indent - (b.indent ?? 0)) * INDENT}px`);
          ref.current?.classList.add('drop-before');
        }}
        onDragLeave={() => ref.current?.classList.remove('drop-before')}
        onDrop={async (e) => {
          if (!e.dataTransfer.types.includes(DRAG)) return;
          e.preventDefault();
          ref.current?.classList.remove('drop-before');
          const d = dropAt(b, e.clientX), id = dragging?.id;
          dragging = null;
          if (!d || !id) return;
          const m = block(id)!;
          if (id === b.id || d.before === id) { if ((m.indent ?? 0) !== d.indent) await moveBlock(id, b.section, nextOfIn(b.section, id), d.indent); return; }
          await moveBlock(id, b.section, d.before, d.indent);
        }}
      >
        {!(isRich && rich.has(b.id)) && (
          <div className={'handle absolute top-1 left-[-46px] flex gap-0.5 transition-opacity duration-200 ' + (selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}>
            <IconButton icon={Plus} alt="Insert a block below" className="h-[22px] w-[22px] rounded-md"
              onClick={() => insertBelow(b.id)} />
            <IconButton icon={GripVertical} alt="Block menu: select, drag, or open" className="h-[22px] w-[22px] cursor-grab rounded-md" draggable
              onDragStart={(e) => { e.dataTransfer.setData(DRAG, b.id); dragging = { id: b.id, x0: e.clientX, indent: b.indent ?? 0 }; }}
              onDragEnd={() => { dragging = null; document.querySelectorAll('.drop-before').forEach((n) => n.classList.remove('drop-before')); }}
              onClick={(e) => { e.stopPropagation(); selectBlock(b.id, e.shiftKey); openMenu({ kind: 'block', id: b.id, rect: e.currentTarget.getBoundingClientRect() }); }} />
          </div>
        )}
        {isRich ? (
          <div className={`body rich rt-${b.render_as} min-h-6 overflow-visible` + (fit ? ' table-fit' : '') + (rich.has(b.id) ? ' rich-mounted' : '') + (selected ? ' rounded-lg outline-2 outline-offset-4 outline-ink' : '')}>
            {fitCss && <style>{fitCss}</style>}
            <RichBlock block={b} />
          </div>
        ) : b.render_as === 'code' ? (
          <CodeBlock b={b} selected={selected} />
        ) : S.editing === b.id ? (
          <SourceEditor b={b} />
        ) : (
          <SourceBody b={b} selected={selected} />
        )}
        {showCodeRefs() && <CodeRefs block={b} next={next} className="mt-1.5" />}
        <BlockIssues id={b.id} />
        {conflict && <ConflictBar id={b.id} fresh={conflict.fresh} />}
        {busy && <Construction label="Writing" />}
      </div>
      {w?.add && <BlockSkeleton />}
      {S.composer?.block === b.id && <Composer />}
    </>
  );
}


const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
const FIT = { k: 1, x: 0, y: 0, pct: 0 }; // pct: scale of the diagram's own size, for the label

/** Diagram actions, at the top right of a diagram while the pointer is on its block. On the page a diagram
    fits the column. In full screen: drag to pan, Ctrl + wheel to zoom at the pointer, and keys. */
function DiagramBar({ b, wrap }: { b: BlockData; wrap: React.RefObject<HTMLDivElement | null> }) {
  const [full, setFull] = useState(false);
  // Scale and offset on top of fit (the diagram's own size, shrunk to the column or the screen).
  const [view, setView] = useState(FIT);
  const now = useRef(view);
  now.current = view;
  const svg = () => wrap.current?.querySelector<SVGSVGElement>('.body svg') ?? null;
  /** Screen pixels for one diagram unit at fit. */
  const fitScale = (s: SVGSVGElement) => {
    const r = s.getBoundingClientRect(), v = s.viewBox.baseVal;
    return Math.min(r.width / (v.width || 1), r.height / (v.height || 1)) / now.current.k;
  };

  // Runs on each render: the SVG is replaced when the block or the theme changes.
  useLayoutEffect(() => {
    const s = svg();
    if (!s) return;
    s.style.transformOrigin = '0 0';
    s.style.transform = view === FIT ? '' : `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
  });

  const zoomTo = (k: number, cx: number, cy: number) => {
    const s = svg();
    if (!s) return;
    const v = now.current, r = s.getBoundingClientRect();
    const px = cx - (r.left - v.x), py = cy - (r.top - v.y);
    setView({ k, pct: Math.round(fitScale(s) * k * 100), x: px - (px - v.x) * (k / v.k), y: py - (py - v.y) * (k / v.k) });
  };
  const step = (dir: 1 | -1, at?: { x: number; y: number }) => {
    const s = svg(), box = s?.closest('.body')?.getBoundingClientRect();
    if (!s || !box) return;
    const fit = fitScale(s), cur = fit * now.current.k;
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > cur + 0.01) : [...ZOOM_STEPS].reverse().find((z) => z < cur - 0.01);
    if (next) zoomTo(next / fit, at?.x ?? box.left + box.width / 2, at?.y ?? box.top + box.height / 2);
  };
  const pan = (dx: number, dy: number) => {
    const v = now.current, s = svg();
    setView({ ...v, pct: v.pct || (s ? Math.round(fitScale(s) * 100) : 100), x: v.x + dx, y: v.y + dy });
  };
  const fit = () => setView(FIT);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen());
  const acts = useRef({ step, pan, fit, toggleFull });
  acts.current = { step, pan, fit, toggleFull };

  useEffect(() => {
    const el = wrap.current, body = el?.querySelector<HTMLElement>('.body');
    if (!el || !body) return;
    const inFull = () => document.fullscreenElement === el;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || !inFull()) return; // a plain wheel scrolls the page
      e.preventDefault();
      acts.current.step(e.deltaY < 0 ? 1 : -1, { x: e.clientX, y: e.clientY });
    };
    let last: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (!inFull() || e.button !== 0 || (e.target as Element).closest('a')) return;
      last = { x: e.clientX, y: e.clientY };
      body.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!last) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      if (!body.classList.contains('panning') && Math.hypot(dx, dy) < 3) return; // a click, so far
      body.classList.add('panning');
      last = { x: e.clientX, y: e.clientY };
      acts.current.pan(dx, dy);
    };
    const onUp = () => { last = null; body.classList.remove('panning'); };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = acts.current;
      const run: Record<string, () => unknown> = {
        '+': () => a.step(1), '=': () => a.step(1), '-': () => a.step(-1), 0: a.fit, f: a.toggleFull, F: a.toggleFull,
        ArrowLeft: () => a.pan(40, 0), ArrowRight: () => a.pan(-40, 0), ArrowUp: () => a.pan(0, 40), ArrowDown: () => a.pan(0, -40),
      };
      if (!Object.hasOwn(run, e.key) || (!inFull() && e.key.toLowerCase() !== 'f')) return;
      e.preventDefault();
      run[e.key]();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    body.addEventListener('pointerdown', onDown);
    body.addEventListener('pointermove', onMove);
    body.addEventListener('pointerup', onUp);
    body.addEventListener('pointercancel', onUp);
    el.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('wheel', onWheel);
      body.removeEventListener('pointerdown', onDown);
      body.removeEventListener('pointermove', onMove);
      body.removeEventListener('pointerup', onUp);
      body.removeEventListener('pointercancel', onUp);
      el.removeEventListener('keydown', onKey);
    };
  }, []);
  useEffect(fit, [full]); // a view of the column means nothing on the whole screen
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === wrap.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const ask = (draft: string) => {
    if (document.fullscreenElement) document.exitFullscreen();
    S.ctx.blocks = [b.id];
    S.ctx.text = [];
    pushCtx();
    openCompose(draft);
  };
  return (
    <div role="toolbar" aria-label="Diagram actions"
      className={'diagram-bar absolute top-2 right-2 z-10 flex gap-0.5 rounded-xl border border-line bg-page p-1 shadow-soft transition-opacity duration-200 ease-soft '
        + (full ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100')}>
      {full && (
        <>
          <IconButton icon={ZoomOut} alt="Zoom out" shortcut="zoomOut" onClick={() => step(-1)} />
          <Tooltip>
            <TooltipTrigger render={<Button variant="ghost" size="sm" className="zoom-level min-w-11 font-mono text-xs text-muted-foreground" aria-label="Zoom to fit" onClick={fit} />}>
              {view === FIT ? 'Fit' : `${view.pct}%`}
            </TooltipTrigger>
            <TooltipContent>Fit. Drag the diagram to pan.<Keys id="fit" /></TooltipContent>
          </Tooltip>
          <IconButton icon={ZoomIn} alt="Zoom in" shortcut="zoomIn" onClick={() => step(1)} />
          <span className="mx-0.5 my-1 w-px bg-divider" />
        </>
      )}
      {!full && <IconButton icon={Code} alt="Edit source" onClick={() => startEdit(b.id)} />}
      <IconButton icon={Sparkles} alt="Update with agent" onClick={() => ask('Update this diagram so it matches the current code, and the discussion below it.')} />
      <IconButton icon={MessageSquareText} alt="Explain with agent" onClick={() => ask('Write the discussion below this diagram: for each thing in it, what it does, how, and why.')} />
      <IconButton icon={full ? Minimize2 : Maximize2} alt={full ? 'Exit full screen (Esc)' : 'Full screen'} shortcut="full" data-full onClick={toggleFull} />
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
        <button className="flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-muted-foreground" onClick={() => startEdit(b.id)}>
          <Code size={14} className="icon" /> Edit source
        </button>
        <span className="italic">or ask the agent.</span>
      </div>
    );
  }
  const body = (
    <div
      className={`body rt-${b.render_as} min-h-6 overflow-x-auto` + ring}
      // Mermaid.js in strict mode, or merman's SVG.
      dangerouslySetInnerHTML={{ __html: drawn ?? b.html }}
    />
  );
  // The source editor opens only from the code icon, never from a click on the block.
  return (
    <div ref={wrap} tabIndex={0} role="group" aria-label="Diagram" className={'diagram relative rounded-lg' + (drawn ? ' drawn' : '')}>
      {body}
      <DiagramBar b={b} wrap={wrap} />
    </div>
  );
}

/** Caret and selection in a block's textarea: the footer, the chat context and the selection bar follow it. */
function trackTextarea(b: BlockData, t: HTMLTextAreaElement) {
  const s = t.selectionStart, e = t.selectionEnd;
  const before = t.value.slice(0, s);
  const line = before.split('\n').length, col = s - before.lastIndexOf('\n');
  setCaret({ block: b.id, line, col }, e > s ? { block: b.id, start: s, end: e, quote: t.value.slice(s, e) } : null);
  S.selbar = e > s ? { rect: t.getBoundingClientRect() } : null;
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
    info.current!.textContent = `Ln ${line}, Col ${col}`;
  };
  return (
    <div className="edit-box">
      <textarea ref={ta} aria-label={`Edit block ${b.id}`} spellCheck={b.render_as === 'prose'}
        className="editor min-h-20 w-full resize-y rounded-lg border border-line p-2.5 font-mono text-[13px] leading-normal"
        onInput={fit} onKeyUp={onSel} onClick={onSel} onSelect={onSel}
        onKeyDown={(e) => {
          if (e.key === 'Escape') finishEdit(b.id, true);
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') ta.current!.blur();
        }}
        onBlur={() => setTimeout(() => { if (S.editing === b.id && document.activeElement !== ta.current) finishEdit(b.id); }, 150)} />
      <div className="caret-info text-xs text-muted-foreground" ref={info} />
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
      <span className="inline-block h-6 w-6 rounded-full border border-faint" />
      <input ref={input} placeholder="Add a comment…" aria-label="Add a comment" className="flex-1 border-0 outline-none"
        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') { S.composer = null; update(); } }} />
      <IconButton icon={ArrowUp} alt="Submit comment" onClick={submit} />
    </div>
  );
}
