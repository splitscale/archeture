// Meeting notes on the fly, for a Project Charter. Each note waits in a pending list with its time; Commit
// adds them all to the Meeting notes section in one write (one undo step), Discard drops them. The pending
// list lives in localStorage per document, so closing the bar or reloading the page keeps it.
import { useLayoutEffect, useRef, useState } from 'react';
import { NotebookPen, X } from 'lucide-react';
import { S, toast, update } from './state';
import { appendNotes } from './actions';
import { keysOf } from './shortcuts';
import { Button } from '@/components/ui/button';
import { IconButton } from './IconButton';

const KINDS: [string, string][] = [['?', 'question'], ['!', 'risk'], ['x', 'out of scope'], ['$', 'money']];

/** The Meeting notes section of the open document, if it has one. */
const notesSection = () => S.D?.sections?.find((s) => s.title === 'Meeting notes');
/** The open document has a Meeting notes section. */
export const hasNotes = () => !!notesSection();

interface Note { id: string; time: string; text: string }

const storeKey = () => `archeture:notes:${S.D?.path ?? ''}:${S.D?.doc?.id ?? ''}`;
export function pendingNotes(): Note[] {
  try { return JSON.parse(localStorage.getItem(storeKey()) || '[]') as Note[]; } catch { return []; }
}
function savePending(list: Note[]) {
  if (list.length) localStorage.setItem(storeKey(), JSON.stringify(list));
  else localStorage.removeItem(storeKey());
  update(); // the button's count
}

const now = () => new Date().toTimeString().slice(0, 5);
const lineOf = (n: Note) => `- ${n.time} ${n.text}`;
const plural = (n: number) => `${n} note${n === 1 ? '' : 's'}`;

// Keys typed between the shortcut and the moment the note field has focus. Without this they go to the
// editor that had focus, or nowhere, and the first characters of the note are lost.
let early = '';
function holdEarlyKeys(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (e.key.length === 1) { early += e.key; e.preventDefault(); e.stopPropagation(); }
  else if (e.key === 'Backspace') { early = early.slice(0, -1); e.preventDefault(); e.stopPropagation(); }
}

/** Opens the notes bar. Focus leaves the editor at once, and keys typed before the bar is there are kept. */
export function openNotes() {
  if (S.jot) return;
  (document.activeElement as HTMLElement | null)?.blur?.();
  early = '';
  window.addEventListener('keydown', holdEarlyKeys, true);
  S.jot = true;
  update();
}
export function toggleNotes() {
  if (S.jot) { S.jot = false; update(); } else openNotes();
}

