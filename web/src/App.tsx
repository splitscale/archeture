// The archeture window.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { FolderOpen, Settings, Sparkles } from 'lucide-react';
import type { Anchor, Block, ChatEvent } from './types';
import {
  S, LABEL, RICH_TYPES, TEXT_TYPES, block, call, clearSelection, closeMenus, finishEdit, invoke, listen,
  openCompose, openMenu, pushCtx, refreshThreads, reload, scheduleReload, selectBlock, sendMessage, setBlock,
  openProject, setTheme, showComposer, startEdit, themeSetting, toast, update, useStore,
} from './state';
import { Doc, Outline } from './Doc';
import { Comments } from './Comments';
import { Chat, Tabs } from './Chat';

const MENU = 'menu absolute z-[31] min-w-[220px] origin-top rounded-xl border border-line bg-page p-1.5 shadow-float animate-pop';
const MENU_ITEM = 'flex cursor-pointer justify-between rounded-lg px-2.5 py-1.5 hover:bg-soft aria-disabled:cursor-default aria-disabled:text-faint aria-disabled:hover:bg-transparent';
const MENU_HEAD = 'px-2.5 pt-1.5 pb-1 text-xs text-muted';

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
        <hr className="mx-1 my-1.5 border-0 border-t border-divider" />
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
    <Floating className="selbar absolute z-30 flex gap-0.5 rounded-xl border border-line bg-page p-1 shadow-float animate-pop" id="selbar" role="toolbar" label="Selection actions"
      rect={rect} above onMouseDown={(e) => e.preventDefault()}>
      {SELBAR_ACTIONS.map(([a, l], i) => (
        <button key={a} data-act={a} onClick={() => act(a)} className={'h-7 rounded-lg border-0 px-2.5 text-[13px]' + (i === 0 ? ' font-semibold' : '')}>{l}</button>
      ))}
    </Floating>
  );
}

