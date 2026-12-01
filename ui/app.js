// archeture window. Plain DOM, no framework. Rust renders Markdown and diagrams to HTML.
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e[k] = v;
    else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined) e.append(k);
  return e;
}

let D = null; // last load()
const blocks = new Map();
let ctx = { blocks: [], text: [], caret: null };
let chips = [];
let editing = null;
let needReload = false;
const chats = new Map(); // id -> { title, running, ok, events }
let active = null; // chat id, 'new', or null
let minimized = false;

const LABEL = { prose: 'Prose', table: 'Table', diagram: 'Diagram', sequence: 'Sequence', code: 'Code', adr: 'ADR', rows: 'Rows', cards: 'Cards', matrix: 'Matrix', deflist: 'Definition list', keyvalue: 'Key-value' };
// Block types edited in place with BlockNote (ui/vendor/editor.js). The rest keep the source editor.
const RICH_TYPES = ['prose', 'adr', 'rows', 'cards'];
// Resolves to the editor module, or null when ui/vendor/ was not built (then every block uses the source editor).
const editorModule = import('./vendor/editor.js').catch((e) => { console.warn('Rich editor not loaded:', e); return null; });
const rich = new Map(); // block id -> { handle, saveTimer, conflict }
let focusOnMount = null; // rich block to focus as soon as its editor mounts

const TEXT_TYPES = ['prose', 'table', 'adr', 'rows', 'cards', 'matrix', 'deflist', 'keyvalue'];

function sectionOf(id) { return D.sections.find((s) => s.id === id); }
function blockName(id) {
  const b = blocks.get(id);
  const s = b && sectionOf(b.section);
  if (s && !s.num) return s.title;
  return s ? `${s.num} ${(LABEL[b.render_as] || b.render_as).toLowerCase()}` : id;
}

function toast(msg, ms = 4000) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.add('hidden'), ms);
}
async function call(cmd, args = {}) {
  try { return await invoke(cmd, args); } catch (e) { toast(String(e), 7000); throw e; }
}

// ---------- document ----------

async function reload() {
  if (editing) { needReload = true; return; }
  D = await call('load');
  const none = !!D.no_project;
  $('start').classList.toggle('hidden', !none);
  ['layout', 'tabs'].forEach((x) => $(x).classList.toggle('hidden', none));
  document.querySelectorAll('.top .pill, #validate, #export').forEach((x) => x.classList.toggle('hidden', none));
  if (none) return;
  render();
}
let reloadTimer;
function scheduleReload() { clearTimeout(reloadTimer); reloadTimer = setTimeout(reload, 200); }

function render() {
  $('docname').textContent = `/ ${D.project} · Software Architecture Document`;
  $('agent').textContent = D.agent_name;
  for (const c of D.chats) if (!chats.has(c.id)) chats.set(c.id, { title: c.title, running: c.running, events: null });
  renderOutline();
  renderDoc();
  renderComments();
  renderTabs();
  renderChat();
}

function sectionStatus(s) {
  if (!s.blocks.length) return null;
  if (s.blocks.some((b) => blocks.get(b.id)?.status === 'stale')) return 'stale';
  if (s.blocks.every((b) => blocks.get(b.id)?.status === 'empty')) return 'empty';
  return 'draft';
}

