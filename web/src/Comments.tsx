// Comment threads, each placed beside its block.
import { useLayoutEffect, useRef } from 'react';
import { Check, Ellipsis } from 'lucide-react';
import type { Message, Thread as ThreadData } from './types';
import { S, block, blockName, call, refreshThreads, sectionOf, trackNewChat } from './state';

function ago(at: number): string {
  const s = Math.floor(Date.now() / 1000) - at;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return new Date(at * 1000).toLocaleDateString();
}

const who = (m: Message) => (m.author === 'agent' ? 'Agent' : 'You');
const ICON_BUTTON = 'flex h-[22px] items-center border-0 px-1.5';

export function openThreads(): ThreadData[] {
  return (S.D?.threads || []).filter((t) => !t.resolved);
}

export function Comments() {
  const aside = useRef<HTMLElement>(null);
  const open = openThreads();

  // Place each thread next to its block, pushed down so threads never overlap.
  useLayoutEffect(() => {
    const el = aside.current;
    if (!el) return;
    const base = el.getBoundingClientRect().top;
    let y = 0;
    const cards = ([...el.children] as HTMLElement[])
      .map((c) => ({ c, top: (document.getElementById(c.dataset.block || '')?.getBoundingClientRect().top ?? base) - base }))
      .sort((a, b) => a.top - b.top);
    for (const { c, top } of cards) {
      y = Math.max(y, top);
      c.style.top = y + 'px';
      y += c.offsetHeight + 8;
    }
    el.style.minHeight = y + 'px';
  });

  return (
    <aside ref={aside} id="comments" aria-label="Comments" className={'comments relative shrink-0' + (open.length ? ' w-[300px] pt-6 pr-6' : ' w-0 overflow-hidden p-0')}>
      {open.map((t) => <Thread key={t.id} t={t} />)}
    </aside>
  );
}

function Thread({ t }: { t: ThreadData }) {
  const reply = useRef<HTMLInputElement>(null);
  const first = t.messages[0];
  const sec = sectionOf(block(t.block)?.section || '');
  const where = t.quote ? `on "${t.quote.length > 40 ? t.quote.slice(0, 40) + '…' : t.quote}" · ${sec?.num ?? ''}` : `on ${blockName(t.block)}`;
  const pending = t.to_agent && t.messages[t.messages.length - 1].author === 'you';
  return (
    <div data-block={t.block}
      className={'thread absolute right-6 left-0 border bg-white text-[13px] ' + (pending ? 'border-ink' : 'border-line')}
      onClick={(e) => { if (e.target !== reply.current) document.getElementById(t.block)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>
      <div className="px-2.5 pt-2 pb-1">
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-[18px] w-[18px] rounded-full border border-faint" />
          <b>{who(first)}</b><span className="text-muted">{ago(first.at)}</span><div className="flex-1" />
          <button aria-label="Resolve" title="Resolve" className={ICON_BUTTON}
            onClick={async (e) => { e.stopPropagation(); await call('resolve_comment', { thread: t.id }); refreshThreads(); }}>
            <Check size={16} className="icon" />
          </button>
          <button aria-label="Ask agent" title="Ask agent to answer" className={ICON_BUTTON}
            onClick={async (e) => { e.stopPropagation(); const id = await call<string>('ask_agent_comment', { thread: t.id }); trackNewChat(id, `Comment on ${t.block}`); refreshThreads(); }}>
            <Ellipsis size={16} className="icon" />
          </button>
        </div>
      </div>
      <div className="px-2.5 text-xs text-muted">{where}</div>
      <div className="px-2.5 pt-0.5 pb-1.5 whitespace-pre-wrap">{first.text}</div>
      {t.messages.slice(1).map((m, i) => (
        <div className="px-2.5 pt-2 pb-1" key={i}>
          <div className="flex items-center gap-1.5"><b>{who(m)}</b><span className="text-muted">{ago(m.at)}</span></div>
          <div className="pt-0.5 pb-1.5 whitespace-pre-wrap">{m.text}</div>
        </div>
      ))}
      <input ref={reply} placeholder="Reply…" aria-label="Reply" className="w-full border-0 border-t border-[#ddd] px-2.5 py-2 outline-none"
        onKeyDown={async (e) => {
          const text = reply.current!.value.trim();
          if (e.key === 'Enter' && text) { await call('reply_comment', { thread: t.id, text }); reply.current!.value = ''; refreshThreads(); }
        }} />
    </div>
  );
}
