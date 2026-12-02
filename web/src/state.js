// App state as one external store (React's useSyncExternalStore pattern) plus the actions that change it.
// Components read S during render; actions mutate S and call update(), which re-renders subscribers.
import { useSyncExternalStore } from 'react';

const tauri = () => window.__TAURI__;
export const invoke = (cmd, args = {}) => tauri().core.invoke(cmd, args);
export const listen = (event, fn) => tauri().event.listen(event, fn);

export const S = {
  D: null, // last load() result
  ctx: { blocks: [], text: [], caret: null }, // the user's selection, sent to the agent
  chips: [], // context chips for the next chat message
  editing: null, // block id in the source editor
  editNote: '', // conflict note under the source editor
  needReload: false,
  chats: new Map(), // id -> { title, running, ok, events }
  active: null, // chat id, 'new', or null
  minimized: false,
  menu: null, // { kind: 'block' | 'turn' | 'export', id, rect, beside }
  selbar: null, // { rect }
  composer: null, // { block, t }
  panel: null, // { title, issues }
  toast: null, // message
  conflicts: {}, // rich block id -> { fresh, mine }
  focusOnMount: null, // rich block to focus once its editor mounts
  version: 0,
};

const listeners = new Set();
export function update() {
  S.version++;
  listeners.forEach((l) => l());
}
export function useStore() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => S.version);
}

export const LABEL = { prose: 'Prose', table: 'Table', diagram: 'Diagram', sequence: 'Sequence', code: 'Code', adr: 'ADR', rows: 'Rows', cards: 'Cards', matrix: 'Matrix', deflist: 'Definition list', keyvalue: 'Key-value' };
// Edited in place with BlockNote. The other types keep the Markdown or Mermaid source editor.
export const RICH_TYPES = ['prose', 'adr', 'rows', 'cards'];
export const TEXT_TYPES = ['prose', 'table', 'adr', 'rows', 'cards', 'matrix', 'deflist', 'keyvalue'];

// Imperative handles of mounted rich editors: id -> { setMarkdown, getMarkdown, focus, knownRev, saveTimer }
export const rich = new Map();
// The source editor's textarea, read when the edit finishes.
export const editArea = { current: null };

let toastTimer;
export function toast(msg, ms = 4000) {
  S.toast = msg;
  update();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { S.toast = null; update(); }, ms);
}
export async function call(cmd, args = {}) {
  try { return await invoke(cmd, args); } catch (e) { toast(String(e), 7000); throw e; }
}

// ---------- document ----------

export const sectionOf = (id) => S.D?.sections.find((s) => s.id === id);
export function block(id) {
  for (const s of S.D?.sections || []) for (const b of s.blocks) if (b.id === id) return b;
  return null;
}
export function setBlock(nb) {
  const s = sectionOf(nb.section);
  const i = s ? s.blocks.findIndex((x) => x.id === nb.id) : -1;
  if (i >= 0) s.blocks[i] = nb;
}
export function blockName(id) {
  const b = block(id);
  const s = b && sectionOf(b.section);
  if (s && !s.num) return s.title;
  return s ? `${s.num} ${(LABEL[b.render_as] || b.render_as).toLowerCase()}` : id;
}

export async function reload() {
  if (S.editing) { S.needReload = true; return; }
  S.D = await call('load');
  for (const c of S.D.chats || []) if (!S.chats.has(c.id)) S.chats.set(c.id, { title: c.title, running: c.running, events: null });
  update();
}
let reloadTimer;
export function scheduleReload() { clearTimeout(reloadTimer); reloadTimer = setTimeout(reload, 200); }

/// Rich blocks are always editable: put the caret in the editor now, or when it mounts.
export function startEdit(id) {
  const b = block(id);
  if (!b) return;
  if (RICH_TYPES.includes(b.render_as)) {
    if (rich.has(id)) rich.get(id).focus();
    else S.focusOnMount = id;
    return;
  }
  if (S.editing === id) return;
  if (S.editing) finishEdit(S.editing);
  S.editing = id;
  S.editNote = '';
  update();
}

