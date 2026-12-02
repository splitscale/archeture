// The archeture window.
import { AgentMenu, noteModel } from './Agent';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, FolderOpen, Settings, Sparkles } from 'lucide-react';
import type { Anchor, Block, ChatEvent } from './types';
import {
  S, LABEL, RICH_TYPES, TEXT_TYPES, block, call, clearSelection, closeMenus, finishEdit, invoke, listen,
  nextInQueue, setLive,
  openCompose, openMenu, openProject, pushCtx, refreshThreads, reload, saveNow, scheduleReload, sendMessage, setBlock,
  docTablesFit, setDocTablesFit, setTableFit, setTheme, showComposer, tableFits, startEdit, themeSetting, toast, update, useStore, type Theme,
} from './state';
import { clearHistory, deleteBlocks, duplicateBlock, highlight, insertBelow, nudgeBlock, redo, regenerate, turnInto, undo } from './actions';
import { mod, type Shortcut } from './shortcuts';
import { Keys, ShortcutsDialog } from './Keys';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Doc, Outline } from './Doc';
import { Comments } from './Comments';
import { Chat, Tabs } from './Chat';

interface FloatingProps {
  rect: Anchor;
  above?: boolean;
  className: string;
  id: string;
  label: string;
  role: string;
  children: ReactNode;
  onMouseDown?: (e: React.MouseEvent) => void;
}

/** Positions `children` at a viewport rect: above it (selection bar) or below it. */
function Floating({ rect, above, className, id, label, role, children, onMouseDown }: FloatingProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const top = above ? rect.top + window.scrollY - el.offsetHeight - 6 : (rect.bottom ?? rect.top) + window.scrollY + 4;
    el.style.top = Math.max(window.scrollY + 60, top) + 'px';
    el.style.left = Math.min(window.innerWidth - el.offsetWidth - 10, Math.max(10, rect.left + window.scrollX)) + 'px';
  });
  return <div ref={ref} className={className} id={id} role={role} aria-label={label} onMouseDown={onMouseDown}>{children}</div>;
}

const Shortcuts = ({ id }: { id: Shortcut }) => <DropdownMenuShortcut className="pl-4"><Keys id={id} /></DropdownMenuShortcut>;
/** A menu at a point or a rectangle of the page, with no trigger of its own. */
const at = (r: Anchor) => ({ getBoundingClientRect: () => new DOMRect(r.left, r.top, (r.right ?? r.left) - r.left, (r.bottom ?? r.top) - r.top) });

