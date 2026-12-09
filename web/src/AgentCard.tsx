// The foot of the side bar: Write with agent, and the avatar card of the agents. The card opens the agents card:
// each agent with its account and plan usage, the chats, and the settings. With the panel closed, both are icons.
import { useEffect, useState } from 'react';
import { BatteryLow, Check, CircleHelp, CircleX, Clock, LoaderCircle, Timer, Plus, Settings, Sparkles, TriangleAlert, EllipsisVertical, Bot } from 'lucide-react';
import { A, EFFORTS, MODELS, effortName, modelName, refreshAgent, refreshAgents, setPref, type AgentStatus } from './Agent';
import {
  S, call, docTablesFit, openCompose, reopenChat, runOpts, setDocTablesFit, setTheme, setWatchCode, setWeb, themeSetting, toast, setShowCodeRefs, showCodeRefs, type Theme } from './state';
import { rebuildGraph } from './MainMenu';
import { IconButton } from './IconButton';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

// ---------- marks ----------

const CLAUDE = 'M20.998 10.949H24v3.102h-3v3.028h-1.487V20H18v-2.921h-1.487V20H15v-2.921H9V20H7.488v-2.921H6V20H4.487v-2.921H3V14.05H0V10.95h3V5h17.998v5.949zM6 10.949h1.488V8.102H6v2.847zm10.51 0H18V8.102h-1.49v2.847z';
const CODEX = 'M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z';

/** The agent's own mark: Claude Code in its orange, Codex in the ink. */
export function Mark({ agent, size = 14 }: { agent: string; size?: number }) {
  if (agent === 'claude') return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={CLAUDE} fill="#D97757" fillRule="evenodd" /></svg>;
  if (agent === 'codex') return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={CODEX} fill="currentColor" fillRule="evenodd" /></svg>;
  return <Bot size={size} aria-hidden="true" />;
}

/** One tile of the avatar: the mark on a ground a step off the card, ringed in the card's colour where tiles overlap. */
const Tile = ({ agent, dim, first, size }: { agent: string; dim?: boolean; first: boolean; size: number }) => (
  <span className={'relative flex shrink-0 items-center justify-center rounded-[7px] bg-mark text-ink ring-2 ring-(--card) ' + (first ? '' : '-ml-1.5 ') + (dim ? 'opacity-45' : '')}
    style={{ width: size, height: size }}>
    <Mark agent={agent} size={Math.round(size * 0.58)} />
  </span>
);

// ---------- state ----------

// Claude Code and Codex are first class: the card always lists both, the project's agent first. One that is not
// installed shows so; one that is not logged in has a Connect button. More agents come later.
const notInstalled = (a: AgentStatus) => /not installed/i.test(a.error ?? '');

/** Both agents, the project's first. Before the list loads, the project's agent. */
function agents(): AgentStatus[] {
  const D = S.D;
  if (A.list) return A.list;
  if (!D || D.no_project) return [];
  return [{ agent: D.agent, name: D.agent_name, ...A.status }];
}
/** The agents on this computer: the avatar and the warnings are about these. */
const installed = () => agents().filter((a) => !notInstalled(a));
const canRun = (a: AgentStatus) => !!a.logged_in && !a.error;
const nameOf = (a: AgentStatus) => a.name ?? (a.agent === 'codex' ? 'Codex' : a.agent === 'claude' ? 'Claude Code' : a.agent ?? 'Agent');

/** Why an agent can not run, in the words the CLI gave when there are some. */
const why = (a: AgentStatus) => a.error ? a.error.replace(/\.$/, '') : `${nameOf(a)} is not logged in`;

/** Something needs the user: an error when the project's agent can not run, a warning for any other agent or a plan nearly used. */
function needs(list: AgentStatus[]): { level: 'error' | 'warning'; text: string; limit?: boolean } | null {
  const [main, ...rest] = list;
  if (!main || (!A.status && !A.list)) return null; // not read yet
  if (!canRun(main)) return { level: 'error', text: why(main) };
  const lim = (A.status?.limits ?? S.D?.limits) as AgentStatus['limits'];
  const full = lim && (['five_hour', 'seven_day'] as const).find((k) => lim[k]?.used != null && lim[k]!.used! >= 0.9);
  if (full) {
    const left = Math.max(0, Math.round((1 - lim[full]!.used!) * 100));
    return { level: 'warning', text: `${nameOf(main)}: ${left}% of the ${full === 'five_hour' ? '5-hour' : 'weekly'} limit left`, limit: true };
  }
  const off = rest.find((a) => !canRun(a));
  return off ? { level: 'warning', text: why(off) } : null;
}

