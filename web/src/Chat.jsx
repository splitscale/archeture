// Floating agent chat window and the tab bar of open chats.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, CircleDot, CircleX, Maximize2, Minimize2, Minus, X } from 'lucide-react';
import { S, blockName, call, closeChat, openCompose, sendMessage, update } from './state.js';

function shortArgs(a) {
  if (!a || typeof a !== 'object') return '';
  return Object.entries(a)
    .filter(([k]) => !['markdown', 'mermaid', 'rows', 'src', 'context', 'decision', 'rationale', 'consequences'].includes(k))
    .map(([k, v]) => `${k}: ${String(typeof v === 'object' ? JSON.stringify(v) : v).slice(0, 40)}`)
    .join(', ');
}

/// Events grouped for display: consecutive tool calls share one box.
function transcript(events) {
  const out = [];
  const tools = new Map();
  let group = null;
  for (const ev of events) {
    if (ev.kind !== 'tool' && ev.kind !== 'tool_result') group = null;
    if (ev.kind === 'user') out.push({ kind: 'user', ev });
    else if (ev.kind === 'text' && ev.text) out.push({ kind: 'text', ev });
    else if (ev.kind === 'tool') {
      if (!group) { group = { kind: 'tools', items: [] }; out.push(group); }
      const item = { ev, ok: null, error: '' };
      tools.set(ev.id, item);
      group.items.push(item);
    } else if (ev.kind === 'tool_result') {
      const item = tools.get(ev.id);
      if (item) { item.ok = ev.ok; item.error = ev.ok ? '' : ev.text; }
    } else if (ev.kind === 'done') out.push({ kind: 'done', ev });
  }
  return out;
}

export function Chat() {
  const [expanded, setExpanded] = useState(false);
  const text = useRef(null);
  const log = useRef(null);
  const c = S.active === 'new' ? { title: 'New chat', running: false, events: [] } : S.chats.get(S.active);

  useEffect(() => {
    if (c && c.events === null && S.active !== 'new') {
      c.events = [];
      call('chat_events', { chat: S.active }).then((evs) => { c.events = evs; update(); });
    }
  });
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; });

  if (!S.active || S.minimized || !c) return null;
  const events = c.events || [];
  const status = c.running ? '◉ running' : c.ok === false ? '✕ failed' : events.length ? '✓ done' : '';
  const send = () => sendMessage(text.current.value).then(() => { text.current.value = ''; });

  return (
    <section className={'chat' + (expanded ? ' expanded' : '')} id="chat" aria-label="Agent chat">
      <div className="chat-head">
        <b id="chat-title" className="grow">{c.title}</b>
        <span id="chat-status" className="muted">{status}</span>
        {c.running && <button id="chat-stop" onClick={() => call('chat_stop', { chat: S.active })}>Stop</button>}
        <button id="chat-min" aria-label="Minimize" title="Minimize" onClick={() => { S.minimized = true; update(); }}><Minus size={16} className="icon" /></button>
        <button id="chat-exp" aria-label={expanded ? 'Restore size' : 'Expand'} title={expanded ? 'Restore size' : 'Expand'} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 size={16} className="icon" /> : <Maximize2 size={16} className="icon" />}
        </button>
        <button id="chat-close" aria-label="Close chat" title="Close chat" onClick={() => closeChat(S.active)}><X size={16} className="icon" /></button>
      </div>
      <div className="chat-log" id="chat-log" ref={log}>
        {transcript(events).map((item, i) => {
          if (item.kind === 'user') {
            const x = item.ev.context || {};
            const parts = [...(x.blocks || []).map((b) => `▣ ${blockName(b)}`), ...(x.text || []).map((t) => `❝ ${t.quote.slice(0, 20)}…`), ...(x.caret ? ['| caret'] : [])];
            return <div className="m-user" key={i}><div className="ctx">{['You', ...parts].join(' · ')}</div>{item.ev.text}</div>;
          }
          if (item.kind === 'text') {
            return (
              <div className="m-agent" key={i}>
                <div className="muted">Agent</div>
                {item.ev.html
                  // Rendered in Rust by comrak with raw HTML off.
                  ? <div className="md" dangerouslySetInnerHTML={{ __html: item.ev.html }} />
                  : <div className="md">{item.ev.text}</div>}
              </div>
            );
          }
          if (item.kind === 'tools') {
            return (
              <div className="m-tools" key={i}>
                {item.items.map((t, j) => (
                  <div key={j} className={t.ok === false ? 'fail' : undefined} title={t.error || undefined}>
                    {t.ok === null ? '◉' : t.ok ? '✓' : '✕'} {t.ev.name}({shortArgs(t.ev.args)})
                  </div>
                ))}
              </div>
            );
          }
          return <div className={'m-done' + (item.ev.ok ? '' : ' fail')} key={i}>{item.ev.ok ? '✓ Done' : `✕ ${item.ev.text || 'The run failed.'}`}</div>;
        })}
      </div>
      <div className="chat-foot">
        <div className="chips" id="chips">
          {S.chips.map((chip) => (
            <span className={'chip' + (chip.type === 'caret' ? ' caret' : '')} key={chip.key}>
              {chip.label}
              <button aria-label="Remove from context" title="Remove from context" onClick={() => { S.chips = S.chips.filter((x) => x !== chip); update(); }}>
                <X size={12} className="icon" />
              </button>
            </span>
          ))}
        </div>
        <div className="chat-input">
          <textarea id="chat-text" ref={text} rows={2} placeholder="Message the agent…" aria-label="Message the agent"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <button id="chat-send" aria-label="Send" title="Send" onClick={send}><ArrowUp size={16} className="icon" /></button>
        </div>
      </div>
    </section>
  );
}

export function Tabs() {
  return (
    <nav className="tabs" aria-label="Agent conversations" id="tabs">
      {[...S.chats.entries()].map(([id, c]) => (
        <div key={id} className={'tab' + (id === S.active && !S.minimized ? ' active' : '')}
          onClick={() => { S.active = id; S.minimized = false; update(); }}>
          <span className="st" title={c.running ? 'Running' : c.ok === false ? 'Failed' : 'Done'}>
            {c.running ? <CircleDot size={14} className="icon" /> : c.ok === false ? <CircleX size={14} className="icon" /> : <Check size={14} className="icon" />}
          </span>
          <span className="t" title={c.title}>{c.title}</span>
          <button aria-label={`Close ${c.title}`} onClick={(e) => { e.stopPropagation(); closeChat(id); }}><X size={14} className="icon" /></button>
        </div>
      ))}
      <button onClick={openCompose}>+ New chat</button>
    </nav>
  );
}
