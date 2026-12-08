// The search box (Ctrl K): documents and code that match the words, as the user types.
// The app answers from the code store (SQLite FTS5): one block per section, one row per symbol.
import { Fragment, useEffect, useRef, useState } from 'react';
import { Code, CornerDownLeft, FileText, Search as SearchIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { Button } from '@/components/ui/button';
import { S, invoke, openBlock, openCode, openCompose, update } from './state';
import { keysOf } from './shortcuts';

type DocHit = { block: string; doc: string; doc_title: string; section: string; num: string; title: string; snippet: string };
type CodeHit = { id: string; label: string; type: string; file: string; line: number; snippet: string };
type Result = { docs: DocHit[]; code: CodeHit[] };
type Tab = 'all' | 'docs' | 'code';
type Hit = { kind: 'doc'; hit: DocHit } | { kind: 'code'; hit: CodeHit };

const TABS: { id: Tab; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'docs', label: 'Documents' }, { id: 'code', label: 'Code' }];
const WAIT = 150; // ms after the last key before the app is asked

/** A snippet with its matched words (between \u0002 and \u0003) highlighted. */
function Snippet({ text, code }: { text: string; code?: boolean }) {
  const parts = text.split(/[\u0002\u0003]/);
  return (
    <div className={'truncate text-muted-foreground ' + (code ? 'font-mono text-[12.5px]' : 'text-[13px]')}>
      {parts.map((p, i) => (i % 2 ? <mark key={i} className="rounded-[2px] bg-[#fff1b8] px-px text-inherit dark:bg-[#5c4a00]">{p}</mark> : <Fragment key={i}>{p}</Fragment>))}
    </div>
  );
}

function close() {
  S.search = false;
  update();
}

function open(h: Hit) {
  close();
  if (h.kind === 'doc') openBlock(h.hit.doc, h.hit.block);
  else openCode(h.hit.file, h.hit.line);
}

function ask(q: string, h?: Hit) {
  close();
  const about = !h ? '' : h.kind === 'doc' ? ` Start with section ${h.hit.num} ${h.hit.title} of ${h.hit.doc_title}.` : ` Start with ${h.hit.label} in ${h.hit.file}.`;
  openCompose(`Where do the documents and the code handle “${q}”?${about}`);
}

