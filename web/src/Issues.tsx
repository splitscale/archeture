// What validate found, shown the way VS Code shows problems: a squiggle under the text (squiggles.ts in rich
// blocks, plain spans elsewhere), a hover card with the actions, and a card for each level from the footer counts.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, CircleX, Info, Sparkles, TriangleAlert, X } from 'lucide-react';
import type { Issue } from './types';
import { S, RICH_TYPES, block, blockName, checkWithAgent, explainWithAgent, fixAllWithAgent, fixWithAgent, ignoreIssue, keepCite, keepText, sectionOf, settled, selectBlock, startEdit, update } from './state';
import { goToBlock } from './ChatLog';
import { regenerate } from './actions';
import { citeOf, descId, openIssues, ruleOf } from './squiggles';
import { CodePeek, refState, useCodeRefs } from '@/components/code/CodeRef';
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { keysOf } from './shortcuts';
import { Button } from '@/components/ui/button';
import { IconButton } from './IconButton';

const LEVEL = { error: 'Error', warning: 'Warning', hint: 'Hint' } as const;
export const IssueIcon = ({ level, plain }: { level: Issue['level']; plain?: boolean }) => (level === 'error'
  ? <CircleX size={14} aria-hidden="true" className={'shrink-0 ' + (plain ? '' : 'text-danger')} />
  : level === 'hint' ? <Info size={14} aria-hidden="true" className={'shrink-0 ' + (plain ? '' : 'text-hint')} />
  : <TriangleAlert size={14} aria-hidden="true" className={'shrink-0 ' + (plain ? '' : 'text-stale')} />);

/** The code a cite problem is about, as a chip with a peek, where the cite ID used to be. Nothing for other
    problems. */
function IssueCode({ i, className }: { i: Issue; className?: string }) {
  const cite = citeOf(i);
  const refs = useCodeRefs((cite && i.block && block(i.block)) || undefined);
  const r = cite && refs.find((x) => x.id === cite.cite);
  if (!r || !i.block) return null;
  return <div className={className}><CodePeek codeRef={r} state={refState(i.block, r)} block={i.block} /></div>;
}

const message = (i: Issue) => `${i.field ? `${i.field}: ` : ''}${i.text}`;
/** The message with its `code` names set as code. */
const Message = ({ i }: { i: Issue }) => <>{message(i).split('`').map((t, n) => (n % 2 ? <code key={n} className="font-mono text-[0.92em]">{t}</code> : t))}</>;
const open = () => S.issues.filter((i) => !i.ignored && i.level !== 'hint');
const hints = () => S.issues.filter((i) => !i.ignored && i.level === 'hint' && (!i.block || settled(i.block)));
const byKey = (k: string) => S.issues.find((i) => i.key === k);
/** Errors first, then warnings, then hints. */
const RANK = { error: 0, warning: 1, hint: 2 } as const;
const levelOrder = (a: Issue, b: Issue) => RANK[a.level] - RANK[b.level];

/** Squiggles of an issue on the page, in rich blocks or plain spans. */
const squigglesOf = (k: string) => [...document.querySelectorAll<HTMLElement>('[data-issue]')].filter((el) => el.dataset.issue!.split('|').includes(k));