/// Nested ordered list: "4.1" goes in the list under "4". Numbers stay text, because "A" is not a CSS counter.
function renderOutline() {
  const root = el('ol');
  const stack = [{ depth: -1, list: root }];
  for (const s of D.sections) {
    if (!s.num) continue;
    for (const b of s.blocks) blocks.set(b.id, b);
    const depth = s.num.split('.').length - 1;
    while (stack[stack.length - 1].depth >= depth) stack.pop();
    const parent = stack[stack.length - 1];
    if (!parent.list) parent.li.append((parent.list = el('ol'))); // first child: open a sublist
    const st = sectionStatus(s);
    const a = el('a', { class: st ? 'st-' + st : null, title: st ? `Status: ${st}` : null, href: '#sec-' + s.id, onclick: (e) => { e.preventDefault(); $('sec-' + s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, `${s.num} ${s.title}`);
    const li = el('li', {}, a);
    parent.list.append(li);
    stack.push({ depth, li, list: null });
  }
  $('outline').replaceChildren(root);
}

/// "4.1 Context view" -> {vp, concerns}, from the §3 table.
function viewpoints() {
  const s3 = D.sections.find((s) => s.num === '3');
  const out = {};
  if (!s3) return out;
  const rows = s3.blocks.map((b) => b.content).join('\n').split('\n').filter((l) => l.trim().startsWith('|') && !l.includes('---'))
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
  const head = (rows[0] || []).map((h) => h.toLowerCase());
  const iv = head.findIndex((h) => h === 'view'), ic = head.findIndex((h) => h.startsWith('concern'));
  for (const r of rows.slice(1)) if (iv >= 0 && r[iv]) out[r[iv]] = { vp: r[0], concerns: ic >= 0 ? r[ic] : '' };
  return out;
}

function renderDoc() {
  for (const id of [...rich.keys()]) destroyRich(id);
  const art = $('doc');
  art.replaceChildren(el('h1', {}, 'Software Architecture Document'));
  const vps = viewpoints();
  for (const s of D.sections) {
    if (s.num) {
      const h = el(s.num.includes('.') ? 'h3' : 'h2', {}, `${s.num} ${s.title}`);
      art.append(el('div', { class: 'sec-head', id: 'sec-' + s.id }, h));
    }
    const vp = vps[`${s.num} ${s.title}`];
    if (vp) art.append(el('div', { class: 'viewpoint' }, `Viewpoint: ${vp.vp} · concerns framed: ${vp.concerns}`));
    if (s.num === '4') art.append(el('div', { class: 'viewpoint' }, 'One view for each viewpoint (IEEE 1016 design viewpoints)'));
    if (s.num === '7') art.append(el('div', { class: 'viewpoint' }, 'Viewpoint: Security · method: STRIDE per element'));
    for (const b of s.blocks) { blocks.set(b.id, b); art.append(blockEl(b)); }
  }
}

function blockEl(b) {
  const wrap = el('div', { class: 'block' + (ctx.blocks.includes(b.id) ? ' selected' : ''), id: b.id });
  const add = el('button', { title: 'Insert a block below', 'aria-label': 'Insert a block below' }, icon('plus'));
  const grip = el('button', { title: 'Select, drag, or open the block menu', 'aria-label': 'Block menu', draggable: 'true' }, icon('grip-vertical'));
  add.onclick = async () => {
    const id = await call('insert_block', { after: b.id, renderAs: 'prose' });
    await reload();
    startEdit(id);
  };
  grip.onclick = (e) => {
    e.stopPropagation();
    selectBlock(b.id, e.shiftKey);
    showBlockMenu(b.id, grip.getBoundingClientRect());
  };
  wrap.oncontextmenu = (e) => {
    e.preventDefault();
    selectBlock(b.id, false);
    showBlockMenu(b.id, { left: e.clientX, bottom: e.clientY, top: e.clientY });
  };
  // A private data type, so drags from inside an editor (text, BlockNote blocks) never move archeture blocks.
  const DRAG = 'application/x-archeture-block';
  grip.ondragstart = (e) => e.dataTransfer.setData(DRAG, b.id);
  wrap.ondragover = (e) => { if (!e.dataTransfer.types.includes(DRAG)) return; e.preventDefault(); wrap.classList.add('drop-before'); };
  wrap.ondragleave = () => wrap.classList.remove('drop-before');
  wrap.ondrop = async (e) => {
    if (!e.dataTransfer.types.includes(DRAG)) return;
    e.preventDefault();
    wrap.classList.remove('drop-before');
    const id = e.dataTransfer.getData(DRAG);
    if (id && id !== b.id && blocks.has(id)) { await call('move_block', { id, section: b.section, before: b.id }); await reload(); }
  };
  wrap.append(el('div', { class: 'handle' }, add, grip), bodyEl(b));
  return wrap;
}

function bodyEl(b) {
  if (RICH_TYPES.includes(b.render_as)) return richBodyEl(b);
  const body = el('div', { class: 'body rt-' + b.render_as });
  if (b.html) body.innerHTML = b.html; // Rendered in Rust: comrak with raw HTML off, or merman SVG.
  else { body.classList.add('empty-hint'); body.textContent = 'Empty. Click to write, or ask the agent.'; }
  body.onclick = (e) => {
    if (window.getSelection().toString() || e.target.closest('a')) return;
    startEdit(b.id);
  };
  body.onmouseup = () => setTimeout(() => onRenderedSelection(b.id), 0);
  return body;
}

/// An always-editable BlockNote body. Shows the Rust HTML until the editor module has loaded.
function richBodyEl(b) {
  const body = el('div', { class: 'body rich rt-' + b.render_as });
  if (b.html) body.innerHTML = b.html;
  const host = el('div', { class: 'rich-host' });
  editorModule.then(async (m) => {
    if (!m || !body.isConnected) {
      if (!m) { body.onclick = () => startEdit(b.id); }
      return;
    }
    const handle = await m.mountEditor(host, {
      markdown: b.content,
      onChange: (md) => scheduleRichSave(b.id, md),
      actions: [
        { id: 'ask', label: 'Ask agent', run: (q) => { setTextContext(b.id, q); openCompose(); } },
        { id: 'comment', label: 'Comment', run: (q) => showComposer(b.id, textRange(b.id, q)) },
        { id: 'rewrite', label: 'Rewrite', run: (q) => { setTextContext(b.id, q); sendMessage(`Rewrite the selected text in block ${b.id}. Keep the meaning.`); } },
      ],
      // One handle per rich block: BlockNote's. Its menu opens archeture's block menu.
      // Next tick: the click that chose this item would otherwise close the menu at once.
      onBlockMenu: (rect) => setTimeout(() => { selectBlock(b.id, false); showBlockMenu(b.id, rect || body.getBoundingClientRect()); }, 0),
    });
    destroyRich(b.id);
    rich.set(b.id, { handle, saveTimer: null, conflict: null });
    body.replaceChildren(host);
    body.classList.remove('empty-hint');
    body.classList.add('rich-mounted');
    if (focusOnMount === b.id) { focusOnMount = null; handle.focus(); }
  });
  return body;
}

function textRange(id, quote) {
  const start = (blocks.get(id)?.content || '').indexOf(quote);
  return { block: id, start: start >= 0 ? start : null, end: start >= 0 ? start + quote.length : null, quote };
}
function setTextContext(id, quote) {
  ctx.text = quote ? [textRange(id, quote)] : [];
  if (!ctx.blocks.includes(id) && !quote) ctx.blocks = [id];
  pushCtx();
}

function destroyRich(id) {
  const r = rich.get(id);
  if (!r) return;
  clearTimeout(r.saveTimer);
  r.handle.destroy();
  rich.delete(id);
}

/// Saves about a second after the last keystroke, with the block's rev.
function scheduleRichSave(id, md) {
  const r = rich.get(id);
  if (!r) return;
  clearTimeout(r.saveTimer);
  r.saveTimer = setTimeout(() => saveRich(id, md), 900);
}

async function saveRich(id, md, force = false) {
  const b = blocks.get(id);
  const r = rich.get(id);
  if (!b || !r || (r.conflict && !force)) return;
  try {
    const nb = await invoke('save_block', { id, rev: b.rev, content: md });
    blocks.set(id, nb); // keep the editor; only rev, content and status change
    const s = sectionOf(nb.section);
    if (s) { const i = s.blocks.findIndex((x) => x.id === id); if (i >= 0) s.blocks[i] = nb; }
    renderOutline();
  } catch (e) {
    if (!String(e).startsWith('Rev mismatch')) { toast(String(e), 7000); return; }
    const fresh = await invoke('get_block', { id }).catch(() => null);
    if (fresh) showRichConflict(id, fresh, md);
  }
}

/// The agent changed a block while the user typed in it. Nothing is lost until the user picks.
function showRichConflict(id, fresh, mine) {
  const r = rich.get(id);
  const wrap = $(id);
  if (!r || !wrap) return;
  r.conflict = fresh;
  wrap.querySelector('.rich-conflict')?.remove();
  const bar = el('div', { class: 'rich-conflict', role: 'alert' },
    el('span', {}, `${fresh.origin === 'user' ? 'This block' : 'The agent'} changed this block (rev ${fresh.rev}) while you typed.`),
    el('button', { onclick: () => { blocks.set(id, fresh); r.conflict = null; bar.remove(); saveRich(id, mine ?? r.handle.getMarkdown(), true); } }, 'Keep my text'),
    el('button', { onclick: () => { blocks.set(id, fresh); r.conflict = null; bar.remove(); r.handle.setMarkdown(fresh.content); } }, 'Use the new text'));
  wrap.append(bar);
}

function replaceBlock(b) {
  destroyRich(b.id);
  blocks.set(b.id, b);
  const s = sectionOf(b.section);
  if (s) { const i = s.blocks.findIndex((x) => x.id === b.id); if (i >= 0) s.blocks[i] = b; }
  const old = $(b.id);
  if (old) old.replaceWith(blockEl(b));
  renderOutline();
  layoutComments();
}

function startEdit(id) {
  if (RICH_TYPES.includes(blocks.get(id)?.render_as)) {
    // Rich blocks are always editable: put the caret in the editor now, or when it mounts.
    if (rich.has(id)) rich.get(id).handle.focus();
    else focusOnMount = id;
    return;
  }
  if (editing === id) return;
  if (editing) finishEdit(editing);
  const b = blocks.get(id);
  const wrap = $(id);
  if (!b || !wrap) return;
  const ta = el('textarea', { class: 'editor', spellcheck: b.render_as === 'prose' ? 'true' : 'false', 'aria-label': `Edit block ${id}` });
  ta.value = b.content;
  const info = el('div', { class: 'caret-info' });
  const note = el('div', { class: 'conflict' });
  const box = el('div', { class: 'edit-box' }, ta, info, note);
  wrap.querySelector('.body').replaceWith(box);
  editing = id;
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.max(60, ta.scrollHeight + 2) + 'px'; };
  fit();
  ta.focus();
  ta.oninput = fit;
  const sel = () => onTextareaSelection(id, ta, info);
  ta.onkeyup = sel; ta.onclick = sel; ta.onselect = sel;
  ta.onkeydown = (e) => {
    if (e.key === 'Escape') finishEdit(id, true);
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') ta.blur();
  };
  ta.onblur = () => setTimeout(() => { if (editing === id && document.activeElement !== ta) finishEdit(id); }, 150);
}

async function finishEdit(id, cancel = false) {
  const wrap = $(id);
  const ta = wrap && wrap.querySelector('textarea.editor');
  if (!ta || editing !== id) return;
  const b = blocks.get(id);
  if (!cancel && ta.value !== b.content) {
    try {
      const nb = await invoke('save_block', { id, rev: b.rev, content: ta.value });
      editing = null;
      replaceBlock(nb);
    } catch (e) {
      // Someone else changed the block. Keep the user's text, take the new rev, and let the user decide.
      const fresh = await invoke('get_block', { id }).catch(() => null);
      if (fresh) blocks.set(id, { ...fresh });
      wrap.querySelector('.conflict').textContent = String(e).startsWith('Rev mismatch')
        ? `The agent changed this block (now rev ${fresh?.rev}). Your text stays here. Save again to replace the new content, or press Escape to keep it.`
        : String(e);
      ta.focus();
      return;
    }
  } else {
    editing = null;
    replaceBlock(blocks.get(id));
  }
  hideSelbar();
  if (needReload) { needReload = false; reload(); }
}

// ---------- selection ----------

let ctxTimer;
function pushCtx() {
  chips = ctxChips();
  renderChips();
  clearTimeout(ctxTimer);
  ctxTimer = setTimeout(() => invoke('set_context', { ctx }).catch(() => {}), 200);
}

function selectBlock(id, add) {
  ctx.blocks = add ? [...new Set([...ctx.blocks, id])] : (ctx.blocks.length === 1 && ctx.blocks[0] === id ? [] : [id]);
  document.querySelectorAll('.block.selected').forEach((e) => e.classList.remove('selected'));
  ctx.blocks.forEach((b) => $(b)?.classList.add('selected'));
  pushCtx();
}

function onTextareaSelection(id, ta, info) {
  const s = ta.selectionStart, e = ta.selectionEnd;
  const before = ta.value.slice(0, s);
  const line = before.split('\n').length, col = s - before.lastIndexOf('\n');
  info.textContent = `caret · Ln ${line}, Col ${col}`;
  ctx.caret = { block: id, line, col };
  if (e > s) {
    ctx.text = [{ block: id, start: s, end: e, quote: ta.value.slice(s, e) }];
    showSelbar(ta.getBoundingClientRect());
  } else hideSelbar();
  pushCtx();
}

function onRenderedSelection(id) {
  const sel = window.getSelection();
  const q = sel.toString().trim();
  if (!q || !sel.rangeCount || !$(id)?.contains(sel.anchorNode)) return;
  const b = blocks.get(id);
  const start = b.content.indexOf(q); // UTF-16 offsets, as the backend expects.
  ctx.text = [{ block: id, start: start >= 0 ? start : null, end: start >= 0 ? start + q.length : null, quote: q }];
  showSelbar(sel.getRangeAt(0).getBoundingClientRect());
  pushCtx();
}

function place(node, rect, above) {
  node.classList.remove('hidden');
  const h = node.offsetHeight;
  const top = above ? rect.top + window.scrollY - h - 6 : (rect.bottom ?? rect.top) + window.scrollY + 4;
  node.style.top = Math.max(window.scrollY + 60, top) + 'px';
  node.style.left = Math.min(window.innerWidth - node.offsetWidth - 10, Math.max(10, rect.left + window.scrollX)) + 'px';
}
function showSelbar(rect) { place($('selbar'), rect, true); }
function hideSelbar() { $('selbar').classList.add('hidden'); }
function hideMenus() { ['blockmenu', 'turnmenu', 'export-menu'].forEach((m) => $(m).classList.add('hidden')); }

$('selbar').onmousedown = (e) => e.preventDefault(); // keep the editor focused
$('selbar').onclick = async (e) => {
  const act = e.target.dataset.act;
  const t = ctx.text[0];
  if (!act || !t) return;
  hideSelbar();
  if (act === 'ask') openCompose();
  if (act === 'comment') showComposer(t.block, t);
  if (act === 'rewrite') sendMessage(`Rewrite the selected text in block ${t.block}. Keep the meaning.`);
  if (act === 'turn') showTurnMenu(t.block, $('selbar').getBoundingClientRect());
  if (act === 'highlight') {
    if (t.start === null) { toast('This text spans formatting. Click the block and select it in the editor to highlight it.'); return; }
    if (editing === t.block) await finishEdit(t.block);
    const b = blocks.get(t.block);
    replaceBlock(await call('highlight_range', { id: t.block, rev: b.rev, start: t.start, end: t.end }));
  }
};

// ---------- menus ----------

function menuItem(label, fn, opts = {}) {
  return el('div', { role: 'menuitem', 'aria-disabled': opts.disabled ? 'true' : null, onclick: (e) => { e.stopPropagation(); if (!opts.disabled) { hideMenus(); fn(); } } }, label, opts.right ? el('span', {}, opts.right) : null);
}

function showBlockMenu(id, rect) {
  hideMenus();
  const b = blocks.get(id);
  const m = $('blockmenu');
  m.replaceChildren(
    el('div', { class: 'menu-head' }, `Block · ${id} · ${b.render_as}`),
    menuItem('Ask agent', () => { ctx.blocks = [id]; pushCtx(); openCompose(); }),
    menuItem('Insert block below', async () => { const nid = await call('insert_block', { after: id, renderAs: 'prose' }); await reload(); startEdit(nid); }),
    menuItem('Comment', () => showComposer(id, null)),
    menuItem('Highlight', async () => replaceBlock(await call('highlight_range', { id, rev: b.rev, start: 0, end: b.content.length })), { disabled: !TEXT_TYPES.includes(b.render_as) || RICH_TYPES.includes(b.render_as) || !b.content }),
    el('div', { role: 'menuitem', onclick: (e) => { e.stopPropagation(); showTurnMenu(id, m.getBoundingClientRect(), true); } }, 'Turn into', el('span', {}, '›')),
    menuItem('Regenerate from graph', async () => replaceBlock(await call('regenerate', { id })), { disabled: !b.generator }),
    el('hr'),
    menuItem('Copy block link', () => navigator.clipboard.writeText(`archeture://${D.project}#${id}`).then(() => toast('Copied the block link.'))),
    menuItem('Duplicate', async () => { await call('duplicate_block', { id }); reload(); }),
    menuItem('Delete', async () => {
      if (!confirm(`Delete block ${id}? You cannot undo this.`)) return;
      await call('delete_block', { id });
      ctx.blocks = ctx.blocks.filter((x) => x !== id);
      pushCtx();
      reload();
    }),
  );
  place(m, rect, false);
}

function showTurnMenu(id, rect, beside) {
  const b = blocks.get(id);
  const m = $('turnmenu');
  m.replaceChildren(el('div', { class: 'menu-head' }, 'Turn into · keeps content'),
    ...D.render_types.map((t) => menuItem(LABEL[t] || t, async () => replaceBlock(await call('turn_into', { id, rev: blocks.get(id).rev, renderAs: t })), { right: t === b.render_as ? '✓' : '' })));
  if (beside) place(m, { left: rect.right, top: rect.top, bottom: rect.top }, false);
  else place(m, rect, false);
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu') && !e.target.closest('#export')) hideMenus();
});
// A click outside the blocks clears the selection. Places that act on the selection keep it.
document.addEventListener('mousedown', (e) => {
  if (e.target.closest('.block, .menu, .selbar, .chat, .thread, .composer, .tabs, .panel, .top')) return;
  if (!ctx.blocks.length && !ctx.text.length) return;
  ctx.blocks = [];
  ctx.text = [];
  document.querySelectorAll('.block.selected').forEach((x) => x.classList.remove('selected'));
  hideSelbar();
  pushCtx();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !editing) { hideMenus(); hideSelbar(); if (ctx.blocks.length) selectBlock(ctx.blocks[0], false); }
});