// While a chat runs, the card says so with a working word that changes now and then.
const VERBS = ['Cooking', 'Brewing', 'Mulling', 'Tinkering', 'Untangling', 'Sketching', 'Wiring', 'Drafting', 'Sifting', 'Pondering', 'Weaving', 'Simmering', 'Charting', 'Polishing'];
function useVerb(on: boolean) {
  const [v, setV] = useState(VERBS[0]);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setV((cur) => { const rest = VERBS.filter((x) => x !== cur); return rest[Math.floor(Math.random() * rest.length)]; }), 3200);
    return () => clearInterval(t);
  }, [on]);
  return v + '…';
}

// ---------- the avatar ----------

function Avatar({ list, need, size = 26, square }: { list: AgentStatus[]; need: ReturnType<typeof needs>; size?: number; square?: boolean }) {
  const shown = list.length <= 3 ? list : list.slice(0, 2);
  // A plan limit shows a low battery: nothing is wrong, the plan is nearly used up.
  const Badge = need?.level === 'error' ? CircleX : need?.limit ? BatteryLow : TriangleAlert;
  const badge = need && (
    <span className="absolute -top-1.5 -right-1.5 z-10 flex size-4 items-center justify-center rounded-full bg-(--card)">
      <Badge size={12} strokeWidth={2.4} className={need.level === 'error' ? 'text-danger' : 'text-stale'} />
    </span>
  );
  // In the closed side bar: a square. One agent in the middle; more, two tiles corner to corner, the second
  // one "+N" past two agents.
  if (square) {
    const t = 18;
    const corner = (i: number) => (i === 0 ? 'top-0 left-0' : 'right-0 bottom-0');
    return (
      <span aria-hidden="true" className="relative block size-7 shrink-0">
        {list.length === 0
          ? <span className="absolute inset-0.5 flex items-center justify-center rounded-[7px] border border-dashed border-faint text-muted-foreground"><Plus size={14} /></span>
          : list.length === 1
            ? <span className="absolute inset-0.5 flex"><Tile agent={list[0].agent ?? ''} first size={24} dim={!!A.status && !canRun(list[0])} /></span>
            : [list[0], list[1]].map((a, i) => (
              <span key={a.agent} className={'absolute flex ' + corner(i)}>
                {i === 1 && list.length > 2
                  ? <span className="flex items-center justify-center rounded-[6px] bg-line text-[9px] font-semibold tabular-nums ring-2 ring-(--card)" style={{ width: t, height: t }}>+{list.length - 1}</span>
                  : <Tile agent={a.agent ?? ''} first size={t} />}
              </span>
            ))}
        {badge}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="relative flex shrink-0 items-center p-0.5">
      {list.length === 0
        ? <span className="flex items-center justify-center rounded-[7px] border border-dashed border-faint text-muted-foreground" style={{ width: size, height: size }}><Plus size={14} /></span>
        : shown.map((a, i) => <Tile key={a.agent} agent={a.agent ?? ''} first={i === 0} size={size} dim={list.length === 1 && !!A.status && !canRun(a)} />)}
      {list.length > 3 && (
        <span className="relative -ml-1.5 flex shrink-0 items-center justify-center rounded-[7px] bg-line text-[10px] font-semibold tabular-nums ring-2 ring-(--card)" style={{ width: size, height: size }}>+{list.length - 2}</span>
      )}
      {badge}
    </span>
  );
}

// ---------- the agents card ----------

function useAccount() {
  const [confirm, setConfirm] = useState<AgentStatus | null>(null);
  const login = (a: AgentStatus) => call<{ url: string | null }>('agent_login', { agent: a.agent })
    .then((r) => { if (r.url) window.open(r.url, '_blank', 'noopener'); toast(`Finish the ${nameOf(a)} login in the browser.`); })
    .catch((e) => toast(String(e)));
  const logout = (a: AgentStatus) => call('agent_logout', { agent: a.agent }).then(refreshAgents).catch((e) => toast(String(e)));
  const dialog = (
    <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
      <DialogContent id="logout-dialog" className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Log out of {confirm && nameOf(confirm)}?</DialogTitle>
          <DialogDescription>This logs out {confirm && nameOf(confirm)} on this computer, also in the terminal. It can not run until you log in again.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button id="logout-confirm" variant="destructive" onClick={() => { const a = confirm!; setConfirm(null); logout(a); }}>Log out</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
  return { login, ask: setConfirm, dialog };
}

/** Connect: an agent that is logged in joins at once; otherwise its login opens in the browser, and it joins when
    the login ends. The button turns into a spinner meanwhile. */
function useConnect() {
  const [busy, setBusy] = useState<string | null>(null);
  // The login ends with an "agent" event, which reloads the list: join once the agent can run.
  useEffect(() => {
    if (!busy) return;
    const a = A.list?.find((x) => x.agent === busy);
    if (a && canRun(a)) { setBusy(null); toast(`${nameOf(a)} is connected.`); }
  });
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => { setBusy(null); toast('The login did not finish. Try Connect again.'); }, 180000);
    return () => clearTimeout(t);
  }, [busy]);
  const connect = async (a: AgentStatus) => {
    const id = a.agent ?? '';
    setBusy(id);
    await refreshAgents(); // the account may have changed since the card opened
    const now = A.list?.find((x) => x.agent === id) ?? a;
    if (canRun(now)) return; // the effect above ends it
    call<{ url: string | null }>('agent_login', { agent: id })
      .then((r) => { if (r.url) window.open(r.url, '_blank', 'noopener'); })
      .catch(() => setBusy(null));
  };
  return { busy, connect };
}

