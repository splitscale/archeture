// App state as one external store (React's useSyncExternalStore pattern) plus the actions that change it.
// Components read S during render; actions mutate S and call update(), which re-renders subscribers.
import { useSyncExternalStore } from 'react';
import type { Anchor, Block, Caret, Chat, ChatEvent, Chip, CodeRef, Context, Kind, LoadResult, Issue, Menu, RenderType, Section, TextRange, Thread } from './types';

// The access token comes in the address that archeture prints (?token=...). Keep it for reloads
// of this tab, and take it out of the address bar.
const token = (() => {
  const url = new URL(location.href);
  const t = url.searchParams.get('token');
  if (t) {
    sessionStorage.setItem('archeture-token', t);
    url.searchParams.delete('token');
    const doc = url.searchParams.get('doc'); // archeture open --doc
    if (doc) sessionStorage.setItem('archeture-doc', doc);
    url.searchParams.delete('doc');
    history.replaceState(null, '', url);
  }
  return t || sessionStorage.getItem('archeture-token') || '';
})();

// The document that this tab shows. Each request names it, so tabs can show different documents.
let docId = sessionStorage.getItem('archeture-doc') ?? '';
function setDocId(id: string) {
  docId = id;
  sessionStorage.setItem('archeture-doc', id);
}

/** Runs a backend command (src/app.rs). Rejects with the backend's error text. */
export async function invoke<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/' + cmd, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Archeture-Token': token },
      body: JSON.stringify(docId ? { doc: docId, ...args } : args),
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

export type Side = 'explorer';
/** The tab of the last time. At first: Contents, or none on a narrow window. */
function startSide(): Side | null {
  const t = localStorage.getItem('side');
  // "contents" is from before the contents tree moved into the Explorer.
  return t === null ? (window.innerWidth < 768 ? null : 'explorer') : t === 'explorer' || t === 'contents' ? 'explorer' : null;
}

interface State {
  D: LoadResult | null;
  /** The start screen, while a project is open. */
  home: boolean;
  issues: Issue[];
  dialog: { kind: 'new'; pick?: string } | { kind: 'code'; path: string; line?: number } | { kind: 'rename'; id: string } | { kind: 'guide'; id?: string }
    | { kind: 'template'; doc: string } | { kind: 'kinds'; id?: string; back?: boolean } | null;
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
  /** Buttons in the notice, for example to open an export. */
  toastActions: { label: string; run: () => void }[];
  /** The keyboard shortcuts dialog is open. */
  help: boolean;
  /** The search box (Ctrl K) is open. */
  search: boolean;
  /** The bar that adds a line to the meeting notes is open. */
  jot: boolean;
  /** The Problems panel (what validate found) is open. */
  /** The open tab of the side bar in a document, and whether Explorer is open on the start screen. */
  side: Side | null;
  homeExplorer: boolean;
  /** The level whose card is open over the footer. */
  problems: boolean;
  /** The hover card of a squiggle: the issues under it and where it is. `kbd`: opened from the keyboard. */
  issueCard: { keys: string[]; rect: Anchor; kbd: boolean } | null;
  conflicts: Record<string, { fresh: Block; mine: string }>;
  /** For each chat, the block its agent is about to change (or to add a block after), until the tool answers. */
  writing: Record<string, { block: string; add: boolean }>;
  focusOnMount: string | null;
  version: number;
}

export const S: State = {
  D: null,
  home: false,
  issues: [],
  dialog: null,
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
  toastActions: [],
  help: false,
  search: false,
  jot: false,
  side: startSide(),
  homeExplorer: true,
  problems: false,
  issueCard: null,
  conflicts: {},
  writing: {},
  focusOnMount: null,
  version: 0,
};

const listeners = new Set<() => void>();
export function update() {
  S.version++;
  listeners.forEach((l) => l());
}
/** Calls `l` after every change of the store. Returns the function that stops it. */
export function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }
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

// ---------- tables ----------