function TurnItems({ id }: { id: string }) {
  const b = block(id)!;
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Turn into · keeps content</DropdownMenuLabel>
      {S.D!.render_types.map((t) => (
        <DropdownMenuItem key={t} onClick={() => { if (t !== b.render_as) turnInto(id, t); }}>
          {LABEL[t] || t}{t === b.render_as && <Check className="ml-auto" />}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

function BlockMenu({ id, rect }: { id: string; rect: Anchor }) {
  const b = block(id);
  if (!b) return null;
  return (
    <DropdownMenu open modal={false} onOpenChange={(open) => { if (!open) closeMenus(); }}>
      <DropdownMenuContent id="blockmenu" className="menu min-w-56" finalFocus={false} anchor={at(rect)} aria-label="Block actions">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Block · {id} · {b.render_as}</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => { S.ctx.blocks = [id]; S.ctx.text = []; pushCtx(); openCompose(); }}>Ask agent<Shortcuts id="chat" /></DropdownMenuItem>
          <DropdownMenuItem onClick={() => insertBelow(id)}>Insert block below</DropdownMenuItem>
          <DropdownMenuItem onClick={() => showComposer(id, null)}>Comment<Shortcuts id="comment" /></DropdownMenuItem>
          <DropdownMenuItem disabled={!TEXT_TYPES.includes(b.render_as) || RICH_TYPES.includes(b.render_as) || !b.content}
            onClick={() => highlight(id, 0, b.content.length)}>Highlight</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Turn into</DropdownMenuSubTrigger>
            <DropdownMenuSubContent id="turnmenu" className="menu min-w-48"><TurnItems id={id} /></DropdownMenuSubContent>
          </DropdownMenuSub>
          {['table', 'matrix', 'keyvalue'].includes(b.render_as) && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Table width</DropdownMenuSubTrigger>
              <DropdownMenuSubContent id="widthmenu" className="menu min-w-52">
                <DropdownMenuRadioGroup value={tableFits(id) ? 'fit' : 'overflow'} onValueChange={(v) => setTableFit(id, v === 'fit')}>
                  <DropdownMenuRadioItem value="overflow" closeOnClick>Overflow the document</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="fit" closeOnClick>Wrap to fit the document</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuItem disabled={!b.generator} onClick={() => regenerate(id)}>Regenerate from graph</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => navigator.clipboard.writeText(`archeture://${S.D!.project}#${id}`).then(() => toast('Copied the block link.'))}>Copy block link</DropdownMenuItem>
          <DropdownMenuItem onClick={() => duplicateBlock(id)}>Duplicate<Shortcuts id="duplicate" /></DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => deleteBlocks([id])}>Delete<Shortcuts id="delete" /></DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Turn into, from the selection bar. */
function TurnMenu({ id, rect }: { id: string; rect: Anchor }) {
  if (!block(id)) return null;
  return (
    <DropdownMenu open modal={false} onOpenChange={(open) => { if (!open) closeMenus(); }}>
      <DropdownMenuContent id="turnmenu" className="menu min-w-48" anchor={at(rect)} aria-label="Turn into"><TurnItems id={id} /></DropdownMenuContent>
    </DropdownMenu>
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
      if (t.end !== null) await highlight(t.block, t.start, t.end);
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

async function openFolder() {
  const path = await call<string | null>('pick_folder');
  if (!path) return;
  toast(`Opening ${path}. Indexing a new project can take a minute.`, 60000);
  await openProject(path);
  toast(`Opened ${path}`);
}

function Header() {
  const none = !S.D || S.D.no_project;
  const running = [...S.chats.values()].filter((c) => c.running).length;
  const theme = themeSetting();
  // Prints the HTML export from a hidden frame, so the page shows the document only.
  const printDoc = async () => {
    const html = await call<string>('print_html').catch((err) => { toast(String(err)); return null; });
    if (html == null) return;
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
    f.onload = () => {
      const w = f.contentWindow!;
      w.addEventListener('afterprint', () => f.remove());
      setTimeout(() => w.print(), 50);
    };
    f.srcdoc = html;
    document.body.appendChild(f);
  };
  const exportAs = async (kind: string) => {
    toast('Exporting…', 60000);
    const path = await call<string>('export', { kind });
    toast(`Wrote ${path}`, 8000);
  };
  const writeWithAgent = () => openCompose('Write the empty and stale sections of the document from the code.');
  return (
    <header className="top sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-page px-6 py-3">
      <b>archeture</b>
      <span id="docname" className="min-w-0 truncate text-muted-foreground">
        {!none && <span id="path" title={S.D!.path} className="font-mono text-xs">{S.D!.path_display}</span>}
      </span>
      <div className="flex-1" />
      {!none && (
        <>
          <AgentMenu running={running} />
          <Button id="write-with-agent" variant="outline" size="lg" className="rounded-full px-3.5" onClick={writeWithAgent}>
            <Sparkles data-icon="inline-start" /> Write with agent
          </Button>
        </>
      )}
      <DropdownMenu modal={false} open={S.menu?.kind === 'settings'} onOpenChange={(open) => openMenu(open ? { kind: 'settings' } : null)}>
        <DropdownMenuTrigger render={<Button id="settings" variant="outline" size="icon-lg" className="rounded-full" aria-label="Settings" />}>
          <Settings aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent id="settings-menu" className="menu min-w-56" align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Theme</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme} onValueChange={(t) => setTheme(t as Theme)}>
              <DropdownMenuRadioItem value="light" closeOnClick>Light</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark" closeOnClick>Dark</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system" closeOnClick>Same as system</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          {!none && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Document</DropdownMenuLabel>
                <DropdownMenuCheckboxItem checked={docTablesFit()} onCheckedChange={setDocTablesFit}>Wrap all tables to fit</DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem checked={S.D!.watch_code} onCheckedChange={setWatchCode}>Rebuild the graph when code changes</DropdownMenuCheckboxItem>
              </DropdownMenuGroup>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={openFolder}>Open folder…<Shortcuts id="open" /></DropdownMenuItem>
            <DropdownMenuItem onClick={() => { S.help = true; update(); }}>Keyboard shortcuts<Shortcuts id="help" /></DropdownMenuItem>
          </DropdownMenuGroup>
          {!none && <DropdownMenuSeparator />}
          {!none && (
            <DropdownMenuGroup>
              <DropdownMenuLabel>Export</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => exportAs('pdf')}>PDF</DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportAs('md')}>Markdown</DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportAs('html')}>HTML</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem id="print" onClick={printDoc}>Print…</DropdownMenuItem>
            </DropdownMenuGroup>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

async function setWatchCode(on: boolean) {
  if (!(await call('set_watch_code', { on }).then(() => true, () => false))) return;
  S.D!.watch_code = on;
  update();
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
    <section id="start" className="mx-auto my-40 max-w-[560px]">
      <h1 className="mb-2 text-[30px] font-bold">archeture</h1>
      <p>Choose the project folder that you want to document. If the folder has no document yet, archeture indexes the code and creates <code className="bg-soft px-1 font-mono text-[13px]">.archeture/</code> in it.</p>
      <div className="mt-4 flex items-center gap-3">
        <button id="choose-folder" disabled={!!busy} onClick={choose} className="flex h-10 items-center gap-2 rounded-xl border-ink px-4 font-semibold">
          <FolderOpen size={16} className="icon" /> Choose folder…
        </button>
        <span id="start-status" className="text-muted-foreground">{busy}</span>
      </div>
      <nav id="recent" aria-label="Open recent project" className="mt-10">
        <h2 className="mb-2 text-[13px] font-semibold text-muted-foreground">Open recent project</h2>
        {recent.length === 0 && <p className="m-0 rounded-xl border border-dashed border-line px-3 py-3 text-[13px] text-muted-foreground">No recent projects yet. Projects that you open show here.</p>}
        {recent.length > 0 && (
          <ul className="m-0 list-none overflow-hidden rounded-xl border border-line p-1 shadow-soft">
            {recent.map((r) => (
              <li key={r.path}>
                <button disabled={!!busy} title={r.path}
                  className="recent flex h-auto w-full flex-col items-start rounded-lg border-0 bg-transparent px-3 py-2 text-left"
                  onClick={() => open(r.path).catch(() => {}).finally(() => setBusy(''))}>
                  <span className="font-medium">{r.name}</span>
                  <span className="w-full truncate font-mono text-xs text-muted-foreground">{r.path}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </section>
  );
}


/** Selects one block as an object. */
function pick(id: string) {
  S.ctx.blocks = [id];
  S.ctx.text = [];
  pushCtx();
  document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
}

/** Keyboard shortcuts (shortcuts.ts lists them). Inside an editor or a field only the ones that cannot
    clash with typing work: its own undo, selection and deletion stay its own. */
function onShortcut(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  // BlockNote marks every Esc in its editor as handled, also when it had nothing to close.
  const richEsc = e.key === 'Escape' && !!t.closest('.bn-editor') && window.getSelection()?.isCollapsed;
  if ((e.defaultPrevented && !richEsc) || e.isComposing) return;
  const m = mod(e), key = e.key.toLowerCase();
  const take = (f: () => unknown) => { e.preventDefault(); f(); };
  if (m && !e.altKey && key === '/') return take(() => { S.help = !S.help; update(); });
  if (S.help || S.menu || t.closest('[role="menu"], [role="dialog"]')) return;
  if (m && !e.altKey && !e.shiftKey && key === 'o') return take(openFolder);
  if (!S.D || S.D.no_project) return;
  if (m && !e.altKey && !e.shiftKey && key === 's') return take(saveNow);
  if (m && !e.altKey && !e.shiftKey && key === 'j') return take(() => openCompose());
  if (m && e.altKey && key === 'm') {
    const text = S.ctx.text[0], id = text?.block ?? S.ctx.blocks[0] ?? S.ctx.caret?.block;
    if (id && block(id)) take(() => { S.selbar = null; showComposer(id, text ?? null); });
    return;
  }
  const field = t.closest('input, textarea, [contenteditable="true"]');
  if (field) {
    // Esc in a block's editor selects the block. The source editor's Esc cancels, and popups close first.
    const own = t.closest('.block');
    if (e.key === 'Escape' && own && !S.editing && !document.querySelector('.bn-suggestion-menu, .bn-menu-dropdown')) take(() => { (t as HTMLElement).blur(); S.selbar = null; pick(own.id); });
    return;
  }
  if (m && !e.altKey && key === 'z') return take(e.shiftKey ? redo : undo);
  if (m && !e.altKey && key === 'y') return take(redo);
  if (e.key === 'Escape') {
    if (S.selbar || S.ctx.blocks.length || S.ctx.text.length) clearSelection();
    return;
  }
  const ids = S.ctx.blocks;
  if (!ids.length || t.closest('.diagram, button, a')) return;
  const all = S.D.sections.flatMap((s) => s.blocks.map((b) => b.id));
  if (m && !e.altKey && !e.shiftKey && key === 'd') return take(() => duplicateBlock(ids[0]));
  if (m) return;
  if (e.key === 'Delete' || e.key === 'Backspace') return take(() => deleteBlocks([...ids].sort((a, b) => all.indexOf(a) - all.indexOf(b))));
  if (e.key === 'Enter') return take(() => { const id = ids[0]; clearSelection(); startEdit(id); });
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const dir = e.key === 'ArrowUp' ? -1 : 1;
    if (e.altKey) return take(() => nudgeBlock(ids[0], dir));
    const next = all[all.indexOf(dir < 0 ? ids[0] : ids[ids.length - 1]) + dir];
    return take(() => { if (next) pick(next); });
  }
  if (key === 'f') document.querySelector<HTMLElement>(`#${ids[0]} [data-full]`)?.click();
}

/** Global listeners: events from the server, outside clicks, keys. */
function useListeners() {
  useEffect(() => {
    reload();
    const unlisten = [
      listen<{ chat: string; ev: ChatEvent }>('chat', ({ payload }) => {
        noteModel(payload.ev);
        const { chat, ev } = payload;
        let c = S.chats.get(chat);
        if (ev.kind === 'delta') { setLive(chat, ev.html ?? ''); return; }
        if (!c) { c = { title: 'Chat', running: true, events: [] }; S.chats.set(chat, c); }
        c.events?.push(ev);
        if (ev.kind === 'text' || ev.kind === 'done') setLive(chat, null);
        if (ev.kind === 'done') {
          c.running = false;
          c.ok = ev.ok;
          c.unread = S.active !== chat || S.minimized || document.hidden;
          nextInQueue(chat);
        }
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
      // A new code graph changes which cites are stale.
      listen('graph', scheduleReload),
      listen('comments', () => refreshThreads()),
    ];
    // A click outside the blocks clears the selection. Places that act on the selection keep it.
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.block, .menu, [data-slot], .selbar, .chat, .thread, .composer, .tabs, .top, .bn-container, [class*="mantine-"]')) return;
      if (S.ctx.blocks.length || S.ctx.text.length) clearSelection();
    };
    const onKey = (e: KeyboardEvent) => onShortcut(e);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      unlisten.forEach((f) => f());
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
  useEffect(clearHistory, [S.D?.path]); // another project: its undo steps do not apply
  if (!S.D) return <><Header /><ShortcutsDialog /><Toast /></>;
  if (S.D.no_project) return <><Header /><Start /><ShortcutsDialog /><Toast /></>;
  return (
    <>
      <Header />
      {/* The outline floats on the left. The document and its comments are one group, centered in the window;
          the group moves right only when the window is too narrow to keep it clear of the outline. */}
      <div id="layout" className="grid grid-cols-[minmax(240px,1fr)_auto_minmax(0,1fr)] pb-20">
        <Outline />
        <div className="flex min-w-0 justify-center">
          <Doc />
          <Comments />
        </div>
      </div>
      {S.selbar && <SelBar rect={S.selbar.rect} />}
      {S.menu?.kind === 'block' && <BlockMenu id={S.menu.id} rect={S.menu.rect} />}
      {S.menu?.kind === 'turn' && <TurnMenu id={S.menu.id} rect={S.menu.rect} />}
      <Chat />
      <Tabs />
      <ShortcutsDialog />
      <Toast />
    </>
  );
}
