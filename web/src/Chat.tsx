// Floating agent chat window and the tab bar of open chats.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowUp, Check, CircleStop, CircleX, History as HistoryIcon, LoaderCircle, Maximize2, MessageSquareDot, Minimize2, Minus,
  Quote, Square, TextCursor, X,
} from 'lucide-react';
import type { Chat as ChatData, ChatEvent } from './types';
import { IconButton } from './IconButton';
import { ChatLog } from './ChatLog';
import { IssueCounts } from './Issues';
import { Swap } from './Swap';
import { ContextMeter, RunPickers } from './Agent';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { S, call, closeChat, drafts, invoke, openCompose, reopenChat, sendMessage, setDraft, showChat, update, useCaret } from './state';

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
    if (t.dataset.chat) drafts.set(t.dataset.chat, t.value);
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

const CHIP_ICON = { block: Square, text: Quote, caret: TextCursor };

/** The message box grows with its text, up to about eight lines. */
function fit(t: HTMLTextAreaElement) {
  t.style.height = 'auto';
  t.style.height = Math.min(180, t.scrollHeight + 2) + 'px';
}

export function Chat() {
  const [expanded, setExpanded] = useState(false);
  const [hasText, setHasText] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);
  const mention = useMentions(text);
  const id = S.active;
  const c: ChatData | undefined = id === 'new' ? { title: 'New chat', running: false, events: [] } : S.chats.get(id || '');
  const shown = !!id && !S.minimized && !!c;

  useEffect(() => {
    if (c && c.events === null && id && id !== 'new') {
      c.events = [];
      call<ChatEvent[]>('chat_events', { chat: id }).then((evs) => { c.events = evs; c.ok = [...evs].reverse().find((e) => e.kind === 'done')?.ok; update(); });
    }
  });
  // Each chat keeps its own draft.
  useLayoutEffect(() => {
    const t = text.current;
    if (!t || !id) return;
    t.value = drafts.get(id) ?? '';
    setHasText(!!t.value.trim());
    fit(t);
  }, [id, shown]);

  if (!shown || !id) return null;
  const running = c.running;
  const send = () => {
    const t = text.current!, value = t.value;
    if (!value.trim()) return;
    const put = (v: string) => { t.value = v; drafts.set(id, v); setHasText(!!v.trim()); fit(t); };
    put('');
    mention.close();
    sendMessage(value).catch(() => { if (text.current === t && !t.value) put(value); else drafts.set(id, value); });
  };
  const lastSent = [...(c.events ?? [])].reverse().find((e) => e.kind === 'user')?.text;
  const size = expanded ? 'h-[calc(100vh-110px)] w-[min(900px,calc(100vw-48px))]' : 'h-[min(620px,calc(100vh-110px))] w-[440px]';

  return (
    <section id="chat" aria-label="Agent chat" className={`chat fixed right-6 bottom-11 z-40 flex max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-2xl border border-line bg-page shadow-float animate-rise ${size}`}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); S.minimized = true; update(); } }}>
      <div className="flex items-center gap-1 border-b border-divider py-2 pr-2 pl-3.5">
        <b id="chat-title" title={c.title} className="min-w-0 flex-1 truncate">{c.title}</b>
        <IconButton id="chat-min" icon={Minus} alt="Minimize" onClick={() => { S.minimized = true; update(); }} />
        <IconButton id="chat-exp" icon={expanded ? Minimize2 : Maximize2} alt={expanded ? 'Restore size' : 'Expand'} onClick={() => setExpanded(!expanded)} />
        <IconButton id="chat-close" icon={X} alt={running ? 'Stop and close chat' : 'Close chat'} onClick={() => closeChat(id)} />
      </div>
      <ChatLog key={id} id={id} c={c} />
      <div className="relative m-2.5 mt-0 rounded-xl border border-line focus-within:border-faint">
        {mention.m && mention.m.items.length > 0 && (
          <div id="mentions" role="listbox" aria-label="Project files"
            className="absolute right-0 bottom-full left-0 z-10 mb-1.5 max-h-[220px] origin-bottom overflow-auto rounded-xl border border-line bg-page p-1 font-mono text-xs shadow-float animate-pop">
            {mention.m.items.map((item, i) => (
              <div key={item} role="option" aria-selected={i === mention.m!.index}
                className={'mention cursor-pointer truncate rounded-lg px-2.5 py-1 ' + (i === mention.m!.index ? 'bg-soft text-ink' : 'text-muted-foreground')}
                onMouseDown={(e) => { e.preventDefault(); mention.pick(item); }}>
                {item}
              </div>
            ))}
          </div>
        )}
        <div id="chips" className="flex flex-wrap gap-1 px-2 pt-2 empty:hidden">
          {S.chips.map((chip) => {
            const Icon = CHIP_ICON[chip.type];
            return (
              <span key={chip.key} data-type={chip.type} className="chip flex max-w-full items-center gap-1 rounded-full bg-soft py-0.5 pr-1 pl-2 text-xs text-muted-foreground">
                <Icon size={12} aria-hidden="true" className="icon shrink-0" /><span className="truncate">{chip.label}</span>
                <IconButton icon={X} alt="Remove from context" size="icon-xs" className="size-4 rounded-full"
                  onClick={() => { S.chips = S.chips.filter((x) => x !== chip); update(); }} />
              </span>
            );
          })}
        </div>
        <textarea id="chat-text" key={id} ref={text} data-chat={id} rows={1} aria-label="Message the agent"
          placeholder={running ? 'Write the next message. It waits for the agent.' : 'Message the agent. Type @ to mention a file.'}
          className="chat-input block max-h-60 w-full resize-none border-0 bg-transparent px-3 pt-2.5 pb-1"
          onInput={(e) => { const t = e.currentTarget; drafts.set(id, t.value); setHasText(!!t.value.trim()); fit(t); mention.refresh(); }}
          onClick={mention.refresh} onBlur={mention.close}
          onKeyUp={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') mention.refresh(); }}
          onKeyDown={(e) => {
            if (mention.onKey(e)) return;
            if (e.key === 'Enter' && !e.shiftKey && !(e as unknown as KeyboardEvent).isComposing) { e.preventDefault(); send(); }
            if (e.key === 'ArrowUp' && !e.currentTarget.value && lastSent) { e.preventDefault(); setDraft(id, lastSent); }
          }} />
        <div className="flex items-center gap-1 px-2 pb-2 pl-1.5 text-xs text-muted-foreground">
          <RunPickers />
          <span className="flex-1" />
          {id !== 'new' && <ContextMeter chat={id} events={c.events ?? []} running={running} />}
          <Swap id={running && !hasText ? 'stop' : 'send'}>
            {running && !hasText
              ? <IconButton id="chat-stop" icon={CircleStop} alt="Stop the agent" variant="outline" className="rounded-full" onClick={() => call('chat_stop', { chat: id })} />
              : <IconButton id="chat-send" icon={ArrowUp} alt={running ? 'Queue message' : 'Send'} variant="default" className="rounded-full" disabled={!hasText} onClick={send} />}
          </Swap>
        </div>
      </div>
    </section>
  );
}

