// The archeture window.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  S, LABEL, RICH_TYPES, TEXT_TYPES, block, call, clearSelection, closeMenus, finishEdit, invoke, listen,
  openCompose, openMenu, pushCtx, refreshThreads, reload, scheduleReload, selectBlock, sendMessage, setBlock,
  showComposer, startEdit, toast, update, useStore,
} from './state.js';
import { Doc, Outline } from './Doc.jsx';
import { Comments, openThreads } from './Comments.jsx';
import { Chat, Tabs } from './Chat.jsx';

/// Positions `children` at a viewport rect: above it (selection bar) or below it (menus).
function Floating({ rect, above, beside, className, id, label, role, children, onMouseDown }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !rect) return;
    const anchor = beside ? { left: rect.right, top: rect.top, bottom: rect.top } : rect;
    const top = above ? anchor.top + window.scrollY - el.offsetHeight - 6 : (anchor.bottom ?? anchor.top) + window.scrollY + 4;
    el.style.top = Math.max(window.scrollY + 60, top) + 'px';
    el.style.left = Math.min(window.innerWidth - el.offsetWidth - 10, Math.max(10, anchor.left + window.scrollX)) + 'px';
  });
  return <div ref={ref} className={className} id={id} role={role} aria-label={label} onMouseDown={onMouseDown}>{children}</div>;
}

function Item({ label, right, disabled, onSelect }) {
  return (
    <div role="menuitem" aria-disabled={disabled ? 'true' : undefined}
      onClick={(e) => { e.stopPropagation(); if (!disabled) { closeMenus(); onSelect(); } }}>
      {label}{right ? <span>{right}</span> : null}
    </div>
  );
}

