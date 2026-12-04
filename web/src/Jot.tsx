// Meeting notes on the fly, for a Project Charter. Each note waits in a pending list with its time; Commit
// adds them all to the Meeting notes section in one write (one undo step), Discard drops them. The pending
// list lives in localStorage per document, so closing the bar or reloading the page keeps it.
import { useLayoutEffect, useRef, useState } from 'react';
import { Ban, CircleDollarSign, CircleHelp, NotebookPen, StickyNote, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { S, toast, update } from './state';
import { appendNotes } from './actions';
import { keysOf } from './shortcuts';
import { Button } from '@/components/ui/button';
import { IconButton } from './IconButton';
import { Kbd } from '@/components/ui/kbd';

// The type of a note: where the agent puts it in the charter. Chosen before Enter with Ctrl+Left and Ctrl+Right,
// or with a click. A note that is not a plain note is saved with its label, so the line reads in the document.
type Kind = 'note' | 'question' | 'risk' | 'out' | 'budget';
// tone: the icon's colour. pill: the chip of the type in use.
const KINDS: { id: Kind; label: string; icon: LucideIcon; tone: string; pill: string }[] = [
  { id: 'note', label: 'Note', icon: StickyNote, tone: 'text-muted-foreground', pill: 'bg-muted text-muted-foreground' },
  { id: 'question', label: 'Question', icon: CircleHelp, tone: 'text-hint', pill: 'bg-hint/12 text-hint hover:bg-hint/20 hover:text-hint' },
  { id: 'risk', label: 'Risk', icon: TriangleAlert, tone: 'text-stale', pill: 'bg-stale/12 text-stale hover:bg-stale/20 hover:text-stale' },
  { id: 'out', label: 'Out of scope', icon: Ban, tone: 'text-danger', pill: 'bg-danger/12 text-danger hover:bg-danger/20 hover:text-danger' },
  { id: 'budget', label: 'Budget', icon: CircleDollarSign, tone: 'text-money', pill: 'bg-money/12 text-money hover:bg-money/20 hover:text-money' },
];
/** The type in use, kept while the bar closes and opens again. */
let lastKind: Kind = 'note';
const kindOf = (id?: Kind) => KINDS.find((k) => k.id === id) ?? KINDS[0];

/** The Meeting notes section of the open document, if it has one. */
const notesSection = () => S.D?.sections?.find((s) => s.title === 'Meeting notes');
/** The open document has a Meeting notes section. */
export const hasNotes = () => !!notesSection();

interface Note { id: string; time: string; text: string; kind?: Kind }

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
const lineOf = (n: Note) => `- ${n.time} ${n.kind && n.kind !== 'note' ? kindOf(n.kind).label + ': ' : ''}${n.text}`;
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

/** The notes bar, centred under the document column as the document is laid out. It opens from Take notes in
    the Meeting notes heading, or with the shortcut. */
export function NotesDock() {
  if (!hasNotes() || !S.jot) return null;
  return (
    <div className="notes-dock pointer-events-none sticky bottom-12 z-30 mt-8 flex max-w-[760px] justify-center">
      <JotBar />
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

/** After a commit: the page glides to the Meeting notes block, and the block lights up for a moment so the
    eye finds the new lines. It waits a little for the block to show the new text. */
function showAdded(id: string) {
  setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    el.classList.remove('notes-added');
    void el.offsetWidth; // restart the animation
    el.classList.add('notes-added');
    el.addEventListener('animationend', () => el.classList.remove('notes-added'), { once: true });
  }, 120);
}

/** The icon of a note's type, in its colour. */
function NoteIcon({ kind }: { kind?: Kind }) {
  const k = kindOf(kind);
  return <k.icon size={15} aria-hidden="true" className={'mt-0.5 shrink-0 transition-colors duration-150 ' + k.tone} />;
}

function JotBar() {
  const [notes, setNotes] = useState<Note[]>(pendingNotes);
  const [hasText, setHasText] = useState(false);
  const [kind, setKindState] = useState<Kind>(lastKind);
  const setKind = (k: Kind | ((k: Kind) => Kind)) => setKindState((old) => (lastKind = typeof k === 'function' ? k(old) : k));
  /** Ctrl+Left and Ctrl+Right: the type before or after, round. */
  const step = (d: number) => setKind((k) => KINDS[(KINDS.findIndex((x) => x.id === k) + d + KINDS.length) % KINDS.length].id);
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
    const next = [...notes, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: now(), text, kind }];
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
      showAdded(id);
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
  // Editing a pending note in its row. Ctrl+Up and Ctrl+Down walk the list from the field and back, as a
  // shell walks its history. Enter keeps the change, Esc drops it, an emptied note goes away.
  const [editing, setEditingState] = useState<string | null>(null);
  // The row being edited right now. A row's field can lose focus when it is replaced by the next one;
  // its blur then sees that it is no longer the row being edited, and does nothing.
  const editingNow = useRef<string | null>(null);
  const setEditing = (id: string | null) => { editingNow.current = id; setEditingState(id); };
  const editRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = editRef.current;
    if (editing && el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); el.scrollIntoView({ block: 'nearest' }); }
  }, [editing]);
  /** The list with the note being edited saved from its field. */
  const withEdit = (): Note[] => {
    const el = editRef.current;
    if (!editing || !el) return notes;
    const text = el.value.trim();
    return text ? notes.map((n) => (n.id === editing ? { ...n, text } : n)) : notes.filter((n) => n.id !== editing);
  };
  /** Moves the edit by d rows; past the last row, back to the field. */
  const walk = (d: number) => {
    const next = withEdit();
    if (next !== notes) set(next);
    const at = editing ? next.findIndex((n) => n.id === editing) : next.length;
    const to = (at < 0 ? next.length : at) + d;
    if (to < 0 || !next.length) return;
    if (to >= next.length) { setEditing(null); input.current?.focus(); return; }
    setEditing(next[to].id);
  };
  const endEdit = (keep: boolean, refocus = true) => {
    if (keep) set(withEdit());
    setEditing(null);
    if (refocus) input.current?.focus();
  };
  const editKind = (k: Kind) => editing && set(notes.map((n) => (n.id === editing ? { ...n, kind: k } : n)));
  const editingNote = notes.find((n) => n.id === editing);
  const activeKind = editingNote ? (editingNote.kind ?? 'note') : kind;
  const stepActive = (d: number) => {
    const next = KINDS[(KINDS.findIndex((x) => x.id === activeKind) + d + KINDS.length) % KINDS.length].id;
    if (editingNote) editKind(next); else setKind(next);
  };
  const count = notes.length + (hasText ? 1 : 0);

  const k = kindOf(kind);
  return (
    <section id="jot" role="dialog" aria-label="Meeting notes" aria-describedby="jot-help"
      className="jot pointer-events-auto flex max-h-[min(560px,calc(100vh-140px))] w-full flex-col rounded-2xl border border-line bg-page shadow-float animate-pop"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
      {notes.length > 0 && (
        <ol ref={list} aria-label="Pending notes" className="jot-list m-0 min-h-0 flex-1 list-none overflow-auto px-1.5 pt-1.5">
          {notes.map((n) => (
            <li key={n.id} className={'group flex items-start gap-2.5 rounded-lg py-1 pr-1 pl-2 ' + (n.id === editing ? 'bg-soft' : 'hover:bg-soft')}>
              <NoteIcon kind={n.kind} />
              {n.id === editing ? (
                <input ref={editRef} defaultValue={n.text} aria-label={`Edit the ${kindOf(n.kind).label.toLowerCase()}`} autoComplete="off"
                  className="jot-edit m-0 h-5 min-w-0 flex-1 rounded-none border-0 bg-transparent p-0 leading-5 outline-none focus-visible:shadow-none"
                  onBlur={(e) => { if (editingNow.current === n.id && !(e.relatedTarget as HTMLElement | null)?.closest?.('[role=radiogroup]')) endEdit(true, false); }}
                  onKeyDown={(e) => {
                    const mod = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey;
                    if (mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); walk(e.key === 'ArrowUp' ? -1 : 1); return; }
                    if (mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); stepActive(e.key === 'ArrowLeft' ? -1 : 1); return; }
                    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endEdit(false); return; }
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); endEdit(true); }
                  }} />
              ) : (
                <span className="min-w-0 flex-1 cursor-text leading-5 break-words" onClick={() => { set(withEdit()); setEditing(n.id); }}>
                  {n.kind && n.kind !== 'note' && <span className="sr-only">{kindOf(n.kind).label}: </span>}{n.text}
                </span>
              )}
              <time className="mt-px shrink-0 text-xs leading-5 text-muted-foreground tabular-nums">{n.time}</time>
              <IconButton icon={X} alt={`Remove the note "${n.text.length > 40 ? n.text.slice(0, 40) + '…' : n.text}"`} size="icon-xs"
                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => remove(n.id)} />
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-col gap-1.5 p-1.5">
        {/* The field holds only the note. Its icon says the type, in the type's colour. */}
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center"><NoteIcon kind={kind} /></span>
          <input ref={input} aria-label={`${k.label}, then Enter`} placeholder={kind === 'note' ? 'Type a note, then Enter' : `Type a ${k.label.toLowerCase()}, then Enter`} autoComplete="off"
            className="jot-input h-10 w-full rounded-xl border border-line bg-transparent pr-3 pl-9"
            onInput={(e) => setHasText(!!e.currentTarget.value.trim())}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
                e.preventDefault();
                step(e.key === 'ArrowLeft' ? -1 : 1);
                return;
              }
              if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === 'ArrowUp') {
                e.preventDefault();
                walk(-1);
                return;
              }
              // keyCode 229: a key that an input method (IME) is still composing.
              if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              if (e.ctrlKey || e.metaKey) commit(); else add();
            }} />
        </div>
        {/* The types, on their own row: icons, and the name of the one in use. */}
        <div role="radiogroup" aria-label="Type of the note" className="flex items-center gap-0.5">
          {KINDS.map((t) => {
            const on = t.id === activeKind;
            return (
              <Button key={t.id} role="radio" aria-checked={on} variant="ghost" size="xs" title={t.label} aria-label={t.label}
                className={'transition-colors duration-150 ' + (on ? t.pill : t.tone)}
                onMouseDown={(e) => e.preventDefault()} onClick={() => { if (editingNote) { editKind(t.id); editRef.current?.focus(); } else { setKind(t.id); input.current?.focus(); } }}>
                <t.icon data-icon={on ? 'inline-start' : undefined} aria-hidden="true" />{on && t.label}
              </Button>
            );
          })}
        </div>
        {error && <p role="alert" className="jot-error m-0 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-[13px] text-danger">{error}</p>}
        {/* The actions, apart from the field and the types. */}
        <div className="flex items-center gap-2 px-1">
          {confirm ? (
            <>
              <span role="alert" className="flex-1 text-[13px]">Discard {plural(notes.length)}? They are not in the document.</span>
              <Button variant="ghost" size="sm" onClick={() => { setConfirm(false); input.current?.focus(); }}>Keep</Button>
              <Button id="jot-discard-confirm" variant="destructive" size="sm" onClick={discard}>Discard</Button>
            </>
          ) : (
            <>
              <p id="jot-help" className="m-0 min-w-0 flex-1 text-xs text-muted-foreground">
                <Kbd>{keysOf('save')[0]}</Kbd> + <Kbd>←</Kbd><Kbd>→</Kbd> to select note type <span className="ml-2" />{notes.length > 0 && <><Kbd>{keysOf('save')[0]}</Kbd> <Kbd>↑</Kbd> <Kbd>↓</Kbd> edit <span className="ml-2" /></>}
                {editing ? <><Kbd>Enter</Kbd> save <span className="ml-2" /><Kbd>Esc</Kbd> cancel</> : <><Kbd>Enter</Kbd> add <span className="ml-2" /><Kbd>Esc</Kbd> close</>}
              </p>
              <Button id="jot-discard" variant="ghost" size="sm" disabled={!notes.length || busy} onClick={discard}>Discard</Button>
              <Button id="jot-commit" size="sm" disabled={!count || busy} onClick={commit} title={`Add the notes to Meeting notes (${keysOf('save')[0]}+Enter)`}>
                {busy ? 'Committing…' : count ? `Commit ${count}` : 'Commit'}
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
