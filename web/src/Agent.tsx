// The agent: its account and plan limits, and the model, effort and context of a chat (in the message box).
// The agents card at the foot of the side bar (AgentCard.tsx) shows the accounts.
import { ChevronDown } from 'lucide-react';
import type { ChatEvent } from './types';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { S, call, listen, prefKey, runOpts, toast, update } from './state';

interface Window { used: number | null; resets_at: number | null }
export interface AgentStatus {
  agent?: string;
  name?: string;
  logged_in?: boolean;
  email?: string | null;
  org?: string | null;
  plan?: string | null;
  method?: string | null;
  error?: string;
  limits?: { five_hour: Window; seven_day: Window } | null;
  login?: { url: string | null };
}

export const A: { status: AgentStatus | null; loading: boolean; list: AgentStatus[] | null } = { status: null, loading: false, list: null };

let listening = false;
let listing = false;
/** Every agent archeture can run, the project's first. Asks each CLI, so only when the agents card needs it. */
let pending: Promise<void> | null = null;
export function refreshAgents(): Promise<void> {
  if (listing && pending) return pending;
  listing = true;
  pending = call<AgentStatus[]>('agents_status').then((l) => { A.list = l; if (l[0]) A.status = { ...A.status, ...l[0] }; }).catch(() => {}).finally(() => { listing = false; update(); });
  return pending;
}
export function refreshAgent() {
  // The server sends the account after a login or logout, and the limits after each run.
  if (!listening) {
    listening = true;
    listen<AgentStatus>('agent', ({ payload }) => {
      A.status = { ...A.status, ...payload };
      if (A.list?.[0]) A.list[0] = { ...A.list[0], ...payload };
      if (!('limits' in payload && Object.keys(payload).length === 1)) refreshAgents(); // a login or logout: any agent
      update();
    });
  }
  if (A.loading) return;
  A.loading = true;
  call<AgentStatus>('agent_status').then((s) => { A.status = s; }).catch(() => {}).finally(() => { A.loading = false; update(); });
  // Every agent at start, so the avatar stack and the card are right before the card first opens.
  refreshAgents();
}

// A login or logout in a terminal does not reach the server: look again when the window comes back,
// at most once a minute.
let lastLook = Date.now();
if (typeof window !== 'undefined') window.addEventListener('focus', () => {
  if (!A.list || Date.now() - lastLook < 60_000) return;
  lastLook = Date.now();
  refreshAgents();
});

// ---------- model and effort ----------

export const MODELS: Record<string, [string, string][]> = {
  claude: [['', 'Default'], ['claude-fable-5-2', 'Fable 5.2'], ['claude-opus-5-5', 'Opus 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-haiku-5-5', 'Haiku 5.5']],
  codex: [['', 'Default']],
};
export const EFFORTS: Record<string, string[]> = {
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
export const effortName = (e: string) => (e === '' ? 'Default' : e === 'xhigh' ? 'Extra high' : e[0].toUpperCase() + e.slice(1));

const agentId = () => S.D?.agent ?? 'claude';
export function setPref(k: 'model' | 'effort', v: string) {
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