export function SearchDialog() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [sel, setSel] = useState(0);
  const seq = useRef(0);
  const list = useRef<HTMLDivElement>(null);

  // Ask the app WAIT ms after the last key. An older answer that arrives late is dropped.
  useEffect(() => {
    const n = ++seq.current;
    if (!q.trim()) { setRes(null); setErr(''); return; }
    const t = setTimeout(() => {
      invoke<Result>('search', { query: q })
        .then((r) => { if (n === seq.current) { setRes(r); setErr(''); setSel(0); } })
        .catch((e) => { if (n === seq.current) setErr(String(e)); });
    }, WAIT);
    return () => clearTimeout(t);
  }, [q]);

  const hits: Hit[] = !res ? [] : [
    ...(tab !== 'code' ? res.docs.map((hit) => ({ kind: 'doc' as const, hit })) : []),
    ...(tab !== 'docs' ? res.code.map((hit) => ({ kind: 'code' as const, hit })) : []),
  ];
  const count = { all: (res?.docs.length ?? 0) + (res?.code.length ?? 0), docs: res?.docs.length ?? 0, code: res?.code.length ?? 0 };
  const at = Math.min(sel, Math.max(hits.length - 1, 0));

  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [at, tab, res]);

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length) setSel((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const i = TABS.findIndex((t) => t.id === tab);
      setTab(TABS[(i + (e.shiftKey ? TABS.length - 1 : 1)) % TABS.length].id);
      setSel(0);
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (q.trim()) ask(q.trim(), hits[at]);
    } else if (e.key === 'Enter' && hits[at]) {
      e.preventDefault();
      open(hits[at]);
    }
  }

  let i = -1; // the row's place in `hits`, for the selection
  const row = (h: Hit) => {
    const n = ++i, on = n === at, id = `search-hit-${n}`;
    const Icon = h.kind === 'doc' ? FileText : Code;
    return (
      <div key={id} id={id} role="option" aria-selected={on} onMouseMove={() => n !== at && setSel(n)} onClick={() => open(h)}
        className={'flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 ' + (on ? 'bg-soft' : '')}>
        <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          {h.kind === 'doc' ? (
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0 font-medium">{h.hit.num} {h.hit.title}</span>
              <span className="truncate text-xs text-muted-foreground">{h.hit.doc_title}</span>
            </div>
          ) : (
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0 font-medium">{h.hit.label}</span>
              <span className="shrink-0 rounded-[5px] border border-line px-1.5 text-[11px] leading-[17px] font-medium text-muted-foreground">{h.hit.type}</span>
              <span className="truncate text-xs text-muted-foreground">{h.hit.file}:{h.hit.line}</span>
            </div>
          )}
          <Snippet text={h.hit.snippet} code={h.kind === 'code'} />
        </div>
        {on && <span aria-hidden className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><CornerDownLeft className="size-3" />Open</span>}
      </div>
    );
  };
  const docs = hits.filter((h) => h.kind === 'doc'), code = hits.filter((h) => h.kind === 'code');
  const group = (label: string, rows: Hit[]) => rows.length > 0 && (
    <div role="group" aria-label={label}>
      <div className="px-2.5 pt-2.5 pb-1 text-xs font-medium text-muted-foreground">{label}</div>
      {rows.map(row)}
    </div>
  );

  return (
    <Dialog open={S.search} onOpenChange={(o) => { S.search = o; update(); }}>
      <DialogContent id="search" showCloseButton={false} className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-[680px]">
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Search the documents and the code of this project. Up and down move, Enter opens, Tab changes the tab.</DialogDescription>
        <div className="flex h-13 items-center gap-2.5 border-b border-line px-4">
          <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <input autoFocus value={q} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={onKey}
            role="combobox" aria-expanded={hits.length > 0} aria-controls="search-list" aria-activedescendant={hits.length ? `search-hit-${at}` : undefined}
            aria-label="Search the documents and the code" placeholder="Search the documents and the code"
            className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground focus-visible:shadow-none!" />
          <Kbd>Esc</Kbd>
        </div>
        {res && (
          <div role="tablist" aria-label="Show" className="flex gap-1 border-b border-line px-3 py-2">
            {TABS.map((t) => (
              <button key={t.id} data-slot="tab" type="button" role="tab" aria-selected={tab === t.id} tabIndex={-1} onClick={() => { setTab(t.id); setSel(0); }}
                className={'inline-flex h-6.5 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] ' + (tab === t.id ? 'bg-soft font-medium text-ink' : 'text-muted-foreground hover:text-ink')}>
                {t.label}<span className="text-xs font-medium text-muted-foreground">{count[t.id]}</span>
              </button>
            ))}
          </div>
        )}
        <div ref={list} id="search-list" role="listbox" aria-label="Results" className="max-h-[min(470px,60vh)] overflow-auto p-1.5">
          {!q.trim() && <p className="m-0 px-2.5 py-6 text-center text-[13px] text-muted-foreground">Type a word or a name: a section, a requirement, a function.</p>}
          {err && <p role="alert" className="m-0 px-2.5 py-6 text-center text-[13px] text-muted-foreground">The search failed: {err}</p>}
          {res && !err && hits.length === 0 && (
            <div className="flex flex-col items-center gap-3 px-2.5 py-6 text-center text-[13px] text-muted-foreground">
              <p className="m-0">No {tab === 'docs' ? 'section' : tab === 'code' ? 'code' : 'section or code'} matches “{q.trim()}”. Try a shorter word, or another name for it.</p>
              <Button variant="outline" size="sm" onClick={() => ask(q.trim())}>Ask the agent</Button>
            </div>
          )}
          {group('Documents', docs)}
          {group('Code', code)}
        </div>
        <div className="flex items-center gap-4 border-t border-line bg-soft/50 px-3.5 py-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> Move</span>
          <span className="inline-flex items-center gap-1"><Kbd>Enter</Kbd> Open</span>
          <span className="inline-flex items-center gap-1"><Kbd>Tab</Kbd> Documents / Code</span>
          <span className="flex-1" />
          <span className="inline-flex items-center gap-1">{keysOf('chat').slice(0, 1).map((k) => <Kbd key={k}>{k}</Kbd>)}<Kbd>Enter</Kbd> Ask the agent</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
