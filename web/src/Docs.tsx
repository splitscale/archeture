// The documents of a project: the list, the switcher in the header, and the dialogs that add and rename them.
import type { ThemedToken } from 'shiki/core';
import { tokens } from './highlight';
import { useEffect, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Copy, FolderOpen, Pencil, Plus } from 'lucide-react';
import type { DocInfo, Kind, RecentDoc } from './types';
import { S, ago, call, copyDoc, newDoc, openDoc, openProject, pickFolder, isDark, renameDoc, toast, update } from './state';
import { Keys } from './Keys';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuShortcut, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const Tag = ({ children }: { children: ReactNode }) => (
  <span className="w-11 shrink-0 rounded-sm bg-soft py-px text-center text-xs font-medium text-muted-foreground">{children}</span>
);

const field = 'h-9 w-full rounded-lg border border-line px-2.5';

// ---------- header ----------

export function Switcher() {
  const d = S.D!.doc!;
  const tag = S.D!.docs.find((x) => x.id === d.id)?.tag;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button id="doc-switcher" variant="outline" className="max-w-80 shrink-0" />}>
        <span className="rounded-sm bg-soft px-1.5 text-xs font-medium text-muted-foreground">{tag}</span>
        <span className="truncate">{d.title}</span>
        <ChevronDown data-icon="inline-end" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent id="doc-menu" className="menu w-96" align="start">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Documents in this project</DropdownMenuLabel>
          {S.D!.docs.map((x) => (
            <DropdownMenuItem key={x.id} onClick={() => openDoc(x.id)} aria-current={x.id === d.id ? 'true' : undefined}>
              <Tag>{x.tag}</Tag><span className="min-w-0 flex-1 truncate font-medium">{x.title}</span>{x.id === d.id && <Check />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => openDialog({ kind: 'new' })}><Plus />New document…<DropdownMenuShortcut className="pl-4"><Keys id="newDoc" /></DropdownMenuShortcut></DropdownMenuItem>
          <DropdownMenuItem onClick={() => openDialog({ kind: 'rename', id: d.id })}><Pencil />Rename…</DropdownMenuItem>
          <DropdownMenuItem onClick={async () => { const id = await copyDoc(d.id); openDialog({ kind: 'rename', id }); }}><Copy />Duplicate</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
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
      {d?.kind === 'new' && <NewDoc />}
      {d?.kind === 'code' && <Code key={d.path + d.line} path={d.path} line={d.line} />}
    </Dialog>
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
        <div>
          <label htmlFor="doc-title" className="mb-1 block text-muted-foreground">Title</label>
          <input id="doc-title" className={field} value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
          {error && <p role="alert" className="m-0 mt-1.5 text-danger">{error}</p>}
        </div>
        <DialogFooter className="border-divider">
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="submit" disabled={!title.trim()}>Save</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/** The code around a place that the text mentions. */
function Code({ path, line }: { path: string; line?: number }) {
  // Each line comes as its number, padded to 5, two spaces, then the code (files::read).
  const [rows, setRows] = useState<{ n: number; code: string }[] | null>(null);
  const [error, setError] = useState('');
  const [colors, setColors] = useState<ThemedToken[][] | null>(null);
  useEffect(() => {
    call<string>('read_code', { path, line }).then((text) => {
      const r = text.replace(/\n$/, '').split('\n').map((l) => ({ n: parseInt(l.slice(0, 5)), code: l.slice(7) }));
      setRows(r);
      tokens(path, r.map((x) => x.code).join('\n'), isDark()).then(setColors, () => {}); // no colors: plain text
    }, (e) => setError(String(e)));
  }, []);
  return (
    <DialogContent id="code-view" className="grid-cols-[minmax(0,1fr)] sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle className="font-mono text-sm">{path}</DialogTitle>
        <DialogDescription>{line ? `Line ${line}, in the code as it is now.` : 'The start of the file.'}</DialogDescription>
      </DialogHeader>
      <pre className="m-0 max-h-[60vh] overflow-auto rounded-lg bg-panel py-2 font-mono text-xs leading-5">
        {error || !rows ? <div className="px-3">{error || 'Reading…'}</div> : rows.map((r, i) => (
          <div key={i} className={'flex w-max min-w-full pr-3' + (r.n === line ? ' bg-mark' : '')}>
            <span aria-hidden="true" className="sticky left-0 w-12 shrink-0 bg-inherit pr-3 text-right text-muted-foreground select-none">{r.n || ''}</span>
            <code>{colors?.[i]?.length ? colors[i].map((t, j) => <span key={j} style={{ color: t.color }}>{t.content}</span>) : r.code || ' '}</code>
          </div>
        ))}
      </pre>
    </DialogContent>
  );
}

const SOURCE = { graph: ['Graph', 'generated by a tool'], agent: ['Agent', 'written from the graph'], you: ['You', 'a person defines this'] } as const;
const SourceTag = ({ id }: { id: keyof typeof SOURCE }) => (
  <span className={'shrink-0 rounded-sm px-1.5 text-xs font-medium ' + (id === 'you' ? 'bg-comment text-ink' : 'bg-soft text-muted-foreground')}>{SOURCE[id][0]}</span>
);
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled';

function NewDoc() {
  const { kinds, docs } = S.D!;
  const taken = (t: string) => docs.some((d) => d.title.toLowerCase() === t.trim().toLowerCase());
  const [id, setId] = useState((kinds.find((k) => !k.planned && !docs.some((d) => d.kind === k.id)) ?? kinds[0]).id);
  const kind = kinds.find((k) => k.id === id)!;
  const [typed, setTyped] = useState<string | null>(null);
  const title = typed ?? (taken(kind.name) ? '' : kind.name);
  const sads = kind.id === 'test-spec' ? docs.filter((d) => d.kind === 'sad') : [];
  const [off, setOff] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = (k: Kind) => { setId(k.id); setTyped(null); setError(''); };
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
    <DialogContent id="new-doc" className="max-h-[calc(100vh-4rem)] overflow-auto sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle>New document</DialogTitle>
        <DialogDescription>A project can hold any number of documents, also several of the same kind.</DialogDescription>
      </DialogHeader>
      <form className="contents" onSubmit={(e) => { e.preventDefault(); create(true); }}>
        <div className="grid gap-5 sm:grid-cols-[260px_minmax(0,1fr)]">
          <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
            <legend className="mb-1.5 p-0 text-muted-foreground">Kind</legend>
            {kinds.map((k) => {
              const n = docs.filter((d) => d.kind === k.id).length;
              return (
                <label key={k.id} className={'flex items-center gap-2.5 rounded-lg px-2 py-2 has-focus-visible:outline-2 has-focus-visible:outline-ink ' + (k.planned ? 'text-faint' : 'cursor-pointer hover:bg-soft') + (k.id === id ? ' bg-soft' : '')}>
                  <input type="radio" name="kind" className="sr-only" checked={k.id === id} disabled={k.planned} onChange={() => pick(k)} />
                  <Tag>{k.tag}</Tag>
                  <span className="min-w-0"><span className="block font-medium">{k.name}</span>{(k.planned || n > 0) && <span className="block text-xs text-muted-foreground">{k.planned ? 'Planned' : `${n} in this project`}</span>}</span>
                </label>
              );
            })}
          </fieldset>
          <div className="flex min-w-0 flex-col gap-4">
            <div>
              <p className="m-0 mb-1 text-muted-foreground">Conforms to {kind.standard}</p>
              <p className="m-0">{kind.summary}</p>
            </div>
            <div>
              <label htmlFor="doc-title" className="mb-1 block text-muted-foreground">Title</label>
              <input id="doc-title" className={field} value={title} placeholder={`For example: Web app, ${kind.name.toLowerCase()}`} onInput={(e) => setTyped(e.currentTarget.value)} />
              <p className={'m-0 mt-1 text-xs ' + (error || taken(title) ? 'text-danger' : 'text-muted-foreground')} role={error ? 'alert' : undefined}>
                {error || (taken(title) ? 'Another document has this title.' : title.trim() ? <code className="font-mono">{S.D!.project}/.archeture/docs/{slug(title)}/</code> : 'Give this document a title of its own.')}
              </p>
            </div>
            <div className="overflow-hidden rounded-lg border border-divider">
              <p className="m-0 border-b border-divider bg-panel px-3 py-1.5 text-muted-foreground">Outline, {kind.sections.filter((s) => s.blocks.length).length} sections to fill</p>
              <ul className="m-0 max-h-56 list-none overflow-auto p-0">
                {kind.sections.map((s) => (
                  <li key={s.num + s.title} className={'flex items-center gap-2 px-3 py-1' + (s.num.includes('.') ? ' pl-7' : '')}>
                    <span className="min-w-0 flex-1 truncate">{s.num} {s.title}</span>{s.blocks.length > 0 && <SourceTag id={s.source} />}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {(Object.keys(SOURCE) as (keyof typeof SOURCE)[]).map((k) => <span key={k} className="flex items-center gap-1.5"><SourceTag id={k} />{SOURCE[k][1]}</span>)}
            </div>
            {sads.map((d) => (
              <label key={d.id} className="flex cursor-pointer items-start gap-2.5">
                <input type="checkbox" className="mt-1" checked={!off.includes(d.id)} onChange={(e) => setOff(e.currentTarget.checked ? off.filter((x) => x !== d.id) : [...off, d.id])} />
                <span>Link to {d.title}<span className="block text-xs text-muted-foreground">The agent can read it, and test cases can cite its sections.</span></span>
              </label>
            ))}
          </div>
        </div>
        <DialogFooter className="border-divider">
          {busy && <span role="status" className="mr-auto self-center text-muted-foreground">Creating. Indexing a new project can take a minute.</span>}
          <Button type="button" variant="outline" disabled={busy || !title.trim() || taken(title)} onClick={() => create(false)}>Create empty</Button>
          <Button type="submit" disabled={busy || !title.trim() || taken(title)}>Create and write with agent</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

// ---------- start screen ----------

function Row({ tag, title, folder, note, onClick }: { tag: string; title: string; folder: string; note: string; onClick: () => void }) {
  return (
    <li className="border-b border-divider last:border-b-0">
      <button onClick={onClick} className="doc-row flex h-auto min-h-12 w-full items-center gap-3 rounded-none border-0 px-3.5 py-2 text-left">
        <Tag>{tag}</Tag>
        <span className="max-w-[60%] shrink-0 truncate font-medium">{title}</span>
        <span title={folder} className="min-w-0 flex-1 truncate text-right font-mono text-xs text-muted-foreground max-sm:invisible">{folder}</span>
        <span className="w-28 shrink-0 text-right text-xs text-muted-foreground">{note}</span>
      </button>
    </li>
  );
}

const List = ({ children }: { children: ReactNode }) => <ul className="m-0 list-none overflow-hidden rounded-xl border border-line p-0">{children}</ul>;

const progress = (d: DocInfo) => `${d.done} of ${d.total} sections`;

export function Start() {
  const [busy, setBusy] = useState('');
  const [recent, setRecent] = useState<RecentDoc[]>([]);
  useEffect(() => { call<RecentDoc[]>('recent_docs').then(setRecent).catch(() => {}); }, [S.D]);
  const D = S.D!;
  const run = async (msg: string, f: () => Promise<unknown>) => {
    setBusy(msg);
    await f().catch(() => {});
    setBusy('');
  };
  return (
    <main id="start" className="mx-auto flex max-w-[860px] flex-col gap-8 px-6 py-16">
      <div>
        <h1 className="m-0 mb-2 text-[30px] font-bold">Open a project</h1>
        <p className="m-0 text-muted-foreground">Choose a folder. A project can hold any number of documents, of any kind. The agent writes each one from your code.</p>
      </div>
      <section aria-labelledby="folder-label">
        <h2 id="folder-label" className="m-0 mb-2 text-[13px] font-semibold text-muted-foreground">Project folder</h2>
        <div className="flex flex-wrap items-center gap-2">
          {!D.no_project && <code className="flex h-10 min-w-0 flex-1 items-center truncate rounded-xl border border-line px-3.5 font-mono text-[13px]">{D.path_display}</code>}
          <button id="choose-folder" disabled={!!busy} onClick={() => run('Choose a folder in the dialog.', pickFolder)} className="flex h-10 items-center gap-2 rounded-xl px-4 font-semibold"><FolderOpen size={16} className="icon" /> Choose folder…</button>
          <span id="start-status" role="status" className="text-muted-foreground">{busy}</span>
        </div>
      </section>
      {!D.no_project && (
        <section aria-labelledby="docs-label">
          <h2 id="docs-label" className="m-0 mb-2 text-[13px] font-semibold text-muted-foreground">Documents in this folder{D.docs.length ? ` (${D.docs.length})` : ''}</h2>
          <List>
            {D.docs.map((d) => <Row key={d.id} tag={d.tag} title={d.title} folder={`.archeture/docs/${d.id}/`} note={progress(d)} onClick={() => openDoc(d.id)} />)}
            <li>
              <button id="new-document" onClick={() => openDialog({ kind: 'new' })} className="flex h-auto min-h-12 w-full items-center gap-3 rounded-none border-0 px-3.5 py-2 text-left">
                <span className="flex w-11 justify-center"><Plus size={16} aria-hidden="true" /></span>
                <span className="font-medium">New document…</span>
                <span className="text-xs text-muted-foreground">{D.docs.length ? 'Any kind, as many as you need' : 'This folder has no documents yet'}</span>
              </button>
            </li>
          </List>
        </section>
      )}
      <section id="recent" aria-labelledby="recent-label">
        <h2 id="recent-label" className="m-0 mb-2 text-[13px] font-semibold text-muted-foreground">Recent documents</h2>
        {recent.length === 0
          ? <p className="m-0 rounded-xl border border-dashed border-line px-3.5 py-3 text-muted-foreground">No recent documents yet. Documents that you open show here.</p>
          : <List>{recent.map((r) => <Row key={r.path + r.id} tag={r.tag} title={r.title} folder={r.folder} note={ago(r.at)} onClick={() => run(`Opening ${r.title}.`, () => openProject(r.path, r.id))} />)}</List>}
      </section>
    </main>
  );
}

/** Copies an ID such as TC-001 when the user clicks it in the text. */
export function copyId(e: MouseEvent) {
  const code = (e.target as HTMLElement).closest?.('.body code');
  const id = code?.textContent?.trim() ?? '';
  if (/^[A-Z]{2,6}-\d{2,}$/.test(id)) navigator.clipboard.writeText(id).then(() => toast(`Copied ${id}.`), () => {});
}
