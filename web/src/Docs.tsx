// The documents of a project: the start screen, and the dialogs that add and rename them.
import { useState, type ReactNode } from 'react';
import type { Kind } from './types';
import { S, deleteKind, kindFromDoc, newDoc, openDoc, pickFolder, renameDoc, saveKind, toast, update } from './state';
import { Keys } from './Keys';
import { LogoMark } from './Logo';
import type { Shortcut } from './shortcuts';
import { Button } from '@/components/ui/button';
import { DocTag } from '@/components/DocTag';
import { CodeLines } from '@/components/code/CodeLines';
import { kindIcon, kindLook, type Look } from '@/components/KindIcon';
import { LookButton } from '@/components/LookPicker';
import { Separator } from '@/components/ui/separator';
import { IconButton } from './IconButton';
import { GripVertical, Plus, X } from 'lucide-react';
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
function KindGrid({ kinds, value, onPick, note, extra }: { kinds: Kind[]; value: string; onPick: (k: Kind) => void; note?: (k: Kind) => string; extra?: ReactNode }) {
  const mine = kinds.filter((k) => k.custom);
  return (<>
    <KindRows label="Kinds of document, in the order you write them" kinds={kinds.filter((k) => !k.custom)} value={value} onPick={onPick} note={note} />
    {(mine.length > 0 || extra) && <>
      <h3 className="m-0 px-3.5 pt-4 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">This project</h3>
      {mine.length > 0 && <KindRows label="This project's kinds of document" kinds={mine} value={value} onPick={onPick} note={note} />}
      {extra}
    </>}
  </>);
}

/** The last row of New document: a kind of the project's own, made in the kind editor. */
const CustomRow = () => (
  <button type="button" onClick={() => openDialog({ kind: 'kinds', id: '', back: true })}
    className="mt-1 flex h-auto w-full items-start gap-3 rounded-xl border-0 bg-transparent px-3.5 py-3 text-left text-[13px] hover:bg-soft">
    <Plus size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-muted-foreground" />
    <span className="min-w-0">
      <span className="block font-medium">Custom document</span>
      <span className="mt-1 block text-[12.5px] leading-5 text-muted-foreground">A kind of your own: name it, pick its sections and tell the agent how to write it. Saved with this project's documents.</span>
    </span>
  </button>
);

