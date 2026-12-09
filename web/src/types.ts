// Shapes of the data the Rust backend sends (see src/app.rs).

export type RenderType =
  | 'prose' | 'table' | 'diagram' | 'sequence' | 'code' | 'adr' | 'rows' | 'cards' | 'matrix' | 'deflist' | 'keyvalue';

/** Where a code link of a block points (code_refs). `line` is null when the code left the graph: then
    `gone` is set, and `file` is the last file it was seen in. */
export interface CodeRef {
  id: string; label: string; file: string; line: number | null; gone?: boolean;
  /** A path written in the text: a file or a folder (with how many files it holds), not a symbol. */
  kind?: 'file' | 'folder'; count?: number;
}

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
  /** 1 when the block sits one step in, under the block before it. */
  indent?: number;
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

export interface DocInfo {
  id: string;
  kind: string;
  tag: string;
  title: string;
  /** The document's own icon (a name in components/KindIcon) and color (#rrggbb). Empty: its kind's. */
  icon?: string;
  color?: string;
  /** Required sections with content, and all of them. */
  done: number;
  total: number;
}

export interface Kind {
  id: string;
  tag: string;
  name: string;
  standard: string;
  summary: string;
  planned: boolean;
  sections: { num: string; title: string; blocks: RenderType[]; source: 'graph' | 'agent' | 'you' }[];
  /** How to write it, in plain words. Missing from a server older than the guides. */
  guide?: { gist?: string; best?: string; skip?: string; phase: string; what: string; when: string; who: string; steps: string[]; done: string };
  /** The message of "Write with agent", and the start of the agent's instructions. */
  write?: string;
  prompt?: string;
  /** Starter text of new documents, by section number. */
  init?: Record<string, string>;
  /** The project's icon and color for the kind. Empty: the app's. */
  icon?: string;
  color?: string;
  /** Made by this project, in docs.db: it can be edited and deleted. */
  custom?: boolean;
}

export interface RecentDoc {
  path: string;
  id: string;
  tag: string;
  title: string;
  folder: string;
  at: number;
}

/** Something that validate found. */
export interface Issue {
  key: string;
  /** A hint is soft: not in the counts, and shown only once the writer is done with the block. */
  level: 'error' | 'warning' | 'hint';
  /** For a hint: the edited sentences, as lower case words. */
  quotes?: string[];
  /** For a hint: the edited sentences, as written. */
  sentences?: string[];
  section: string;
  block: string | null;
  field: string | null;
  text: string;
  ignored: boolean;
}

export interface LoadResult {
  no_project?: boolean;
  /** A project is open, but no document: the start screen. */
  no_doc?: boolean;
  docs: DocInfo[];
  kinds: Kind[];
  doc?: { id: string; kind: string; title: string; write: string };
  project: string;
  /** Project root, and the same with the home folder as ~. */
  path: string;
  path_display: string;
  agent: string;
  agent_name: string;
  /** The server rebuilds the code graph when the code changes. */
  watch_code: boolean;
  /** The agent may search the web and read pages. */
  web?: boolean;
  sections: Section[];
  threads: Thread[];
  chats: { id: string; title: string; running: boolean }[];
  render_types: RenderType[];
  limits: unknown;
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
  /** Project files mentioned with @ in the message. */
  files?: string[];
}

/** One event of an agent run, as the backend streams it. */
export interface ChatEvent {
  kind: 'meta' | 'user' | 'session' | 'delta' | 'text' | 'tool' | 'tool_result' | 'done' | 'context' | 'compact' | 'compacted' | 'cleared' | 'writing';
  /** writing: the block that a tool call is about to change, or to add a block after (add). Not kept. */
  block?: string;
  add?: boolean;
  /** context: tokens in the agent's context, and the model's context window. compacted: before and after. */
  used?: number;
  /** session: the model of the run. */
  model?: string | null;
  window?: number | null;
  before?: number;
  after?: number;
  text?: string;
  html?: string;
  id?: string;
  name?: string;
  args?: Record<string, unknown>;
  ok?: boolean;
  /** Unix time, in seconds. */
  at?: number;
  context?: Partial<Context>;
}

export interface Chat {
  title: string;
  running: boolean;
  ok?: boolean;
  /** null until loaded from the session file. */
  events: ChatEvent[] | null;
  /** Messages sent while the agent works; they go out one at a time after it. */
  queue?: { text: string; ctx: Context }[];
  /** Finished while the user was not looking at it. */
  unread?: boolean;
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
  | { kind: 'turn'; id: string; rect: Anchor }
  | { kind: 'field'; id: string; field: string; value: string; rect: Anchor; pick: (value: string) => void };
