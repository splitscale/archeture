// Comment threads, each placed beside its block.
import { useLayoutEffect, useRef } from 'react';
import { Check, Ellipsis } from 'lucide-react';
import { S, block, blockName, call, refreshThreads, sectionOf, trackNewChat } from './state.js';

function ago(at) {
  const s = Math.floor(Date.now() / 1000) - at;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return new Date(at * 1000).toLocaleDateString();
}

const who = (m) => (m.author === 'agent' ? 'Agent' : 'You');

export function openThreads() {
  return (S.D?.threads || []).filter((t) => !t.resolved);
}

export function Comments() {
  const aside = useRef(null);
  const open = openThreads();

  // Place each thread next to its block, pushed down so threads never overlap.
  useLayoutEffect(() => {
    const el = aside.current;
    if (!el) return;
    const base = el.getBoundingClientRect().top;
    let y = 0;
    const cards = [...el.children]
      .map((c) => ({ c, top: (document.getElementById(c.dataset.block)?.getBoundingClientRect().top ?? base) - base }))
      .sort((a, b) => a.top - b.top);
    for (const { c, top } of cards) {
      y = Math.max(y, top);
      c.style.top = y + 'px';
      y += c.offsetHeight + 8;
    }
    el.style.minHeight = y + 'px';
  });

  return (
    <aside className="comments" aria-label="Comments" id="comments" ref={aside}>
      {open.map((t) => <Thread key={t.id} t={t} />)}
    </aside>
  );
}

function Thread({ t }) {
  const reply = useRef(null);
  const first = t.messages[0];
  const sec = sectionOf(block(t.block)?.section || '');
  const where = t.quote ? `on "${t.quote.length > 40 ? t.quote.slice(0, 40) + '…' : t.quote}" · ${sec?.num ?? ''}` : `on ${blockName(t.block)}`;
  const pending = t.to_agent && t.messages[t.messages.length - 1].author === 'you';
  return (
    <div className={'thread' + (pending ? ' agent-pending' : '')} data-block={t.block}
      onClick={(e) => { if (e.target !== reply.current) document.getElementById(t.block)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>
      <div className="msg">
        <div className="who">
          <span className="avatar" /><b>{who(first)}</b><span className="muted">{ago(first.at)}</span><div className="grow" />
          <button aria-label="Resolve" title="Resolve"
            onClick={async (e) => { e.stopPropagation(); await call('resolve_comment', { thread: t.id }); refreshThreads(); }}>
            <Check size={16} className="icon" />
          </button>
          <button aria-label="Ask agent" title="Ask agent to answer"
            onClick={async (e) => { e.stopPropagation(); const id = await call('ask_agent_comment', { thread: t.id }); trackNewChat(id, `Comment on ${t.block}`); refreshThreads(); }}>
            <Ellipsis size={16} className="icon" />
          </button>
        </div>
      </div>
      <div className="on">{where}</div>
      <div className="text">{first.text}</div>
      {t.messages.slice(1).map((m, i) => (
        <div className="msg" key={i}>
          <div className="who"><b>{who(m)}</b><span className="muted">{ago(m.at)}</span></div>
          <div className="text">{m.text}</div>
        </div>
      ))}
      <input ref={reply} placeholder="Reply…" aria-label="Reply"
        onKeyDown={async (e) => {
          const text = reply.current.value.trim();
          if (e.key === 'Enter' && text) { await call('reply_comment', { thread: t.id, text }); reply.current.value = ''; refreshThreads(); }
        }} />
    </div>
  );
}
