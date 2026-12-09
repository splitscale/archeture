// The transcript of one agent chat: messages, the agent's steps, and the reply as it is written.
import { Fragment, useEffect, useState } from 'react';
import { Check, ChevronRight, Copy, LoaderCircle, RotateCcw, TextCursor, Quote, Square, X } from 'lucide-react';
import type { Chat, ChatEvent, Context } from './types';
import { IconButton } from './IconButton';
import { Swap, useSteady } from './Swap';
import { Button } from '@/components/ui/button';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Questions, type Question } from './Questions';
import { FollowScroll } from './FollowScroll';
import { Marker, MarkerContent } from '@/components/ui/marker';

const tokens = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
import { S, block, blockName, sendMessage, setDraft, toast, update, useLive } from './state';

interface Step { ev: ChatEvent; ok: boolean | null; error: string }
type Item =
  | { kind: 'user' | 'text'; ev: ChatEvent }
  | { kind: 'done'; ev: ChatEvent; from?: number; reply: string; ask?: ChatEvent }
  | { kind: 'steps'; steps: Step[] }
  | { kind: 'note'; ev: ChatEvent }
  | { kind: 'ask'; ev: ChatEvent };

/** Events grouped for display: the agent's steps between two texts are one group. */
function transcript(events: ChatEvent[]): Item[] {
  const out: Item[] = [];
  const byId = new Map<string, Step>();
  let group: Step[] | null = null, ask: ChatEvent | undefined, reply = '';
  for (const ev of events) {
    if (ev.kind === 'user') { ask = ev; reply = ''; group = null; out.push({ kind: 'user', ev }); }
    else if (ev.kind === 'compact') { ask = ev; reply = ''; group = null; }
    else if (ev.kind === 'compacted' || ev.kind === 'cleared') { group = null; out.push({ kind: 'note', ev }); }
    else if (ev.kind === 'done' && ask?.kind === 'compact' && ev.ok) { group = null; ask = undefined; }
    else if (ev.kind === 'text' && ev.text) { reply = ev.text; group = null; out.push({ kind: 'text', ev }); }
    else if (ev.kind === 'tool' && ev.name === 'ask_user') { group = null; out.push({ kind: 'ask', ev }); }
    else if (ev.kind === 'tool') {
      if (!group) { group = []; out.push({ kind: 'steps', steps: group }); }
      const step = { ev, ok: null, error: '' };
      byId.set(ev.id || '', step);
      group.push(step);
    } else if (ev.kind === 'tool_result') {
      const step = byId.get(ev.id || '');
      if (step) { step.ok = ev.ok !== false; step.error = ev.ok === false ? ev.text || '' : ''; }
    } else if (ev.kind === 'done') { group = null; out.push({ kind: 'done', ev, from: ask?.at, reply, ask }); }
  }
  return out;
}

/** What a step does, in words: [while it runs, when it is done]. */
function stepLabel(ev: ChatEvent, done: boolean): string {
  const a = ev.args ?? {};
  const str = (k: string) => (typeof a[k] === 'string' ? (a[k] as string) : '');
  const on = (k: string) => (block(str(k)) ? blockName(str(k)) : str(k));
  const b = on('block_id') || on('id');
  const words: Record<string, [string, string, string]> = {
    get_outline: ['Reading', 'Read', 'the outline'],
    get_block: ['Reading', 'Read', b],
    get_context: ['Reading', 'Read', 'your selection'],
    get_comments: ['Reading', 'Read', 'the comments'],
    rebuild_graph: ['Rebuilding', 'Rebuilt', 'the code graph'],
    query_graph: ['Searching', 'Searched', `the code for “${str('question')}”`],
    WebSearch: ['Searching', 'Searched', `the web for “${str('query')}”`],
    WebFetch: ['Reading', 'Read', str('url')],
    get_node: ['Looking up', 'Looked up', str('id')],
    get_guide: ['Reading', 'Read', `the guide to ${str('topic')}`],
    define_term: ['Looking up', 'Looked up', `the term ${str('term')}`],
    read_file: ['Reading', 'Read', str('path')],
    generate_diagram: ['Drawing', 'Drew', `the ${str('kind')} diagram in ${b}`],
    generate_table: ['Building', 'Built', `the ${str('kind')} table in ${b}`],
    write_text: ['Writing', 'Wrote', b],
    write_table: ['Writing', 'Wrote', b],
    write_code: ['Writing', 'Wrote', b],
    write_diagram: ['Drawing', 'Drew', b],
    create_section: ['Adding', 'Added', `the section ${str('title')}`],
    add_block: ['Adding', 'Added', `a block after ${on('after')}`],
    add_test_case: ['Adding', 'Added', 'a test case'],
    add_adr: ['Adding', 'Added', 'a decision record'],
    set_render_type: ['Changing', 'Changed', `the type of ${b}`],
    add_code_ref: ['Citing', 'Cited', `code in ${b}`],
    remove_code_ref: ['Removing', 'Removed', `an outdated cite in ${b}`],
    reply_comment: ['Answering', 'Answered', 'a comment'],
    validate: ['Checking', 'Checked', 'the document'],
  };
  const w = words[ev.name ?? ''];
  return w ? `${done ? w[1] : w[0]} ${w[2]}` : (ev.name ?? 'Step').replace(/_/g, ' ');
}