// Tables wider than the document wrap to fit (the default), or overflow it: a setting of the document, which a table can
// differ from. View settings of this browser, kept by project (and block).
const fitKey = (id = '') => `archeture-fit:${S.D?.path}:${id}`;
export const docTablesFit = () => localStorage.getItem(fitKey()) !== '0'; // on unless the user turned it off
export function tableFits(id: string): boolean {
  const own = localStorage.getItem(fitKey(id));
  return own === null ? docTablesFit() : own === '1';
}
export function setTableFit(id: string, fit: boolean) {
  if (fit === docTablesFit()) localStorage.removeItem(fitKey(id));
  else localStorage.setItem(fitKey(id), fit ? '1' : '0');
  update();
}
/** For the whole document: tables with a setting of their own follow it again. */
export function setDocTablesFit(fit: boolean) {
  for (const k of Object.keys(localStorage)) if (k.startsWith(fitKey())) localStorage.removeItem(k);
  if (!fit) localStorage.setItem(fitKey(), '0');
  update();
}

/** A setting of this browser for the agent CLI of the project. */
export const prefKey = (k: string) => `archeture-${k}:${S.D?.agent ?? 'claude'}`;
/** The model and effort for the next run, as picked in the message box. Empty means the agent's default. */
export function runOpts(): { model: string; effort: string } {
  return { model: localStorage.getItem(prefKey('model')) ?? '', effort: localStorage.getItem(prefKey('effort')) ?? '' };
}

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
  // A right-click also moves the caret. The block menu acts on the block, so the block stays selected.
  if (S.menu?.kind === 'block') return;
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
// The rest (diagram, sequence) open the source editor, and only from the code icon.
export const RICH_TYPES: RenderType[] = ['prose', 'adr', 'rows', 'cards', 'table', 'matrix', 'deflist', 'keyvalue'];
export const LIVE_TYPES: RenderType[] = [...RICH_TYPES, 'code'];
export const TEXT_TYPES: RenderType[] = ['prose', 'table', 'adr', 'rows', 'cards', 'matrix', 'deflist', 'keyvalue'];

export const rich = new Map<string, RichHandle>();
// The source editor's textarea, read when the edit finishes.
export const editArea: { current: HTMLTextAreaElement | null } = { current: null };

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, ms = 4000, actions: { label: string; run: () => void }[] = []) {
  S.toast = msg;
  S.toastActions = actions;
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
  scheduleIssues();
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
  const d = await call<LoadResult>('load', { home: S.home });
  if (d.doc && d.doc.id !== docId) setDocId(d.doc.id);
  S.D = d;
  if (d.doc) scheduleIssues(0);
  for (const c of d.chats || []) if (!S.chats.has(c.id)) S.chats.set(c.id, { title: c.title, running: c.running, events: null });
  update();
}
let issueTimer: ReturnType<typeof setTimeout> | undefined;
/** Validates the document again, after a short pause. */
export function scheduleIssues(ms = 800) {
  clearTimeout(issueTimer);
  issueTimer = setTimeout(async () => {
    const id = docId;
    const list = await invoke<Issue[]>('issues').catch(() => null);
    if (list && id === docId) { S.issues = list; update(); }
  }, ms);
}
/** Blocks the writer is typing in: from the first key until the caret leaves. Their hints wait, in the
    text, the footer and the Problems list alike. Errors and warnings show as before. */
const writing = new Set<string>();
export function noteEdit(id: string) {
  if (writing.has(id)) return;
  writing.add(id);
  redrawHints();
}
export const settled = (id: string) => !writing.has(id);
/** A new list makes every editor draw its squiggles again, now with the hints that settled. */
function redrawHints() {
  if (S.issues.some((i) => i.level === 'hint')) { S.issues = [...S.issues]; update(); }
}
if (typeof document !== 'undefined') document.addEventListener('focusout', () => setTimeout(() => {
  const at = document.activeElement?.closest('[contenteditable="true"], textarea')?.closest('[id^="blk_"]')?.id;
  const left = [...writing].filter((id) => id !== at);
  left.forEach((id) => writing.delete(id));
  if (left.length) redrawHints();
}, 50));

