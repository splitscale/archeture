// Outline and document column.
import { useEffect, useRef } from 'react';
import { ArrowUp, GripVertical, Plus } from 'lucide-react';
import {
  S, RICH_TYPES, block, call, editArea, finishEdit, openMenu, pushCtx, refreshThreads,
  reload, resolveConflict, rich, selectBlock, startEdit, update,
} from './state.js';
import { RichBlock } from './RichEditor.jsx';

function sectionStatus(s) {
  if (!s.blocks.length) return null;
  if (s.blocks.some((b) => b.status === 'stale')) return 'stale';
  if (s.blocks.every((b) => b.status === 'empty')) return 'empty';
  return 'draft';
}

const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/// Nested ordered list: "4.1" goes under "4". Numbers stay text, because "A" is not a CSS counter.
export function Outline() {
  const tree = [];
  const stack = [{ depth: -1, children: tree }];
  for (const s of S.D.sections) {
    if (!s.num) continue;
    const depth = s.num.split('.').length - 1;
    while (stack[stack.length - 1].depth >= depth) stack.pop();
    const node = { s, children: [] };
    stack[stack.length - 1].children.push(node);
    stack.push({ depth, children: node.children });
  }
  const list = (nodes) => (
    <ol>
      {nodes.map(({ s, children }) => {
        const st = sectionStatus(s);
        return (
          <li key={s.id}>
            <a className={st ? 'st-' + st : undefined} title={st ? `Status: ${st}` : undefined} href={'#sec-' + s.id}
              onClick={(e) => { e.preventDefault(); scrollTo('sec-' + s.id); }}>
              {s.num} {s.title}
            </a>
            {children.length > 0 && list(children)}
          </li>
        );
      })}
    </ol>
  );
  return <nav className="outline" aria-label="Outline" id="outline">{list(tree)}</nav>;
}

