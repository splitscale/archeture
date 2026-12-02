// The archeture window.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, Folder, FolderCheck, FolderOpen, House, X } from 'lucide-react';
import type { Anchor, Block, ChatEvent, DirList } from './types';
import {
  S, LABEL, RICH_TYPES, TEXT_TYPES, block, call, clearSelection, closeMenus, finishEdit, invoke, listen,
  openCompose, openMenu, pushCtx, refreshThreads, reload, scheduleReload, selectBlock, sendMessage, setBlock,
  showComposer, startEdit, toast, update, useStore,
} from './state';
import { Doc, Outline } from './Doc';
import { Comments } from './Comments';
import { Chat, Tabs } from './Chat';

const MENU = 'menu absolute z-[31] min-w-[220px] border border-faint bg-white py-1 shadow-[0_4px_16px_rgba(0,0,0,0.1)]';
const MENU_ITEM = 'flex cursor-pointer justify-between px-3.5 py-1.5 hover:bg-soft aria-disabled:cursor-default aria-disabled:text-[#aaa] aria-disabled:hover:bg-transparent';
const MENU_HEAD = 'border-b border-[#eee] px-3.5 pt-1 pb-1.5 text-xs text-muted';

interface FloatingProps {
  rect: Anchor;
  above?: boolean;
  beside?: boolean;
  className: string;
  id: string;
  label: string;
  role: string;
  children: ReactNode;
  onMouseDown?: (e: React.MouseEvent) => void;
}

/** Positions `children` at a viewport rect: above it (selection bar), below it, or beside it (submenu). */
function Floating({ rect, above, beside, className, id, label, role, children, onMouseDown }: FloatingProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const anchor: Anchor = beside ? { left: rect.right ?? rect.left, top: rect.top, bottom: rect.top } : rect;
    const top = above ? anchor.top + window.scrollY - el.offsetHeight - 6 : (anchor.bottom ?? anchor.top) + window.scrollY + 4;
    el.style.top = Math.max(window.scrollY + 60, top) + 'px';
    el.style.left = Math.min(window.innerWidth - el.offsetWidth - 10, Math.max(10, anchor.left + window.scrollX)) + 'px';
  });
  return <div ref={ref} className={className} id={id} role={role} aria-label={label} onMouseDown={onMouseDown}>{children}</div>;
}

function Item({ label, right, disabled, onSelect }: { label: string; right?: string; disabled?: boolean; onSelect: () => void }) {
  return (
    <div role="menuitem" className={MENU_ITEM} aria-disabled={disabled ? 'true' : undefined}
      onClick={(e) => { e.stopPropagation(); if (!disabled) { closeMenus(); onSelect(); } }}>
      {label}{right ? <span>{right}</span> : null}
    </div>
  );
}

function BlockMenu({ id, rect }: { id: string; rect: Anchor }) {
  const b = block(id);
  const ref = useRef<HTMLDivElement>(null);
  if (!b) return null;
  const replace = async (cmd: string, args: Record<string, unknown>) => { setBlock(await call<Block>(cmd, args)); update(); };
  return (
    <Floating className={MENU} id="blockmenu" role="menu" label="Block actions" rect={rect}>
      <div ref={ref}>
        <div className={MENU_HEAD}>Block · {id} · {b.render_as}</div>
        <Item label="Ask agent" onSelect={() => { S.ctx.blocks = [id]; pushCtx(); openCompose(); }} />
        <Item label="Insert block below" onSelect={async () => { const nid = await call<string>('insert_block', { after: id, render_as: 'prose' }); await reload(); startEdit(nid); }} />
        <Item label="Comment" onSelect={() => showComposer(id, null)} />
        <Item label="Highlight" disabled={!TEXT_TYPES.includes(b.render_as) || RICH_TYPES.includes(b.render_as) || !b.content}
          onSelect={() => replace('highlight_range', { id, rev: b.rev, start: 0, end: b.content.length })} />
        <div role="menuitem" className={MENU_ITEM}
          onClick={(e) => { e.stopPropagation(); openMenu({ kind: 'turn', id, rect: ref.current!.parentElement!.getBoundingClientRect(), beside: true }); }}>
          Turn into<span>›</span>
        </div>
        <Item label="Regenerate from graph" disabled={!b.generator} onSelect={() => replace('regenerate', { id })} />
        <hr className="my-1 border-0 border-t border-[#eee]" />
        <Item label="Copy block link" onSelect={() => navigator.clipboard.writeText(`archeture://${S.D!.project}#${id}`).then(() => toast('Copied the block link.'))} />
        <Item label="Duplicate" onSelect={async () => { await call('duplicate_block', { id }); reload(); }} />
        <Item label="Delete" onSelect={async () => {
          if (!confirm(`Delete block ${id}? You cannot undo this.`)) return;
          await call('delete_block', { id });
          S.ctx.blocks = S.ctx.blocks.filter((x) => x !== id);
          pushCtx();
          reload();
        }} />
      </div>
    </Floating>
  );
}