export async function ignoreIssue(key: string, ignored: boolean) {
  await call('ignore_issue', { key, ignored });
  scheduleIssues(0);
}
export function fixWithAgent(i: Issue) {
  S.active = null;
  const ctx = { blocks: i.block ? [i.block] : [], text: [], caret: null };
  // A code warning: the agent reads the code, fixes the text, then records the check on the cite.
  const cite = i.key.match(/:cite-([^@]+)@/)?.[1];
  const after = cite ? ` Read the code first. Then call add_code_ref on ${cite} again, so the warning clears.` : '';
  sendMessage(`Fix this issue${i.field ? ` in the field ${i.field}` : ''}: ${i.text} Change only what it needs.${after}`, ctx).catch(() => {});
}

/** Asks the agent why archeture shows a problem. It explains and changes nothing. */
export function explainWithAgent(i: Issue) {
  S.active = null;
  const where = i.block ? ` in block ${i.block}` : i.section ? ` in section ${i.section}` : '';
  sendMessage([
    `Explain this ${i.level}${where}${i.field ? `, field ${i.field}` : ''}: ${i.text}`,
    'Read the block and the code it is about. Do not change anything.',
    'Answer in this order, each part under its own short heading:',
    'What: one sentence that says what is wrong.',
    'Why: why archeture shows it. Quote the text and the code line (file:line) that do not agree, or the rule that the text breaks.',
    'Fix: one to three numbered steps that the user can do. Say which step Fix with agent can do.',
  ].join('\n'), { blocks: i.block ? [i.block] : [], text: [], caret: null }).catch(() => {});
}

/** A hint: the agent checks the sentences the user edited against the code, first and above all. The
    user wrote that text, so the agent asks before it changes it. archeture keeps only hashes of the
    checked text, so the old sentences are not known. */
export function checkWithAgent(i: Issue) {
  S.active = null;
  sendMessage(checkPrompt(i), { blocks: i.block ? [i.block] : [], text: [], caret: null }).catch(() => {});
}

export function checkPrompt(i: Issue): string {
  const cites = (i.block && block(i.block)?.cites) || [];
  const said = i.sentences ?? [];
  const links = cites.length ? ` (${cites.join(', ')})` : '';
  return [
    said.length
      ? `I edited block ${i.block} after its last check. These are the sentences I changed:\n${said.map((t, n) => `${n + 1}. "${t}"`).join('\n')}`
      : `I edited block ${i.block} after its last check. archeture does not know which sentences changed, so check every statement.`,
    `Check ${said.length > 1 ? 'each of these sentences' : said.length ? 'this sentence' : 'them'} against the code first. Look up every file name, path, function name and number. The code can be outside the code the block links to${links}, so search for it.`,
    'If a sentence is wrong, say so in one short line with the code line. Example: "The code reads config.toml, not config.yaml (src/agent.rs:37)."',
    'Then ask me with ask_user what to do. Give options that fit what you found, such as "Change it to <the right text>", "Keep my text" or "Detach the link". Do not change the text before I answer.',
    'After that, read the other sentences of the block. Tell me about one only if it is clearly wrong.',
    `If my sentences are right, change nothing. Call add_code_ref again on each link${links}, and tell me in one line.`,
    'Write in plain words: short sentences, common words, active voice, one idea in each sentence. Do not put IDs such as node IDs in your reply, questions or options.',
  ].join('\n\n');
}

/** After a text edit: the person checked the text against all its cites. */
export async function keepText(block: string) {
  try {
    await call('keep_text', { block });
    toast('Marked as still true.');
  } catch (e) {
    toast(String(e), 7000);
  }
  scheduleIssues(0);
}

/** After a code warning: the text still matches the code (keep the code as it is now), or the text
    is not about that code (detach: it is not checked again). */