/** Connect, which shrinks into a spinner while it connects (a clip, so nothing around it moves). */
function ConnectPill({ busy }: { busy: boolean }) {
  return (
    <span className="relative ml-auto grid shrink-0 place-items-center">
      <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-medium transition-[clip-path,opacity] duration-200 ease-out"
        style={{ clipPath: busy ? 'inset(0 calc(50% - 10px) round 999px)' : 'inset(0 0 round 999px)', opacity: busy ? 0 : 1 }}>Connect</span>
      {busy && <LoaderCircle size={14} aria-label="Connecting" className="absolute animate-spin text-muted-foreground" />}
    </span>
  );
}

const setDefault = (a: AgentStatus) => call<AgentStatus>('set_agent', { agent: a.agent })
  .then(() => { toast(`New chats use ${nameOf(a)}.`); refreshAgents(); })
  .catch((e) => toast(String(e)));

/** One agent in the card. The project's agent shows its plan usage; its row opens its actions. */
function AgentRow({ a, main, account, link }: { a: AgentStatus; main: boolean; account: ReturnType<typeof useAccount>; link: ReturnType<typeof useConnect> }) {
  const id = a.agent ?? '';
  const ok = canRun(a);
  const sub = ok ? (a.email || a.method || 'Logged in') : a.error || 'Not logged in';
  // With a Log in button the row needs no "Not logged in": the button says it.
  const button = !ok && !a.error && !notInstalled(a);
  const head = (
    <>
      <span className="flex size-[26px] shrink-0 items-center justify-center rounded-[7px] bg-mark text-ink"><Mark agent={id} size={15} /></span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate font-semibold">{nameOf(a)}</span>
        {!button && <span className={'truncate text-xs ' + (ok ? 'text-muted-foreground' : 'text-stale')}>{sub}</span>}
      </span>
    </>
  );
  if (notInstalled(a)) {
    return (
      <DropdownMenuItem className="gap-2 py-1" disabled>
        {head}<span className="ml-auto text-xs text-muted-foreground">Not installed</span>
      </DropdownMenuItem>
    );
  }
  if (button) {
    return (
      <DropdownMenuItem className="gap-2 py-1" closeOnClick={false} disabled={!!link.busy && link.busy !== id}
        aria-label={link.busy === id ? `Connecting ${nameOf(a)}` : `Connect ${nameOf(a)}`} onClick={() => { if (!link.busy) link.connect(a); }}>
        {head}<ConnectPill busy={link.busy === id} />
      </DropdownMenuItem>
    );
  }
  const { model, effort } = runOpts();
  return (
    <>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger className={"gap-2 py-1 " + (main ? "bg-soft" : "")} data-agent={id}>
          {head}
          {main && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Check size={12} aria-hidden="true" />Default</span>}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="menu min-w-52">
          <DropdownMenuCheckboxItem checked={main} disabled={main} onCheckedChange={() => setDefault(a)}>Default for new chats</DropdownMenuCheckboxItem>
          {main && (
            <>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Model<span className="ml-auto pl-4 text-xs text-muted-foreground">{model ? modelName(model) : 'Default'}</span></DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="menu min-w-44">
                  <DropdownMenuRadioGroup value={model} onValueChange={(v) => setPref('model', v as string)}>
                    {(MODELS[id] ?? MODELS.claude).map(([v, n]) => <DropdownMenuRadioItem key={v} value={v} closeOnClick>{n}</DropdownMenuRadioItem>)}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Effort<span className="ml-auto pl-4 text-xs text-muted-foreground">{effortName(effort)}</span></DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="menu min-w-40">
                  <DropdownMenuRadioGroup value={effort} onValueChange={(v) => setPref('effort', v as string)}>
                    {(EFFORTS[id] ?? EFFORTS.claude).map((v) => <DropdownMenuRadioItem key={v} value={v} closeOnClick>{effortName(v)}</DropdownMenuRadioItem>)}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </>
          )}
          {ok && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => call('agent_logout', { agent: id }).then(() => account.login(a)).catch((e) => toast(String(e)))}>Switch account…</DropdownMenuItem>
              <DropdownMenuItem id={main ? 'logout' : undefined} onClick={() => account.ask(a)}>Log out of {nameOf(a)}…</DropdownMenuItem>
            </>
          )}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  );
}

