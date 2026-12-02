// Comment threads, each placed beside its block.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Check, Sparkles } from 'lucide-react';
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
const ICON_BUTTON = 'flex h-[22px] items-center rounded-md border-0 px-1.5';

export function openThreads(): ThreadData[] {
  return (S.D?.threads || []).filter((t) => !t.resolved);
}

/** The DOM range of a thread's quote in its block, or null when the thread has no quote or the text changed.
    Searches the rendered text, because the quote comes from a selection in the page. */
function quoteRange(t: ThreadData): Range | null {
  const body = document.getElementById(t.block)?.querySelector('.body');
  if (!t.quote || !body) return null;
  const nodes: Text[] = [];
  let text = '';
  const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { nodes.push(n as Text); text += (n as Text).data; }
  let quote = t.quote;
  let i = text.indexOf(quote);
  if (i < 0) { quote = quote.split('\n')[0].trim(); i = quote ? text.indexOf(quote) : -1; } // a multi-paragraph quote
  if (i < 0) return null;
  // Text node and offset of a position in `text`. A start on a node boundary belongs to the next node.
  const at = (pos: number, start: boolean): [Text, number] => {
    let acc = 0;
    for (const n of nodes) {
      if (start ? pos < acc + n.data.length : pos <= acc + n.data.length) return [n, pos - acc];
      acc += n.data.length;
    }
    const last = nodes[nodes.length - 1];
    return [last, last.data.length];
  };
  const r = document.createRange();
  r.setStart(...at(i, true));
  r.setEnd(...at(i + quote.length, false));
  return r;
}

// Quote ranges of the open threads, by thread id. Painted with the CSS Custom Highlight API (no DOM changes,
// so it works inside BlockNote's editor too): ::highlight(comment) and ::highlight(comment-active) in index.css.
const ranges = new Map<string, Range>();
const canHighlight = typeof CSS != 'undefined' && 'highlights' in CSS;
// The thread under the pointer. Kept here, so a relayout keeps its stronger mark.
let active: string | null = null;

function paint() {
  if (!canHighlight) return;
  CSS.highlights.set('comment', new Highlight(...ranges.values()));
  const r = active ? ranges.get(active) : undefined;
  if (r) CSS.highlights.set('comment-active', new Highlight(r));
  else CSS.highlights.delete('comment-active');
}

export function Comments() {
  const aside = useRef<HTMLElement>(null);
  const open = openThreads();

  // Mark each quote, and place each thread at the row where its quote starts (or at its block when there is
  // no quote), pushed down so threads never overlap.
  const layout = () => {
    const el = aside.current;
    if (!el) return;
    ranges.clear();
    for (const t of openThreads()) {
      const r = quoteRange(t);
      if (r) ranges.set(t.id, r);
    }
    paint();
    const base = el.getBoundingClientRect().top;
    let y = 0;
    const cards = ([...el.children] as HTMLElement[])
      .map((c) => {
        const r = ranges.get(c.dataset.thread || '');
        const top = r ? r.getBoundingClientRect().top : document.getElementById(c.dataset.block || '')?.getBoundingClientRect().top;
        return { c, top: (top ?? base) - base };
      })
      .sort((a, b) => a.top - b.top);
    for (const { c, top } of cards) {
      y = Math.max(y, top);
      c.style.top = y + 'px';
      y += c.offsetHeight + 8;
    }
    el.style.minHeight = y + 'px';
  };
  useLayoutEffect(layout);

  // Edits in a rich block and window resizes move the text without a store update.
  useEffect(() => {
    const doc = document.getElementById('doc');
    let frame = 0;
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); };
    const mo = new MutationObserver(later);
    if (doc) mo.observe(doc, { subtree: true, childList: true, characterData: true });
    window.addEventListener('resize', later);
    return () => { mo.disconnect(); window.removeEventListener('resize', later); cancelAnimationFrame(frame); ranges.clear(); active = null; paint(); };
  }, []);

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
    <div data-block={t.block} data-thread={t.id}
      className={'thread absolute right-6 left-0 overflow-hidden rounded-xl border bg-page text-[13px] shadow-soft hover:shadow-float ' + (pending ? 'border-ink' : 'border-line')}
      onMouseEnter={() => { active = t.id; paint(); }} onMouseLeave={() => { active = null; paint(); }}
      onClick={(e) => {
        if (e.target === reply.current) return;
        const el = ranges.get(t.id)?.startContainer.parentElement ?? document.getElementById(t.block);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }}>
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
            <Sparkles size={16} className="icon" />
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
      <input ref={reply} placeholder="Reply…" aria-label="Reply" className="w-full rounded-none border-0 border-t border-divider px-2.5 py-2 outline-none"
        onKeyDown={async (e) => {
          const text = reply.current!.value.trim();
          if (e.key === 'Enter' && text) { await call('reply_comment', { thread: t.id, text }); reply.current!.value = ''; refreshThreads(); }
        }} />
    </div>
  );
}