/** The floating button at the bottom right of the document, and the bar that it opens in its place. */
export function NotesDock() {
  if (!hasNotes()) return null;
  const n = pendingNotes().length;
  return (
    <div className="notes-dock pointer-events-none sticky bottom-12 z-30 mt-8 flex max-w-[760px] justify-end">
      {S.jot ? <JotBar /> : (
        <Button id="jot-open" size="lg" className="notes-fab pointer-events-auto h-11 rounded-full pr-4 pl-3.5 shadow-float"
          title={`Take meeting notes (${keysOf('jot').join('+')})`} aria-label={n ? `Take notes, ${plural(n)} not committed` : 'Take notes'}
          onClick={openNotes}>
          <NotebookPen data-icon="inline-start" aria-hidden="true" /> Notes
          {n > 0 && <span aria-hidden="true" className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-page px-1.5 text-xs font-semibold text-ink tabular-nums">{n}</span>}
        </Button>
      )}
    </div>
  );
}

/** "Take notes", in the heading of the Meeting notes section. */
export function TakeNotesButton() {
  const n = pendingNotes().length;
  return (
    <Button variant="ghost" size="sm" className="take-notes ml-auto text-muted-foreground" aria-pressed={S.jot} onClick={toggleNotes}
      title={`Take meeting notes (${keysOf('jot').join('+')})`}>
      <NotebookPen data-icon="inline-start" aria-hidden="true" />Take notes{n > 0 && <span className="tabular-nums">({n})</span>}
    </Button>
  );
}

function JotBar() {
  const [notes, setNotes] = useState<Note[]>(pendingNotes);
  const [hasText, setHasText] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);

  // Focus now (Preact does not focus autoFocus fields that mount later), with what was typed meanwhile.
  useLayoutEffect(() => {
    window.removeEventListener('keydown', holdEarlyKeys, true);
    const el = input.current!;
    if (early) { el.value = early; setHasText(!!early.trim()); early = ''; }
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    return () => window.removeEventListener('keydown', holdEarlyKeys, true);
  }, []);
  useLayoutEffect(() => { list.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }); }, [notes.length]);

  const set = (next: Note[]) => { setNotes(next); savePending(next); setError(''); setConfirm(false); };
  const close = () => { S.jot = false; update(); };
  /** Adds what is in the field to the pending list. */
  const add = (): Note[] => {
    const el = input.current!;
    const text = el.value.trim();
    if (!text) return notes;
    const next = [...notes, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: now(), text }];
    el.value = '';
    setHasText(false);
    set(next);
    return next;
  };
  const commit = async () => {
    const all = add();
    const sec = notesSection();
    if (!all.length || busy || !sec) return;
    const id = sec.blocks[0]?.id;
    setBusy(true);
    setError('');
    try {
      if (!id) throw new Error('The Meeting notes section has no block.');
      await appendNotes(id, all.map(lineOf));
      // Notes typed while the write ran stay pending.
      const left = pendingNotes().filter((n) => !all.some((a) => a.id === n.id));
      setNotes(left);
      savePending(left);
      toast(`Added ${plural(all.length)} to Meeting notes. Press ${keysOf('undo').join('+')} to undo.`, 5000);
    } catch (e) {
      setError(`The notes were not added, and they are still here. ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  };
  const discard = () => {
    if (notes.length > 2 && !confirm) { setConfirm(true); return; }
    set([]);
    input.current?.focus();
  };
  const remove = (id: string) => { set(notes.filter((n) => n.id !== id)); input.current?.focus(); };
  const count = notes.length + (hasText ? 1 : 0);

  return (
    <section id="jot" role="dialog" aria-label="Meeting notes" aria-describedby="jot-help"
      className="jot pointer-events-auto flex max-h-[min(560px,calc(100vh-140px))] w-[min(520px,100%)] flex-col rounded-2xl border border-line bg-page shadow-float animate-pop"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <header className="flex items-center gap-2 border-b border-divider py-2 pr-2 pl-3.5">
        <b className="flex-1">Meeting notes</b>
        <span className="text-xs text-muted-foreground" aria-live="polite">{notes.length ? `${plural(notes.length)} not committed` : 'Nothing pending'}</span>
        <IconButton icon={X} alt="Close. The pending notes stay." size="icon-xs" onClick={close} />
      </header>
      {notes.length > 0 && (
        <ol ref={list} aria-label="Pending notes" className="jot-list m-0 min-h-0 flex-1 list-none overflow-auto px-1.5 py-1.5">
          {notes.map((n) => (
            <li key={n.id} className="group flex items-start gap-3 rounded-lg py-1 pr-1 pl-2 hover:bg-soft">
              <time className="mt-px shrink-0 font-mono text-xs leading-5 text-muted-foreground tabular-nums">{n.time}</time>
              <span className="min-w-0 flex-1 leading-5 break-words">{n.text}</span>
              <IconButton icon={X} alt={`Remove the note "${n.text.length > 40 ? n.text.slice(0, 40) + '…' : n.text}"`} size="icon-xs"
                className="h-5 w-5 opacity-60 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => remove(n.id)} />
            </li>
          ))}
        </ol>
      )}
      <div className="border-t border-divider p-2 first:border-t-0">
        <input ref={input} aria-label="Note" placeholder="Type a note, then Enter" autoComplete="off"
          className="jot-input h-9 w-full rounded-lg border border-line bg-transparent px-2.5"
          onInput={(e) => setHasText(!!e.currentTarget.value.trim())}
          onKeyDown={(e) => {
            // keyCode 229: a key that an input method (IME) is still composing.
            if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) commit(); else add();
          }} />
        <p id="jot-help" className="m-0 mt-1.5 px-1 text-xs text-muted-foreground">
          Start with {KINDS.map(([k, v], i) => <span key={k}>{i ? ', ' : ''}<kbd className="font-mono">{k}</kbd> for {v}</span>)}.
          {' '}Enter adds, {keysOf('save')[0]}+Enter commits.
        </p>
        {error && <p role="alert" className="jot-error m-0 mt-2 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-[13px] text-danger">{error}</p>}
        <div className="mt-2 flex items-center gap-2">
          {confirm ? (
            <>
              <span role="alert" className="flex-1 text-[13px]">Discard {plural(notes.length)}? They are not in the document.</span>
              <Button variant="ghost" size="sm" onClick={() => { setConfirm(false); input.current?.focus(); }}>Keep</Button>
              <Button id="jot-discard-confirm" variant="destructive" size="sm" onClick={discard}>Discard</Button>
            </>
          ) : (
            <>
              <Button id="jot-discard" variant="ghost" size="sm" disabled={!notes.length || busy} onClick={discard}>Discard</Button>
              <span className="flex-1" />
              <Button id="jot-commit" size="sm" disabled={!count || busy} onClick={commit}
                title={`Add the notes to Meeting notes (${keysOf('save')[0]}+Enter)`}>
                {busy ? 'Committing…' : count ? `Commit ${plural(count)}` : 'Commit'}
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