function Header() {
  const none = !S.D || S.D.no_project;
  const running = [...S.chats.values()].filter((c) => c.running).length;
  const theme = themeSetting();
  const exportAs = async (kind: string) => {
    toast('Exporting…', 60000);
    const path = await call<string>('export', { kind });
    toast(`Wrote ${path}`, 8000);
  };
  const openFolder = async () => {
    const path = await call<string | null>('pick_folder');
    if (!path) return;
    toast(`Opening ${path}. Indexing a new project can take a minute.`, 60000);
    await openProject(path);
    toast(`Opened ${path}`);
  };
  const writeWithAgent = () => openCompose('Write the empty and stale sections of the document from the code.');
  return (
    <header className="top sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-page px-6 py-3">
      <b>archeture</b>
      <span id="docname" className="min-w-0 truncate text-muted">
        / {none ? '' : `${S.D!.project} · `}Software Architecture Document
        {!none && <span id="path" title={S.D!.path} className="ml-3 font-mono text-xs text-faint">{S.D!.path_display}</span>}
      </span>
      <div className="flex-1" />
      {!none && (
        <>
          <span className="pill flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[13px]">
            <span className="text-muted">Agent</span> <b id="agent">{S.D!.agent_name}</b>
            <span id="running" className="text-muted">{running ? `· ${running} running` : ''}</span>
          </span>
          <button id="write-with-agent" onClick={writeWithAgent} className="flex shrink-0 items-center gap-1.5 rounded-full border-ink px-3.5 font-semibold">
            <Sparkles size={15} className="icon" /> Write with agent
          </button>
        </>
      )}
      <div className="relative">
        <button id="settings" aria-label="Settings" title="Settings" className="flex w-[30px] items-center justify-center rounded-full px-0"
          onClick={(e) => { e.stopPropagation(); openMenu(S.menu?.kind === 'settings' ? null : { kind: 'settings' }); }}>
          <Settings size={16} className="icon" />
        </button>
        {S.menu?.kind === 'settings' && (
          <div id="settings-menu" role="menu" className={MENU + ' top-[34px] right-0 min-w-[200px]'}>
            <div className={MENU_HEAD}>Theme</div>
            {(['light', 'dark', 'system'] as const).map((t) => (
              <Item key={t} label={t === 'system' ? 'Same as system' : t[0].toUpperCase() + t.slice(1)} right={theme === t ? '✓' : ''} onSelect={() => setTheme(t)} />
            ))}
            <hr className="mx-1 my-1.5 border-0 border-t border-divider" />
            <Item label="Open folder…" onSelect={openFolder} />
            {!none && (
              <>
                <hr className="mx-1 my-1.5 border-0 border-t border-divider" />
                <div className={MENU_HEAD}>Export</div>
                <Item label="PDF" onSelect={() => exportAs('pdf')} />
                <Item label="Markdown" onSelect={() => exportAs('md')} />
                <Item label="HTML" onSelect={() => exportAs('html')} />
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

/** Choose folder… shows the desktop's folder dialog: the same dialog a page gets for a file upload.
    The server opens it, because a dialog opened by the page never tells the page the folder's path. */
function Start() {
  const [busy, setBusy] = useState('');
  const [recent, setRecent] = useState<{ path: string; name: string }[]>([]);
  useEffect(() => { call<{ path: string; name: string }[]>('recent_projects').then(setRecent).catch(() => {}); }, []);
  const open = async (path: string) => {
    setBusy(`Opening ${path}. Indexing a new project can take a minute.`);
    await openProject(path);
  };
  const choose = async () => {
    setBusy('Choose a folder in the dialog.');
    try {
      const path = await call<string | null>('pick_folder');
      if (path) await open(path); // null: Cancel
    } finally {
      setBusy('');
    }
  };
  return (
    <section id="start" className="mx-auto my-[120px] max-w-[560px]">
      <h1 className="mb-2 text-[30px] font-bold">archeture</h1>
      <p>Choose the project folder that you want to document. If the folder has no document yet, archeture indexes the code and creates <code className="bg-soft px-1 font-mono text-[13px]">.archeture/</code> in it.</p>
      <div className="mt-4 flex items-center gap-3">
        <button id="choose-folder" disabled={!!busy} onClick={choose} className="flex h-10 items-center gap-2 rounded-xl border-ink px-4 font-semibold">
          <FolderOpen size={16} className="icon" /> Choose folder…
        </button>
        <span id="start-status" className="text-muted">{busy}</span>
      </div>
      <nav id="recent" aria-label="Open recent project" className="mt-10">
        <h2 className="mb-2 text-[13px] font-semibold text-muted">Open recent project</h2>
        {recent.length === 0 && <p className="m-0 rounded-xl border border-dashed border-line px-3 py-3 text-[13px] text-muted">No recent projects yet. Projects that you open show here.</p>}
        {recent.length > 0 && (
          <ul className="m-0 list-none overflow-hidden rounded-xl border border-line p-1 shadow-soft">
            {recent.map((r) => (
              <li key={r.path}>
                <button disabled={!!busy} title={r.path}
                  className="recent flex h-auto w-full flex-col items-start rounded-lg border-0 bg-transparent px-3 py-2 text-left"
                  onClick={() => open(r.path).catch(() => {}).finally(() => setBusy(''))}>
                  <span className="font-medium">{r.name}</span>
                  <span className="w-full truncate font-mono text-xs text-muted">{r.path}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </section>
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
      if (!t.closest('.menu') && !t.closest('#settings')) closeMenus();
    };
    // A click outside the blocks clears the selection. Places that act on the selection keep it.
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.block, .menu, .selbar, .chat, .thread, .composer, .tabs, .top, .bn-container, [class*="mantine-"]')) return;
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
    <div id="toast" role="status" className="fixed bottom-11 left-1/2 z-50 max-w-[70vw] -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 whitespace-pre-wrap text-page shadow-float animate-rise">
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
      <Toast />
    </>
  );
}
