// Shapes of the data the Rust backend sends (see src/app.rs), and the Tauri global.

export type RenderType =
  | 'prose' | 'table' | 'diagram' | 'sequence' | 'code' | 'adr' | 'rows' | 'cards' | 'matrix' | 'deflist' | 'keyvalue';

export interface Block {
  id: string;
  section: string;
  render_as: RenderType;
  lang: string | null;
  content: string;
  /** Rendered in Rust: comrak with raw HTML off, or merman SVG. */
  html: string;
  rev: number;
  origin: string;
  generator: string | null;
  cites: string[];
  status: 'empty' | 'draft' | 'stale';
}

export interface Section {
  id: string;
  num: string;
  title: string;
  blocks: Block[];
}

export interface Message {
  author: 'you' | 'agent';
  text: string;
  at: number;
}

export interface Thread {
  id: string;
  block: string;
  quote: string;
  start: number | null;
  end: number | null;
  to_agent: boolean;
  resolved: boolean;
  messages: Message[];
}

export interface LoadResult {
  no_project?: boolean;
  project: string;
  agent: string;
  agent_name: string;
  sections: Section[];
  threads: Thread[];
  chats: { id: string; title: string; running: boolean }[];
  render_types: RenderType[];
}

/** A span of selected text in one block. Offsets are UTF-16, as the browser counts. */
export interface TextRange {
  block: string;
  start: number | null;
  end: number | null;
  quote: string;
}

export interface Caret {
  block: string;
  line: number;
  col: number;
}

/** The user's selection, sent to the agent with each message. */
export interface Context {
  blocks: string[];
  text: TextRange[];
  caret: Caret | null;
}

/** One event of an agent run, as the backend streams it. */
export interface ChatEvent {
  kind: 'meta' | 'user' | 'session' | 'text' | 'tool' | 'tool_result' | 'done';
  text?: string;
  html?: string;
  id?: string;
  name?: string;
  args?: Record<string, unknown>;
  ok?: boolean;
  context?: Partial<Context>;
}

export interface Chat {
  title: string;
  running: boolean;
  ok?: boolean;
  /** null until loaded from the session file. */
  events: ChatEvent[] | null;
}

export interface Chip {
  type: 'block' | 'text' | 'caret';
  key: string;
  label: string;
  t?: TextRange;
}

/** A viewport rectangle a menu or bar is placed against. */
export interface Anchor {
  left: number;
  top: number;
  bottom?: number;
  right?: number;
}

export type Menu =
  | { kind: 'block'; id: string; rect: Anchor }
  | { kind: 'turn'; id: string; rect: Anchor; beside?: boolean }
  | { kind: 'export' };

declare global {
  interface Window {
    __TAURI__: {
      core: { invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T> };
      event: { listen: <T = unknown>(event: string, fn: (e: { payload: T }) => void) => Promise<() => void> };
    };
  }
}