type Limits = NonNullable<AgentStatus['limits']>;
/** An agent's plan limits. The server learns them from a run and forgets them on restart, so the last ones are kept
    in this browser too. A window whose reset time has passed counts as empty. */
function limitsOf(a: AgentStatus, i: number): Limits | null {
  const key = 'limits:' + a.agent;
  const live = (a.limits ?? (i === 0 ? A.status?.limits ?? S.D?.limits : null)) as Limits | null;
  if (live && (live.five_hour?.used != null || live.seven_day?.used != null)) { localStorage.setItem(key, JSON.stringify(live)); return live; }
  try {
    const kept = JSON.parse(localStorage.getItem(key) || 'null') as Limits | null;
    if (!kept) return null;
    const now = Date.now() / 1000;
    const fresh = (w: Limits['five_hour']) => (w && w.resets_at && w.resets_at < now ? { used: 0, resets_at: null } : w);
    return { five_hour: fresh(kept.five_hour), seven_day: fresh(kept.seven_day) };
  } catch { return null; }
}
const at = (t: number) => {
  const d = new Date(t * 1000);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
};

// Remaining usage, at the top of the agents card: one row for each agent that can run. A row shows what is LEFT,
// never past use: its agent's mark, a track, then an icon and a value. A plan with time windows fills the track
// with what is left of its tighter window; it turns amber when, at the pace so far, the plan is used up before
// the window resets, and the value is then the time it runs out. An agent that reports nothing gets a dotted
// track. The row with the most left comes first. Hover a row for the whole sentence.
const WINDOWS = { five_hour: 5 * 3600, seven_day: 7 * 86400 } as const;
type Left = { left: number; short: boolean; runsOut: number | null; resets: number | null; tip: string } | null;