/// "4.1 Context view" -> {vp, concerns}, from the §3 table.
function viewpoints() {
  const s3 = S.D.sections.find((s) => s.num === '3');
  const out = {};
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

export function Doc() {
  const vps = viewpoints();
  return (
    <main>
      <article id="doc">
        <h1>Software Architecture Document</h1>
        {S.D.sections.map((s) => {
          const vp = vps[`${s.num} ${s.title}`];
          const H = s.num.includes('.') ? 'h3' : 'h2';
          return (
            <div key={s.id}>
              {s.num && <div className="sec-head" id={'sec-' + s.id}><H>{s.num} {s.title}</H></div>}
              {vp && <div className="viewpoint">Viewpoint: {vp.vp} · concerns framed: {vp.concerns}</div>}
              {s.num === '4' && <div className="viewpoint">One view for each viewpoint (IEEE 1016 design viewpoints)</div>}
              {s.num === '7' && <div className="viewpoint">Viewpoint: Security · method: STRIDE per element</div>}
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

function Block({ b }) {
  const isRich = RICH_TYPES.includes(b.render_as);
  const conflict = S.conflicts[b.id];
  const ref = useRef(null);
  const openBlockMenu = (rect) => { selectBlock(b.id, false); openMenu({ kind: 'block', id: b.id, rect }); };
  return (
    <>
      <div
        ref={ref}
        className={'block' + (S.ctx.blocks.includes(b.id) ? ' selected' : '')}
        id={b.id}
        onContextMenu={(e) => { e.preventDefault(); openBlockMenu({ left: e.clientX, top: e.clientY, bottom: e.clientY }); }}
        onDragOver={(e) => { if (!e.dataTransfer.types.includes(DRAG)) return; e.preventDefault(); ref.current.classList.add('drop-before'); }}
        onDragLeave={() => ref.current.classList.remove('drop-before')}
        onDrop={async (e) => {
          if (!e.dataTransfer.types.includes(DRAG)) return;
          e.preventDefault();
          ref.current.classList.remove('drop-before');
          const id = e.dataTransfer.getData(DRAG);
          if (id && id !== b.id && block(id)) { await call('move_block', { id, section: b.section, before: b.id }); await reload(); }
        }}
      >
        {!(isRich && rich.has(b.id)) && (
          <div className="handle">
            <button title="Insert a block below" aria-label="Insert a block below"
              onClick={async () => { const id = await call('insert_block', { after: b.id, renderAs: 'prose' }); await reload(); startEdit(id); }}>
              <Plus size={16} className="icon" />
            </button>
            <button title="Select, drag, or open the block menu" aria-label="Block menu" draggable="true"
              onDragStart={(e) => e.dataTransfer.setData(DRAG, b.id)}
              onClick={(e) => { e.stopPropagation(); selectBlock(b.id, e.shiftKey); openMenu({ kind: 'block', id: b.id, rect: e.currentTarget.getBoundingClientRect() }); }}>
              <GripVertical size={16} className="icon" />
            </button>
          </div>
        )}
        {isRich ? (
          <div className={'body rich rt-' + b.render_as + (rich.has(b.id) ? ' rich-mounted' : '')}><RichBlock block={b} /></div>
        ) : S.editing === b.id ? (
          <SourceEditor b={b} />
        ) : (
          <SourceBody b={b} />
        )}
        {conflict && <ConflictBar id={b.id} fresh={conflict.fresh} />}
      </div>
      {S.composer?.block === b.id && <Composer />}
    </>
  );
}

function SourceBody({ b }) {
  if (!b.html) {
    return <div className={'body empty-hint rt-' + b.render_as} onClick={() => startEdit(b.id)}>Empty. Click to write, or ask the agent.</div>;
  }
  return (
    <div
      className={'body rt-' + b.render_as}
      // Rendered in Rust: comrak with raw HTML off, or merman SVG.
      dangerouslySetInnerHTML={{ __html: b.html }}
      onClick={(e) => { if (!window.getSelection().toString() && !e.target.closest('a')) startEdit(b.id); }}
      onMouseUp={() => setTimeout(() => onRenderedSelection(b), 0)}
    />
  );
}

function onRenderedSelection(b) {
  const sel = window.getSelection();
  const q = sel.toString().trim();
  if (!q || !sel.rangeCount || !document.getElementById(b.id)?.contains(sel.anchorNode)) return;
  const start = b.content.indexOf(q); // UTF-16 offsets, as the backend expects
  S.ctx.text = [{ block: b.id, start: start >= 0 ? start : null, end: start >= 0 ? start + q.length : null, quote: q }];
  S.selbar = { rect: sel.getRangeAt(0).getBoundingClientRect() };
  pushCtx();
}

function SourceEditor({ b }) {
  const ta = useRef(null);
  const info = useRef(null);
  const fit = () => { const t = ta.current; t.style.height = 'auto'; t.style.height = Math.max(60, t.scrollHeight + 2) + 'px'; };
  useEffect(() => {
    editArea.current = ta.current;
    ta.current.value = b.content;
    fit();
    ta.current.focus();
    return () => { if (editArea.current === ta.current) editArea.current = null; };
  }, []);
  const onSel = () => {
    const t = ta.current;
    const s = t.selectionStart, e = t.selectionEnd;
    const before = t.value.slice(0, s);
    const line = before.split('\n').length, col = s - before.lastIndexOf('\n');
    info.current.textContent = `caret · Ln ${line}, Col ${col}`;
    S.ctx.caret = { block: b.id, line, col };
    if (e > s) {
      S.ctx.text = [{ block: b.id, start: s, end: e, quote: t.value.slice(s, e) }];
      S.selbar = { rect: t.getBoundingClientRect() };
    } else S.selbar = null;
    pushCtx();
  };
  return (
    <div className="edit-box">
      <textarea ref={ta} className="editor" aria-label={`Edit block ${b.id}`} spellCheck={b.render_as === 'prose'}
        onInput={fit} onKeyUp={onSel} onClick={onSel} onSelect={onSel}
        onKeyDown={(e) => {
          if (e.key === 'Escape') finishEdit(b.id, true);
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') ta.current.blur();
        }}
        onBlur={() => setTimeout(() => { if (S.editing === b.id && document.activeElement !== ta.current) finishEdit(b.id); }, 150)} />
      <div className="caret-info" ref={info} />
      <div className="conflict">{S.editNote}</div>
    </div>
  );
}

function ConflictBar({ id, fresh }) {
  return (
    <div className="rich-conflict" role="alert">
      <span>{fresh.origin === 'user' ? 'This block' : 'The agent'} changed this block (rev {fresh.rev}) while you typed.</span>
      <button onClick={() => resolveConflict(id, true)}>Keep my text</button>
      <button onClick={() => resolveConflict(id, false)}>Use the new text</button>
    </div>
  );
}

function Composer() {
  const input = useRef(null);
  const { block: id, t } = S.composer;
  useEffect(() => input.current?.focus(), []);
  const submit = async () => {
    const text = input.current.value.trim();
    if (!text) return;
    await call('add_comment', { block: id, quote: t ? t.quote : '', start: t ? t.start : null, end: t ? t.end : null, text });
    S.composer = null;
    update();
    refreshThreads();
  };
  return (
    <div className="composer">
      <span className="avatar" />
      <input ref={input} placeholder="Add a comment…" aria-label="Add a comment"
        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') { S.composer = null; update(); } }} />
      <button aria-label="Submit comment" title="Submit comment" onClick={submit}><ArrowUp size={16} className="icon" /></button>
    </div>
  );
}

