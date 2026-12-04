import { Code, FileText, Folder, TriangleAlert } from 'lucide-react';
import type { Block, CodeRef } from '@/types';
import { S, codeRefs, keepCite, openCode, toast, update } from '@/state';
import { citeOf } from '@/squiggles';
import { Button } from '@/components/ui/button';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { Separator } from '@/components/ui/separator';
import { CodeLines } from './CodeLines';
import { cn } from 'cn';

/** How a link stands: fine, its code changed since the text was checked, or its code left the graph. */
export type CodeRefState = 'ok' | 'changed' | 'gone';

/** "src/app.rs:623", or the file alone when the line is not known. */
export const place = (r: CodeRef) => (r.line ? `${r.file}:${r.line}` : r.file);

/** The name a line of text uses for a link: a path as written, a symbol without its "()" or its module. */
const nameOf = (r: CodeRef) => (r.kind ? r.label : r.label.replace(/\(\)$/, '').split('::').pop()!);
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The line of text names the link: the path, or the symbol as a whole word. */
export function mentions(text: string, r: CodeRef): boolean {
  const n = nameOf(r);
  if (!n) return false;
  if (r.kind) return text.includes(n);
  return new RegExp(`(^|[^\\w])${escape(n)}(?![\\w])`).test(text);
}

/** The state of each link of a block, from the problems the page shows: a cite warning with a print says
    the code changed. A link the graph lost is gone. */
export function refState(block: string, r: CodeRef): CodeRefState {
  if (r.gone) return 'gone';
  const changed = S.issues.some((i) => i.block === block && !i.ignored && citeOf(i)?.cite === r.id && citeOf(i)?.changed);
  return changed ? 'changed' : 'ok';
}

// The code links of each block, once fetched, so the editor can place them while it draws (refsNow). A
// block is asked for when it has cites or inline code, once for each rev.
const store = new Map<string, { rev: number; refs: CodeRef[] }>();
const asking = new Set<string>();
let version = 0;
/** Grows each time links arrive, so the editor knows to place them again. */
export const refsVersion = () => version;
const linkable = (b: Block) => b.cites.length > 0 || b.content.includes('`');

/** The links of a block as far as they are known now. Asks for them when they are not, and redraws then. */
export function refsNow(b: Block | undefined): CodeRef[] {
  if (!b || !linkable(b)) return [];
  const have = store.get(b.id);
  if (have?.rev === b.rev) return have.refs;
  const key = b.id + ':' + b.rev;
  if (!asking.has(key)) {
    asking.add(key);
    codeRefs(b.id, b.rev).then((refs) => { store.set(b.id, { rev: b.rev, refs }); asking.delete(key); version++; update(); });
  }
  return have?.refs ?? [];
}

/** The code links of a block (code_refs), for a component. */
export function useCodeRefs(b: Block | undefined): CodeRef[] {
  return refsNow(b);
}

const chipTone: Record<CodeRefState, string> = {
  ok: 'bg-soft text-ink hover:bg-mark',
  changed: 'bg-stale/14 text-stale hover:bg-stale/22',
  gone: 'border border-dashed border-line bg-transparent text-muted-foreground',
};

const copyPath = (r: CodeRef) => navigator.clipboard.writeText(place(r)).then(() => toast(`Copied ${place(r)}.`), () => toast('The browser did not allow the copy.'));