export async function finishEdit(id, cancel = false) {
  if (S.editing !== id) return;
  const b = block(id);
  const value = editArea.current?.value ?? b.content;
  if (!cancel && value !== b.content) {
    try {
      const nb = await invoke('save_block', { id, rev: b.rev, content: value });
      setBlock(nb);
    } catch (e) {
      // Someone else changed the block. Keep the user's text, take the new rev, and let the user decide.
      const fresh = await invoke('get_block', { id }).catch(() => null);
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

/// Saves about a second after the last keystroke, with the block's rev.
export function scheduleRichSave(id, md) {
  const r = rich.get(id);
  if (!r) return;
  clearTimeout(r.saveTimer);
  r.saveTimer = setTimeout(() => saveRich(id, md), 900);
}

export async function saveRich(id, md, force = false) {
  const b = block(id);
  const r = rich.get(id);
  if (!b || !r || (S.conflicts[id] && !force)) return;
  try {
    const nb = await invoke('save_block', { id, rev: b.rev, content: md });
    r.knownRev = nb.rev; // our own write: the editor already shows it
    setBlock(nb);
    update();
  } catch (e) {
    if (!String(e).startsWith('Rev mismatch')) { toast(String(e), 7000); return; }
    const fresh = await invoke('get_block', { id }).catch(() => null);
    if (fresh) { S.conflicts[id] = { fresh, mine: md }; update(); }
  }
}

/// Conflict bar choices. Nothing is lost until the user picks.
export function resolveConflict(id, keepMine) {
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

export function textRange(id, quote) {
  const start = (block(id)?.content || '').indexOf(quote); // UTF-16 offsets, as the backend expects
  return { block: id, start: start >= 0 ? start : null, end: start >= 0 ? start + quote.length : null, quote };
}

let ctxTimer;
export function pushCtx() {
  S.chips = ctxChips();
  update();
  clearTimeout(ctxTimer);
  ctxTimer = setTimeout(() => invoke('set_context', { ctx: S.ctx }).catch(() => {}), 200);
}

export function selectBlock(id, add) {
  const b = S.ctx.blocks;
  S.ctx.blocks = add ? [...new Set([...b, id])] : (b.length === 1 && b[0] === id ? [] : [id]);
  pushCtx();
}

export function setTextContext(id, quote) {
  S.ctx.text = quote ? [textRange(id, quote)] : [];
  if (!quote && !S.ctx.blocks.includes(id)) S.ctx.blocks = [id];
  pushCtx();
}

export function clearSelection() {
  S.ctx.blocks = [];
  S.ctx.text = [];
  S.selbar = null;
  pushCtx();
}

export function ctxChips() {
  const num = (id) => sectionOf(block(id)?.section || '')?.num ?? '';
  const out = [];
  for (const b of S.ctx.blocks) out.push({ type: 'block', key: 'b' + b, label: `▣ ${blockName(b)}` });
  for (const t of S.ctx.text) {
    const q = t.quote.length > 24 ? t.quote.slice(0, 24) + '…' : t.quote;
    out.push({ type: 'text', key: 't' + t.block + t.start, label: `❝ "${q}" · ${num(t.block)}`, t });
  }
  if (S.ctx.caret) out.push({ type: 'caret', key: 'c', label: `| caret · ${num(S.ctx.caret.block)} · Ln ${S.ctx.caret.line}, Col ${S.ctx.caret.col}` });
  return out;
}

export function chipsCtx() {
  return {
    blocks: S.chips.filter((c) => c.type === 'block').map((c) => c.key.slice(1)),
    text: S.chips.filter((c) => c.type === 'text').map((c) => c.t),
    caret: S.chips.some((c) => c.type === 'caret') ? S.ctx.caret : null,
  };
}

// ---------- menus, comments, chat ----------

export function openMenu(menu) { S.menu = menu; update(); }
export function closeMenus() { if (S.menu) { S.menu = null; update(); } }

export function showComposer(block, t) { S.composer = { block, t }; update(); }

export async function refreshThreads() {
  S.D.threads = await call('list_threads');
  update();
}

export function openCompose() {
  S.active = 'new';
  S.minimized = false;
  S.chips = ctxChips();
  update();
  setTimeout(() => document.getElementById('chat-text')?.focus(), 0);
}

export function trackNewChat(id, title) {
  if (!S.chats.has(id)) S.chats.set(id, { title, running: true, events: [] });
  S.active = id;
  S.minimized = false;
  update();
}

export async function sendMessage(text) {
  if (!text.trim()) return;
  const c = chipsCtx();
  if (S.active === null || S.active === 'new' || !S.chats.has(S.active)) {
    const title = text.trim().slice(0, 40);
    const id = await call('chat_start', { title, message: text, ctx: c });
    if (!S.chats.has(id)) S.chats.set(id, { title, running: true, events: [] });
    else S.chats.get(id).title = title;
    S.active = id;
  } else {
    await call('chat_send', { chat: S.active, message: text, ctx: c });
    S.chats.get(S.active).running = true;
  }
  S.minimized = false;
  update();
}

export async function closeChat(id) {
  if (id && id !== 'new') { await call('chat_close', { chat: id }); S.chats.delete(id); }
  if (S.active === id) S.active = null;
  update();
}