/** Saved chats of this project. */
function History() {
  const [list, setList] = useState<{ id: string; title: string; at: number }[] | null>(null);
  return (
    <DropdownMenu modal={false} onOpenChange={(open) => { if (open) call<typeof list>('chat_history').then(setList).catch(() => setList([])); }}>
      <DropdownMenuTrigger render={<IconButton id="chat-history" icon={HistoryIcon} alt="Chat history" size="icon-xs" />} />
      <DropdownMenuContent id="history-menu" className="menu w-80" side="top" align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Chat history</DropdownMenuLabel>
          {list?.map((h) => (
            <DropdownMenuItem key={h.id} onClick={() => reopenChat(h.id)}>
              <span className="min-w-0 flex-1 truncate">{h.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{new Date(h.at * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
            </DropdownMenuItem>
          ))}
          {list && !list.length && <p className="m-0 px-1.5 py-1 text-sm text-muted-foreground">Chats with the agent show here.</p>}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Where the caret is, at the start of the footer. Updates on every move (its own store, see setCaret). */
function CaretInfo() {
  useCaret();
  const c = S.ctx.caret;
  return (
    <span id="caret" className="flex items-center px-3 font-mono text-xs text-muted-foreground">
      {c ? `Ln ${c.line}, Col ${c.col}` : ''}
    </span>
  );
}

export function Tabs() {
  return (
    <nav id="tabs" aria-label="Agent conversations" className="tabs fixed right-0 bottom-0 left-0 z-41 flex h-8 items-stretch justify-end gap-1 border-t border-line bg-panel px-1 py-1 text-[13px]">
      <CaretInfo />
      <IssueCounts />
      {[...S.chats.entries()].map(([id, c]) => {
        const active = id === S.active && !S.minimized;
        return (
          <div key={id} className={'tab flex max-w-[220px] cursor-pointer items-center gap-2 rounded-lg px-2.5 hover:bg-soft' + (active ? ' bg-page shadow-soft hover:bg-page' : '')}
            role="button" tabIndex={0} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showChat(id); } }}
            onClick={() => showChat(id)}>
            <span className="st inline-flex text-muted-foreground" title={c.running ? 'Working' : c.ok === false ? 'Failed or stopped' : c.unread ? 'New reply' : 'Done'}>
              <Swap id={c.running ? 'run' : c.ok === false ? 'fail' : c.unread ? 'new' : 'ok'}>{c.running ? <LoaderCircle size={14} className="icon animate-spin" /> : c.ok === false ? <CircleX size={14} className="icon" /> : c.unread ? <MessageSquareDot size={14} className="icon text-ink" /> : <Check size={14} className="icon" />}</Swap>
            </span>
            <span className={'t truncate' + (c.running ? ' shimmer' : c.unread ? ' font-semibold' : '')} title={c.title}>{c.title}</span>
            <IconButton icon={X} alt={`Close ${c.title}`} size="icon-xs" className="h-5 w-5 rounded-md"
              onClick={(e) => { e.stopPropagation(); closeChat(id); }} />
          </div>
        );
      })}
      <History />
      <button onClick={() => openCompose()} className="h-full rounded-lg border-0 bg-transparent px-3 font-semibold">+ New chat</button>
    </nav>
  );
}