function BlockMenu({ id, rect }) {
  const b = block(id);
  const ref = useRef(null);
  if (!b) return null;
  const replace = async (cmd, args) => { setBlock(await call(cmd, args)); update(); };
  return (
    <Floating className="menu" id="blockmenu" role="menu" label="Block actions" rect={rect}>
      <div ref={ref}>
        <div className="menu-head">Block · {id} · {b.render_as}</div>
        <Item label="Ask agent" onSelect={() => { S.ctx.blocks = [id]; pushCtx(); openCompose(); }} />
        <Item label="Insert block below" onSelect={async () => { const nid = await call('insert_block', { after: id, renderAs: 'prose' }); await reload(); startEdit(nid); }} />
        <Item label="Comment" onSelect={() => showComposer(id, null)} />
        <Item label="Highlight" disabled={!TEXT_TYPES.includes(b.render_as) || RICH_TYPES.includes(b.render_as) || !b.content}
          onSelect={() => replace('highlight_range', { id, rev: b.rev, start: 0, end: b.content.length })} />
        <div role="menuitem" onClick={(e) => { e.stopPropagation(); openMenu({ kind: 'turn', id, rect: ref.current.parentElement.getBoundingClientRect(), beside: true }); }}>
          Turn into<span>›</span>
        </div>
        <Item label="Regenerate from graph" disabled={!b.generator} onSelect={() => replace('regenerate', { id })} />
        <hr />
        <Item label="Copy block link" onSelect={() => navigator.clipboard.writeText(`archeture://${S.D.project}#${id}`).then(() => toast('Copied the block link.'))} />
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

function TurnMenu({ id, rect, beside }) {
  const b = block(id);
  if (!b) return null;
  return (
    <Floating className="menu" id="turnmenu" role="menu" label="Turn into" rect={rect} beside={beside}>
      <div className="menu-head">Turn into · keeps content</div>
      {S.D.render_types.map((t) => (
        <Item key={t} label={LABEL[t] || t} right={t === b.render_as ? '✓' : ''}
          onSelect={async () => { setBlock(await call('turn_into', { id, rev: block(id).rev, renderAs: t })); update(); }} />
      ))}
    </Floating>
  );
}

function SelBar({ rect }) {
  const act = async (a) => {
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
      const b = block(t.block);
      setBlock(await call('highlight_range', { id: t.block, rev: b.rev, start: t.start, end: t.end }));
      update();
    }
  };
  return (
    <Floating className="selbar" id="selbar" role="toolbar" label="Selection actions" rect={rect} above onMouseDown={(e) => e.preventDefault()}>
      {[['ask', 'Ask agent'], ['comment', 'Comment'], ['highlight', 'Highlight'], ['rewrite', 'Rewrite'], ['turn', 'Turn into']].map(([a, l]) => (
        <button key={a} data-act={a} onClick={() => act(a)}>{l}</button>
      ))}
    </Floating>
  );
}

function Header() {
  const none = S.D?.no_project;
  const running = [...S.chats.values()].filter((c) => c.running).length;
  const exportAs = async (kind) => {
    closeMenus();
    toast('Exporting…', 60000);
    const path = await call('export', { kind });
    toast(`Wrote ${path}`, 8000);
  };
  return (
    <header className="top">
      <b>archeture</b>
      <span className="muted" id="docname">/ {none ? '' : `${S.D?.project ?? ''} · `}Software Architecture Document</span>
      <div className="grow" />
      {!none && S.D && (
        <>
          <span className="pill"><span className="muted">Agent</span> <b id="agent">{S.D.agent_name}</b> <span className="muted" id="running">{running ? `· ${running} running` : ''}</span></span>
          <button id="validate" onClick={async () => {
            const issues = await call('validate');
            S.panel = { title: issues.length ? `${issues.length} issues` : 'No issues', issues };
            update();
          }}>Validate</button>
          <div className="menu-anchor">
            <button id="export" onClick={(e) => { e.stopPropagation(); openMenu(S.menu?.kind === 'export' ? null : { kind: 'export' }); }}>Export</button>
            {S.menu?.kind === 'export' && (
              <div className="menu" id="export-menu" role="menu">
                <div role="menuitem" onClick={() => exportAs('pdf')}>PDF</div>
                <div role="menuitem" onClick={() => exportAs('md')}>Markdown</div>
                <div role="menuitem" onClick={() => exportAs('html')}>HTML</div>
              </div>
            )}
          </div>
        </>
      )}
    </header>
  );
}

function Start() {
  const [busy, setBusy] = useState('');
  const open = async () => {
    const path = await call('pick_folder');
    if (!path) return;
    setBusy(`Opening ${path}. Indexing a new project can take a minute.`);
    try {
      await call('open_project', { path });
      await reload();
    } finally {
      setBusy('');
    }
  };
  return (
    <section className="start" id="start">
      <h1>archeture</h1>
      <p>Open the project folder that you want to document. If the folder has no document yet, archeture indexes the code and creates <code>.archeture/</code> in it.</p>
      <button id="open-folder" disabled={!!busy} onClick={open}>Open folder…</button>
      <p className="muted" id="start-status">{busy}</p>
    </section>
  );
}

function Panel({ title, issues }) {
  const go = (i) => {
    const blk = i.match(/blk_[0-9a-z]+/);
    const sec = i.match(/§([0-9A-Z.]+)/);
    const s = sec && S.D.sections.find((x) => x.num === sec[1]);
    (blk ? document.getElementById(blk[0]) : s && document.getElementById('sec-' + s.id))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  return (
    <div className="panel" id="panel">
      <div className="panel-head"><b id="panel-title">{title}</b><div className="grow" />
        <button id="panel-close" aria-label="Close" onClick={() => { S.panel = null; update(); }}><X size={16} className="icon" /></button>
      </div>
      <div id="panel-body">{issues.map((i, n) => <div className="issue" key={n} onClick={() => go(i)}>{i}</div>)}</div>
    </div>
  );
}

/// Global listeners: Tauri events from Rust, outside clicks, Escape.
function useListeners() {
  useEffect(() => {
    reload();
    const unlisten = [
      listen('chat', ({ payload }) => {
        const { chat, ev } = payload;
        let c = S.chats.get(chat);
        if (!c) { c = { title: 'Chat', running: true, events: [] }; S.chats.set(chat, c); }
        if (c.events) c.events.push(ev);
        if (ev.kind === 'done') { c.running = false; c.ok = ev.ok; }
        update();
      }),
      listen('block', async ({ payload: id }) => {
        if (!block(id)) { scheduleReload(); return; }
        const nb = await invoke('get_block', { id }).catch(() => null);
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
    const onClick = (e) => { if (!e.target.closest('.menu') && !e.target.closest('#export')) closeMenus(); };
    // A click outside the blocks clears the selection. Places that act on the selection keep it.
    const onDown = (e) => {
      if (e.target.closest('.block, .menu, .selbar, .chat, .thread, .composer, .tabs, .panel, .top, .bn-container, [class*="mantine-"]')) return;
      if (S.ctx.blocks.length || S.ctx.text.length) clearSelection();
    };
    const onKey = (e) => {
      if (e.key !== 'Escape' || S.editing) return;
      closeMenus();
      if (S.selbar || S.ctx.blocks.length) { S.selbar = null; if (S.ctx.blocks.length) selectBlock(S.ctx.blocks[0], false); else update(); }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      unlisten.forEach((p) => p.then((f) => f?.()));
      document.removeEventListener('click', onClick);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
}

export function App() {
  useStore();
  useListeners();
  if (!S.D) return <Header />;
  if (S.D.no_project) return <><Header /><Start /></>;
  return (
    <>
      <Header />
      <div className={'layout' + (openThreads().length ? '' : ' no-comments')} id="layout">
        <Outline />
        <Doc />
        <Comments />
      </div>
      {S.selbar && <SelBar rect={S.selbar.rect} />}
      {S.menu?.kind === 'block' && <BlockMenu id={S.menu.id} rect={S.menu.rect} />}
      {S.menu?.kind === 'turn' && <TurnMenu id={S.menu.id} rect={S.menu.rect} beside={S.menu.beside} />}
      <Chat />
      <Tabs />
      {S.panel && <Panel {...S.panel} />}
      {S.toast && <div className="toast" id="toast" role="status">{S.toast}</div>}
    </>
  );
}
