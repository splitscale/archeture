// Block actions with undo. Typing has its own undo in each editor; this history is for what happens to whole
// blocks: insert, delete, duplicate, move, turn into, highlight and regenerate.
import type { Block, RenderType } from './types';
import { S, block, call, invoke, pushCtx, reload, sectionOf, setBlock, startEdit, toast, update } from './state';
import { keysOf } from './shortcuts';

interface Step { label: string; undo: () => Promise<void>; redo: () => Promise<void> }
let past: Step[] = [];
let future: Step[] = [];
export function clearHistory() { past = []; future = []; }
function record(s: Step) { past.push(s); if (past.length > 100) past.shift(); future = []; }

// One at a time: a fast second Ctrl+Z waits for the first.
let busy: Promise<void> = Promise.resolve();
function travel(from: Step[], to: Step[], dir: 'undo' | 'redo') {
  busy = busy.then(async () => {
    const s = from.pop();
    if (!s) { toast(`Nothing to ${dir}.`); return; }
    try {
      await s[dir]();
      to.push(s);
      toast(`${dir === 'undo' ? 'Undid' : 'Redid'}: ${s.label}.`);
    } catch (e) {
      toast(`Cannot ${dir} ${s.label}. ${e instanceof Error ? e.message : e}`, 7000);
    }
  });
  return busy;
}
export const undo = () => travel(past, future, 'undo');
export const redo = () => travel(future, past, 'redo');

/** The block after `id` in its section, or null at the end. */
function nextOf(id: string): string | null {
  const s = sectionOf(block(id)?.section ?? '');
  const i = s ? s.blocks.findIndex((b) => b.id === id) : -1;
  return s?.blocks[i + 1]?.id ?? null;
}
function deselect(id: string) {
  S.ctx.blocks = S.ctx.blocks.filter((x) => x !== id);
  S.ctx.text = S.ctx.text.filter((t) => t.block !== id);
  if (S.ctx.caret?.block === id) S.ctx.caret = null;
  pushCtx();
}
async function remove(id: string) { await call('delete_block', { id }); deselect(id); await reload(); }
async function restore(b: Block, before: string | null) { await call('restore_block', { block: b, before }); await reload(); }

/** Steps for a block that an action created: undo deletes it as it is then, redo puts that back. */
function recordCreated(id: string, label: string) {
  let gone: Block | null = null, before: string | null = null;
  record({
    label,
    undo: async () => { gone = await call<Block>('get_block', { id }); before = nextOf(id); await remove(id); },
    redo: async () => { await restore(gone!, before); },
  });
}

export async function insertBelow(after: string) {
  const id = await call<string>('insert_block', { after, render_as: 'prose' });
  await reload();
  recordCreated(id, 'insert block');
  startEdit(id);
}
export async function duplicateBlock(id: string) {
  const copy = await call<string>('duplicate_block', { id });
  await reload();
  recordCreated(copy, 'duplicate block');
}
export async function deleteBlocks(ids: string[]) {
  const gone: { b: Block; before: string | null }[] = [];
  for (const id of ids) {
    const b = await call<Block>('get_block', { id }); // the saved content, not what the page last saw
    const before = nextOf(id);
    await remove(id);
    gone.push({ b, before });
  }
  record({
    label: ids.length > 1 ? `delete ${ids.length} blocks` : 'delete block',
    undo: async () => { for (const g of [...gone].reverse()) await restore(g.b, g.before); },
    redo: async () => { for (const g of gone) await remove(g.b.id); },
  });
  toast(`Deleted ${ids.length > 1 ? `${ids.length} blocks` : 'the block'}. Press ${keysOf('undo').join('+')} to undo.`, 6000);
}
/** Moves a block before `before` (null: the end of the section). `indent`, when given, sets how far in it sits: 0 or 1. */
export async function moveBlock(id: string, section: string, before: string | null, indent?: number) {
  const b = block(id);
  if (!b) return;
  const from = { section: b.section, before: nextOf(id), indent: b.indent ?? 0 };
  const to = { section, before, indent: indent ?? b.indent ?? 0 };
  const go = async (x: typeof from) => { await call('move_block', { id, ...x }); await reload(); };
  await go(to);
  const label = to.section === from.section && to.before === from.before ? (to.indent ? 'indent block' : 'outdent block') : 'move block';
  record({ label, undo: () => go(from), redo: () => go(to) });
}
/** Moves a block one step in or out, in place. The first block of a section stays out. */
export async function indentBlock(id: string, indent: 0 | 1) {
  const b = block(id);
  if (!b || (b.indent ?? 0) === indent) return;
  await moveBlock(id, b.section, nextOf(id), indent);
}
/** Moves a block one place up or down in its section. */
export async function nudgeBlock(id: string, dir: 1 | -1) {
  const s = sectionOf(block(id)?.section ?? '');
  if (!s) return;
  const i = s.blocks.findIndex((b) => b.id === id);
  if (i + dir < 0 || i + dir >= s.blocks.length) return;
  await moveBlock(id, s.id, dir < 0 ? s.blocks[i - 1].id : s.blocks[i + 2]?.id ?? null);
}

/** Sets content and type back, only while the block still is what the step left. */
async function swap(id: string, from: Block, to: Block) {
  let b = await call<Block>('get_block', { id });
  if (b.content !== from.content || b.render_as !== from.render_as) throw new Error('The block changed since then.');
  if (b.render_as !== to.render_as) b = await call<Block>('turn_into', { id, rev: b.rev, render_as: to.render_as });
  if (b.content !== to.content) b = await call<Block>('save_block', { id, rev: b.rev, content: to.content });
  setBlock(b);
  update();
}
async function change(id: string, label: string, cmd: string, args: Record<string, unknown>) {
  const before = block(id);
  const after = await call<Block>(cmd, { id, ...args });
  setBlock(after);
  update();
  if (before) record({ label, undo: () => swap(id, after, before), redo: () => swap(id, before, after) });
}
/** Adds the committed meeting notes to the Meeting notes block: one write and one undo step. Errors are
    thrown, not shown, so the caller can keep the notes and say why. */
export async function appendNotes(id: string, lines: string[]) {
  const before = await invoke<Block>('get_block', { id });
  const after = await invoke<Block>('append_note', { lines });
  setBlock(after);
  await reload();
  const label = lines.length > 1 ? `add ${lines.length} notes` : 'add note';
  record({ label, undo: () => swap(id, after, before), redo: () => swap(id, before, after) });
}

export const turnInto =(id: string, t: RenderType) => change(id, 'turn into', 'turn_into', { rev: block(id)!.rev, render_as: t });
export const highlight = (id: string, start: number, end: number) => change(id, 'highlight', 'highlight_range', { rev: block(id)!.rev, start, end });
export const regenerate = (id: string) => change(id, 'regenerate', 'regenerate', {});
