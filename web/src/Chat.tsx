// Floating agent chat window and the tab bar of open chats.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, CircleDot, CircleX, Maximize2, Minimize2, Minus, X } from 'lucide-react';
import type { Chat as ChatData, ChatEvent } from './types';
import { S, blockName, call, closeChat, openCompose, sendMessage, update, useCaret } from './state';

const SKIP_ARGS = ['markdown', 'mermaid', 'rows', 'src', 'context', 'decision', 'rationale', 'consequences'];

function shortArgs(a: ChatEvent['args']): string {
  if (!a) return '';
  return Object.entries(a)
    .filter(([k]) => !SKIP_ARGS.includes(k))
    .map(([k, v]) => `${k}: ${String(typeof v === 'object' ? JSON.stringify(v) : v).slice(0, 40)}`)
    .join(', ');
}

interface ToolLine { ev: ChatEvent; ok: boolean | null; error: string }
type Item =
  | { kind: 'user' | 'text' | 'done'; ev: ChatEvent }
  | { kind: 'tools'; items: ToolLine[] };

/** Events grouped for display: consecutive tool calls share one box. */
function transcript(events: ChatEvent[]): Item[] {
  const out: Item[] = [];
  const tools = new Map<string, ToolLine>();
  let group: { kind: 'tools'; items: ToolLine[] } | null = null;
  for (const ev of events) {
    if (ev.kind !== 'tool' && ev.kind !== 'tool_result') group = null;
    if (ev.kind === 'user') out.push({ kind: 'user', ev });
    else if (ev.kind === 'text' && ev.text) out.push({ kind: 'text', ev });
    else if (ev.kind === 'tool') {
      if (!group) { group = { kind: 'tools', items: [] }; out.push(group); }
      const line = { ev, ok: null, error: '' };
      tools.set(ev.id || '', line);
      group.items.push(line);
    } else if (ev.kind === 'tool_result') {
      const line = tools.get(ev.id || '');
      if (line) { line.ok = ev.ok !== false; line.error = ev.ok === false ? ev.text || '' : ''; }
    } else if (ev.kind === 'done') out.push({ kind: 'done', ev });
  }
  return out;
}

const HEAD_BUTTON = 'flex h-6 items-center border-0 px-1.5';