/** Where an issue is, for the Problems panel: the test case ID and the field, or the block. */
function where(i: Issue): string {
  const b = i.block ? block(i.block) : null;
  const id = b?.content.match(/\|\s*ID\s*\|\s*`?([\w-]+)/)?.[1]; // a test case
  if (id) return i.field ? `${id}, ${i.field}` : id;
  return b ? blockName(b.id) : 'Heading';
}

/** Scrolls to an issue and selects it: its block, or the squiggle of a section heading. */
function reveal(i: Issue) {
  if (i.block) {
    selectBlock(i.block, false);
    goToBlock(i.block);
  } else {
    const el = document.getElementById('sec-' + i.section);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.querySelector<HTMLElement>('[data-issue]')?.focus({ preventScroll: true });
  }
}

/** Puts the caret on the text of the issue, selected, so typing replaces it. */
function fixManually(i: Issue) {
  closeCard(false);
  const el = squigglesOf(i.key)[0];
  const pm = el?.closest<HTMLElement>('.ProseMirror');
  if (el && pm) {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    pm.focus({ preventScroll: true });
    const r = document.createRange();
    r.selectNodeContents(el);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(r);
    return;
  }
  reveal(i);
  const id = i.block ?? sectionOf(i.section)?.blocks[0]?.id;
  if (id) setTimeout(() => { startEdit(id); update(); }, 0);
}

// ---------- hover card ----------

let openTimer: ReturnType<typeof setTimeout> | undefined;
let closeTimer: ReturnType<typeof setTimeout> | undefined;
/** The element the card belongs to, to give focus back when it closes from the keyboard. */
let origin: HTMLElement | null = null;
let refocusing = false;

function openCard(el: HTMLElement, kbd: boolean) {
  clearTimeout(closeTimer);
  const keys = el.dataset.issue!.split('|');
  const r = el.getBoundingClientRect();
  origin = el;
  S.issueCard = { keys, rect: { left: r.left, top: r.top, bottom: r.bottom }, kbd };
  update();
}
function closeCard(refocus: boolean) {
  clearTimeout(openTimer);
  clearTimeout(closeTimer);
  if (!S.issueCard) return;
  const kbd = S.issueCard.kbd;
  S.issueCard = null;
  update();
  if (refocus && kbd) {
    const pm = origin?.closest<HTMLElement>('.ProseMirror');
    refocusing = true; // the focus that comes back must not open the card again
    (pm ?? origin)?.focus({ preventScroll: true });
    refocusing = false;
  }
}
const laterClose = () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => closeCard(false), 250); };

/** VS Code's hover: the icon, the message, the rule in muted text, then the actions. Opens on hover after a
    short delay, on focus of a plain squiggle, and with Ctrl+. at the caret in a rich block. */
export function IssueCard() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const over = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('#issue-card')) { clearTimeout(closeTimer); return; }
      const el = t.closest<HTMLElement>('[data-issue]');
      clearTimeout(openTimer);
      if (!el) { if (S.issueCard && !S.issueCard.kbd) laterClose(); return; }
      clearTimeout(closeTimer);
      if (S.issueCard?.keys.join('|') === el.dataset.issue) return;
      openTimer = setTimeout(() => openCard(el, false), S.issueCard ? 0 : 300); // the next one opens at once
    };
    const focusIn = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('#issue-card') || refocusing) return;
      if (t.matches('[data-issue][tabindex]')) openCard(t, false);
      else if (S.issueCard) closeCard(false);
    };
    const key = (e: KeyboardEvent) => {
      if (!S.issueCard) return;
      const t = e.target as HTMLElement;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCard(true); return; }
      // From a focused plain squiggle: Enter, Space or Down goes into the card.
      if (t.matches('[data-issue][tabindex]') && ['Enter', ' ', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        S.issueCard = { ...S.issueCard, kbd: true };
        update();
      } else if (!t.closest('#issue-card') && e.key.length === 1 && !e.ctrlKey && !e.metaKey) closeCard(false); // typing
    };
    // A card opened by hover goes away when the page scrolls; one opened by focus stays with its text.
    const scroll = () => { if (S.issueCard && !S.issueCard.kbd && origin !== document.activeElement) closeCard(false); };
    document.addEventListener('mouseover', over);
    document.addEventListener('focusin', focusIn);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      document.removeEventListener('mouseover', over);
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', scroll);
    };
  }, []);
  const card = S.issueCard;
  const list = (card?.keys.map(byKey).filter((i): i is Issue => !!i && !i.ignored) ?? []).sort(levelOrder);
  // Above the text when there is room, as in VS Code, else below it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !card) return;
    const h = el.offsetHeight, w = el.offsetWidth;
    const above = card.rect.top - h - 6 > 64;
    el.style.top = (above ? card.rect.top - h - 6 : (card.rect.bottom ?? card.rect.top) + 6) + 'px';
    el.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, card.rect.left)) + 'px';
    el.dataset.side = above ? 'top' : 'bottom';
  });
  useLayoutEffect(() => { if (card?.kbd) ref.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); }, [card?.kbd, card?.keys.join('|')]);
  if (!card || !list.length) return null;
  return (
    <div ref={ref} id="issue-card" role="dialog" aria-label={list.length > 1 ? `${list.length} problems` : 'Problem'}
      className="issue-card fixed z-50 w-max max-w-[min(520px,calc(100vw-16px))] overflow-hidden rounded-xl border border-line bg-popover text-[13px] text-popover-foreground shadow-float"
      onMouseEnter={() => clearTimeout(closeTimer)} onMouseLeave={() => { if (!card.kbd) laterClose(); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !(e.relatedTarget as HTMLElement | null)?.closest?.('[data-issue]')) closeCard(false); }}>
      {list.map((i) => (
        <div key={i.key} className="border-b border-divider last:border-b-0">
          <div className="flex gap-2 px-3 pt-2.5 pb-1.5">
            <span className="mt-[3px]"><IssueIcon level={i.level} /></span>
            <p className="m-0 min-w-0 leading-5">
              <span className="sr-only">{LEVEL[i.level]}: </span><Message i={i} />
              {i.level !== 'hint' && !citeOf(i) && <span className="ml-2 font-mono text-xs whitespace-nowrap text-muted-foreground">validate({ruleOf(i)})</span>}
              <IssueCode i={i} className="mt-1.5" />
            </p>
          </div>
          {ruleOf(i).startsWith('code@') && i.block ? (
          <div className="issue-actions flex gap-0.5 border-t border-divider bg-panel px-1.5 py-1">
            <Button variant="ghost" size="xs" onClick={() => { closeCard(true); regenerate(i.block!); }}><Sparkles data-icon="inline-start" aria-hidden="true" />Regenerate</Button>
            <Button variant="ghost" size="xs" title="The agent says why this shows, and changes nothing" onClick={() => { closeCard(false); explainWithAgent(i); }}><Sparkles data-icon="inline-start" aria-hidden="true" />Explain</Button>
            <Button variant="ghost" size="xs" title="It still matches the code" onClick={() => { closeCard(true); keepText(i.block!); }}>Still true</Button>
            <Button variant="ghost" size="xs" onClick={() => { closeCard(true); ignoreIssue(i.key, true); }}>Ignore</Button>
          </div>
          ) : i.level === 'hint' && i.block ? (
          <div className="issue-actions flex gap-0.5 border-t border-divider bg-panel px-1.5 py-1">
            <Button variant="ghost" size="xs" title="The agent compares the text with the code, and asks before it changes anything" onClick={() => { closeCard(false); checkWithAgent(i); }}><Sparkles data-icon="inline-start" aria-hidden="true" />Check with agent</Button>
            <Button variant="ghost" size="xs" title="The text still says what the code does" onClick={() => { closeCard(true); keepText(i.block!); }}>Still true</Button>
            {block(i.block)?.cites?.length === 1 && <Button variant="ghost" size="xs" title="The text is not about this code: stop checking it" onClick={() => { closeCard(true); keepCite(i.block!, block(i.block!)!.cites[0], true); }}>Detach</Button>}
            <Button variant="ghost" size="xs" title="Hide this hint until the next check" onClick={() => { closeCard(true); ignoreIssue(i.key, true); }}>Dismiss</Button>
          </div>
          ) : (
          <div className="issue-actions flex gap-0.5 border-t border-divider bg-panel px-1.5 py-1">
            <Button variant="ghost" size="xs" onClick={() => { closeCard(false); fixWithAgent(i); }}><Sparkles data-icon="inline-start" aria-hidden="true" />Fix with agent</Button>
            <Button variant="ghost" size="xs" title="The agent says why this shows, and changes nothing" onClick={() => { closeCard(false); explainWithAgent(i); }}><Sparkles data-icon="inline-start" aria-hidden="true" />Explain</Button>
            <Button variant="ghost" size="xs" onClick={() => fixManually(i)}>Fix manually</Button>
            {citeOf(i)?.changed && i.block && <Button variant="ghost" size="xs" title="The text still says what the code does now" onClick={() => { closeCard(true); keepCite(i.block!, citeOf(i)!.cite, false); }}>Still true</Button>}
            {citeOf(i) && i.block && <Button variant="ghost" size="xs" title="The text is not about this code: stop checking it" onClick={() => { closeCard(true); keepCite(i.block!, citeOf(i)!.cite, true); }}>Detach</Button>}
            <Button variant="ghost" size="xs" onClick={() => { closeCard(true); ignoreIssue(i.key, true); }}>Ignore</Button>
          </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Text with a squiggle that is not in a rich editor: a section heading, or a summary line. Focus opens
    its card, as hover does. */
export function Squiggle({ issues, children, className = '' }: { issues: Issue[]; children: ReactNode; className?: string }) {
  if (!issues.length) return <>{children}</>;
  const level = issues.some((i) => i.level === 'error') ? 'error' : issues.some((i) => i.level === 'warning') ? 'warning' : 'hint';
  return (
    <span tabIndex={0} data-issue={issues.map((i) => i.key).join('|')} aria-describedby={issues.map((i) => descId(i.key)).join(' ')}
      className={`squiggle squiggle-${level} rounded-sm ${className}`}>{children}</span>
  );
}

/** Hidden descriptions that squiggles point to with aria-describedby. */
export const IssueDescriptions = ({ issues }: { issues: Issue[] }) => (
  <>{issues.map((i) => <span key={i.key} id={descId(i.key)} className="sr-only">{LEVEL[i.level]}: {message(i).replaceAll('`', '')}</span>)}</>
);

/** Issues of a section that belong to no block: their squiggle is under the heading. */
export const sectionIssues = (section: string) => S.issues.filter((i) => i.section === section && !i.block && !i.ignored);

/** The descriptions of a block's squiggles. A block with no editable text (a diagram, code, an empty block)
    has no text to underline: there, a compact line says what is wrong. */
export function BlockIssues({ id }: { id: string }) {
  const list = openIssues(id).sort(levelOrder);
  if (!list.length) return null;
  const b = block(id);
  const inText = !!b && RICH_TYPES.includes(b.render_as) && !!b.content.trim();
  return (
    <>
      <IssueDescriptions issues={list} />
      {!inText && (
        <ul aria-label="Problems" className="issue-lines m-0 mt-1 flex list-none flex-col gap-0.5 p-0 text-[13px]">
          {list.map((i) => (
            <li key={i.key} className="flex items-center gap-1.5">
              <IssueIcon level={i.level} />
              <Squiggle issues={[i]}><Message i={i} /></Squiggle>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---------- footer counts and Problems panel ----------

const LEVELS = ['error', 'warning', 'hint'] as const;
/** The issues of a level that the page shows. */
const ofLevel = (level: Issue['level']) => (level === 'hint' ? hints() : open().filter((i) => i.level === level));
/** Every issue the page shows, the worst first. */
const shown = () => [...open(), ...hints()].sort(levelOrder);

/** Opens the Problems card, or closes it. */
export function toggleProblems() {
  S.problems = !S.problems;
  update();
}

/** The counts of each level, as one button: the icons say which level is which. */
export function IssueCounts() {
  const label = LEVELS.map((l) => `${ofLevel(l).length} ${LEVEL[l].toLowerCase()}${ofLevel(l).length === 1 ? '' : 's'}`).join(', ');
  return (
    <Button id="problem-counts" variant={S.problems ? 'secondary' : 'ghost'} size="xs" aria-label={`Problems: ${label}`} title={`${label} (${keysOf('problems').join('+')})`} aria-expanded={S.problems} aria-controls="problems" onClick={toggleProblems}
      className="mr-auto gap-2.5 tabular-nums">
      {LEVELS.map((l) => <span key={l} className="flex items-center gap-1"><IssueIcon level={l} plain />{ofLevel(l).length}</span>)}
    </Button>
  );
}

/** Moves focus between the rows of the panel with the arrow keys. */
function arrows(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('.problem-row')];
  const at = rows.indexOf(document.activeElement as HTMLElement);
  const next = rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
  if (next) { e.preventDefault(); next.focus(); }
}

/** A problem's icon in the list. Clicked, it opens the problem's card, as VS Code does: the
    message, where it comes from, and the actions in a row at its foot. */
function ProblemHover({ i, onAct }: { i: Issue; onAct: () => void }) {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`${LEVEL[i.level]} details`} className="mt-0.5 ml-[19px] cursor-default" />}>
        <IssueIcon level={i.level} />
      </PopoverTrigger>
      <PopoverContent side="bottom" align="start" className="w-[min(400px,calc(100vw-16px))] gap-0 p-0">
        <PopoverHeader className="flex-row gap-2 px-3 pt-2.5 pb-2">
          <span className="mt-0.5"><IssueIcon level={i.level} /></span>
          <div className="flex min-w-0 flex-col gap-1">
            <PopoverTitle className="font-normal leading-5"><Message i={i} /></PopoverTitle>
            <PopoverDescription className="text-xs">{i.level !== 'hint' && !citeOf(i) && <span className="font-mono">validate({ruleOf(i)}) </span>}{where(i)}</PopoverDescription>
            <IssueCode i={i} className="mt-1" />
          </div>
        </PopoverHeader>
        <Separator />
        <div className="flex gap-0.5 p-1">
          {i.level === 'hint'
            ? <Button variant="ghost" size="xs" title="The agent compares the text with the code, and asks before it changes anything" onClick={() => { onAct(); checkWithAgent(i); }}><Sparkles data-icon="inline-start" aria-hidden="true" />Check with agent</Button>
            : <Button variant="ghost" size="xs" onClick={() => { onAct(); fixWithAgent(i); }}><Sparkles data-icon="inline-start" aria-hidden="true" />Fix with agent</Button>}
          <Button variant="ghost" size="xs" title="The agent says why this shows, and changes nothing" onClick={() => { onAct(); explainWithAgent(i); }}><Sparkles data-icon="inline-start" aria-hidden="true" />Explain</Button>
          <Button variant="ghost" size="xs" onClick={() => { onAct(); reveal(i); }}>Go to problem</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** The Problems card, over the counts in the footer: every issue, grouped by section. A click goes to the issue. */
export function ProblemsPanel() {
  const [shut, setShut] = useState<Set<string>>(new Set());
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current, at = S.problems && document.getElementById('problem-counts')?.getBoundingClientRect();
    if (el && at) el.style.left = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, at.left)) + 'px';
  });
  if (!S.problems || !S.D?.doc) return null;
  const all = shown();
  const ignored = S.issues.filter((i) => i.ignored).sort(levelOrder);
  const groups = S.D.sections.map((s) => ({ s, list: all.filter((i) => i.section === s.id) })).filter((g) => g.list.length);
  const close = () => { S.problems = false; update(); document.getElementById('problem-counts')?.focus(); };
  const flip = (id: string) => setShut((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <section ref={ref} id="problems" aria-label="Problems" className="problems fixed bottom-10 left-2 z-41 flex max-h-[45vh] w-[min(520px,calc(100vw-16px))] flex-col overflow-hidden rounded-2xl border border-line bg-page shadow-float animate-rise"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <header className="flex items-center gap-2 py-1.5 pr-1.5 pl-3.5">
        <b>Problems</b>
        <span className="flex-1" />
        <IconButton icon={X} alt="Close Problems" shortcut="problems" size="icon-xs" onClick={close} />
      </header>
      {(all.length > 0 || ignored.length > 0) && <Separator />}
      {(all.length > 0 || ignored.length > 0) && <div className="min-h-0 overflow-auto py-1" onKeyDown={arrows}>
        {groups.map(({ s, list }) => {
          const isOpen = !shut.has(s.id);
          return (
            <Collapsible key={s.id} open={isOpen} onOpenChange={() => flip(s.id)} role="group" aria-label={`${s.num} ${s.title}`.trim()}>
              <CollapsibleTrigger className="problem-row problem-group focus-visible:outline-offset-[-2px] flex h-7 w-full items-center gap-1 rounded-none border-0 bg-transparent px-2 text-left text-[13px] font-semibold">
                <ChevronRight size={14} aria-hidden="true" className={'shrink-0 text-muted-foreground transition-transform duration-150 ' + (isOpen ? 'rotate-90' : '')} />
                <span className="truncate">{s.title}</span>
                <Badge variant="secondary" className="ml-1 tabular-nums">{list.length}</Badge>
              </CollapsibleTrigger>
              <CollapsibleContent>
              {list.map((i) => (
                // As in VS Code: the items hang under their group on a guide line, each with its level icon, the
                // message and then its place, dimmed. The icon opens the problem's card, with its actions.
                <div key={i.key} className="relative flex items-start hover:bg-soft focus-within:bg-soft">
                  <span aria-hidden="true" className="absolute inset-y-0 left-[15px] w-px bg-line" />
                  <ProblemHover i={i} onAct={close} />
                  <button className="problem-row problem-item focus-visible:outline-offset-[-2px] flex min-h-7 min-w-0 flex-1 items-start rounded-none border-0 bg-transparent py-1 pr-3 pl-1 text-left text-[13px] font-normal h-auto hover:bg-transparent"
                    onClick={() => reveal(i)}>
                    <span className="min-w-0 flex-1 leading-5"><Message i={i} />
                      <span className="ml-2 text-xs text-muted-foreground">{where(i)}</span></span>
                  </button>
                </div>
              ))}
              </CollapsibleContent>
            </Collapsible>
          );
        })}
        {ignored.length > 0 && (
          <div role="group" aria-label="Ignored" className={all.length ? 'mt-1' : ''}>
            {all.length > 0 && <Separator className="mb-1" />}
            <p className="m-0 flex h-7 items-center px-3.5 text-xs text-muted-foreground">Ignored, not in the counts</p>
            {ignored.map((i) => (
              <div key={i.key} className="flex items-center gap-2 py-0.5 pr-2 pl-7 text-[13px] text-muted-foreground">
                <s className="min-w-0 flex-1 truncate"><Message i={i} /></s>
                <Button className="problem-row" variant="ghost" size="xs" onClick={() => ignoreIssue(i.key, false)}>Restore</Button>
              </div>
            ))}
          </div>
        )}
      </div>}
      {/* The card's one action, at its foot, under the list it acts on. */}
      {all.some((i) => i.level !== 'hint') && (
        <>
        <Separator />
        <footer className="flex shrink-0 justify-end px-1.5 py-1.5">
          <Button id="fix-all" variant="ghost" size="xs" title="Errors and warnings. Hints stay: they are about your own text" onClick={() => fixAllWithAgent()}><Sparkles data-icon="inline-start" aria-hidden="true" />Fix all</Button>
        </footer>
        </>
      )}
    </section>
  );
}