function TurnMenu({ id, rect, beside }: { id: string; rect: Anchor; beside?: boolean }) {
  const b = block(id);
  if (!b) return null;
  return (
    <Floating className={MENU} id="turnmenu" role="menu" label="Turn into" rect={rect} beside={beside}>
      <div className={MENU_HEAD}>Turn into · keeps content</div>
      {S.D!.render_types.map((t) => (
        <Item key={t} label={LABEL[t] || t} right={t === b.render_as ? '✓' : ''}
          onSelect={async () => { setBlock(await call<Block>('turn_into', { id, rev: block(id)!.rev, render_as: t })); update(); }} />
      ))}
    </Floating>
  );
}

const SELBAR_ACTIONS = [['ask', 'Ask agent'], ['comment', 'Comment'], ['highlight', 'Highlight'], ['rewrite', 'Rewrite'], ['turn', 'Turn into']] as const;

function SelBar({ rect }: { rect: Anchor }) {
  const act = async (a: (typeof SELBAR_ACTIONS)[number][0]) => {
    const t = S.ctx.text[0];
    if (!t) return;
    S.selbar = null;
    update();
    if (a === 'ask') openCompose();
    if (a === 'comment') showComposer(t.block, t);
    if (a === 'rewrite') sendMessage(`Rewrite the selected text in block ${t.block}. Keep the meaning.`);
    if (a === 'turn') openMenu({ kind: 'turn', id: t.block, rect });
    if (a === 'highlight') {
      if (t.start === null) { toast('This text spans formatting. Click the block and select it in the editor to highlight it.'); return; }
      if (S.editing === t.block) await finishEdit(t.block);
      const b = block(t.block)!;
      setBlock(await call<Block>('highlight_range', { id: t.block, rev: b.rev, start: t.start, end: t.end }));
      update();
    }
  };
  return (
    <Floating className="selbar absolute z-30 flex border border-ink bg-white" id="selbar" role="toolbar" label="Selection actions"
      rect={rect} above onMouseDown={(e) => e.preventDefault()}>
      {SELBAR_ACTIONS.map(([a, l], i) => (
        <button key={a} data-act={a} onClick={() => act(a)} className={'border-0 border-r border-[#ddd]' + (i === 0 ? ' font-semibold' : '')}>{l}</button>
      ))}
    </Floating>
  );
}

function Header() {
  const none = S.D?.no_project;
  const running = [...S.chats.values()].filter((c) => c.running).length;
  const exportAs = async (kind: string) => {
    closeMenus();
    toast('Exporting…', 60000);
    const path = await call<string>('export', { kind });
    toast(`Wrote ${path}`, 8000);
  };
  return (
    <header className="top sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white px-6 py-3">
      <b>archeture</b>
      <span id="docname" className="text-muted">/ {none ? '' : `${S.D?.project ?? ''} · `}Software Architecture Document</span>
      <div className="flex-1" />
      {!none && S.D && (
        <>
          <span className="pill flex items-center gap-1.5 border border-line px-2.5 py-1 text-[13px]">
            <span className="text-muted">Agent</span> <b id="agent">{S.D.agent_name}</b>
            <span id="running" className="text-muted">{running ? `· ${running} running` : ''}</span>
          </span>
          <button id="validate" onClick={async () => {
            const issues = await call<string[]>('validate');
            S.panel = { title: issues.length ? `${issues.length} issues` : 'No issues', issues };
            update();
          }}>Validate</button>
          <div className="relative">
            <button id="export" onClick={(e) => { e.stopPropagation(); openMenu(S.menu?.kind === 'export' ? null : { kind: 'export' }); }}>Export</button>
            {S.menu?.kind === 'export' && (
              <div id="export-menu" role="menu" className={MENU + ' top-[34px] right-0 min-w-[140px]'}>
                <div role="menuitem" className={MENU_ITEM} onClick={() => exportAs('pdf')}>PDF</div>
                <div role="menuitem" className={MENU_ITEM} onClick={() => exportAs('md')}>Markdown</div>
                <div role="menuitem" className={MENU_ITEM} onClick={() => exportAs('html')}>HTML</div>
              </div>
            )}
          </div>
        </>
      )}
    </header>
  );
}