export function Chat() {
  const [expanded, setExpanded] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const c: ChatData | undefined = S.active === 'new' ? { title: 'New chat', running: false, events: [] } : S.chats.get(S.active || '');

  useEffect(() => {
    const id = S.active;
    if (c && c.events === null && id && id !== 'new') {
      c.events = [];
      call<ChatEvent[]>('chat_events', { chat: id }).then((evs) => { c.events = evs; update(); });
    }
  });
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; });

  if (!S.active || S.minimized || !c) return null;
  const events = c.events || [];
  const status = c.running ? '◉ running' : c.ok === false ? '✕ failed' : events.length ? '✓ done' : '';
  const send = () => sendMessage(text.current!.value).then(() => { text.current!.value = ''; });
  const size = expanded ? 'h-[calc(100vh-110px)] w-[min(900px,calc(100vw-48px))]' : 'h-[520px] w-[400px]';

  return (
    <section id="chat" aria-label="Agent chat" className={`chat fixed right-6 bottom-9 z-40 flex flex-col border border-ink bg-page shadow-[0_8px_30px_rgba(0,0,0,0.12)] ${size}`}>
      <div className="flex items-center gap-1.5 border-b border-divider px-2.5 py-2">
        <b id="chat-title" className="min-w-0 flex-1 truncate">{c.title}</b>
        <span id="chat-status" className="text-xs whitespace-nowrap text-muted">{status}</span>
        {c.running && <button id="chat-stop" className="h-6 px-1.5" onClick={() => call('chat_stop', { chat: S.active })}>Stop</button>}
        <button id="chat-min" className={HEAD_BUTTON} aria-label="Minimize" title="Minimize" onClick={() => { S.minimized = true; update(); }}>
          <Minus size={16} className="icon" />
        </button>
        <button id="chat-exp" className={HEAD_BUTTON} aria-label={expanded ? 'Restore size' : 'Expand'} title={expanded ? 'Restore size' : 'Expand'} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 size={16} className="icon" /> : <Maximize2 size={16} className="icon" />}
        </button>
        <button id="chat-close" className={HEAD_BUTTON} aria-label="Close chat" title="Close chat" onClick={() => closeChat(S.active)}>
          <X size={16} className="icon" />
        </button>
      </div>
      <div id="chat-log" ref={log} className="flex flex-1 flex-col gap-2 overflow-auto p-2.5">
        {transcript(events).map((item, i) => {
          if (item.kind === 'tools') {
            return (
              <div key={i} className="m-tools border border-divider px-2 py-1.5 font-mono text-xs leading-relaxed">
                {item.items.map((t, j) => (
                  <div key={j} className={t.ok === false ? 'text-danger' : undefined} title={t.error || undefined}>
                    {t.ok === null ? '◉' : t.ok ? '✓' : '✕'} {t.ev.name}({shortArgs(t.ev.args)})
                  </div>
                ))}
              </div>
            );
          }
          if (item.kind === 'user') {
            const x = item.ev.context || {};
            const parts = [...(x.blocks || []).map((b) => `▣ ${blockName(b)}`), ...(x.text || []).map((t) => `❝ ${t.quote.slice(0, 20)}…`), ...(x.caret ? ['| caret'] : [])];
            return (
              <div key={i} className="m-user max-w-[85%] self-end bg-soft px-2.5 py-1.5 whitespace-pre-wrap">
                <div className="text-[11px] text-muted">{['You', ...parts].join(' · ')}</div>{item.ev.text}
              </div>
            );
          }
          if (item.kind === 'text') {
            return (
              <div key={i} className="m-agent break-words">
                <div className="text-muted">Agent</div>
                {item.ev.html
                  // Rendered in Rust by comrak with raw HTML off.
                  ? <div className="md" dangerouslySetInnerHTML={{ __html: item.ev.html }} />
                  : <div className="md">{item.ev.text}</div>}
              </div>
            );
          }
          return (
            <div key={i} className={'text-xs ' + (item.ev.ok ? 'text-muted' : 'whitespace-pre-wrap text-danger')}>
              {item.ev.ok ? '✓ Done' : `✕ ${item.ev.text || 'The run failed.'}`}
            </div>
          );
        })}
      </div>
      <div className="border-t border-divider px-2.5 py-2">
        <div id="chips" className="mb-1.5 flex flex-wrap gap-1.5">
          {S.chips.map((chip) => (
            <span key={chip.key} className={'chip flex items-center gap-1 border border-faint px-1.5 py-px text-xs' + (chip.type === 'caret' ? ' border-dashed' : '')}>
              {chip.label}
              <button aria-label="Remove from context" title="Remove from context" className="flex h-4 items-center border-0 px-0.5"
                onClick={() => { S.chips = S.chips.filter((x) => x !== chip); update(); }}>
                <X size={12} className="icon" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-1.5">
          <textarea id="chat-text" ref={text} rows={2} placeholder="Message the agent…" aria-label="Message the agent"
            className="flex-1 resize-none border border-faint p-1.5"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <button id="chat-send" aria-label="Send" title="Send" onClick={send} className="flex h-auto items-center"><ArrowUp size={16} className="icon" /></button>
        </div>
      </div>
    </section>
  );
}

/** Where the caret is, at the start of the footer. Updates on every move (its own store, see setCaret). */
function CaretInfo() {
  useCaret();
  const c = S.ctx.caret;
  return (
    <span id="caret" className="mr-auto flex items-center px-3 font-mono text-xs text-muted">
      {c ? `${blockName(c.block)} · Ln ${c.line}, Col ${c.col}` : ''}
    </span>
  );
}

export function Tabs() {
  return (
    <nav id="tabs" aria-label="Agent conversations" className="tabs fixed right-0 bottom-0 left-0 z-[41] flex h-7 items-stretch justify-end border-t border-line bg-panel text-[13px]">
      <CaretInfo />
      {[...S.chats.entries()].map(([id, c]) => {
        const active = id === S.active && !S.minimized;
        return (
          <div key={id} className={'tab flex max-w-[220px] cursor-pointer items-center gap-2 border-l border-divider px-2.5' + (active ? ' bg-page shadow-[inset_0_2px_0_var(--color-ink)]' : '')}
            onClick={() => { S.active = id; S.minimized = false; update(); }}>
            <span className="st inline-flex text-muted" title={c.running ? 'Running' : c.ok === false ? 'Failed' : 'Done'}>
              {c.running ? <CircleDot size={14} className="icon" /> : c.ok === false ? <CircleX size={14} className="icon" /> : <Check size={14} className="icon" />}
            </span>
            <span className="t truncate" title={c.title}>{c.title}</span>
            <button aria-label={`Close ${c.title}`} className="flex h-full items-center border-0 bg-transparent px-1.5"
              onClick={(e) => { e.stopPropagation(); closeChat(id); }}>
              <X size={14} className="icon" />
            </button>
          </div>
        );
      })}
      <button onClick={() => openCompose()} className="h-full border-0 border-l border-divider bg-transparent px-3 font-semibold">+ New chat</button>
    </nav>
  );
}