export async function keepCite(block: string, cite: string, detach: boolean) {
  try {
    await call('keep_cite', { block, cite, detach });
    toast(detach ? 'Detached. archeture no longer checks this text against that code.' : 'Marked as still true.');
  } catch (e) {
    toast(String(e), 7000);
  }
  scheduleIssues(0);
}

/** One chat that fixes every issue of a level. */
export function fixAllWithAgent() {
  S.active = null;
  sendMessage(`Fix every error and warning that validate finds, and nothing else. Leave the hints: they are about text that I wrote. Run validate first, change only what each one needs, and run validate again at the end. Ask me with ask_user, once for all of them, about what only I can decide.`, { blocks: [], text: [], caret: null }).catch(() => {});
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
  noteEdit(id);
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

/** Saves pending edits before the page shows another document. Returns false when one could not be saved. */
async function flush(): Promise<boolean> {
  for (const [id, r] of rich) {
    if (!r.saveTimer) continue;
    clearTimeout(r.saveTimer);
    r.saveTimer = null;
    if (!(await saveRich(id, r.getMarkdown()))) return false;
  }
  if (S.editing) await finishEdit(S.editing);
  return !S.editing;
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
  S.ctx.blocks = add ? [...new Set([...b, id])] : [id];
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
  const out: Chip[] = [];
  for (const b of S.ctx.blocks) out.push({ type: 'block', key: 'b' + b, label: blockName(b) });
  for (const t of S.ctx.text) {
    const q = t.quote.length > 24 ? t.quote.slice(0, 24) + '…' : t.quote;
    out.push({ type: 'text', key: 't' + t.block + t.start, label: `“${q}”`, t });
  }
  const c = S.ctx.caret;
  if (c) out.push({ type: 'caret', key: 'c', label: `Ln ${c.line}, Col ${c.col}` });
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

// ---------- documents ----------

/** Forgets what belongs to the document on the page. */
function leaveDoc() {
  S.ctx = { blocks: [], text: [], caret: null };
  S.chips = [];
  S.composer = null;
  S.selbar = null;
  S.conflicts = {};
  S.menu = null;
  S.issues = [];
}

async function show(id: string, home: boolean) {
  leaveDoc();
  S.home = home;
  setDocId(id);
  history.replaceState(null, '', location.pathname);
  await reload();
  window.scrollTo(0, 0);
}

/** Scrolls `el` into view, smoothly unless the user asks for less motion. Resolves when the scroll ends. */
export function glideTo(el: Element, block: ScrollLogicalPosition = 'start'): Promise<void> {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return new Promise((done) => {
    const before = scrollY;
    el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block });
    if (still || Math.abs(scrollY - before) < 1 && !('onscrollend' in window)) return done();
    let t: ReturnType<typeof setTimeout>;
    const end = () => { clearTimeout(t); removeEventListener('scrollend', end); done(); };
    addEventListener('scrollend', end, { once: true });
    t = setTimeout(end, 1200); // no scroll happened, or no scrollend event
  });
}

/** Shows a document of the project, at a section if one is given. */
export async function openDoc(id: string, section?: string) {
  const other = S.home || id !== docId;
  if (other) {
    if (!S.home && !(await flush())) return;
    await show(id, false);
  }
  const at = () => document.getElementById('sec-' + section);
  if (!section) return;
  if (!other) { const el = at(); if (el) glideTo(el); return; } // the same document: glide there
  // Another document: its rich blocks change height while they mount, so jump, then glide to the final place.
  setTimeout(() => at()?.scrollIntoView({ block: 'start' }), 0);
  setTimeout(() => { const el = at(); if (el) glideTo(el); }, 400);
}

