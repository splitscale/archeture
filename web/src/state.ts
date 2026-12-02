// App state as one external store (React's useSyncExternalStore pattern) plus the actions that change it.
// Components read S during render; actions mutate S and call update(), which re-renders subscribers.
import { useSyncExternalStore } from 'react';
import type { Anchor, Block, Caret, Chat, Chip, Context, LoadResult, Menu, RenderType, Section, TextRange, Thread } from './types';

// The access token comes in the address that archeture prints (?token=...). Keep it for reloads
// of this tab, and take it out of the address bar.
const token = (() => {
  const url = new URL(location.href);
  const t = url.searchParams.get('token');
  if (t) {
    sessionStorage.setItem('archeture-token', t);
    url.searchParams.delete('token');
    history.replaceState(null, '', url);
  }
  return t || sessionStorage.getItem('archeture-token') || '';
})();

/** Runs a backend command (src/app.rs). Rejects with the backend's error text. */
export async function invoke<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/' + cmd, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Archeture-Token': token },
      body: JSON.stringify(args),
    });
  } catch {
    throw 'archeture is not running. Start it again with archeture open, then reload this page.';
  }
  if (!res.ok) throw await res.text();
  return res.json() as Promise<T>;
}

// One event stream for the whole page. The browser reconnects by itself; a reload then
// catches up on what changed while the stream was down.
let events: EventSource | null = null;
export function listen<T = unknown>(event: string, fn: (e: { payload: T }) => void): () => void {
  if (!events) {
    events = new EventSource('/api/events?token=' + encodeURIComponent(token));
    let opened = false;
    events.onopen = () => { if (opened) scheduleReload(); opened = true; };
  }
  const h = (e: MessageEvent) => fn({ payload: JSON.parse(e.data) as T });
  events.addEventListener(event, h);
  return () => events?.removeEventListener(event, h);
}

/** Imperative handle of a mounted rich (BlockNote) editor. */
export interface RichHandle {
  setMarkdown: (md: string) => void;
  getMarkdown: () => string;
  focus: () => void;
  /** The rev the editor shows; a different block rev means someone else wrote. */
  knownRev: number;
  saveTimer: ReturnType<typeof setTimeout> | null;
}

interface State {
  D: LoadResult | null;
  ctx: Context;
  chips: Chip[];
  editing: string | null;
  editNote: string;
  needReload: boolean;
  chats: Map<string, Chat>;
  /** A chat id, 'new' for an unsent chat, or null. */
  active: string | null;
  minimized: boolean;
  menu: Menu | null;
  selbar: { rect: Anchor } | null;
  composer: { block: string; t: TextRange | null } | null;
  toast: string | null;
  /** The keyboard shortcuts dialog is open. */
  help: boolean;
  conflicts: Record<string, { fresh: Block; mine: string }>;
  focusOnMount: string | null;
  version: number;
}

export const S: State = {
  D: null,
  ctx: { blocks: [], text: [], caret: null },
  chips: [],
  editing: null,
  editNote: '',
  needReload: false,
  chats: new Map(),
  active: null,
  minimized: false,
  menu: null,
  selbar: null,
  composer: null,
  toast: null,
  help: false,
  conflicts: {},
  focusOnMount: null,
  version: 0,
};

const listeners = new Set<() => void>();
export function update() {
  S.version++;
  listeners.forEach((l) => l());
}
export function useStore() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => S.version);
}

// ---------- theme ----------

export type Theme = 'light' | 'dark' | 'system';
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
export const themeSetting = (): Theme => (localStorage.getItem('archeture-theme') as Theme | null) || 'system';
export const isDark = () => themeSetting() === 'dark' || (themeSetting() === 'system' && darkQuery.matches);
// The .dark class on <html> swaps the color tokens in index.css.
const applyTheme = () => document.documentElement.classList.toggle('dark', isDark());
export function setTheme(t: Theme) {
  localStorage.setItem('archeture-theme', t);
  applyTheme();
  update();
}
applyTheme();
darkQuery.addEventListener('change', () => { applyTheme(); update(); });

// ---------- caret ----------