/** What is left of an agent's tighter window, and whether the pace uses it up before the reset. */
function leftOf(a: AgentStatus, lim: Limits | null): Left {
  if (!lim) return null;
  const now = Date.now() / 1000;
  let worst: Left = null;
  for (const key of ['five_hour', 'seven_day'] as const) {
    const w = lim[key];
    if (!w || w.used == null) continue;
    const used = Math.min(1, Math.max(0, w.used));
    const resets = w.resets_at ?? null;
    let runsOut: number | null = null;
    if (resets && used > 0) {
      const start = resets - WINDOWS[key], gone = Math.max(1, now - start);
      const out = start + gone / used; // when the plan is used up at the pace so far
      if (out < resets) runsOut = out;
    }
    const left = 1 - used;
    const name = key === 'five_hour' ? 'session' : 'week';
    const tip = `${nameOf(a)}: ${Math.round(left * 100)}% of the ${name} left` + (runsOut ? `, used up around ${at(runsOut)} at this pace, before the ${at(resets!)} reset` : resets ? `, enough until ${at(resets)}` : '');
    const cur = { left, short: runsOut != null, runsOut, resets, tip };
    // The window that stops the agent first: the one used up first, else the one with less left.
    if (!worst || (cur.runsOut ?? Infinity) < (worst.runsOut ?? Infinity) || (cur.runsOut == null && worst.runsOut == null && cur.left < worst.left)) worst = cur;
  }
  return worst;
}

function Track({ l }: { l: Left }) {
  if (!l) return <div className="h-1.5 rounded-full bg-[repeating-linear-gradient(90deg,var(--color-mark)_0_3px,transparent_3px_7px)]" />;
  return (
    <div className="relative h-1.5 rounded-full bg-mark">
      <div className={'absolute inset-y-0 left-0 rounded-full ' + (l.short ? 'bg-stale' : 'bg-ink/80')} style={{ width: `${Math.round(l.left * 100)}%` }} />
    </div>
  );
}

function Usage({ list }: { list: AgentStatus[] }) {
  const rows = list.filter(canRun).map((a) => ({ a, l: leftOf(a, limitsOf(a, list.indexOf(a))) }));
  if (!rows.length) return null;
  // Most left first; agents that report nothing last.
  rows.sort((x, y) => (y.l ? (y.l.short ? y.l.left / 2 : y.l.left) : -1) - (x.l ? (x.l.short ? x.l.left / 2 : x.l.left) : -1));
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel>Remaining usage</DropdownMenuLabel>
        <div id="usage" className="flex flex-col pb-1">
          {rows.map(({ a, l }, i) => {
            const Icon = !l ? CircleHelp : l.short ? Clock : Timer;
            const value = !l ? '' : l.short ? at(l.runsOut!).replace(/\s?[AP]M$/i, '') : `${Math.round(l.left * 100)}%`;
            return (
              <div key={a.agent} title={l ? l.tip : `${nameOf(a)}: no usage reported yet`} role="group" aria-label={l ? l.tip : `${nameOf(a)}: no usage reported yet`}
                className={'flex h-[30px] items-center gap-2.5 rounded-md pr-2.5 pl-2 ' + (i === 0 && l ? 'bg-soft' : '')}>
                <span className="flex size-[18px] shrink-0 items-center justify-center rounded-[5px] bg-mark text-ink"><Mark agent={a.agent ?? ''} size={11} /></span>
                <div className="min-w-0 flex-1"><Track l={l} /></div>
                <span className={'flex w-[52px] shrink-0 items-center justify-end gap-1 text-xs font-semibold tabular-nums ' + (!l ? 'text-faint' : l.short ? 'text-stale' : 'text-ink')}>
                  <Icon size={12} strokeWidth={2.2} aria-hidden="true" />{value}
                </span>
              </div>
            );
          })}
        </div>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
    </>
  );
}

