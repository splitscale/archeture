// The documents of a project: the start screen, and the dialogs that add and rename them.
import { useState, type ReactNode } from 'react';
import type { Kind } from './types';
import { S, newDoc, openDoc, pickFolder, renameDoc, toast, update } from './state';
import { Keys } from './Keys';
import type { Shortcut } from './shortcuts';
import { Button } from '@/components/ui/button';
import { DocTag } from '@/components/DocTag';
import { CodeLines } from '@/components/code/CodeLines';
import { kindIcon } from '@/components/KindIcon';
import { Separator } from '@/components/ui/separator';
import { IconButton } from './IconButton';
import { X } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';


/** A sentence that follows a lead-in: its first letter in lower case. */
const lower = (t: string) => t.slice(0, 1).toLowerCase() + t.slice(1);

/** What a kind of document is for, in one line. */
const gist = (k: Kind) => k.guide?.gist || k.summary.split('. ')[0];

/** The kinds of document as a list of rows, one under the other, in the order of the life cycle: icon, name and what it is for. Rows as
    in the Explorer: no border, the soft fill on hover and on the one picked. The New document dialog and the
    Document guide both use it. */
function KindGrid({ kinds, value, onPick, note }: { kinds: Kind[]; value: string; onPick: (k: Kind) => void; note?: (k: Kind) => string }) {
  return (
    <ol aria-label="Kinds of document, in the order you write them" className="m-0 flex list-none flex-col gap-1 p-0">
      {kinds.map((k) => {
        const on = k.id === value, extra = note?.(k), Icon = kindIcon(k.id);
        return (
          <li key={k.id} className="flex">
            <button type="button" aria-pressed={on} disabled={k.planned} onClick={() => onPick(k)}
              className={'flex h-auto w-full items-start gap-3 rounded-xl border-0 px-3.5 py-3 text-left text-[13px] hover:bg-soft ' + (on ? 'bg-soft' : 'bg-transparent')}>
              <Icon size={16} aria-hidden="true" className={'mt-0.5 shrink-0 ' + (on ? 'text-ink' : 'text-muted-foreground')} />
              <span className="min-w-0">
                <span className="block font-medium">{k.name}</span>
                <span className="mt-1 block text-[12.5px] leading-5 text-muted-foreground">{gist(k)}{extra && ` ${extra}`}</span>
                {k.guide?.best && <span className="mt-1.5 block text-[12.5px] leading-5"><span className="font-medium">Best when</span> <span className="text-muted-foreground">{lower(k.guide.best)}</span></span>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** The frame of a panel dialog, as the app's other panels (Problems, Meeting notes): a title row with its
    close button and a line under it, the body, and the footer. A wide one has a fixed height, at most 600px,
    so it does not jump when its content changes. */
function PanelDialog({ id, title, children, footer, wide }: { id: string; title: string; children: ReactNode; footer: ReactNode; wide?: boolean }) {
  return (
    <DialogContent id={id} showCloseButton={false} className={'flex flex-col gap-0 overflow-hidden p-0 ' + (wide ? 'h-[min(600px,calc(100dvh-4rem))] sm:max-w-3xl' : 'max-h-[min(600px,calc(100dvh-4rem))] sm:max-w-md')}>
      <header className="flex items-center gap-2 py-2.5 pr-2.5 pl-5">
        <DialogTitle className="flex-1 text-[13px] font-semibold">{title}</DialogTitle>
        <IconButton icon={X} alt={`Close ${title}`} size="icon-xs" onClick={close} />
      </header>
      <Separator />
      {/* The body scrolls; the title row and the footer stay. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">{children}</div>
      <DialogFooter className="m-0 px-5 py-3">{footer}</DialogFooter>
    </DialogContent>
  );
}

// ---------- dialogs ----------

export function openDialog(d: typeof S.dialog) { S.dialog = d; update(); }
const close = () => openDialog(null);

export function DocDialogs() {
  const d = S.dialog;
  return (
    <Dialog open={!!d} onOpenChange={(open) => { if (!open) close(); }}>
      {d?.kind === 'rename' && <Rename key={d.id} id={d.id} />}
      {d?.kind === 'new' && <NewDoc pick={d.pick} />}
      {d?.kind === 'guide' && <GuideDialog id={d.id} />}
      {d?.kind === 'code' && <Code key={d.path + d.line} path={d.path} line={d.line} />}
    </Dialog>
  );
}

/** How to write each kind of document, in plain words, in the order of the life cycle. For people who do
    not write these documents every day. */
function GuideDialog({ id }: { id?: string }) {
  const kinds = S.D?.kinds ?? [];
  const [at, setAt] = useState(id ?? S.D?.doc?.kind ?? kinds[0]?.id);
  const k = kinds.find((x) => x.id === at) ?? kinds[0];
  if (!k) return null;
  const g = k.guide ?? { phase: '', what: k.summary, when: '', who: '', steps: [], done: '' };
  const have = (S.D?.docs ?? []).filter((d) => d.kind === k.id);
  return (
    <PanelDialog id="guide" title="Document guide" wide footer={<>
      {have.length > 0 && <Button variant="ghost" size="sm" onClick={() => { close(); openDoc(have[0].id); }}>Open {have[0].title}</Button>}
      <Button size="sm" onClick={() => openDialog({ kind: 'new', pick: k.id })}>New {k.name}</Button>
    </>}>
      <KindGrid kinds={kinds} value={k.id} onPick={(x) => setAt(x.id)} />
      <Separator className="my-3" />
      <article className="flex min-w-0 flex-col gap-4 px-3.5 py-2 text-[13px] leading-relaxed">
        <div>
          <h3 className="m-0 flex items-center gap-2 text-[15px] font-semibold"><DocTag tag={k.tag} name={k.name} />{k.name}</h3>
          <p className="m-0 mt-1">{g.what}</p>
        </div>
        <dl className="m-0 grid grid-cols-[96px_minmax(0,1fr)] gap-x-4 gap-y-1.5">
          <dt className="text-muted-foreground">When</dt><dd className="m-0">{g.when}</dd>
          {k.guide?.best && <><dt className="text-muted-foreground">Best when</dt><dd className="m-0">{k.guide.best}</dd></>}
          {k.guide?.skip && <><dt className="text-muted-foreground">Skip when</dt><dd className="m-0">{k.guide.skip}</dd></>}
          <dt className="text-muted-foreground">Who</dt><dd className="m-0">{g.who}</dd>
          <dt className="text-muted-foreground">Done when</dt><dd className="m-0">{g.done}</dd>
        </dl>
        <div>
          <h4 className="m-0 mb-1 font-semibold">How to write it</h4>
          <ol className="m-0 flex list-decimal flex-col gap-1 pl-5">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
        <p className="m-0 text-xs text-muted-foreground">Conforms to {k.standard}</p>
      </article>
    </PanelDialog>
  );
}

function Rename({ id }: { id: string }) {
  const [title, setTitle] = useState(S.D!.docs.find((x) => x.id === id)?.title ?? '');
  const [error, setError] = useState('');
  const save = () => renameDoc(id, title).then(close, (e) => setError(String(e)));
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Rename document</DialogTitle>
        <DialogDescription>The folder keeps its name, so links into the document keep working.</DialogDescription>
      </DialogHeader>
      <form className="contents" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="doc-title">Title</Label>
          <Input id="doc-title" value={title} aria-invalid={!!error} onInput={(e) => setTitle(e.currentTarget.value)} />
          {error && <p role="alert" className="m-0 text-danger">{error}</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="submit" disabled={!title.trim()}>Save</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/** The code around a place that the text mentions. */
function Code({ path, line }: { path: string; line?: number }) {
  return (
    <DialogContent id="code-view" className="grid-cols-[minmax(0,1fr)] sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle className="font-mono text-sm">{path}</DialogTitle>
        <DialogDescription>{line ? `Line ${line}, in the code as it is now.` : 'The start of the file.'}</DialogDescription>
      </DialogHeader>
      <CodeLines path={path} line={line} className="max-h-[60vh]" />
    </DialogContent>
  );
}


function NewDoc({ pick: start }: { pick?: string }) {
  const { kinds, docs } = S.D!;
  const taken = (t: string) => docs.some((d) => d.title.toLowerCase() === t.trim().toLowerCase());
  // At first: the kind asked for, else the first kind in the life cycle that the project does not have yet.
  const [id, setId] = useState(start ?? (kinds.find((k) => !k.planned && !docs.some((d) => d.kind === k.id)) ?? kinds[0]).id);
  const kind = kinds.find((k) => k.id === id)!;
  // The title is the kind's name, or the next free "name 2", "name 3". It is changed in the document itself.
  const title = [kind.name, ...Array.from({ length: 98 }, (_, i) => `${kind.name} ${i + 2}`)].find((t) => !taken(t)) ?? kind.name;
  const sads = kind.id === 'test-spec' ? docs.filter((d) => d.kind === 'sad') : [];
  const [off, setOff] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = (k: Kind) => { setId(k.id); setError(''); };
  const create = async (write: boolean) => {
    setBusy(true);
    setError('');
    try {
      await newDoc(id, title.trim(), sads.map((d) => d.id).filter((x) => !off.includes(x)), write);
      close();
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  };
  return (
    <PanelDialog id="new-doc" title="New document" wide footer={<>
      {busy && <span role="status" className="mr-auto self-center text-[13px] text-muted-foreground">Creating. Indexing a new project can take a minute.</span>}
      {error && !busy && <span role="alert" className="mr-auto self-center text-[13px] text-danger">{error}</span>}
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => create(false)}>Create empty</Button>
      <Button size="sm" disabled={busy} onClick={() => create(true)}>Create and write with agent</Button>
    </>}>
      <KindGrid kinds={kinds} value={id} onPick={pick} note={(k) => { const n = docs.filter((d) => d.kind === k.id).length; return n ? `${n} in this project.` : ''; }} />
      {sads.length > 0 && (
        <div className="mt-1.5 flex flex-col gap-2 border-t border-divider px-2.5 pt-3 pb-1.5">
          {sads.map((d) => (
            <div key={d.id} className="flex items-start gap-2.5 text-[13px]">
              <Checkbox id={`link-${d.id}`} checked={!off.includes(d.id)} onCheckedChange={(on) => setOff(on ? off.filter((x) => x !== d.id) : [...off, d.id])} />
              <Label htmlFor={`link-${d.id}`} className="flex-col items-start gap-0.5 text-[13px] font-normal">Link to {d.title}<span className="text-xs text-muted-foreground">The agent can read it, and test cases can cite its sections.</span></Label>
            </div>
          ))}
        </div>
      )}
    </PanelDialog>
  );
}

// ---------- start screen ----------

/** The mark of archeture: the flag on the h. */
const Mark = () => (
  <svg viewBox="0 0 420 420" aria-hidden="true" className="h-56 w-auto text-soft">
    <path fill="currentColor" d="M164.451 202.327 L164.451 67.2 L189.072 67.2 L201.383 67.2 L201.383 67.2 C215.281 67.2 225.646 92.806 239.545 92.806 C253.443 92.806 263.808 67.2 277.707 67.2 C291.606 67.2 301.97 92.806 315.869 92.806 L315.869 158.789 C301.97 158.789 291.606 133.183 277.707 133.183 C263.808 133.183 253.443 158.789 239.545 158.789 C225.646 158.789 215.281 133.183 201.383 133.183 L201.383 133.183 L201.383 202.327 C235.986 210.638 261.704 241.785 261.704 278.938 L261.704 352.8 L224.772 352.8 L224.772 278.938 C224.772 255.822 206.033 237.083 182.917 237.083 C159.801 237.083 141.063 255.822 141.063 278.938 L141.063 352.8 L104.131 352.8 L104.131 278.938 C104.131 241.785 129.848 210.638 164.451 202.327 Z" />
  </svg>
);

/** No document is open: the mark, and what to do next with its keys. The documents are in Explorer, the
    recent ones in the menu (File, Open recent). */
export function Start() {
  const [busy, setBusy] = useState(false);
  const actions: [string, string, Shortcut, () => unknown][] = [
    ['choose-folder', 'Open folder', 'open', async () => { setBusy(true); await pickFolder().catch(() => {}); setBusy(false); }],
    ...(S.D!.no_project ? [] : [['new-document', 'New document', 'newDoc', () => openDialog({ kind: 'new' })] as [string, string, Shortcut, () => unknown]]),
    ['show-shortcuts', 'Keyboard shortcuts', 'help', () => { S.help = true; update(); }],
  ];
  return (
    <main id="start" aria-label="Start" className="flex min-h-screen flex-col items-center justify-center gap-8 px-6 pb-16">
      <h1 className="sr-only">archeture</h1>
      <Mark />
      <ul className="m-0 flex w-full max-w-80 list-none flex-col gap-0.5 p-0">
        {actions.map(([id, label, keys, run]) => (
          <li key={id}>
            <button id={id} disabled={busy && id === 'choose-folder'} onClick={() => { run(); }} className="flex h-9 w-full items-center justify-between gap-4 rounded-lg border-0 bg-transparent px-3 text-left text-muted-foreground hover:bg-soft hover:text-ink">
              {label}<Keys id={keys} />
            </button>
          </li>
        ))}
      </ul>
      <span id="start-status" role="status" className="h-5 text-muted-foreground">{busy ? 'Choose a folder in the dialog.' : ''}</span>
    </main>
  );
}

/** Copies an ID such as TC-001 when the user clicks it in the text. */
export function copyId(e: MouseEvent) {
  const code = (e.target as HTMLElement).closest?.('.body code');
  const id = code?.textContent?.trim() ?? '';
  if (/^[A-Z]{2,6}-\d{2,}$/.test(id)) navigator.clipboard.writeText(id).then(() => toast(`Copied ${id}.`), () => {});
}