/** One code link as a chip: its name and file:line. A link with a line opens the code; a gone one is text. */
export function CodeRefChip({ codeRef: r, state = 'ok', className, ...rest }: { codeRef: CodeRef; state?: CodeRefState; className?: string } & React.ComponentProps<'button'>) {
  const Icon = state === 'changed' ? TriangleAlert : r.kind === 'folder' ? Folder : r.kind === 'file' ? FileText : Code;
  const what = r.kind === 'folder' ? `folder, ${r.count} files` : r.kind === 'file' ? 'file' : place(r);
  const label = `${r.label}, ${what}${state === 'changed' ? ', changed since the text was checked' : state === 'gone' ? ', not in the code any more' : ''}`;
  // A folder has no viewer: its chip copies the path.
  const act = r.kind === 'folder' ? () => copyPath(r) : () => openCode(r.file, r.line);
  return (
    <button type="button" aria-label={label} title={r.kind === 'folder' ? 'Copy the path' : undefined} disabled={state === 'gone'} onClick={act} {...rest}
      className={cn('inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border-0 px-2.5 text-xs transition-colors duration-150 disabled:cursor-default', chipTone[state], className)}>
      {state !== 'gone' && <Icon size={12} aria-hidden="true" className={cn('shrink-0', state === 'ok' && 'text-muted-foreground')} />}
      {r.kind ? (
        <>
          <span className="truncate font-mono">{r.label}</span>
          {r.kind === 'folder' && <span className="shrink-0 text-muted-foreground">{r.count} {r.count === 1 ? 'file' : 'files'}</span>}
        </>
      ) : (
        <>
          <span className={cn('truncate font-medium', state === 'gone' && 'line-through')}>{r.label}</span>
          <span className={cn('truncate font-mono', state === 'ok' && 'text-muted-foreground')}>{place(r)}</span>
        </>
      )}
      {state !== 'ok' && <span className="shrink-0">{state}</span>}
    </button>
  );
}

/** A chip with a peek at the code: on hover or focus, the first lines at the linked line, with Open the
    code, Copy path and, when a block is given, Detach. A gone link has no peek. */
export function CodePeek({ codeRef: r, state = 'ok', block, className }: { codeRef: CodeRef; state?: CodeRefState; block?: string; className?: string }) {
  if (state === 'gone' || r.kind === 'folder' || (!r.line && r.kind !== 'file')) return <CodeRefChip codeRef={r} state={state} className={className} />;
  const copy = () => copyPath(r);
  return (
    <HoverCard>
      <HoverCardTrigger delay={350} render={<CodeRefChip codeRef={r} state={state} className={className} />} />
      <HoverCardContent side="bottom" align="start" className="w-[min(620px,calc(100vw-16px))] gap-0 overflow-hidden p-0">
        <div className="flex items-center gap-2 px-3 py-2 text-xs">
          <span className="font-mono">{r.file}</span>
          <span className="text-muted-foreground">{r.line ? `line ${r.line}` : 'the start of the file'}</span>
          {state === 'changed' && <span className="ml-auto text-stale">Changed since the text was checked</span>}
        </div>
        <Separator />
        <CodeLines path={r.file} line={r.line} count={6} className="rounded-none" />
        <Separator />
        <div className="flex gap-0.5 p-1">
          <Button variant="ghost" size="xs" onClick={() => openCode(r.file, r.line)}>Open the code</Button>
          <Button variant="ghost" size="xs" onClick={copy}>Copy path</Button>
          {block && !r.kind && <Button variant="ghost" size="xs" title="The text is not about this code: stop checking it" onClick={() => keepCite(block, r.id, true)}>Detach</Button>}
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

/** Links that no line of text names: a diagram's links that its discussion (the next block) names are
    placed there, a rich block's under the line that names them (codeRefsExtension). */
export function unplaced(b: Block, refs: CodeRef[], next?: Block): CodeRef[] {
  const texts = [b.render_as === 'diagram' || b.render_as === 'sequence' ? '' : b.content, next?.content ?? ''];
  return refs.filter((r) => !texts.some((t) => t && mentions(t, r)));
}

/** A row of chips with peeks. */
export function CodeRefRow({ refs, block, className }: { refs: CodeRef[]; block: string; className?: string }) {
  if (!refs.length) return null;
  return (
    <ul aria-label="Linked code" className={cn('m-0 flex list-none flex-wrap items-center gap-1.5 p-0', className)}>
      {refs.map((r) => <li key={r.id} className="flex min-w-0"><CodePeek codeRef={r} state={refState(block, r)} block={block} /></li>)}
    </ul>
  );
}

/** The links of a block that no line places, as a row under the block. Nothing when every link has its line. */
export function CodeRefs({ block, next, className }: { block: Block; next?: Block; className?: string }) {
  const refs = unplaced(block, useCodeRefs(block), next);
  return <CodeRefRow refs={refs} block={block.id} className={className} />;
}