function SettingsItems() {
  const D = S.D!, doc = !!D.doc;
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger id="settings" className="gap-2"><Settings aria-hidden="true" />Settings</DropdownMenuSubTrigger>
      <DropdownMenuSubContent id="settings-menu" className="menu min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={themeSetting()} onValueChange={(t) => setTheme(t as Theme)}>
            <DropdownMenuRadioItem value="light" closeOnClick>Light</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark" closeOnClick>Dark</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system" closeOnClick>Same as system</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Documents</DropdownMenuLabel>
          <DropdownMenuCheckboxItem checked={showCodeRefs()} onCheckedChange={setShowCodeRefs}>Show linked code under blocks</DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        {!D.no_project && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Project</DropdownMenuLabel>
              <DropdownMenuCheckboxItem disabled={!doc} checked={doc && docTablesFit()} onCheckedChange={setDocTablesFit}>Wrap all tables to fit</DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={D.watch_code} onCheckedChange={setWatchCode}>Rebuild the graph when code changes</DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={D.web !== false} onCheckedChange={setWeb}>Let the agent search the web</DropdownMenuCheckboxItem>
              <DropdownMenuItem id="rebuild-graph" onClick={rebuildGraph}>Rebuild the graph now</DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** The avatar card and the agents card it opens. `closed`: the side bar shows icons only. */
export function AgentFoot({ closed }: { closed: boolean }) {
  const D = S.D!;
  const all = agents(), list = installed();
  const need = needs(list);
  const chats = [...S.chats.entries()].filter(([, c]) => c.running);
  const running = chats.length > 0;
  const verb = useVerb(running);
  const account = useAccount();
  const link = useConnect();
  const main = list[0];
  useEffect(() => { if (!D.no_project) refreshAgent(); }, [D.path]);

  // The card's first line: the agent, the agents, or the working word. The second line only with one agent.
  const title = list.length === 0 ? 'No agent installed' : running ? verb : list.length === 1 ? nameOf(main) : list.length === 2 ? list.map(nameOf).join(', ') : `${list.length} agents`;
  const second = list.length === 0 ? 'Install Claude Code or Codex' : list.length === 1 && !running ? (canRun(main) ? main.email || main.method || '' : A.status ? 'Log in to run the agent' : '') : '';
  const label = [title, second, need?.text].filter(Boolean).join('. ');

  return (
    <div className={'flex shrink-0 flex-col gap-1 pt-2 ' + (closed ? 'items-start' : '')} style={{ ['--card' as string]: 'var(--color-soft)' }}>
      {D.doc && (closed
        ? <IconButton id="write-with-agent" icon={Sparkles} alt="Write with agent" onClick={() => openCompose(D.doc!.write)} />
        : (
          <button id="write-with-agent" onClick={() => openCompose(D.doc!.write)}
            className="flex h-8 items-center gap-2 rounded-md border-0 bg-transparent px-2 text-left text-[13px] hover:bg-soft">
            <Sparkles size={15} aria-hidden="true" className="text-muted-foreground" />Write with agent
          </button>
        ))}
      {/* Modal: while the card is open, the page under it takes no drag or click. */}
      <DropdownMenu modal onOpenChange={(o) => { if (o) refreshAgents(); }}>
        <DropdownMenuTrigger render={
          <button id="agent-card" type="button" aria-label={label} title={closed ? label : undefined}
            className={'flex items-center gap-2 rounded-lg border-0 bg-soft text-left text-ink hover:bg-mark/60 ' + (closed ? 'size-9 justify-center p-0' : 'h-auto w-full p-1.5')} />
        }>
          <Avatar list={list} need={need} square={closed} />
          {!closed && (
            <>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span id="agent" className={'truncate text-[12.5px] font-semibold ' + (running ? 'shimmer' : '')} aria-live="off">{title}</span>
                {second && <span className="truncate text-[11.5px] text-muted-foreground">{second}</span>}
              </span>
              <EllipsisVertical size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent id="agent-menu" className="menu w-72" side="right" align="end" sideOffset={10}>
          <Usage list={list} />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Agents</DropdownMenuLabel>
            {all.map((a, i) => <AgentRow key={a.agent} a={a} main={i === 0} account={account} link={link} />)}
          </DropdownMenuGroup>
          {chats.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Sessions</DropdownMenuLabel>
                {chats.map(([id, c]) => (
                  <DropdownMenuItem key={id} className="gap-2" onClick={() => { reopenChat(id).catch(() => {}); }}>
                    <Mark agent={D.agent} /><span className="min-w-0 flex-1 truncate">{c.title}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </>
          )}
          <DropdownMenuSeparator />
          <SettingsItems />
        </DropdownMenuContent>
      </DropdownMenu>
      {account.dialog}
    </div>
  );
}
