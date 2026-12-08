// The side bar, as in VS Code: the name, the menu and the tabs in a row, then the panel of the open tab, then the agents
// at the foot. It floats: no border, no background. With no panel open, the mark, the tabs and the agents are a column
// at the left edge.
import { useEffect, useState, type PointerEvent, type ReactNode } from 'react';
import { ChevronRight, ChevronsDownUp, Copy, Files, FilePlus, PanelLeft, Search, type LucideIcon } from 'lucide-react';
import type { Section } from './types';
import { S, copyDoc, invoke, openDoc, setSide, toggleSide, update } from './state';
import { AgentFoot } from './AgentCard';
import { kindIcon } from '@/components/KindIcon';
import { MainMenu } from './MainMenu';
import { Outline, SectionTree } from './Doc';
import { openDialog } from './Docs';
import { IconButton } from './IconButton';
import { Keys } from './Keys';
import { LogoMark } from './Logo';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// A tab only opens its panel: a second click, or a double click, leaves it as it is.
function Tab({ icon, alt, on, ...rest }: { icon: LucideIcon; alt: string; on: boolean; disabled?: boolean; onClick: () => void; id: string; 'aria-controls'?: string }) {
  return <IconButton icon={icon} alt={alt} aria-pressed={on} {...rest} onDoubleClick={(e) => e.preventDefault()} className={'border border-transparent ' + (on ? 'border-line! bg-soft text-ink' : '')} />;
}

/** The title row of a panel, with its actions at the end. It stays at the top while the panel scrolls. */
export const PanelTitle = ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
  <div className="sticky top-0 z-10 flex h-8 items-center gap-0.5 bg-page pr-1 pl-2">
    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{children}</span>{actions}
  </div>
);

/** The look of one row of a tree. */
export const treeRow = (here: boolean) => 'flex h-auto min-h-7 w-full min-w-0 items-center gap-1.5 rounded-md border-0 py-0.5 pr-2 text-left text-[13px] leading-5 hover:bg-soft '
  + (here ? 'bg-soft font-medium' : 'bg-transparent font-normal');


// The documents whose rows are unfolded, for each project. Several can be open at once.
const unfolded = (): Set<string> => {
  try { return new Set(JSON.parse(localStorage.getItem('explorer-open:' + S.D!.path) || '[]')); } catch { return new Set(); }
};
function setUnfolded(x: Set<string>) {
  localStorage.setItem('explorer-open:' + S.D!.path, JSON.stringify([...x]));
  update();
}

// Another document's sections, read when its row unfolds.
const outlines = new Map<string, Section[]>();
function OtherOutline({ id, title }: { id: string; title: string }) {
  const [sections, setSections] = useState(outlines.get(id) ?? null);
  const [shut, setShut] = useState<Set<string>>(new Set());
  useEffect(() => {
    invoke<{ sections?: Section[] }>('load', { doc: id }).then((r) => { if (r.sections) { outlines.set(id, r.sections); setSections(r.sections); } }).catch(() => { });
  }, [id]);
  if (!sections) return null;
  return <SectionTree sections={sections} current={null} go={(sec) => openDoc(id, sec.replace(/^sec-/, ''))} shut={shut} setShut={setShut} label={`Contents of ${title}`} />;
}

/** The project by its folder name, and its documents. Each document unfolds to its sections; the open one shows
    where you are. */