// The footer reads the caret on every move. The chat chips and the agent's context follow after a short
// pause, because those changes re-render the whole window.
const caretListeners = new Set<() => void>();
let caretVersion = 0;
let caretTimer: ReturnType<typeof setTimeout> | undefined;
export function useCaret() {
  return useSyncExternalStore((l) => (caretListeners.add(l), () => caretListeners.delete(l)), () => caretVersion);
}
/** The caret moved, or text was selected, inside a block. The agent's context is then that content only:
    the caret and the selected text. The block itself is in context only when it is selected as an object,
    from its handle or menu. */
export function setCaret(c: Caret, selected: TextRange | null) {
  const o = S.ctx.caret, t = S.ctx.text[0];
  if (o?.block === c.block && o.line === c.line && o.col === c.col && t?.block === selected?.block && t?.quote === selected?.quote && !S.ctx.blocks.length) return;
  S.ctx.caret = c;
  S.ctx.text = selected ? [selected] : [];
  S.ctx.blocks = [];
  caretVersion++;
  caretListeners.forEach((l) => l());
  clearTimeout(caretTimer);
  caretTimer = setTimeout(pushCtx, 250);
}

export const LABEL: Record<RenderType, string> = {
  prose: 'Prose', table: 'Table', diagram: 'Diagram', sequence: 'Sequence', code: 'Code', adr: 'ADR',
  rows: 'Rows', cards: 'Cards', matrix: 'Matrix', deflist: 'Definition list', keyvalue: 'Key-value',
};
// Edited in place with BlockNote. Code is edited in place too, in a code field (Doc.tsx, CodeBlock).
// The rest (deflist, diagram, sequence) open the source editor, and only from the code icon.
export const RICH_TYPES: RenderType[] = ['prose', 'adr', 'rows', 'cards', 'table', 'matrix', 'keyvalue'];
export const LIVE_TYPES: RenderType[] = [...RICH_TYPES, 'code'];
export const TEXT_TYPES: RenderType[] = ['prose', 'table', 'adr', 'rows', 'cards', 'matrix', 'deflist', 'keyvalue'];

export const rich = new Map<string, RichHandle>();
// The source editor's textarea, read when the edit finishes.
export const editArea: { current: HTMLTextAreaElement | null } = { current: null };

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, ms = 4000) {
  S.toast = msg;
  update();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { S.toast = null; update(); }, ms);
}
export async function call<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  try { return await invoke<T>(cmd, args); } catch (e) { toast(String(e), 7000); throw e; }
}

// ---------- document ----------

export const sectionOf = (id: string): Section | undefined => S.D?.sections.find((s) => s.id === id);
export function block(id: string): Block | null {
  for (const s of S.D?.sections || []) for (const b of s.blocks) if (b.id === id) return b;
  return null;
}
export function setBlock(nb: Block) {
  const s = sectionOf(nb.section);
  const i = s ? s.blocks.findIndex((x) => x.id === nb.id) : -1;
  if (s && i >= 0) s.blocks[i] = nb;
}
export function blockName(id: string): string {
  const b = block(id);
  const s = b && sectionOf(b.section);
  if (!b || !s) return id;
  if (!s.num) return s.title;
  return `${s.num} ${(LABEL[b.render_as] || b.render_as).toLowerCase()}`;
}

export async function reload() {
  if (S.editing) { S.needReload = true; return; }
  const d = await call<LoadResult>('load');
  S.D = d;
  for (const c of d.chats || []) if (!S.chats.has(c.id)) S.chats.set(c.id, { title: c.title, running: c.running, events: null });
  update();
}
let reloadTimer: ReturnType<typeof setTimeout> | undefined;
export function scheduleReload() { clearTimeout(reloadTimer); reloadTimer = setTimeout(reload, 200); }

/** Blocks edited in place: put the caret in the editor now, or when it mounts. Other blocks: open the
    source editor. Called from explicit actions only (the code icon, Insert block), never from a click on
    the block. */
export function startEdit(id: string) {
  const b = block(id);
  if (!b) return;
  if (LIVE_TYPES.includes(b.render_as)) {
    const r = rich.get(id);
    if (r) r.focus();
    else S.focusOnMount = id;
    return;
  }
  if (S.editing === id) return;
  if (S.editing) finishEdit(S.editing);
  S.editing = id;
  S.editNote = '';
  update();
}