// ---------- comments ----------

function showComposer(id, t) {
  document.querySelectorAll('.composer').forEach((c) => c.remove());
  const input = el('input', { placeholder: 'Add a comment…', 'aria-label': 'Add a comment' });
  const submit = async () => {
    const text = input.value.trim();
    if (!text) return;
    await call('add_comment', { block: id, quote: t ? t.quote : '', start: t ? t.start : null, end: t ? t.end : null, text });
    box.remove();
    refreshThreads();
  };
  const box = el('div', { class: 'composer' }, el('span', { class: 'avatar' }), input, el('button', { 'aria-label': 'Submit comment', title: 'Submit comment', onclick: submit }, icon('arrow-up')));
  input.onkeydown = (e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') box.remove(); };
  $(id).after(box);
  input.focus();
}

async function refreshThreads() {
  D.threads = await call('list_threads');
  renderComments();
}

function ago(at) {
  const s = Math.floor(Date.now() / 1000) - at;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return new Date(at * 1000).toLocaleDateString();
}

function renderComments() {
  const aside = $('comments');
  aside.replaceChildren();
  const open = D.threads.filter((t) => !t.resolved);
  // No open threads: the column takes no width, so the document gets the room.
  $('layout').classList.toggle('no-comments', !open.length);
  for (const t of open) {
    const first = t.messages[0];
    const sec = sectionOf(blocks.get(t.block)?.section || '');
    const where = t.quote ? `on "${t.quote.length > 40 ? t.quote.slice(0, 40) + '…' : t.quote}" · ${sec?.num ?? ''}` : `on ${blockName(t.block)}`;
    const who = (m) => (m.author === 'agent' ? 'Agent' : 'You');
    const reply = el('input', { placeholder: 'Reply…', 'aria-label': 'Reply' });
    reply.onkeydown = async (e) => {
      if (e.key === 'Enter' && reply.value.trim()) { await call('reply_comment', { thread: t.id, text: reply.value.trim() }); refreshThreads(); }
    };
    const pending = t.to_agent && t.messages[t.messages.length - 1].author === 'you';
    const card = el('div', { class: 'thread' + (pending ? ' agent-pending' : ''), 'data-block': t.block },
      el('div', { class: 'msg' }, el('div', { class: 'who' }, el('span', { class: 'avatar' }), el('b', {}, who(first)), el('span', { class: 'muted' }, ago(first.at)), el('div', { class: 'grow' }),
        el('button', { 'aria-label': 'Resolve', title: 'Resolve', onclick: async (e) => { e.stopPropagation(); await call('resolve_comment', { thread: t.id }); refreshThreads(); } }, icon('check')),
        el('button', { 'aria-label': 'Ask agent', title: 'Ask agent to answer', onclick: async (e) => { e.stopPropagation(); const id = await call('ask_agent_comment', { thread: t.id }); trackNewChat(id, `Comment on ${t.block}`); refreshThreads(); } }, icon('ellipsis')))),
      el('div', { class: 'on' }, where),
      el('div', { class: 'text' }, first.text),
      ...t.messages.slice(1).map((m) => el('div', { class: 'msg' }, el('div', { class: 'who' }, el('b', {}, who(m)), el('span', { class: 'muted' }, ago(m.at))), el('div', { class: 'text' }, m.text))),
      reply);
    card.onclick = (e) => { if (e.target !== reply) $(t.block)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    aside.append(card);
  }
  layoutComments();
}

/// Puts each thread next to its block, pushed down so threads never overlap.
function layoutComments() {
  const aside = $('comments');
  const base = aside.getBoundingClientRect().top;
  let y = 0;
  const cards = [...aside.children].map((c) => ({ c, top: ($(c.dataset.block)?.getBoundingClientRect().top ?? base) - base })).sort((a, b) => a.top - b.top);
  for (const { c, top } of cards) {
    y = Math.max(y, top);
    c.style.top = y + 'px';
    y += c.offsetHeight + 8;
  }
  aside.style.minHeight = y + 'px';
}
window.addEventListener('resize', layoutComments);

// ---------- agent chat ----------

function ctxChips() {
  const out = [];
  for (const b of ctx.blocks) out.push({ type: 'block', key: 'b' + b, label: `▣ ${blockName(b)}` });
  for (const t of ctx.text) {
    const q = t.quote.length > 24 ? t.quote.slice(0, 24) + '…' : t.quote;
    out.push({ type: 'text', key: 't' + t.block + t.start, label: `❝ "${q}" · ${sectionOf(blocks.get(t.block)?.section || '')?.num ?? ''}`, t });
  }
  if (ctx.caret) out.push({ type: 'caret', key: 'c', label: `| caret · ${sectionOf(blocks.get(ctx.caret.block)?.section || '')?.num ?? ''} · Ln ${ctx.caret.line}, Col ${ctx.caret.col}` });
  return out;
}
function chipsCtx() {
  return {
    blocks: chips.filter((c) => c.type === 'block').map((c) => c.key.slice(1)),
    text: chips.filter((c) => c.type === 'text').map((c) => c.t),
    caret: chips.some((c) => c.type === 'caret') ? ctx.caret : null,
  };
}
function renderChips() {
  $('chips').replaceChildren(...chips.map((c) => el('span', { class: 'chip' + (c.type === 'caret' ? ' caret' : '') }, c.label,
    el('button', { 'aria-label': 'Remove from context', title: 'Remove from context', onclick: () => { chips = chips.filter((x) => x !== c); renderChips(); } }, icon('x', 12)))));
}

function openCompose() {
  active = 'new';
  minimized = false;
  chips = ctxChips();
  renderChat();
  $('chat-text').focus();
}

function trackNewChat(id, title) {
  if (!chats.has(id)) chats.set(id, { title, running: true, events: [] });
  active = id;
  minimized = false;
  renderTabs();
  renderChat();
}

async function sendMessage(text) {
  if (!text.trim()) return;
  const c = chipsCtx();
  if (active === null || active === 'new' || !chats.has(active)) {
    const title = text.trim().slice(0, 40);
    const id = await call('chat_start', { title, message: text, ctx: c });
    if (!chats.has(id)) chats.set(id, { title, running: true, events: [] });
    else chats.get(id).title = title;
    active = id;
  } else {
    await call('chat_send', { chat: active, message: text, ctx: c });
    chats.get(active).running = true;
  }
  minimized = false;
  renderTabs();
  renderChat();
}

$('chat-send').onclick = () => { const t = $('chat-text'); sendMessage(t.value).then(() => { t.value = ''; }); };
$('chat-text').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('chat-send').click(); } };
$('chat-min').onclick = () => { minimized = true; renderChat(); };
$('chat-exp').onclick = () => {
  const big = $('chat').classList.toggle('expanded');
  $('chat-exp').replaceChildren(icon(big ? 'minimize-2' : 'maximize-2'));
  $('chat-exp').setAttribute('aria-label', big ? 'Restore size' : 'Expand');
};
$('chat-stop').onclick = () => active && call('chat_stop', { chat: active });
$('chat-close').onclick = async () => {
  if (active && active !== 'new') { await call('chat_close', { chat: active }); chats.delete(active); }
  active = null;
  renderTabs();
  renderChat();
};