const FOLDER_ROW = 'flex h-auto w-full items-center gap-2 border-0 border-b border-[#f0f0f0] bg-transparent px-3 py-1.5 text-left';

/** Choose folder… opens the desktop's folder dialog through the server. The folder list below is the
    fallback for when no dialog can open, for example when archeture runs over SSH. */
function Start() {
  const [list, setList] = useState<DirList | null>(null);
  const [busy, setBusy] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const go = async (path: string) => {
    const l = await call<DirList>('list_dirs', { path }).catch(() => null);
    if (!l) return;
    setList(l);
    input.current!.value = l.path;
  };
  useEffect(() => { go(''); }, []);
  const open = async (path: string) => {
    setBusy(`Opening ${path}. Indexing a new project can take a minute.`);
    try {
      await call('open_project', { path });
      await reload();
    } finally {
      setBusy('');
    }
  };
  // The desktop's folder dialog, shown by the server. Cancel returns null.
  const choose = async () => {
    setBusy('Choose a folder in the dialog.');
    const path = await call<string | null>('pick_folder').catch(() => null);
    setBusy('');
    if (path) open(path);
  };
  const name = list ? list.path.split(/[\\/]/).filter(Boolean).pop() || list.path : '';
  return (
    <section id="start" className="mx-auto my-[80px] max-w-[640px]">
      <h1 className="mb-2 text-[30px] font-bold">archeture</h1>
      <p>Choose the project folder that you want to document. If the folder has no document yet, archeture indexes the code and creates <code className="bg-soft px-1 font-mono text-[13px]">.archeture/</code> in it.</p>
      <div className="mt-4 mb-6 flex items-center gap-3">
        <button id="choose-folder" disabled={!!busy} onClick={choose} className="flex h-9 items-center gap-2 border-ink px-4 font-semibold">
          <FolderOpen size={16} className="icon" /> Choose folder…
        </button>
        <span id="start-status" className="text-muted">{busy}</span>
      </div>
      <p className="mb-2 text-[13px] text-muted">Or find it here:</p>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); go(input.current!.value); }}>
        <input ref={input} id="folder-path" aria-label="Folder path" disabled={!!busy} spellCheck={false}
          className="h-[30px] min-w-0 flex-1 border border-faint px-2 font-mono text-[13px]" />
        <button type="submit" disabled={!!busy}>Go</button>
      </form>
      <div id="folders" role="list" aria-label="Folders" className="mt-2 h-[280px] overflow-auto border border-line">
        <div className="sticky top-0 flex gap-1 border-b border-line bg-panel px-1.5 py-1">
          <button type="button" className="flex h-[26px] items-center gap-1 border-0 bg-transparent px-2" disabled={!list?.parent || !!busy} onClick={() => go(list!.parent!)}>
            <ArrowUp size={14} className="icon" /> Up
          </button>
          <button type="button" className="flex h-[26px] items-center gap-1 border-0 bg-transparent px-2" disabled={!list || !!busy} onClick={() => go(list!.home)}>
            <House size={14} className="icon" /> Home
          </button>
        </div>
        {list?.dirs.map((d) => (
          <button key={d.path} type="button" role="listitem" className={FOLDER_ROW + ' folder'} disabled={!!busy} onClick={() => go(d.path)}>
            {d.has_doc ? <FolderCheck size={16} className="icon shrink-0" /> : <Folder size={16} className="icon shrink-0 text-faint" />}
            <span className="truncate">{d.name}</span>
            {d.has_doc && <span className="ml-auto shrink-0 text-xs text-muted">has a document</span>}
          </button>
        ))}
        {list && !list.dirs.length && <p className="px-3 text-muted">This folder has no folders in it.</p>}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button id="open-folder" disabled={!list || !!busy} onClick={() => list && open(list.path)} className="max-w-[60%] truncate">
          {list?.has_doc ? `Open ${name}` : `Document ${name}`}
        </button>
        <span className="text-muted">{list && !list.has_doc ? 'archeture will index this folder first.' : ''}</span>
      </div>
    </section>
  );
}