function Explorer({ shut, setShut }: { shut: Set<string>; setShut: (s: Set<string>) => void }) {
  const D = S.D!, cur = D.doc;
  const open = unfolded();
  // A document that is opened unfolds, once.
  useEffect(() => {
    if (!cur || localStorage.getItem('explorer-seen:' + D.path + ':' + cur.id)) return;
    localStorage.setItem('explorer-seen:' + D.path + ':' + cur.id, '1');
    const x = unfolded(); x.add(cur.id); setUnfolded(x);
  }, [cur?.id]);
  const toggle = (id: string) => { const x = unfolded(); if (x.has(id)) x.delete(id); else x.add(id); setUnfolded(x); };
  return (
    <nav aria-label="Explorer">
      <PanelTitle actions={<>
        <IconButton id="new-doc-action" icon={FilePlus} alt="New document" shortcut="newDoc" size="icon-xs" onClick={() => openDialog({ kind: 'new' })} />
        {cur && <IconButton id="duplicate-doc" icon={Copy} alt={`Duplicate ${cur.title}`} size="icon-xs" onClick={async () => { const id = await copyDoc(cur.id); openDialog({ kind: 'rename', id }); }} />}
        <IconButton id="fold-docs" icon={ChevronsDownUp} alt="Fold all documents" size="icon-xs" disabled={!open.size} onClick={() => setUnfolded(new Set())} />
      </>}>{D.project}</PanelTitle>
      <ul className="m-0 list-none p-0">
        {D.docs.map((d) => {
          const here = d.id === cur?.id, Icon = kindIcon(d.kind), isOpen = open.has(d.id);
          return (
            <li key={d.id}>
              {/* One highlight at a time: an unfolded open document hands it to its current section, and keeps only
                  its bold title. */}
              <div className={treeRow(here && !isOpen) + (here ? ' font-medium' : '') + ' pl-0'}>
                <button aria-label={`${isOpen ? 'Fold' : 'Unfold'} ${d.title}`} aria-expanded={isOpen} onClick={() => toggle(d.id)}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-0 bg-transparent p-0 text-muted-foreground">
                  <ChevronRight size={14} aria-hidden="true" className={'transition-transform duration-150 ' + (isOpen ? 'rotate-90' : '')} />
                </button>
                <button onClick={() => openDoc(d.id)} aria-current={here ? 'page' : undefined} title={d.title}
                  className="flex h-auto min-w-0 flex-1 items-center gap-1.5 border-0 bg-transparent p-0 text-left text-inherit hover:bg-transparent">
                  <Icon size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate">{d.title}</span>
                </button>
              </div>
              {/* The open document's tree stays mounted, also folded: it keeps the address on the section in view. */}
              {here ? <Outline key={d.id} hidden={!isOpen} shut={shut} setShut={setShut} /> : isOpen && <OtherOutline id={d.id} title={d.title} />}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const WIDTH = 264, MIN = 180, MAX = 520;
const clamp = (w: number) => Math.round(Math.max(MIN, Math.min(MAX, window.innerWidth / 2, w)));
/** A CSS variable, so a drag moves the layout without a render of the document. */
const setWidth = (w: number) => document.documentElement.style.setProperty('--side', clamp(w) + 'px');
const saved = Number(localStorage.getItem('side-width'));
if (saved) setWidth(saved);

/** The right edge, as in Linear: drag it to resize, click it to close or open the side bar ([ does the same).
    Focused, the arrow keys resize it and Enter toggles it. */
function Edge({ open }: { open: boolean }) {
  const [w, setW] = useState(() => clamp(Number(localStorage.getItem('side-width')) || WIDTH));
  const keep = (x: number) => { const n = clamp(x); setWidth(n); setW(n); localStorage.setItem('side-width', String(n)); };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return;
    e.preventDefault();
    const el = e.currentTarget, x0 = e.clientX, from = el.parentElement!.offsetWidth - e.clientX;
    let to = el.parentElement!.offsetWidth, moved = false;
    el.setPointerCapture(e.pointerId);
    // A move of a few pixels is still a click.
    const move = (m: globalThis.PointerEvent) => { if (Math.abs(m.clientX - x0) > 3) moved = true; if (open && moved) { to = from + m.clientX; setWidth(to); } };
    const end = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('lostpointercapture', end);
      if (!moved) toggleSide();
      else if (open) keep(to);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('lostpointercapture', end);
  };
  return (
    <Tooltip trackCursorAxis="y">
      <TooltipTrigger render={
        <div id="side-resize" role="separator" aria-orientation="vertical" aria-label={open ? 'Side bar edge: drag to resize, click to close' : 'Side bar edge: click to open'}
          aria-valuenow={w} aria-valuemin={MIN} aria-valuemax={MAX} aria-controls="side-panel" aria-expanded={open} tabIndex={0}
          className={'absolute top-0 bottom-8 -right-1 z-10 w-2 touch-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:bg-transparent hover:after:bg-line focus-visible:after:bg-ink active:after:bg-ink ' + (open ? 'cursor-col-resize' : 'cursor-e-resize')}
          onPointerDown={down}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSide(); return; }
            const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
            if (d && open) { e.preventDefault(); keep(w + d); }
          }} />
      } />
      <TooltipContent side="right" className="flex-col items-start gap-0.5">
        {open && <span><b>Drag</b> to resize</span>}
        <span className="flex items-center gap-1.5"><b>Click</b> to {open ? 'collapse' : 'expand'}<Keys id="side" /></span>
      </TooltipContent>
    </Tooltip>
  );
}

/** The name. Not a link. With the panel closed, nothing: the column starts with the menu. */
const Brand = () => (
  <span className="flex h-8 min-w-0 items-center gap-1.5 truncate px-1.5 text-[14px] font-semibold select-none">
    <LogoMark className="size-4 shrink-0" />
    Archeture
  </span>
);

const openSearch = () => { S.search = true; update(); };

/** The search box's button, at the top of the open side bar. */
const SearchField = () => (
  <button id="search-open" data-slot="search-trigger" type="button" onClick={openSearch} aria-haspopup="dialog"
    className="mb-2 ml-0.5 flex h-8 shrink-0 items-center gap-2 rounded-lg border border-line px-2 text-[13px] text-muted-foreground hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-ring">
    <Search aria-hidden className="size-4 shrink-0" />
    <span className="flex-1 text-left">Search</span>
    <Keys id="search" />
  </button>
);

export function Sidebar() {
  const D = S.D!, doc = !!D.doc;
  const [shut, setShut] = useState<Set<string>>(new Set()); // folded sections, kept while the tab changes
  const open = doc ? S.side : S.homeExplorer && !D.no_project ? 'explorer' : null;
  return (
    <div id="sidebar" className={'group/side top sticky top-0 z-10 flex h-dvh flex-col self-start justify-self-start pt-3 pb-10 pl-2 ' + (open ? 'w-(--side) pr-1' : 'w-12')}>
      <Edge open={!!open} />
      <nav aria-label="Views" className={'flex shrink-0 gap-1 pb-2 ' + (open ? 'items-center' : 'flex-col')}>
        {open ? <Brand /> : (
          <IconButton id="side-open" icon={PanelLeft} alt="Open the side bar" shortcut="side" aria-expanded={false} aria-controls="side-panel" onClick={toggleSide} />
        )}
        {open && <div className="flex-1" />}
        <MainMenu />
        <Tab id="tab-explorer" icon={Files} alt="Explorer" on={open === 'explorer'} disabled={D.no_project} aria-controls="side-panel" onClick={() => setSide('explorer')} />
        {!open && doc && <IconButton id="search-open" icon={Search} alt="Search" shortcut="search" aria-haspopup="dialog" onClick={openSearch} />}
      </nav>
      {open && doc && <SearchField />}
      <div id="side-panel" hidden={!open} className="min-h-0 flex-1 overflow-auto">
        {open && <Explorer shut={shut} setShut={setShut} />}
      </div>
      {/* The foot, as shadcn's SidebarFooter: pushed to the bottom of the bar, whatever the panel holds. */}
      {!D.no_project && <footer data-slot="sidebar-footer" className="mt-auto shrink-0"><AgentFoot closed={!open} /></footer>}
    </div>
  );
}