function shortArgs(a) {
  if (!a || typeof a !== 'object') return '';
  return Object.entries(a).filter(([k]) => !['markdown', 'mermaid', 'rows', 'src', 'context', 'decision', 'rationale', 'consequences'].includes(k))
    .map(([k, v]) => `${k}: ${String(typeof v === 'object' ? JSON.stringify(v) : v).slice(0, 40)}`).join(', ');
}

async function renderChat() {
  const box = $('chat');
  if (!active || minimized) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const c = active === 'new' ? { title: 'New chat', running: false, events: [] } : chats.get(active);
  if (!c) { active = null; box.classList.add('hidden'); return; }
  if (c.events === null) { c.events = []; c.events = await call('chat_events', { chat: active }); }
  $('chat-title').textContent = c.title;
  $('chat-status').textContent = c.running ? '◉ running' : (c.ok === false ? '✕ failed' : (c.events.length ? '✓ done' : ''));
  $('chat-stop').classList.toggle('hidden', !c.running);
  const log = $('chat-log');
  log.replaceChildren();
  let tools = null;
  const lines = new Map();
  for (const ev of c.events) {
    if (ev.kind !== 'tool' && ev.kind !== 'tool_result') tools = null;
    if (ev.kind === 'user') {
      const x = ev.context || {};
      const parts = [...(x.blocks || []).map((b) => `▣ ${blockName(b)}`), ...(x.text || []).map((t) => `❝ ${t.quote.slice(0, 20)}…`), ...(x.caret ? ['| caret'] : [])];
      log.append(el('div', { class: 'm-user' }, el('div', { class: 'ctx' }, ['You', ...parts].join(' · ')), ev.text));
    } else if (ev.kind === 'text' && ev.text) {
      const body = el('div', { class: 'md' });
      if (ev.html) body.innerHTML = ev.html; // Rendered in Rust by comrak with raw HTML off.
      else body.textContent = ev.text;
      log.append(el('div', { class: 'm-agent' }, el('div', { class: 'muted' }, 'Agent'), body));
    } else if (ev.kind === 'tool') {
      if (!tools) { tools = el('div', { class: 'm-tools' }); log.append(tools); }
      const line = el('div', {}, `◉ ${ev.name}(${shortArgs(ev.args)})`);
      lines.set(ev.id, { line, ev });
      tools.append(line);
    } else if (ev.kind === 'tool_result') {
      const l = lines.get(ev.id);
      if (l) {
        l.line.textContent = `${ev.ok ? '✓' : '✕'} ${l.ev.name}(${shortArgs(l.ev.args)})`;
        if (!ev.ok) { l.line.classList.add('fail'); l.line.title = ev.text; }
      }
    } else if (ev.kind === 'done') {
      log.append(el('div', { class: 'm-done' + (ev.ok ? '' : ' fail') }, ev.ok ? '✓ Done' : `✕ ${ev.text || 'The run failed.'}`));
    }
  }
  log.scrollTop = log.scrollHeight;
  renderChips();
}

