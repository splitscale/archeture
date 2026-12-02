// What validate found: the counts in the footer, and the issues of one block under it.
import { CircleX, ChevronDown, TriangleAlert } from 'lucide-react';
import type { Issue } from './types';
import { S, block, blockName, fixWithAgent, ignoreIssue, sectionOf, startEdit, update } from './state';
import { goToBlock } from './ChatLog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const Icon = ({ level, plain }: { level: Issue['level']; plain?: boolean }) => (level === 'error'
  ? <CircleX size={14} aria-hidden="true" className={plain ? '' : 'text-danger'} />
  : <TriangleAlert size={14} aria-hidden="true" className={plain ? '' : 'text-stale'} />);

const jump = (i: Issue) => {
  if (i.block) goToBlock(i.block);
  else document.getElementById('sec-' + i.section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const where = (i: Issue) => {
  const s = sectionOf(i.section);
  return (i.block && block(i.block) ? blockName(i.block) : `${s?.num ?? ''} ${s?.title ?? ''}`).trim();
};

export function IssueCounts() {
  const open = S.issues.filter((i) => !i.ignored).sort((a, b) => a.level.localeCompare(b.level)); // errors first
  const n = (level: Issue['level']) => open.filter((i) => i.level === level).length;
  const label = `${n('error')} errors, ${n('warning')} warnings`;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<button id="issue-counts" aria-label={label} title={label} className="mr-auto flex h-full items-center gap-1 rounded-lg border-0 bg-transparent px-2 text-xs text-muted-foreground" />}>
        <Icon level="error" plain />{n('error')}<span className="w-1" /><Icon level="warning" plain />{n('warning')}
      </DropdownMenuTrigger>
      <DropdownMenuContent id="issue-menu" className="menu max-h-[50vh] w-96" side="top" align="start">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{open.length ? 'Found by validate' : 'No issues'}</DropdownMenuLabel>
          {open.map((i) => (
            <DropdownMenuItem key={i.key} className="items-start" onClick={() => jump(i)}>
              <span className="mt-0.5"><Icon level={i.level} /></span>
              <span className="min-w-0"><span className="block">{i.text}</span><span className="block text-xs text-muted-foreground">{where(i)}</span></span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The issues of a block, each with what the user can do about it. */
export function BlockIssues({ id }: { id: string }) {
  const list = S.issues.filter((i) => i.block === id);
  if (!list.length) return null;
  return (
    <ul aria-label="Issues" className="issues m-0 mt-1 flex list-none flex-wrap gap-1.5 p-0">
      {list.map((i) => (
        <li key={i.key}>
          {i.ignored ? (
            <span className="flex h-6 items-center gap-1.5 rounded-md border border-dashed border-line pl-2 text-xs text-muted-foreground">
              Ignored: <s>{i.text}</s><Button variant="ghost" size="xs" onClick={() => ignoreIssue(i.key, false)}>Restore</Button>
            </span>
          ) : (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger render={<Button variant="secondary" size="xs" aria-label={`${i.level}: ${i.text}`} />}>
                <Icon level={i.level} />{i.field && <span className="text-muted-foreground">{i.field}:</span>}{i.text}<ChevronDown aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="menu w-64" align="start">
                <DropdownMenuItem className="block" onClick={() => fixWithAgent(i)}>Fix with agent<span className="block text-xs text-muted-foreground">The agent changes the block. You review it.</span></DropdownMenuItem>
                <DropdownMenuItem className="block" onClick={() => { jump(i); setTimeout(() => { startEdit(id); update(); }, 0); }}>Fix manually<span className="block text-xs text-muted-foreground">Puts the caret in the block.</span></DropdownMenuItem>
                <DropdownMenuItem className="block" onClick={() => ignoreIssue(i.key, true)}>Ignore<span className="block text-xs text-muted-foreground">Leaves it out of the count.</span></DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </li>
      ))}
    </ul>
  );
}