function duration(s: number): string {
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** Scrolls to a block and marks it for a moment. */
export function goToBlock(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('flash');
  void el.offsetWidth; // restart the animation
  el.classList.add('flash');
  el.addEventListener('animationend', () => el.classList.remove('flash'), { once: true });
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Block IDs in a reply become links named after the block. The HTML comes from comrak with raw HTML off. */
function withBlockLinks(html: string): string {
  return html.replace(/(<[^>]+>)|\bblk_[0-9a-z]+\b/g, (m, tag) =>
    (tag || !block(m) ? m : `<button type="button" class="blk-ref" data-blk="${m}">${esc(blockName(m))}</button>`));
}

function Markdown({ html }: { html: string }) {
  return (
    <div className="md wrap-break-word" dangerouslySetInnerHTML={{ __html: withBlockLinks(html) }}
      onClick={(e) => { const id = (e.target as HTMLElement).closest<HTMLElement>('[data-blk]')?.dataset.blk; if (id) goToBlock(id); }} />
  );
}

/** The context that went with a message. */
export function ContextList({ x }: { x: Partial<Context> }) {
  const items = [
    ...(x.blocks ?? []).map((id) => ({ key: id, icon: Square, label: block(id) ? blockName(id) : id, go: id })),
    ...(x.text ?? []).map((t) => ({ key: 't' + t.block + t.start, icon: Quote, label: t.quote.length > 28 ? t.quote.slice(0, 28) + '…' : t.quote, go: t.block })),
    ...(x.caret ? [{ key: 'c', icon: TextCursor, label: `Ln ${x.caret.line}, Col ${x.caret.col}`, go: x.caret.block }] : []),
  ];
  if (!items.length) return null;
  return (
    <div className="mb-1 flex flex-wrap justify-end gap-1">
      {items.map(({ key, icon: Icon, label, go }) => (
        <Button key={key} variant="ghost" size="xs" className="max-w-full text-muted-foreground" onClick={() => goToBlock(go)}>
          <Icon data-icon="inline-start" /><span className="truncate">{label}</span>
        </Button>
      ))}
    </div>
  );
}

function StepLine({ s }: { s: Step }) {
  const state = s.ok === null ? 'run' : s.ok ? 'ok' : 'fail';
  const Icon = state === 'fail' ? X : state === 'run' ? LoaderCircle : Check;
  return (
    <li className={'chat-enter flex min-w-0 items-start gap-2' + (state === 'fail' ? ' text-danger' : '')}>
      <Swap id={state} className="mt-0.5 shrink-0"><Icon size={14} aria-hidden="true" className={'icon' + (state === 'run' ? ' animate-spin' : '')} /></Swap>
      <span className="min-w-0 wrap-break-word">{stepLabel(s.ev, s.ok === true)}{s.error && <span className="block text-muted-foreground">{s.error.split('\n')[0]}</span>}</span>
    </li>
  );
}

/** The agent's steps so far. The step that runs is in the state line (Working). Three or more fold to one line. */
function Steps({ steps, running }: { steps: Step[]; running: boolean }) {
  const [open, setOpen] = useState(false);
  const done = running ? steps.filter((s) => s.ok !== null) : steps;
  const failed = done.filter((s) => s.ok === false).length;
  const short = done.length <= 2;
  if (!done.length) return null;
  return (
    <div className="m-tools text-[13px] text-muted-foreground">
      {!short && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className="chat-enter -mx-1.5 mb-1 flex h-7 items-center gap-1.5 border-0 bg-transparent px-1.5 text-muted-foreground">
          <ChevronRight size={14} aria-hidden="true" className={'icon transition-transform duration-150' + (open ? ' rotate-90' : '')} />
          <span><Swap id={String(done.length)}><span className="tabular-nums">{done.length}</span></Swap> steps{failed ? `, ${failed} failed` : ''}</span>
        </button>
      )}
      <ul className={'m-0 flex list-none flex-col gap-1 p-0' + (short ? '' : ' pl-1')}>
        {(short || open ? done : done.filter((s) => s.ok === false)).map((s, i) => <StepLine key={s.ev.id ?? i} s={s} />)}
      </ul>
    </div>
  );
}

export function Elapsed({ from }: { from: number }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return <span className="tabular-nums">{duration(Math.max(0, Math.round(Date.now() / 1000 - from)))}</span>;
}

/** The reply while it is written, and under it one line that stays for the whole run: what the agent does now.
    At the end "Finished" takes its place. */
function Live({ id, from, step, compacting }: { id: string | null; from?: number; step?: ChatEvent; compacting?: boolean }) {
  const html = useLive(id);
  const label = useSteady(compacting ? 'Compacting the conversation' : html ? 'Writing the reply' : step ? stepLabel(step, false) : 'Thinking', 450);
  return (
    <div className="flex flex-col gap-3">
      {html && <div className="m-live chat-enter"><Markdown html={html} /></div>}
      <div className="m-working chat-enter flex h-6 min-w-0 items-center gap-2 text-[13px] text-muted-foreground" role="status">
        <Swap id={label} className="min-w-0"><span className="shimmer block truncate">{label}</span></Swap>
        {from ? <Elapsed from={from} /> : null}
      </div>
    </div>
  );
}

function Done({ item, last }: { item: Extract<Item, { kind: 'done' }>; last: boolean }) {
  const { ev, from, reply, ask } = item;
  const stopped = !ev.ok && ev.text === 'Stopped.';
  const retry = () => { if (ask) sendMessage(ask.text ?? '', { blocks: [], text: [], caret: null, ...ask.context }).catch(() => {}); };
  const took = from && ev.at ? duration(Math.max(0, ev.at - from)) : '';
  return (
    <div className="flex flex-col gap-1.5">
      {!ev.ok && !stopped && (
        <Bubble variant="destructive" className="max-w-full"><BubbleContent className="whitespace-pre-wrap">{ev.text || 'The run failed.'}</BubbleContent></Bubble>
      )}
      <div className="chat-enter flex h-6 items-center gap-1 text-[13px] text-muted-foreground">
        <span>{stopped ? 'Stopped' : ev.ok ? 'Finished' : 'Failed'}{took && ` after ${took}`}</span>
        {reply && <IconButton icon={Copy} alt="Copy reply" size="icon-xs" onClick={() => navigator.clipboard.writeText(reply).then(() => toast('Copied the reply.'), () => toast('The browser did not allow the copy.'))} />}
        {last && ask && <IconButton icon={RotateCcw} alt={ev.ok ? 'Ask again' : 'Try again'} size="icon-xs" onClick={retry} />}
      </div>
    </div>
  );
}

/** First messages that fit the document as it is now. */
function Suggestions() {
  const blocks = S.D!.sections.flatMap((s) => s.blocks);
  const empty = blocks.filter((b) => b.status === 'empty').length;
  const bare = S.D!.sections.flatMap((s) => s.blocks.filter((b, i) =>
    (b.render_as === 'diagram' || b.render_as === 'sequence') && b.content && !(['deflist', 'prose'].includes(s.blocks[i + 1]?.render_as) && s.blocks[i + 1].content.trim()))).length;
  const stale = blocks.filter((b) => b.status === 'stale').length;
  const list = [
    S.ctx.text.length ? 'Explain the selected text.' : S.ctx.blocks.length ? 'Improve the selected block.' : '',
    stale ? `Update the outdated blocks (${stale}).` : '',
    empty ? `Write the empty blocks (${empty}).` : '',
    bare ? `Write the discussion below every diagram that has none (${bare}).` : '',
    'Compare the document with the code. List what is wrong or missing.',
  ].filter(Boolean).slice(0, 4);
  return (
    <div id="suggestions" className="mt-auto flex flex-col items-start gap-1.5">
      <p className="m-0 mb-1 text-muted-foreground">The agent reads the code graph and writes in the document. Start with one of these, or type your own.</p>
      {list.map((t) => (
        <Button key={t} variant="outline" className="h-auto max-w-full justify-start py-1.5 text-left whitespace-normal" onClick={() => setDraft('new', t)}>{t}</Button>
      ))}
    </div>
  );
}

export function ChatLog({ id, c }: { id: string | null; c: Chat }) {
  const items = transcript(c.events ?? []);
  const lastAsk = [...(c.events ?? [])].reverse().find((e) => e.kind === 'user' || e.kind === 'compact');
  const asked = lastAsk?.at;
  const last = items[items.length - 1];
  return (
    <FollowScroll id="chat-log" label="Transcript" busy={c.running}>
            {!items.length && !c.running && <Suggestions />}
            {items.map((item, i) => (
              <div key={i} className="min-w-0">
                {item.kind === 'user' && (
                  <div className={'m-user flex flex-col' + (c.running ? ' chat-enter' : '')}>
                    <ContextList x={item.ev.context ?? {}} />
                    <Bubble align="end" variant="muted" className="max-w-[88%]"><BubbleContent className="whitespace-pre-wrap">{item.ev.text}</BubbleContent></Bubble>
                  </div>
                )}
                {item.kind === 'text' && <div className="m-agent">{item.ev.html ? <Markdown html={item.ev.html} /> : <div className="md">{item.ev.text}</div>}</div>}
                {item.kind === 'steps' && <Steps steps={item.steps} running={c.running} />}
                {item.kind === 'ask' && Array.isArray(item.ev.args?.questions) && !items.slice(i).some((x) => x.kind === 'user') && !c.queue?.length
                  && <Questions list={item.ev.args.questions as Question[]} />}
                {item.kind === 'note' && (
                  <Marker variant="separator" className="m-note chat-enter text-xs"><MarkerContent>
                    {item.ev.kind === 'cleared' ? 'Context cleared. The next message starts a new session.'
                      : `Conversation compacted, ${tokens(item.ev.before ?? 0)} to ${tokens(item.ev.after ?? 0)} tokens`}
                  </MarkerContent></Marker>
                )}
                {item.kind === 'done' && <Done item={item} last={i === items.length - 1 && !c.running} />}
              </div>
            ))}
            {c.running && <div key="live" className="min-w-0"><Live id={id} from={asked} compacting={lastAsk?.kind === 'compact'} step={last?.kind === 'steps' ? last.steps.findLast((s) => s.ok === null)?.ev : undefined} /></div>}
            {c.queue?.map((q, i) => (
              <Fragment key={'q' + i}>
                <div className="min-w-0">
                  <div className="m-queued chat-enter flex items-center justify-end gap-1">
                    <span className="text-xs text-muted-foreground">Waits</span>
                    <IconButton icon={X} alt="Remove this message" size="icon-xs" onClick={() => { c.queue!.splice(i, 1); update(); }} />
                    <Bubble align="end" variant="outline" className="max-w-[75%]"><BubbleContent className="whitespace-pre-wrap">{q.text}</BubbleContent></Bubble>
                  </div>
                </div>
              </Fragment>
            ))}
    </FollowScroll>
  );
}