function Panel({ title, issues }: { title: string; issues: string[] }) {
  const go = (i: string) => {
    const blk = i.match(/blk_[0-9a-z]+/);
    const sec = i.match(/§([0-9A-Z.]+)/);
    const s = sec && S.D!.sections.find((x) => x.num === sec[1]);
    (blk ? document.getElementById(blk[0]) : s && document.getElementById('sec-' + s.id))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  return (
    <div id="panel" className="panel fixed top-[70px] right-6 z-45 max-h-[60vh] w-160 overflow-auto border border-ink bg-white shadow-[0_8px_30px_rgba(0,0,0,0.12)]">
      <div className="sticky top-0 flex border-b border-[#ddd] bg-white px-3 py-2">
        <b id="panel-title">{title}</b><div className="flex-1" />
        <button id="panel-close" aria-label="Close" className="flex h-6 items-center border-0" onClick={() => { S.panel = null; update(); }}><X size={16} className="icon" /></button>
      </div>
      <div id="panel-body" className="px-3 py-2">
        {issues.map((i, n) => <div key={n} className="cursor-pointer border-b border-[#f0f0f0] py-1" onClick={() => go(i)}>{i}</div>)}
      </div>
    </div>
  );
}

/** Global listeners: Tauri events from Rust, outside clicks, Escape. */
function useListeners() {
  useEffect(() => {
    reload();
    const unlisten = [
      listen<{ chat: string; ev: ChatEvent }>('chat', ({ payload }) => {
        const { chat, ev } = payload;
        let c = S.chats.get(chat);
        if (!c) { c = { title: 'Chat', running: true, events: [] }; S.chats.set(chat, c); }
        c.events?.push(ev);
        if (ev.kind === 'done') { c.running = false; c.ok = ev.ok; }
        update();
      }),
      listen<string>('block', async ({ payload: id }) => {
        if (!block(id)) { scheduleReload(); return; }
        const nb = await invoke<Block>('get_block', { id }).catch(() => null);
        const old = block(id);
        if (!nb || (old && nb.rev === old.rev)) return;
        if (S.editing === id) {
          S.editNote = `Changed by ${nb.origin} (rev ${nb.rev}) while you edit. Your save will ask before it replaces that change.`;
          update();
          return;
        }
        setBlock(nb); // rich blocks apply it in place, or raise a conflict while typing
        update();
      }),
      listen('outline', scheduleReload),
      listen('comments', () => refreshThreads()),
    ];
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('.menu') && !t.closest('#export')) closeMenus();
    };
    // A click outside the blocks clears the selection. Places that act on the selection keep it.
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.block, .menu, .selbar, .chat, .thread, .composer, .tabs, .panel, .top, .bn-container, [class*="mantine-"]')) return;
      if (S.ctx.blocks.length || S.ctx.text.length) clearSelection();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || S.editing) return;
      closeMenus();
      if (S.selbar || S.ctx.blocks.length) {
        S.selbar = null;
        if (S.ctx.blocks.length) selectBlock(S.ctx.blocks[0], false);
        else update();
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      unlisten.forEach((f) => f());
      document.removeEventListener('click', onClick);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
}

/** Errors and notices. Rendered on every screen, the start screen included. */
function Toast() {
  if (!S.toast) return null;
  return (
    <div id="toast" role="status" className="fixed bottom-11 left-1/2 z-50 max-w-[70vw] -translate-x-1/2 bg-[#222] px-3.5 py-2 whitespace-pre-wrap text-white">
      {S.toast}
    </div>
  );
}

export function App() {
  useStore();
  useListeners();
  useEffect(() => { document.title = S.D?.project ? `${S.D.project} · archeture` : 'archeture'; });
  if (!S.D) return <><Header /><Toast /></>;
  if (S.D.no_project) return <><Header /><Start /><Toast /></>;
  return (
    <>
      <Header />
      <div id="layout" className="grid grid-cols-[240px_minmax(0,1fr)] pb-[60px]">
        <Outline />
        {/* The document and its comments, as one group centered in the space right of the outline. */}
        <div className="flex min-w-0 justify-center">
          <Doc />
          <Comments />
        </div>
      </div>
      {S.selbar && <SelBar rect={S.selbar.rect} />}
      {S.menu?.kind === 'block' && <BlockMenu id={S.menu.id} rect={S.menu.rect} />}
      {S.menu?.kind === 'turn' && <TurnMenu id={S.menu.id} rect={S.menu.rect} beside={S.menu.beside} />}
      <Chat />
      <Tabs />
      {S.panel && <Panel {...S.panel} />}
      <Toast />
    </>
  );
}
