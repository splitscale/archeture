// The agent: its account and plan limits (the Agent pill in the header), and the model, effort and context
// of a chat (in the message box).
import { useState } from 'react';
import { ChevronDown, ExternalLink } from 'lucide-react';
import type { ChatEvent } from './types';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { S, call, listen, prefKey, runOpts, toast, update } from './state';

interface Window { used: number | null; resets_at: number | null }
export interface AgentStatus {
  agent?: string;
  logged_in?: boolean;
  email?: string | null;
  org?: string | null;
  plan?: string | null;
  method?: string | null;
  error?: string;
  limits?: { five_hour: Window; seven_day: Window } | null;
  login?: { url: string | null };
}

export const A: { status: AgentStatus | null; loading: boolean } = { status: null, loading: false };

let listening = false;
export function refreshAgent() {
  // The server sends the account after a login or logout, and the limits after each run.
  if (!listening) { listening = true; listen<AgentStatus>('agent', ({ payload }) => { A.status = { ...A.status, ...payload }; update(); }); }
  if (A.loading) return;
  A.loading = true;
  call<AgentStatus>('agent_status').then((s) => { A.status = s; }).catch(() => {}).finally(() => { A.loading = false; update(); });
}

// ---------- model and effort ----------

const MODELS: Record<string, [string, string][]> = {
  claude: [['', 'Default'], ['claude-fable-5-2', 'Fable 5.2'], ['claude-opus-5-5', 'Opus 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-haiku-5-5', 'Haiku 5.5']],
  codex: [['', 'Default']],
};
const EFFORTS: Record<string, string[]> = {
  claude: ['', 'low', 'medium', 'high', 'xhigh', 'max'],
  codex: ['', 'minimal', 'low', 'medium', 'high'],
};
/** "claude-opus-5-5" as "Opus 5.5". */
export function modelName(id: string): string {
  const known = Object.values(MODELS).flat().find(([v]) => v === id);
  if (known) return known[1];
  const m = id.match(/^claude-([a-z]+)-(\d+)-(\d+)/);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}` : id;
}
const effortName = (e: string) => (e === '' ? 'Default' : e === 'xhigh' ? 'Extra high' : e[0].toUpperCase() + e.slice(1));

const agentId = () => S.D?.agent ?? 'claude';
function setPref(k: 'model' | 'effort', v: string) {
  if (v) localStorage.setItem(prefKey(k), v); else localStorage.removeItem(prefKey(k));
  update();
}

/** The model the agent used, when no model was picked: "Default" then names it. */
export function noteModel(ev: ChatEvent) {
  if (ev.kind === 'session' && ev.model && !runOpts().model) localStorage.setItem(prefKey('default-model'), ev.model);
}

/** Model and effort, as one label at the start of the message box footer ("Opus 5.5 High"). */
export function RunPickers() {
  const { model, effort } = runOpts();
  const seen = localStorage.getItem(prefKey('default-model'));
  const models = (MODELS[agentId()] ?? MODELS.claude).map(([v, n]): [string, string] => [v, v === '' && seen ? `Default (${modelName(seen)})` : n]);
  const efforts = EFFORTS[agentId()] ?? EFFORTS.claude;
  const shown = model ? modelName(model) : seen ? modelName(seen) : 'Default model';
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button id="model" variant="ghost" size="xs" className="min-w-0 gap-1 px-1.5" aria-label={`Model ${shown}, effort ${effortName(effort)}`} />}>
        <span className="truncate text-ink">{shown}</span>
        {effort && <span id="effort" className="text-muted-foreground">{effortName(effort)}</span>}
        <ChevronDown data-icon="inline-end" aria-hidden="true" className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent id="model-menu" className="menu min-w-48" side="top" align="start">
        {models.length > 1 && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Model</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={model} onValueChange={(v) => setPref('model', v as string)}>
                {models.map(([v, n]) => <DropdownMenuRadioItem key={v} value={v}>{n}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuGroup>
          <DropdownMenuLabel>Effort</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={effort} onValueChange={(v) => setPref('effort', v as string)}>
            {efforts.map((v) => <DropdownMenuRadioItem key={v} value={v}>{effortName(v)}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------- context ----------

let lastWindow = 0;
const tokens = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

/** The context of the agent session, from the chat's events: null after a clear or before the first run. */
export function chatContext(events: ChatEvent[]): { used: number; window: number } | null {
  let x: { used: number; window: number } | null = null;
  for (const e of events) {
    if (e.kind === 'context' && e.used) { if (e.window) lastWindow = e.window; x = { used: e.used, window: e.window || lastWindow }; }
    else if (e.kind === 'compacted' && x) x = { used: e.after ?? (x as { used: number }).used, window: (x as { window: number }).window };
    else if (e.kind === 'cleared') x = null;
  }
  return x;
}

/** A small ring that fills with the context. Its menu compacts or clears the context. */
export function ContextMeter({ chat, events, running }: { chat: string; events: ChatEvent[]; running: boolean }) {
  const x = chatContext(events);
  const share = x && x.window ? Math.min(1, x.used / x.window) : 0;
  const r = 6.5, len = 2 * Math.PI * r;
  const label = x ? (x.window ? `${Math.round(share * 100)}% of the context used` : `${tokens(x.used)} tokens of context`) : 'Context is empty';
  const can = !running && !!x;
  const claude = agentId() === 'claude';
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button id="context" variant="ghost" size="xs" className="gap-1 px-1.5 text-muted-foreground tabular-nums" aria-label={label} />}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className={share > 0.8 ? 'text-danger' : ''}>
          <circle cx="8" cy="8" r={r} fill="none" stroke="var(--color-line)" strokeWidth="2" />
          <circle cx="8" cy="8" r={r} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
            strokeDasharray={`${share * len} ${len}`} transform="rotate(-90 8 8)" style={{ transition: 'stroke-dasharray 300ms var(--ease-soft)' }} />
        </svg>
        {x && x.window ? `${Math.round(share * 100)}%` : ''}
      </DropdownMenuTrigger>
      <DropdownMenuContent id="context-menu" className="menu w-64" side="top" align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Context</DropdownMenuLabel>
          <p className="m-0 px-1.5 pb-1.5 text-sm">
            {x ? <>{tokens(x.used)}{x.window ? ` of ${tokens(x.window)}` : ''} tokens</> : 'Empty. The next message starts a new session.'}
          </p>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {claude && (
            <DropdownMenuItem id="compact" disabled={!can} onClick={() => call('chat_compact', { chat, ...runOpts() }).catch((e) => toast(String(e)))}>
              Compact the conversation
            </DropdownMenuItem>
          )}
          <DropdownMenuItem id="clear" disabled={!can} onClick={() => call('chat_clear', { chat }).catch((e) => toast(String(e)))}>
            Clear the context
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------- account ----------

function Limit({ name, w }: { name: string; w: Window }) {
  if (w.used == null) return null;
  const pct = Math.round(w.used * 100);
  const at = w.resets_at ? new Date(w.resets_at * 1000) : null;
  const when = at && (at.toDateString() === new Date().toDateString()
    ? at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : at.toLocaleDateString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }));
  return (
    <div className="px-1.5 py-1 text-sm">
      <div className="flex justify-between gap-3"><span>{name}</span><span className="tabular-nums text-muted-foreground">{pct}% used</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-soft" role="meter" aria-label={name} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={'h-full rounded-full ' + (pct >= 80 ? 'bg-danger' : 'bg-ink')} style={{ width: `${pct}%`, transition: 'width 300ms var(--ease-soft)' }} />
      </div>
      {when && <div className="mt-0.5 text-xs text-muted-foreground">Resets {when}</div>}
    </div>
  );
}

/** The Agent pill: who is logged in, the plan limits, log in and log out. */
export function AgentMenu({ running }: { running: number }) {
  const [confirm, setConfirm] = useState(false);
  const st = A.status;
  const name = S.D!.agent_name;
  const login = () => call<{ url: string | null }>('agent_login')
    .then((r) => { A.status = { ...A.status, login: r }; update(); toast('Finish the login in the browser.'); })
    .catch((e) => toast(String(e)));
  const logout = () => call<AgentStatus>('agent_logout').then((s) => { A.status = s; update(); }).catch((e) => toast(String(e)));
  const lim = st?.limits ?? (S.D?.limits as AgentStatus['limits']);
  return (
    <>
      <DropdownMenu modal={false} onOpenChange={(open) => { if (open) refreshAgent(); }}>
        <DropdownMenuTrigger render={<button id="agent-pill" type="button" className="pill flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-transparent px-3 py-1 text-[13px] hover:bg-soft" />}>
          <span className="text-muted-foreground">Agent</span> <b id="agent">{name}</b>{running ? <span id="running" className="-ml-1.5 text-muted-foreground">, {running} running</span> : null}
          <ChevronDown size={14} aria-hidden="true" className="icon text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent id="agent-menu" className="menu w-72" align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{name}</DropdownMenuLabel>
            <div id="account" className="px-1.5 pb-1.5 text-sm">
              {!st ? <span className="text-muted-foreground">Reading the account</span>
                : st.logged_in ? (
                  <>
                    <div className="truncate">{st.email || st.method || 'Logged in'}</div>
                    <div className="text-xs text-muted-foreground">{[st.plan && `${st.plan[0].toUpperCase()}${st.plan.slice(1)} plan`, st.org].filter(Boolean).join(', ') || st.method}</div>
                  </>
                )
                : <span className="text-muted-foreground">{st.error || 'Not logged in. The agent can not run until you log in.'}</span>}
            </div>
          </DropdownMenuGroup>
          {lim && (lim.five_hour?.used != null || lim.seven_day?.used != null) && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Plan usage</DropdownMenuLabel>
                {lim.five_hour && <Limit name="Current session (5 hours)" w={lim.five_hour} />}
                {lim.seven_day && <Limit name="This week" w={lim.seven_day} />}
              </DropdownMenuGroup>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {st?.login ? (
              <>
                <p className="m-0 px-1.5 py-1 text-sm text-muted-foreground">Waiting for the login in the browser.</p>
                {st.login.url && <DropdownMenuItem onClick={() => window.open(st.login!.url!, '_blank', 'noopener')}><ExternalLink aria-hidden="true" />Open the login page</DropdownMenuItem>}
                <DropdownMenuItem onClick={() => call('agent_login_cancel').then(refreshAgent)}>Cancel the login</DropdownMenuItem>
              </>
            ) : st && !st.error && (st.logged_in
              ? <DropdownMenuItem id="logout" onClick={() => setConfirm(true)}>Log out…</DropdownMenuItem>
              : <DropdownMenuItem id="login" onClick={login}>Log in…</DropdownMenuItem>)}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent id="logout-dialog" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Log out of {name}?</DialogTitle>
            <DialogDescription>This logs out {name} on this computer, also in the terminal. The agent can not run until you log in again.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button id="logout-confirm" variant="destructive" onClick={() => { setConfirm(false); logout(); }}>Log out</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
