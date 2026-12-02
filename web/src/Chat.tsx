// Floating agent chat window and the tab bar of open chats.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, CircleDot, CircleX, Maximize2, Minimize2, Minus, X } from 'lucide-react';
import type { Chat as ChatData, ChatEvent } from './types';
import { S, blockName, call, closeChat, invoke, openCompose, sendMessage, update, useCaret } from './state';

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

const HEAD_BUTTON = 'flex h-7 w-7 items-center justify-center rounded-lg border-0 px-0';

/** The @ mention being typed before the caret: where it starts and the text after @. */
function mentionAt(t: HTMLTextAreaElement): { start: number; query: string } | null {
  const before = t.value.slice(0, t.selectionStart);
  const m = before.match(/(^|\s)@([^\s@]*)$/);
  return m ? { start: before.length - m[2].length - 1, query: m[2] } : null;
}

interface Mention { start: number; query: string; items: string[]; index: number }

/** @ mentions: a list of project files under the message box, from the project root down. */
function useMentions(text: React.RefObject<HTMLTextAreaElement | null>) {
  const [m, setM] = useState<Mention | null>(null);
  const seq = useRef(0);
  const refresh = () => {
    const t = text.current;
    const at = t && mentionAt(t);
    if (!at) { setM(null); return; }
    const n = ++seq.current;
    invoke<string[]>('list_files', { query: at.query })
      .then((items) => { if (n === seq.current) setM({ ...at, items, index: 0 }); })
      .catch(() => setM(null));
  };
  const pick = (item: string) => {
    const t = text.current;
    if (!t || !m) return;
    const end = m.start + 1 + m.query.length;
    const insert = '@' + item + (item.endsWith('/') ? '' : ' '); // a folder: keep going inside it
    t.value = t.value.slice(0, m.start) + insert + t.value.slice(end);
    const caret = m.start + insert.length;
    t.setSelectionRange(caret, caret);
    t.focus();
    refresh();
  };
  /** Handles the key when the list is open. Returns true when it used the key. */
  const onKey = (e: React.KeyboardEvent) => {
    if (!m || !m.items.length) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setM({ ...m, index: (m.index + d + m.items.length) % m.items.length });
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      pick(m.items[m.index]);
    } else if (e.key === 'Escape') {
      setM(null);
    } else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  };
  return { m, refresh, pick, onKey, close: () => setM(null) };
}

export function Chat() {
  const [expanded, setExpanded] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const mention = useMentions(text);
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
    <section id="chat" aria-label="Agent chat" className={`chat fixed right-6 bottom-11 z-40 flex flex-col overflow-hidden rounded-2xl border border-line bg-page shadow-float animate-rise ${size}`}>
      <div className="flex items-center gap-1.5 border-b border-divider py-2 pr-2 pl-3.5">
        <b id="chat-title" className="min-w-0 flex-1 truncate">{c.title}</b>
        <span id="chat-status" className="text-xs whitespace-nowrap text-muted">{status}</span>
        {c.running && <button id="chat-stop" className="h-7 rounded-lg px-2.5 text-[13px]" onClick={() => call('chat_stop', { chat: S.active })}>Stop</button>}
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
              <div key={i} className="m-tools rounded-xl border border-divider bg-panel px-2.5 py-2 font-mono text-xs leading-relaxed">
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
              <div key={i} className="m-user max-w-[85%] self-end rounded-2xl rounded-br-md bg-soft px-3 py-2 whitespace-pre-wrap">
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
      <div className="border-t border-divider p-2.5">
        <div id="chips" className="mb-1.5 flex flex-wrap gap-1.5">
          {S.chips.map((chip) => (
            <span key={chip.key} className={'chip flex items-center gap-1 rounded-full border border-line bg-panel py-0.5 pr-1 pl-2.5 text-xs' + (chip.type === 'caret' ? ' border-dashed' : '')}>
              {chip.label}
              <button aria-label="Remove from context" title="Remove from context" className="flex h-4 w-4 items-center justify-center rounded-full border-0 bg-transparent px-0"
                onClick={() => { S.chips = S.chips.filter((x) => x !== chip); update(); }}>
                <X size={12} className="icon" />
              </button>
            </span>
          ))}
        </div>
        <div className="relative flex gap-1.5">
          {mention.m && mention.m.items.length > 0 && (
            <div id="mentions" role="listbox" aria-label="Project files"
              className="absolute right-0 bottom-full left-0 z-10 mb-1.5 max-h-[220px] origin-bottom overflow-auto rounded-xl border border-line bg-page p-1 font-mono text-xs shadow-float animate-pop">
              {mention.m.items.map((item, i) => (
                <div key={item} role="option" aria-selected={i === mention.m!.index}
                  className={'mention cursor-pointer truncate rounded-lg px-2.5 py-1 ' + (i === mention.m!.index ? 'bg-soft text-ink' : 'text-muted')}
                  onMouseDown={(e) => { e.preventDefault(); mention.pick(item); }}>
                  {item}
                </div>
              ))}
            </div>
          )}
          <textarea id="chat-text" ref={text} rows={2} placeholder="Message the agent… Type @ to mention a file." aria-label="Message the agent"
            className="flex-1 resize-none rounded-xl border border-line px-2.5 py-2"
            onInput={mention.refresh} onClick={mention.refresh}
            onKeyUp={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') mention.refresh(); }}
            onBlur={mention.close}
            onKeyDown={(e) => {
              if (mention.onKey(e)) return;
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
            }} />
          <button id="chat-send" aria-label="Send" title="Send" onClick={send} className="flex h-auto w-10 items-center justify-center rounded-xl border-ink px-0"><ArrowUp size={16} className="icon" /></button>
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
    <nav id="tabs" aria-label="Agent conversations" className="tabs fixed right-0 bottom-0 left-0 z-[41] flex h-8 items-stretch justify-end gap-1 border-t border-line bg-panel px-1 py-1 text-[13px]">
      <CaretInfo />
      {[...S.chats.entries()].map(([id, c]) => {
        const active = id === S.active && !S.minimized;
        return (
          <div key={id} className={'tab flex max-w-[220px] cursor-pointer items-center gap-2 rounded-lg px-2.5 hover:bg-soft' + (active ? ' bg-page shadow-soft hover:bg-page' : '')}
            onClick={() => { S.active = id; S.minimized = false; update(); }}>
            <span className="st inline-flex text-muted" title={c.running ? 'Running' : c.ok === false ? 'Failed' : 'Done'}>
              {c.running ? <CircleDot size={14} className="icon" /> : c.ok === false ? <CircleX size={14} className="icon" /> : <Check size={14} className="icon" />}
            </span>
            <span className="t truncate" title={c.title}>{c.title}</span>
            <button aria-label={`Close ${c.title}`} className="flex h-5 w-5 items-center justify-center rounded-md border-0 bg-transparent px-0"
              onClick={(e) => { e.stopPropagation(); closeChat(id); }}>
              <X size={14} className="icon" />
            </button>
          </div>
        );
      })}
      <button onClick={() => openCompose()} className="h-full rounded-lg border-0 bg-transparent px-3 font-semibold">+ New chat</button>
    </nav>
  );
}