export async function finishEdit(id: string, cancel = false) {
  if (S.editing !== id) return;
  const b = block(id);
  if (!b) return;
  const value = editArea.current?.value ?? b.content;
  if (!cancel && value !== b.content) {
    try {
      setBlock(await invoke<Block>('save_block', { id, rev: b.rev, content: value }));
    } catch (e) {
      // Someone else changed the block. Keep the user's text, take the new rev, and let the user decide.
      const fresh = await invoke<Block>('get_block', { id }).catch(() => null);
      if (fresh) setBlock(fresh);
      S.editNote = String(e).startsWith('Rev mismatch')
        ? `The agent changed this block (now rev ${fresh?.rev}). Your text stays here. Save again to replace the new content, or press Escape to keep it.`
        : String(e);
      update();
      editArea.current?.focus();
      return;
    }
  }
  S.editing = null;
  S.selbar = null;
  update();
  if (S.needReload) { S.needReload = false; reload(); }
}

// ---------- rich blocks ----------

/** Saves about a second after the last keystroke, with the block's rev. */
export function scheduleRichSave(id: string, md: string) {
  const r = rich.get(id);
  if (!r) return;
  if (r.saveTimer) clearTimeout(r.saveTimer);
  r.saveTimer = setTimeout(() => { r.saveTimer = null; saveRich(id, md); }, 900);
}

/** Saves every pending edit now (Ctrl+S). */
export async function saveNow() {
  for (const [id, r] of rich) {
    if (!r.saveTimer) continue;
    clearTimeout(r.saveTimer);
    r.saveTimer = null;
    if (!(await saveRich(id, r.getMarkdown()))) return;
  }
  if (S.editing) { await finishEdit(S.editing); if (S.editing) return; }
  toast('Saved.');
}

/** Returns false when the block was not saved; the user sees why. */
async function saveRich(id: string, md: string, force = false): Promise<boolean> {
  const b = block(id);
  const r = rich.get(id);
  if (!b || !r || (S.conflicts[id] && !force)) return false;
  try {
    const nb = await invoke<Block>('save_block', { id, rev: b.rev, content: md });
    r.knownRev = nb.rev; // our own write: the editor already shows it
    setBlock(nb);
    update();
    return true;
  } catch (e) {
    if (!String(e).startsWith('Rev mismatch')) { toast(String(e), 7000); return false; }
    const fresh = await invoke<Block>('get_block', { id }).catch(() => null);
    if (fresh) { S.conflicts[id] = { fresh, mine: md }; update(); }
    return false;
  }
}

/** Conflict bar choices. Nothing is lost until the user picks. */
export function resolveConflict(id: string, keepMine: boolean) {
  const c = S.conflicts[id];
  const r = rich.get(id);
  if (!c || !r) return;
  delete S.conflicts[id];
  r.knownRev = c.fresh.rev;
  setBlock(c.fresh);
  if (keepMine) saveRich(id, c.mine ?? r.getMarkdown(), true);
  else r.setMarkdown(c.fresh.content);
  update();
}

// ---------- selection ----------

export function textRange(id: string, quote: string): TextRange {
  const start = (block(id)?.content || '').indexOf(quote); // UTF-16 offsets, as the backend expects
  return { block: id, start: start >= 0 ? start : null, end: start >= 0 ? start + quote.length : null, quote };
}

let ctxTimer: ReturnType<typeof setTimeout> | undefined;
export function pushCtx() {
  S.chips = ctxChips();
  update();
  clearTimeout(ctxTimer);
  ctxTimer = setTimeout(() => invoke('set_context', { ctx: S.ctx }).catch(() => {}), 200);
}

export function selectBlock(id: string, add: boolean) {
  const b = S.ctx.blocks;
  S.ctx.blocks = add ? [...new Set([...b, id])] : (b.length === 1 && b[0] === id ? [] : [id]);
  pushCtx();
}

export function setTextContext(id: string, quote: string) {
  S.ctx.text = quote ? [textRange(id, quote)] : [];
  if (quote) S.ctx.blocks = [];
  else if (!S.ctx.blocks.includes(id)) S.ctx.blocks = [id];
  pushCtx();
}