function renderTabs() {
  const n = [...chats.values()].filter((c) => c.running).length;
  $('running').textContent = n ? `· ${n} running` : '';
  const tabs = $('tabs');
  tabs.replaceChildren(...[...chats.entries()].map(([id, c]) => el('div', { class: 'tab' + (id === active && !minimized ? ' active' : ''), onclick: () => { active = id; minimized = false; renderTabs(); renderChat(); } },
    el('span', { class: 'st', title: c.running ? 'Running' : (c.ok === false ? 'Failed' : 'Done') }, icon(c.running ? 'circle-dot' : (c.ok === false ? 'circle-x' : 'check'), 14)), el('span', { class: 't', title: c.title }, c.title),
    el('button', { 'aria-label': `Close ${c.title}`, onclick: async (e) => { e.stopPropagation(); await call('chat_close', { chat: id }); chats.delete(id); if (active === id) active = null; renderTabs(); renderChat(); } }, icon('x', 14)))),
  el('button', { onclick: openCompose }, '+ New chat'));
}

listen('chat', ({ payload }) => {
  const { chat, ev } = payload;
  let c = chats.get(chat);
  if (!c) { c = { title: 'Chat', running: true, events: [] }; chats.set(chat, c); }
  if (c.events) c.events.push(ev);
  if (ev.kind === 'done') { c.running = false; c.ok = ev.ok; }
  renderTabs();
  if (chat === active) renderChat();
});