/** Shows the table row that starts with `id`, for example COND-001, and marks it for a moment. */
function openRow(id: string) {
  const starts = (md: string) => md.split('\n').some((l) => l.replace(/[`\s]/g, '').startsWith(`|${id}|`));
  const b = S.D!.sections.flatMap((s) => s.blocks).find((x) => starts(x.content));
  if (!b) return toast(`No table row in this document starts with ${id}.`);
  const tr = [...document.querySelectorAll(`#${b.id} tr`)].find((r) => r.firstElementChild?.textContent?.trim() === id);
  const el = (tr ?? document.getElementById(b.id)) as HTMLElement | null;
  if (!el) return;
  // Glide to the row, then mark it: the mark is in <body>, because the editor owns the row's classes.
  glideTo(el, 'center').then(() => markRow(el));
}

/** Shows a block of a document and marks it for a moment. */
export async function openBlock(doc: string, id: string) {
  const other = S.home || doc !== docId;
  if (other) await openDoc(doc);
  // Another document: its rich blocks change height while they mount, so wait for them.
  setTimeout(() => { const el = document.getElementById(id); if (el) glideTo(el, 'center').then(() => markRow(el)); }, other ? 400 : 0);
}

function markRow(el: HTMLElement) {
  const r = el.getBoundingClientRect(), mark = document.createElement('div');
  mark.className = 'row-flash';
  Object.assign(mark.style, { left: `${r.left + scrollX}px`, top: `${r.top + scrollY}px`, width: `${r.width}px`, height: `${r.height}px` });
  document.body.append(mark);
  mark.addEventListener('animationend', () => mark.remove(), { once: true });
}

/** A mention in the text: #id:COND-001 (a table row of this document), #s4 (a section of this document), #core/s4.2 (a section of another one), or
    code:src/a.rs:12:5 (a place in the code). */
export function openLink(href: string) {
  const row = href.match(/^#id:([\w-]+)$/)?.[1];
  if (row) return openRow(row);
  const code = href.match(/^code:(.+?)(?::(\d+)(?::\d+)?)?$/);
  if (code) {
    S.dialog = { kind: 'code', path: decodeURIComponent(code[1]), line: code[2] ? +code[2] : undefined };
    update();
    return;
  }
  const [, doc, section] = href.match(/^#(?:([\w-]+)\/)?(?:sec-)?([\w.]*)$/) ?? [];
  if (doc && !S.D!.docs.some((d) => d.id === doc)) toast(`The document ${doc} is not in this project.`);
  else openDoc(doc || docId, section);
}

/** Opens a tab of the side bar. A click on the open tab keeps it open: only the side bar button closes it. */
export function setSide(t: Side) {
  if (S.D?.doc) S.side = t;
  else {
    S.homeExplorer = t === 'explorer';
    if (S.homeExplorer) S.side = 'explorer'; // a document opened from there keeps it
  }
  localStorage.setItem('side', S.side ?? '');
  update();
}

/** The side bar button: closes the open panel, or opens the last one. */
export function toggleSide() {
  const open = S.D?.doc ? !!S.side : S.homeExplorer && !S.D?.no_project;
  if (!open) { setSide('explorer'); return; }
  if (S.D?.doc) S.side = null;
  else S.homeExplorer = false;
  localStorage.setItem('side', S.side ?? '');
  update();
}
export async function goHome() {
  if (await flush()) await show(docId, true);
}

/** Opens another project folder. Without a document, the start screen shows what is in the folder. */
export async function openProject(path: string, doc = '') {
  if (S.D?.doc && !(await flush())) return;
  await call('open_project', { path });
  S.chats.clear();
  S.active = null;
  await show(doc, !doc);
}

export async function pickFolder() {
  const path = await call<string | null>('pick_folder');
  if (path) await openProject(path); // null: Cancel
}

export async function newDoc(kind: string, title: string, links: string[], write: boolean) {
  if (S.D?.doc && !S.home && !(await flush())) return;
  const id = await invoke<string>('new_doc', { kind, title, links });
  await show(id, false);
  if (write && S.D?.doc) { S.active = null; sendMessage(S.D.doc.write, S.ctx).catch(() => {}); }
}

export async function renameDoc(id: string, title: string) {
  await invoke('rename_doc', { id, title });
  await reload();
}

/** A document's own icon and color. Empty values give it back its kind's. */
export async function setDocLook(id: string, icon: string, color: string) {
  await invoke('set_doc_look', { id, icon, color });
  await reload();
}

/** Saves a kind of the project, or the icon and color of a built-in one. Returns its ID. */
export async function saveKind(kind: Kind): Promise<string> {
  const id = await invoke<string>('save_kind', { kind });
  await reload();
  return id;
}

export async function deleteKind(id: string) {
  await invoke('delete_kind', { id });
  await reload();
}

/** Save as template: a new kind from a document's outline. With `text`, new documents start with its text. */
export async function kindFromDoc(doc: string, text: boolean, kind: { name: string; tag: string; summary: string; prompt: string; icon: string; color: string }): Promise<string> {
  const id = await invoke<string>('kind_from_doc', { doc, text, kind });
  await reload();
  return id;
}

/** Copies a document and shows the copy. */
export async function copyDoc(id: string): Promise<string> {
  if (!(await flush())) throw 'Not saved';
  const copy = await call<string>('copy_doc', { id });
  await show(copy, false);
  return copy;
}

/** How long ago, or the date. */
export function ago(at: number): string {
  const s = Math.floor(Date.now() / 1000) - at;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return new Date(at * 1000).toLocaleDateString();
}

export async function refreshThreads() {
  const threads = await call<Thread[]>('list_threads');
  if (S.D) S.D.threads = threads;
  update();
}

/** Unsent text of each chat ('new' for a new one), kept while the chat is minimized or another one shows. */
export const drafts = new Map<string, string>();
export function setDraft(chat: string, text: string) {
  drafts.set(chat, text);
  const t = document.getElementById('chat-text') as HTMLTextAreaElement | null;
  if (!t || t.dataset.chat !== chat) return;
  t.value = text;
  t.setSelectionRange(text.length, text.length);
  t.dispatchEvent(new Event('input', { bubbles: true }));
  t.focus();
}

/** Opens a new chat. `draft` puts a message in the box for the user to change or send. */
export function openCompose(draft?: string) {
  S.active = 'new';
  S.minimized = false;
  S.chips = ctxChips();
  if (draft !== undefined) drafts.set('new', draft);
  update();
  setTimeout(() => {
    if (draft !== undefined) setDraft('new', draft);
    else document.getElementById('chat-text')?.focus();
  }, 0);
}

export function showChat(id: string) {
  const c = S.chats.get(id);
  if (c) c.unread = false;
  S.active = id;
  S.minimized = false;
  update();
}

/** Reopens a saved chat. */
export async function reopenChat(id: string) {
  if (!S.chats.has(id)) S.chats.set(id, { title: await call<string>('chat_open', { chat: id }), running: false, events: null });
  showChat(id);
}

// The reply that is being written, as HTML. Its own store: it changes many times a second.
const live = new Map<string, string>();
const liveListeners = new Set<() => void>();
export function setLive(chat: string, html: string | null) {
  if (html === null && !live.has(chat)) return;
  if (html === null) live.delete(chat);
  else live.set(chat, html);
  liveListeners.forEach((l) => l());
}
export function useLive(chat: string | null): string | null {
  return useSyncExternalStore((l) => (liveListeners.add(l), () => liveListeners.delete(l)), () => live.get(chat ?? '') ?? null);
}

export function trackNewChat(id: string, title: string) {
  if (!S.chats.has(id)) S.chats.set(id, { title, running: true, events: [] });
  S.active = id;
  S.minimized = false;
  update();
}

/** Paths mentioned with @ in a chat message. */
export const mentions = (text: string) => [...new Set([...text.matchAll(/(?:^|\s)@([^\s@]+)/g)].map((m) => m[1]))];

/** Sends a message to the open chat, or starts one. While the agent works, the message waits its turn. */
export async function sendMessage(text: string, ctx: Context = { ...chipsCtx(), files: mentions(text) }) {
  if (!text.trim()) return;
  const id = S.active && S.active !== 'new' ? S.active : null;
  const current = id ? S.chats.get(id) : undefined;
  if (current && id) {
    if (current.running) {
      (current.queue ??= []).push({ text, ctx });
      update();
      return;
    }
    current.running = true;
    update();
    try {
      await call('chat_send', { chat: id, message: text, ctx, ...runOpts() });
    } catch (e) {
      current.running = false;
      update();
      throw e;
    }
  } else {
    const title = text.trim().split('\n')[0].slice(0, 40);
    const nid = await call<string>('chat_start', { title, message: text, ctx, ...runOpts() });
    const existing = S.chats.get(nid);
    if (existing) existing.title = title;
    else S.chats.set(nid, { title, running: true, events: [] });
    S.active = nid;
  }
  S.minimized = false;
  update();
}

/** The run ended: sends the next waiting message. After a stop or a failure they wait for the user. */
export function nextInQueue(id: string) {
  const c = S.chats.get(id);
  const m = c?.ok !== false ? c?.queue?.shift() : undefined;
  if (!c || !m) return;
  c.running = true;
  update();
  call('chat_send', { chat: id, message: m.text, ctx: m.ctx, ...runOpts() }).catch(() => { c.running = false; c.queue!.unshift(m); update(); });
}

export async function closeChat(id: string | null) {
  if (id && id !== 'new') { await call('chat_close', { chat: id }); S.chats.delete(id); }
  if (S.active === id) S.active = null;
  update();
}

export async function setWeb(on: boolean) {
  if (!(await call('set_web', { on }).then(() => true, () => false))) return;
  S.D!.web = on;
  update();
}

export async function setWatchCode(on: boolean) {
  if (!(await call('set_watch_code', { on }).then(() => true, () => false))) return;
  S.D!.watch_code = on;
  update();
}

/** The write tools whose target the page shows while the agent works on it. */
const WRITE_TOOLS = ['write_text', 'write_table', 'write_diagram', 'write_code', 'set_render_type', 'add_block', 'generate_table'];
/** Follows a chat's tool calls: a write marks its block as about to change, its answer clears the mark. */
export function trackWriting(chat: string, ev: ChatEvent): boolean {
  if (ev.kind === 'writing' && ev.block) { S.writing[chat] = { block: ev.block, add: !!ev.add }; return true; }
  if (ev.kind === 'tool' && ev.name && WRITE_TOOLS.includes(ev.name)) {
    const target = ev.args?.[ev.name === 'add_block' ? 'after' : 'block_id'];
    if (typeof target === 'string') { S.writing[chat] = { block: target, add: ev.name === 'add_block' }; return true; }
  }
  if ((ev.kind === 'tool_result' || ev.kind === 'done') && S.writing[chat]) { delete S.writing[chat]; return true; }
  return false;
}
/** How the agent works on a block now: changes it, adds one after it, or neither. */
export const writingOn = (id: string) => Object.values(S.writing).find((w) => w.block === id) ?? null;

/** Opens the code viewer at a file and line. */
export function openCode(path: string, line?: number | null) {
  S.dialog = { kind: 'code', path, line: line ?? undefined };
  update();
}

// The code links of each block, by block and rev, so a block is asked for once until it changes.
const refCache = new Map<string, Promise<CodeRef[]>>();
/** Where each code link of a block points: name, file and line (code_refs). */
export function codeRefs(block: string, rev: number): Promise<CodeRef[]> {
  const key = block + ':' + rev;
  let p = refCache.get(key);
  if (!p) { p = invoke<CodeRef[]>('code_refs', { block }).catch(() => []); refCache.set(key, p); }
  return p;
}

/** Chips of linked code under each block: on unless the user turned them off. One setting for every
    project, kept in this browser. */
export const showCodeRefs = () => localStorage.getItem('code-chips') !== '0';
export function setShowCodeRefs(on: boolean) {
  if (on) localStorage.removeItem('code-chips'); else localStorage.setItem('code-chips', '0');
  update();
}
