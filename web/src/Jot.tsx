// Meeting notes on the fly, for a Project Charter: one line for each note, added with the time to the
// Meeting notes section. The agent drafts the charter from them later. Prefixes mark the kind of note.
import { useRef, useState } from 'react';
import { CornerDownLeft, X } from 'lucide-react';
import { S, call, reload, toast, update } from './state';

const KINDS: [string, string][] = [['?', 'question'], ['!', 'risk'], ['x', 'out of scope'], ['$', 'money']];

/** The open document has a Meeting notes section. */
export const hasNotes = () => !!S.D?.sections?.some((s) => s.title === 'Meeting notes');

const now = () => new Date().toTimeString().slice(0, 5);

export function JotBar() {
  const [text, setText] = useState('');
  const [added, setAdded] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const close = () => { S.jot = false; update(); };
  const add = async () => {
    const note = text.trim();
    if (!note) return;
    const line = `- ${now()} ${note}`;
    setText('');
    try {
      await call('append_note', { line });
      setAdded((a) => [...a.slice(-2), line]);
      reload();
    } catch (e) {
      setText(note);
      toast(`The note was not saved. ${e}`, 7000);
    }
  };
  return (
    <div id="jot" role="dialog" aria-label="Jot a meeting note"
      className="fixed bottom-12 left-1/2 z-40 w-[min(640px,calc(100vw-32px))] -translate-x-1/2 rounded-xl border border-line bg-page p-2 shadow-float animate-pop">
      {added.length > 0 && (
        <ul className="m-0 mb-1.5 list-none px-1 font-mono text-xs text-muted-foreground">
          {added.map((l, i) => <li key={i} className="truncate">{l}</li>)}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <input ref={input} autoFocus aria-label="Note" value={text} placeholder="Type a note, then Enter. It goes into Meeting notes with the time."
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-transparent px-2.5"
          onInput={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); add(); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
          }} />
        <button type="button" aria-label="Add the note" title="Add (Enter)" onClick={add} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line"><CornerDownLeft size={15} /></button>
        <button type="button" aria-label="Close" title="Close (Esc)" onClick={close} className="flex h-9 w-9 items-center justify-center rounded-lg border-0 bg-transparent text-muted-foreground"><X size={15} /></button>
      </div>
      <p className="m-0 mt-1.5 px-1 text-xs text-muted-foreground">
        Start a note with {KINDS.map(([k, v], i) => <span key={k}>{i ? ', ' : ''}<kbd className="font-mono">{k}</kbd> for {v}</span>)}. The agent sorts the notes into the charter.
      </p>
    </div>
  );
}