// ---------- live updates from the agent and other processes ----------

listen('block', async ({ payload: id }) => {
  if (!blocks.has(id)) { scheduleReload(); return; }
  const nb = await invoke('get_block', { id }).catch(() => null);
  const old = blocks.get(id);
  if (!nb || (old && nb.rev === old.rev)) return;
  const r = rich.get(id);
  if (r && RICH_TYPES.includes(nb.render_as) && nb.render_as === old?.render_as) {
    // Typing in it: ask. Not typing: take the new text in place, without rebuilding the editor.
    if ($(id)?.contains(document.activeElement)) showRichConflict(id, nb);
    else { blocks.set(id, nb); r.handle.setMarkdown(nb.content); renderOutline(); }
    return;
  }
  if (editing === id) {
    const note = $(id)?.querySelector('.conflict');
    if (note) note.textContent = `Changed by ${nb.origin} (rev ${nb.rev}) while you edit. Your save will ask before it replaces that change.`;
    return;
  }
  replaceBlock(nb);
});
listen('outline', scheduleReload);
listen('comments', () => refreshThreads());

// ---------- header ----------

$('export').onclick = (e) => { e.stopPropagation(); const m = $('export-menu'); m.classList.toggle('hidden'); };
$('export-menu').onclick = async (e) => {
  const kind = e.target.dataset.kind;
  if (!kind) return;
  hideMenus();
  toast('Exporting…', 60000);
  const path = await call('export', { kind });
  toast(`Wrote ${path}`, 8000);
};
$('validate').onclick = async () => {
  const issues = await call('validate');
  $('panel-title').textContent = issues.length ? `${issues.length} issues` : 'No issues';
  $('panel-body').replaceChildren(...issues.map((i) => el('div', { class: 'issue', onclick: () => {
    const blk = i.match(/blk_[0-9a-z]+/);
    const sec = i.match(/§([0-9A-Z.]+)/);
    const s = sec && D.sections.find((x) => x.num === sec[1]);
    (blk ? $(blk[0]) : s && $('sec-' + s.id))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } }, i)));
  $('panel').classList.remove('hidden');
};
$('panel-close').onclick = () => $('panel').classList.add('hidden');

$('open-folder').onclick = async () => {
  const path = await call('pick_folder');
  if (!path) return;
  $('open-folder').disabled = true;
  $('start-status').textContent = `Opening ${path}. Indexing a new project can take a minute.`;
  try {
    await call('open_project', { path });
    await reload();
  } finally {
    $('open-folder').disabled = false;
    $('start-status').textContent = '';
  }
};

reload();