export function clearSelection() {
  S.ctx.blocks = [];
  S.ctx.text = [];
  S.selbar = null;
  pushCtx();
}

function ctxChips(): Chip[] {
  // Section number, or the title for sections without one (Metadata).
  const num = (id: string) => { const sec = sectionOf(block(id)?.section || ''); return sec?.num || sec?.title || ''; };
  const out: Chip[] = [];
  for (const b of S.ctx.blocks) out.push({ type: 'block', key: 'b' + b, label: `▣ ${blockName(b)}` });
  for (const t of S.ctx.text) {
    const q = t.quote.length > 24 ? t.quote.slice(0, 24) + '…' : t.quote;
    out.push({ type: 'text', key: 't' + t.block + t.start, label: `❝ "${q}" · ${num(t.block)}`, t });
  }
  const c = S.ctx.caret;
  if (c) out.push({ type: 'caret', key: 'c', label: `| caret · ${num(c.block)} · Ln ${c.line}, Col ${c.col}` });
  return out;
}

function chipsCtx(): Context {
  return {
    blocks: S.chips.filter((c) => c.type === 'block').map((c) => c.key.slice(1)),
    text: S.chips.flatMap((c) => (c.type === 'text' && c.t ? [c.t] : [])),
    caret: S.chips.some((c) => c.type === 'caret') ? S.ctx.caret : null,
  };
}

// ---------- menus, comments, chat ----------

export function openMenu(menu: Menu | null) {
  // The block menu acts on the block as an object, so leave the editor: Ctrl+Z then undoes the block action.
  if (menu?.kind === 'block') (document.activeElement as HTMLElement | null)?.blur();
  S.menu = menu;
  update();
}
export function closeMenus() { if (S.menu) { S.menu = null; update(); } }

export function showComposer(block: string, t: TextRange | null) { S.composer = { block, t }; update(); }

/** Opens another project folder (indexing it first when it has no document) and starts clean. */
export async function openProject(path: string) {
  await call('open_project', { path });
  S.ctx = { blocks: [], text: [], caret: null };
  S.chips = [];
  S.composer = null;
  S.selbar = null;
  S.conflicts = {};
  S.menu = null;
  await reload();
  window.scrollTo(0, 0);
}

export async function refreshThreads() {
  const threads = await call<Thread[]>('list_threads');
  if (S.D) S.D.threads = threads;
  update();
}

/** Opens a new chat. `draft` puts a message in the box for the user to change or send. */
export function openCompose(draft?: string) {
  S.active = 'new';
  S.minimized = false;
  S.chips = ctxChips();
  update();
  setTimeout(() => {
    const t = document.getElementById('chat-text') as HTMLTextAreaElement | null;
    if (!t) return;
    if (draft !== undefined) { t.value = draft; t.setSelectionRange(draft.length, draft.length); }
    t.focus();
  }, 0);
}

export function trackNewChat(id: string, title: string) {
  if (!S.chats.has(id)) S.chats.set(id, { title, running: true, events: [] });
  S.active = id;
  S.minimized = false;
  update();
}

/** Paths mentioned with @ in a chat message. */
export const mentions = (text: string) => [...new Set([...text.matchAll(/(?:^|\s)@([^\s@]+)/g)].map((m) => m[1]))];

export async function sendMessage(text: string) {
  if (!text.trim()) return;
  const ctx = { ...chipsCtx(), files: mentions(text) };
  const current = S.active && S.active !== 'new' ? S.chats.get(S.active) : undefined;
  if (current && S.active) {
    await call('chat_send', { chat: S.active, message: text, ctx });
    current.running = true;
  } else {
    const title = text.trim().slice(0, 40);
    const id = await call<string>('chat_start', { title, message: text, ctx });
    const existing = S.chats.get(id);
    if (existing) existing.title = title;
    else S.chats.set(id, { title, running: true, events: [] });
    S.active = id;
  }
  S.minimized = false;
  update();
}

export async function closeChat(id: string | null) {
  if (id && id !== 'new') { await call('chat_close', { chat: id }); S.chats.delete(id); }
  if (S.active === id) S.active = null;
  update();
}