function KindRows({ label, kinds, value, onPick, note }: { label: string; kinds: Kind[]; value: string; onPick: (k: Kind) => void; note?: (k: Kind) => string }) {
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-col gap-1 p-0">
      {kinds.map((k) => {
        const on = k.id === value, extra = note?.(k), Icon = kindIcon(k.id), tint = kindLook(k.id).color;
        return (
          <li key={k.id} className="flex">
            <button type="button" aria-pressed={on} disabled={k.planned} onClick={() => onPick(k)}
              className={'flex h-auto w-full items-start gap-3 rounded-xl border-0 px-3.5 py-3 text-left text-[13px] hover:bg-soft ' + (on ? 'bg-soft' : 'bg-transparent')}>
              <Icon size={16} aria-hidden="true" className={'mt-0.5 shrink-0 ' + (on ? 'text-ink' : 'text-muted-foreground')} style={tint ? { color: tint } : undefined} />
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
function PanelDialog({ id, title, children, footer, wide, size }: { id: string; title: string; children: ReactNode; footer: ReactNode; wide?: boolean; size?: string }) {
  return (
    <DialogContent id={id} showCloseButton={false} className={'flex flex-col gap-0 overflow-hidden p-0 ' + (size ?? (wide ? 'h-[min(600px,calc(100dvh-4rem))] sm:max-w-3xl' : 'max-h-[min(600px,calc(100dvh-4rem))] sm:max-w-md'))}>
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
      {d?.kind === 'template' && <SaveTemplate key={d.doc} doc={d.doc} />}
      {d?.kind === 'kinds' && <KindsDialog key={d.id ?? ''} start={d.id} back={d.back} />}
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
        {k.standard && <p className="m-0 text-xs text-muted-foreground">Conforms to {k.standard}</p>}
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
      {!busy && !error && <button type="button" onClick={() => openDialog({ kind: 'kinds', id })} className="mr-auto self-center border-0 bg-transparent p-0 text-[13px] text-muted-foreground hover:text-ink">Document kinds…</button>}
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => create(false)}>Create empty</Button>
      <Button size="sm" disabled={busy} onClick={() => create(true)}>Create and write with agent</Button>
    </>}>
      <KindGrid kinds={kinds} value={id} onPick={pick} note={(k) => { const n = docs.filter((d) => d.kind === k.id).length; return n ? `${n} in this project.` : ''; }} extra={<CustomRow />} />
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

// ---------- kinds of the project ----------

const field = 'w-full rounded-lg border border-input bg-transparent px-2.5 text-[13px] text-ink outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

/** A tag from a name: the first letters of its words, such as VBRD for Vendor BRD. */
const tagOf = (name: string) => name.split(/\s+/).map((w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.slice(0, 1))).join('').toUpperCase().slice(0, 8);

/** Save as template: a new kind of document from the open document's outline. */
function SaveTemplate({ doc }: { doc: string }) {
  const d = S.D!.docs.find((x) => x.id === doc);
  const base = S.D!.kinds.find((k) => k.id === d?.kind);
  const [name, setName] = useState(d ? `${d.title} template` : '');
  const [tag, setTag] = useState('');
  const [summary, setSummary] = useState(base?.guide?.gist ?? '');
  const [prompt, setPrompt] = useState(base?.prompt ?? '');
  const [look, setLook] = useState<Look>(d ? kindLook(d.kind) : { icon: 'file-text', color: '' });
  const [text, setText] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const outline = S.D!.doc?.id === doc ? S.D!.sections : [];
  const save = async (edit: boolean) => {
    setBusy(true);
    setError('');
    try {
      const id = await kindFromDoc(doc, text, { name, tag: tag || tagOf(name), summary, prompt, ...look });
      toast(`Saved the kind ${name}. New document lists it under This project.`);
      openDialog(edit ? { kind: 'kinds', id } : null);
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  };
  return (
    <DialogContent id="save-template" className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Save as template</DialogTitle>
        <DialogDescription>Makes a new kind of document from the outline of {d?.title}. It is saved with the documents, so everyone on the project can start from it.</DialogDescription>
      </DialogHeader>
      <form className="contents" onSubmit={(e) => { e.preventDefault(); save(false); }}>
        <div className="flex flex-col gap-3.5">
          <div className="grid grid-cols-[minmax(0,1fr)_96px_auto] items-end gap-2.5">
            <div className="flex flex-col gap-1.5"><Label htmlFor="kind-name">Name</Label>
              <Input id="kind-name" value={name} onInput={(e) => setName(e.currentTarget.value)} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="kind-tag">Tag</Label>
              <Input id="kind-tag" value={tag} placeholder={tagOf(name)} maxLength={8} onInput={(e) => setTag(e.currentTarget.value.toUpperCase())} /></div>
            <LookButton value={look} onPick={setLook} label="Icon and color of the kind" size={16} box="size-9 border border-input" />
          </div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="kind-gist">What it is for</Label>
            <Input id="kind-gist" value={summary} onInput={(e) => setSummary(e.currentTarget.value)} /></div>
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0 text-[13px]">
            <legend className="mb-1.5 p-0 text-sm font-medium">Start new documents with</legend>
            <label className="flex items-start gap-2"><input type="radio" name="start" checked={!text} onChange={() => setText(false)} className="mt-0.5 accent-[var(--color-ink)]" />
              <span>The outline only <span className="text-muted-foreground">— sections and block types, empty</span></span></label>
            <label className="flex items-start gap-2"><input type="radio" name="start" checked={text} onChange={() => setText(true)} className="mt-0.5 accent-[var(--color-ink)]" />
              <span>The outline and its text <span className="text-muted-foreground">— as starter text to fill in</span></span></label>
          </fieldset>
          <div className="flex flex-col gap-1.5"><Label htmlFor="kind-prompt">Agent instructions</Label>
            <textarea id="kind-prompt" rows={3} value={prompt} onInput={(e) => setPrompt(e.currentTarget.value)} className={field + ' resize-y py-2 leading-5'} /></div>
          {outline.length > 0 && (
            <div className="flex flex-col gap-1 rounded-xl border border-divider px-3 py-2.5 text-[13px]">
              <span className="flex justify-between"><span className="font-medium">Outline</span><span className="text-muted-foreground">{outline.length} sections</span></span>
              <span className="line-clamp-2 text-muted-foreground">{outline.map((x) => `${x.num} ${x.title}`.trim()).join(' · ')}</span>
            </div>
          )}
          {error && <p role="alert" className="m-0 text-danger">{error}</p>}
        </div>
        <DialogFooter className="items-center">
          <button type="button" disabled={busy || !name.trim()} onClick={() => save(true)} className="mr-auto border-0 bg-transparent p-0 text-[13px] text-muted-foreground hover:text-ink disabled:opacity-50">Save and edit sections…</button>
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy || !name.trim()}>Save template</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

const SOURCES: [Kind['sections'][number]['source'], string][] = [['agent', 'Agent'], ['you', 'You'], ['graph', 'Graph']];
const RENDER_AS = ['prose', 'table', 'diagram', 'sequence', 'code', 'adr', 'rows', 'cards', 'matrix', 'deflist', 'keyvalue'] as const;

const blankKind = (): Kind => ({
  id: '', tag: '', name: '', standard: '', summary: '', planned: false, custom: true, prompt: '',
  sections: [{ num: '', title: 'Metadata', blocks: ['keyvalue'], source: 'you' }, { num: '1', title: 'Introduction', blocks: ['prose'], source: 'agent' }],
});

/** The next number after the last section: a section after the last top one, or a subsection under it. */
function nextNum(sections: Kind['sections'], sub: boolean): string {
  const top = sections.map((s) => s.num).filter((n) => /^\d+$/.test(n)).map(Number);
  const last = top.length ? Math.max(...top) : 0;
  if (!sub || !last) return String(last + 1);
  const kids = sections.map((s) => s.num).filter((n) => n.startsWith(`${last}.`)).map((n) => Number(n.split('.')[1]) || 0);
  return `${last}.${(kids.length ? Math.max(...kids) : 0) + 1}`;
}

/** Document kinds: the built-in ones, whose icon and color the project can change, and the project's own,
    whose outline, name and agent instructions it edits. */
function KindsDialog({ start, back }: { start?: string; back?: boolean }) {
  const kinds = S.D!.kinds, docs = S.D!.docs;
  const [sel, setSel] = useState(start ?? kinds.find((k) => k.custom)?.id ?? kinds[0].id);
  // From S.D at the time of the call: after a save or a delete, the reloaded kinds.
  const pickKind = (id: string) => structuredClone(S.D!.kinds.find((k) => k.id === id) ?? blankKind());
  const [draft, setDraft] = useState<Kind>(() => pickKind(sel));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const select = (id: string) => { setSel(id); setDraft(pickKind(id)); setError(''); };
  const fresh = () => { setSel(''); setDraft(blankKind()); setError(''); };
  const set = (p: Partial<Kind>) => setDraft({ ...draft, ...p });
  const setSection = (i: number, p: Partial<Kind['sections'][number]>) => set({ sections: draft.sections.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const look = { icon: draft.icon || kindLook(draft.id).icon, color: draft.color ?? '' };
  const used = docs.filter((d) => d.kind === draft.id).length;
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try { await f(); } catch (e) { setError(String(e)); } finally { setBusy(false); }
  };
  const save = () => run(async () => {
    const id = await saveKind({ ...draft, tag: draft.tag || tagOf(draft.name) });
    toast(`Saved ${draft.name || 'the kind'}.`);
    // From New document's Custom document: back there, with the new kind picked.
    if (back && draft.custom) openDialog({ kind: 'new', pick: id });
    else select(id);
  });
  const remove = () => run(async () => { await deleteKind(draft.id); select(draft.custom ? kinds[0].id : draft.id); });
  const row = (on: boolean) => 'flex h-[30px] w-full items-center gap-2 rounded-lg border-0 px-2 text-left text-[13px] ' + (on ? 'bg-mark font-medium' : 'bg-transparent hover:bg-soft');
  const KindRow = ({ k }: { k: Kind }) => {
    const Icon = kindIcon(k.id), tint = kindLook(k.id).color, n = docs.filter((d) => d.kind === k.id).length;
    return (
      <button type="button" aria-current={k.id === sel ? 'true' : undefined} onClick={() => select(k.id)} className={row(k.id === sel)}>
        <Icon size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" style={tint ? { color: tint } : undefined} />
        <span className="min-w-0 flex-1 truncate">{k.name}</span>
        {k.custom && <span className="text-[11px] text-muted-foreground">{n} {n === 1 ? 'doc' : 'docs'}</span>}
      </button>
    );
  };
  const grid = 'grid grid-cols-[20px_52px_minmax(0,1fr)_minmax(0,210px)_92px_28px] items-center gap-2';
  return (
    <PanelDialog id="kinds" title="Document kinds" size="h-[min(720px,calc(100dvh-4rem))] sm:max-w-5xl" footer={<>
      {draft.custom && sel && <Button variant="ghost" size="sm" disabled={busy} onClick={remove} className="text-danger">Delete kind</Button>}
      {!draft.custom && (draft.icon || draft.color) && <Button variant="ghost" size="sm" disabled={busy} onClick={remove}>Use the built-in look</Button>}
      {error ? <span role="alert" className="mr-auto self-center text-[13px] text-danger">{error}</span>
        : <span className="mr-auto self-center text-xs text-muted-foreground">{draft.custom
          ? (used ? `${used} document${used === 1 ? '' : 's'} use this kind. Changes apply to new documents; existing ones keep their outline.` : 'Changes apply to new documents of this kind.')
          : 'Built-in kinds keep their outline. Their icon and color change for this project.'}</span>}
      <Button size="sm" disabled={busy} onClick={save}>Save</Button>
    </>}>
      <div className="-m-3 flex h-[calc(100%+1.5rem)] min-h-0">
        <nav aria-label="Kinds" className="flex w-60 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-divider p-2.5">
          <h3 className="m-0 px-2 pt-1 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Built in</h3>
          {kinds.filter((k) => !k.custom).map((k) => <KindRow key={k.id} k={k} />)}
          <h3 className="m-0 px-2 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">This project</h3>
          {kinds.filter((k) => k.custom).map((k) => <KindRow key={k.id} k={k} />)}
          <button type="button" onClick={fresh} className={row(sel === '') + ' text-muted-foreground'}><Plus size={14} aria-hidden="true" />New kind</button>
        </nav>
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex min-w-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 py-4 text-[13px]">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_110px] items-end gap-2.5">
            <LookButton value={look} onPick={(l) => set(l)} label="Icon and color of the kind" size={16} box="size-9 border border-input" />
            <div className="flex flex-col gap-1.5"><Label htmlFor="k-name">Name</Label>
              <Input id="k-name" value={draft.name} readOnly={!draft.custom} onInput={(e) => set({ name: e.currentTarget.value })} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="k-tag">Tag</Label>
              <Input id="k-tag" value={draft.tag} placeholder={tagOf(draft.name)} maxLength={8} readOnly={!draft.custom} onInput={(e) => set({ tag: e.currentTarget.value.toUpperCase() })} /></div>
          </div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="k-gist">What it is for</Label>
            <Input id="k-gist" value={draft.custom ? draft.summary : (draft.guide?.gist ?? draft.summary)} readOnly={!draft.custom} onInput={(e) => set({ summary: e.currentTarget.value })} /></div>
          <div role="table" aria-label="Sections" className="flex flex-col gap-1">
            <div role="row" className={grid + ' px-1 text-xs text-muted-foreground'}><span /><span role="columnheader">No.</span><span role="columnheader">Section</span><span role="columnheader">Blocks</span><span role="columnheader">Filled by</span><span /></div>
            {draft.sections.map((s, i) => (
              <div role="row" key={i} draggable={draft.custom} onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (drag === null || drag === i) return; const xs = [...draft.sections]; const [m] = xs.splice(drag, 1); xs.splice(i, 0, m); set({ sections: xs }); setDrag(null); }}
                className={grid + ' h-9 rounded-lg px-1 ' + (drag === i ? 'bg-panel' : '')}>
                <GripVertical size={14} aria-hidden="true" className={draft.custom ? 'cursor-grab text-faint' : 'invisible'} />
                <input aria-label="Number" value={s.num} readOnly={!draft.custom} onInput={(e) => setSection(i, { num: e.currentTarget.value })} className={field + ' h-7 border-transparent px-1.5 tabular-nums text-muted-foreground'} />
                <input aria-label="Section title" value={s.title} readOnly={!draft.custom} onInput={(e) => setSection(i, { title: e.currentTarget.value })}
                  className={field + ' h-7 border-transparent px-1.5'} style={{ paddingLeft: s.num.includes('.') ? 20 : undefined }} />
                <span className="flex min-w-0 items-center gap-1 overflow-hidden">
                  {s.blocks.map((b, j) => (
                    <button key={j} type="button" disabled={!draft.custom} title={draft.custom ? `Remove ${b}` : b} onClick={() => setSection(i, { blocks: s.blocks.filter((_, x) => x !== j) })}
                      className="shrink-0 rounded-md border-0 bg-soft px-1.5 py-0.5 text-[11px] text-muted-foreground enabled:hover:text-ink">{b}</button>
                  ))}
                  {draft.custom && (
                    <select aria-label="Add a block" value="" onChange={(e) => setSection(i, { blocks: [...s.blocks, e.currentTarget.value as Kind['sections'][number]['blocks'][number]] })}
                      className="h-6 w-7 shrink-0 cursor-pointer appearance-none rounded-md border-0 bg-transparent text-center text-xs text-faint hover:bg-soft">
                      <option value="" disabled>+</option>{RENDER_AS.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  )}
                </span>
                <select aria-label="Filled by" value={s.source} disabled={!draft.custom} onChange={(e) => setSection(i, { source: e.currentTarget.value as Kind['sections'][number]['source'] })}
                  className={field + ' h-7 px-1.5 text-xs'}>{SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                {draft.custom ? <IconButton icon={X} alt={`Remove ${s.title || 'section'}`} size="icon-xs" onClick={() => set({ sections: draft.sections.filter((_, x) => x !== i) })} /> : <span />}
              </div>
            ))}
            {draft.custom && (
              <div className="flex gap-4 px-1 pt-1.5 text-xs">
                <button type="button" onClick={() => set({ sections: [...draft.sections, { num: nextNum(draft.sections, false), title: '', blocks: ['prose'], source: 'agent' }] })} className="border-0 bg-transparent p-0 text-muted-foreground hover:text-ink">+ Section</button>
                <button type="button" onClick={() => set({ sections: [...draft.sections, { num: nextNum(draft.sections, true), title: '', blocks: ['prose'], source: 'agent' }] })} className="border-0 bg-transparent p-0 text-muted-foreground hover:text-ink">+ Subsection</button>
              </div>
            )}
          </div>
          {draft.custom && (
            <div className="flex flex-col gap-1.5"><Label htmlFor="k-prompt">Agent instructions</Label>
              <textarea id="k-prompt" rows={3} value={draft.prompt ?? ''} onInput={(e) => set({ prompt: e.currentTarget.value })} className={field + ' resize-y py-2 leading-5'} /></div>
          )}
        </form>
      </div>
    </PanelDialog>
  );
}

// ---------- start screen ----------

const Mark = () => <LogoMark className="h-56 w-auto text-soft" />;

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
