// Row and column handles of rich tables: shown on hover, with a menu on click. While the menu is open, the
// row or column it acts on is outlined. Each action is one update of the table block, so one undo step.
import { createPortal } from 'react-dom';
import { useRef, type ReactNode } from 'react';
import {
  ArrowDown, ArrowDownAZ, ArrowDownZA, ArrowLeft, ArrowRight, ArrowUp, Bold, Code, Copy, EllipsisVertical,
  Italic, MoveHorizontal, Plus, Strikethrough, Trash2, Type, WrapText,
} from 'lucide-react';
import { TableHandlesExtension } from '@blocknote/core/extensions';
import {
  ExtendButton, useBlockNoteEditor, useComponentsContext, useExtension, useExtensionState, usePortalElement, type ExtendButtonProps, type TableHandleProps,
} from '@blocknote/react';
import { setTableFit, tableFits, toast } from './state';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- BlockNote's cell types depend on its schema generics
type Cell = any;
interface Table { columnWidths?: (number | undefined)[]; headerRows?: number; rows: { cells: Cell[] }[] }

const inlines = (c: Cell) => (Array.isArray(c) ? c : typeof c === 'string' ? [{ type: 'text', text: c, styles: {} }] : c.content);
const text = (c: Cell): string =>
  inlines(c).map((i: Cell) => (i.type === 'link' ? text(i.content) : i.text ?? '')).join('');

function move<T>(list: T[], from: number, to: number): T[] {
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}
const without = <T,>(list: T[], i: number) => list.filter((_, n) => n !== i);
const withAt = <T,>(list: T[], i: number, v: T) => [...list.slice(0, i), v, ...list.slice(i)];

/** Outline around the row or column, in page coordinates so it scrolls with the table. */
function Outline({ blockId, column, index }: { blockId: string; column: boolean; index: number }) {
  const table = document.querySelector(`.bn-editor [data-id="${CSS.escape(blockId)}"] table`);
  const all = table ? [...table.querySelectorAll('tr')].flatMap((tr, r) => (column ? [tr.children[index]] : r === index ? [...tr.children] : [])) : [];
  const cells = all.filter((c) => c?.getClientRects().length); // a key-value table hides its header row
  if (!cells[0]) return null;
  const a = cells[0].getBoundingClientRect(), z = cells[cells.length - 1].getBoundingClientRect();
  return createPortal(
    <div className="table-outline pointer-events-none absolute z-0 rounded-lg border-2 border-ink bg-ink/5"
      style={{ left: a.left + scrollX, top: a.top + scrollY, width: z.right - a.left, height: z.bottom - a.top }} />,
    document.body,
  );
}

function TableMenu({ orientation }: { orientation: 'row' | 'column' }) {
  const { Generic: { Menu } } = useComponentsContext()!;
  const editor = useBlockNoteEditor();
  const portal = usePortalElement();
  const state = useExtensionState(TableHandlesExtension);
  const column = orientation === 'column';
  const i = column ? state?.colIndex : state?.rowIndex;
  const blk = state && editor.getBlock(state.block.id);
  if (!blk || i === undefined || blk.type !== 'table') return null;
  const t = blk.content as unknown as Table;
  const heads = Math.max(1, t.headerRows ?? 0); // a Markdown table always has a header row, and it stays first
  const cols = t.rows[0].cells.length;
  const count = column ? cols : t.rows.length;
  const picked = column ? t.rows.map((r) => r.cells[i]) : t.rows[i].cells;

  const save = (next: Partial<Table>) =>
    editor.updateBlock(blk, { content: { ...t, ...next, type: 'tableContent' } } as unknown as Parameters<typeof editor.updateBlock>[1]);
  const widths = (f: (w: (number | undefined)[]) => (number | undefined)[]) => ({ columnWidths: f(t.columnWidths ?? Array(cols).fill(undefined)) });
  const eachRow = (f: (cells: Cell[]) => Cell[]) => t.rows.map((r) => ({ ...r, cells: f(r.cells) }));

  const insert = (at: number) => (column
    ? save({ rows: eachRow((c) => withAt<Cell>(c, at, [])), ...widths((w) => withAt<number | undefined>(w, at, undefined)) })
    : save({ rows: withAt(t.rows, at, { cells: Array(cols).fill([]) }) }));
  const shift = (to: number) => (column
    ? save({ rows: eachRow((c) => move(c, i, to)), ...widths((w) => move(w, i, to)) })
    : save({ rows: move(t.rows, i, to) }));
  const remove = () => (column
    ? save({ rows: eachRow((c) => without(c, i)), ...widths((w) => without(w, i)) })
    : save({ rows: without(t.rows, i) }));
  const sort = (dir: 1 | -1) => {
    // Numbers by value, text by the natural order; empty cells last both ways.
    const by = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    const body = t.rows.slice(heads).sort((a, b) => {
      const x = text(a.cells[i]).trim(), y = text(b.cells[i]).trim();
      return !x || !y ? Number(!x) - Number(!y) : dir * by.compare(x, y);
    });
    save({ rows: [...t.rows.slice(0, heads), ...body] });
  };
  const copy = () => navigator.clipboard.writeText(picked.map(text).join(column ? '\n' : '\t'))
    .then(() => toast(`Copied the ${orientation}.`), () => toast(`The browser did not allow the copy.`));
  const format = (style: string) => {
    const runs = picked.flatMap(inlines).flatMap((n: Cell) => (n.type === 'link' ? n.content : [n])).filter((n: Cell) => n.text);
    const on = !runs.every((n: Cell) => n.styles?.[style]); // all set already: clear it
    const paint = (n: Cell): Cell => {
      if (n.type === 'link') return { ...n, content: n.content.map(paint) };
      const { [style]: _, ...rest } = n.styles ?? {};
      return { ...n, styles: on ? { ...rest, [style]: true } : rest };
    };
    const cell = (c: Cell) => (Array.isArray(c) || typeof c === 'string' ? inlines(c).map(paint) : { ...c, content: inlines(c).map(paint) });
    save({ rows: t.rows.map((r, n) => ({ ...r, cells: r.cells.map((c, m) => ((column ? m === i : n === i) ? cell(c) : c)) })) });
  };

  const item = (icon: ReactNode, label: string, run: () => void) => <Menu.Item key={label} className="bn-menu-item" icon={icon} onClick={run}>{label}</Menu.Item>;
  const ic = { size: 16, className: 'icon' };
  const header = !column && i < heads;
  const archId = editor.domElement?.closest<HTMLElement>('.block')?.id ?? '';
  const fitted = tableFits(archId);
  return (
    <Menu.Dropdown className="bn-menu-dropdown bn-table-handle-menu">
      <Outline blockId={blk.id} column={column} index={i} />
      {column && item(<ArrowDownAZ {...ic} />, 'Sort ascending', () => sort(1))}
      {column && item(<ArrowDownZA {...ic} />, 'Sort descending', () => sort(-1))}
      {column && <Menu.Divider className="bn-menu-divider" />}
      {item(<Copy {...ic} />, `Copy ${orientation}`, copy)}
      <Menu.Divider className="bn-menu-divider" />
      {!header && item(column ? <ArrowLeft {...ic} /> : <ArrowUp {...ic} />, column ? 'Insert column before' : 'Insert row above', () => insert(i))}
      {item(column ? <ArrowRight {...ic} /> : <ArrowDown {...ic} />, column ? 'Insert column after' : 'Insert row below', () => insert(i + 1))}
      {!header && i > (column ? 0 : heads) && item(column ? <ArrowLeft {...ic} /> : <ArrowUp {...ic} />, column ? 'Move left' : 'Move up', () => shift(i - 1))}
      {!header && i < count - 1 && item(column ? <ArrowRight {...ic} /> : <ArrowDown {...ic} />, column ? 'Move right' : 'Move down', () => shift(i + 1))}
      <Menu.Divider className="bn-menu-divider" />
      <Menu.Root position={column ? 'right' : 'left'} sub portalElement={portal}>
        <Menu.Trigger sub>
          <Menu.Item className="bn-menu-item" subTrigger icon={<Type {...ic} />}>Format</Menu.Item>
        </Menu.Trigger>
        <Menu.Dropdown sub className="bn-menu-dropdown">
          {item(<Bold {...ic} />, 'Bold', () => format('bold'))}
          {item(<Italic {...ic} />, 'Italic', () => format('italic'))}
          {item(<Strikethrough {...ic} />, 'Strikethrough', () => format('strike'))}
          {item(<Code {...ic} />, 'Code', () => format('code'))}
        </Menu.Dropdown>
      </Menu.Root>
      <Menu.Divider className="bn-menu-divider" />
      {item(fitted ? <MoveHorizontal {...ic} /> : <WrapText {...ic} />, fitted ? 'Let the table overflow' : 'Wrap the table to fit', () => setTableFit(archId, !fitted))}
      {!header && count > 1 && <Menu.Divider className="bn-menu-divider" />}
      {!header && count > 1 && item(<Trash2 {...ic} />, `Delete ${orientation}`, remove)}
    </Menu.Dropdown>
  );
}

/** Focus without scrolling to the caret. */
const focusStill = (editor: { prosemirrorView: { dom: HTMLElement } }) => editor.prosemirrorView.dom.focus({ preventScroll: true });

/** Moves a row or column, as one update. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see Cell
function moveLine(editor: any, blockId: string, column: boolean, from: number, to: number) {
  const blk = editor.getBlock(blockId);
  if (!blk || blk.type !== 'table' || from === to) return;
  const t = blk.content as unknown as Table;
  const next = column
    ? { rows: t.rows.map((r) => ({ ...r, cells: move(r.cells, from, to) })), columnWidths: t.columnWidths && move(t.columnWidths, from, to) }
    : { rows: move(t.rows, from, to) };
  editor.updateBlock(blk, { content: { ...t, ...next, type: 'tableContent' } } as unknown as Parameters<typeof editor.updateBlock>[1]);
}

/** Drags a row or column. A copy of it and the drop line live in <body>, outside the editor, and move with
    plain style changes: the table and React do nothing until the pointer is released. */
function startDrag(table: HTMLTableElement, column: boolean, index: number, e: PointerEvent, done: (to: number) => void) {
  const rows = [...table.querySelectorAll('tr')];
  const first = column ? 0 : 1; // rows: the header stays first
  const lines = (column ? [...rows[0].children] : rows).map((el) => el.getBoundingClientRect());
  if (column && !lines[0].width) { // a hidden header row has no size: measure a visible one
    const r = rows.find((x) => x.getClientRects().length);
    if (!r) return;
    lines.splice(0, lines.length, ...[...r.children].map((el) => el.getBoundingClientRect()));
  }
  const box = table.getBoundingClientRect(), own = lines[index], start = { x: e.clientX, y: e.clientY, sx: scrollX, sy: scrollY };
  // Page positions: they hold while the page scrolls.
  const mid = lines.map((r) => (column ? r.left + r.width / 2 + start.sx : r.top + r.height / 2 + start.sy));
  const ghost = document.createElement('div'), line = document.createElement('div');
  ghost.className = 'table-ghost';
  const w = column ? own.width : box.width, h = column ? box.height : own.height;
  Object.assign(ghost.style, { left: `${(column ? own.left : box.left) + start.sx}px`, top: `${(column ? box.top : own.top) + start.sy}px`, width: `${w}px`, height: `${h}px` });
  // Copies of its cells, with the style they have now.
  const cells = column ? rows.map((r) => r.children[index]) : [...rows[index].children];
  for (const c of cells) {
    const r = c.getBoundingClientRect();
    if (!r.width) continue;
    const cs = getComputedStyle(c), text = c.querySelector('p') ?? c, ts = getComputedStyle(text);
    const copy = document.createElement('div');
    copy.innerHTML = text.innerHTML;
    Object.assign(copy.style, {
      position: 'absolute', boxSizing: 'border-box', left: `${r.left - (column ? own.left : box.left)}px`, top: `${r.top - (column ? box.top : own.top)}px`,
      width: `${r.width}px`, height: `${r.height}px`, padding: cs.padding, font: cs.font, color: ts.color, textAlign: cs.textAlign, overflow: 'hidden',
    });
    ghost.append(copy);
  }
  line.className = 'table-drop';
  document.body.append(ghost, line);

  let x = e.clientX, y = e.clientY, to = index, frame = 0;
  const draw = () => {
    // Scroll the page while the pointer is near its top or bottom.
    const edge = !column && (y < 100 ? y - 100 : y > innerHeight - 70 ? y - innerHeight + 70 : 0);
    if (edge) scrollBy(0, Math.round(edge / 4));
    const dx = x + scrollX - start.x - start.sx, dy = y + scrollY - start.y - start.sy;
    ghost.style.transform = column ? `translateX(${dx}px)` : `translateY(${dy}px)`;
    const at = column ? own.left + own.width / 2 + start.sx + dx : own.top + own.height / 2 + start.sy + dy;
    to = mid.filter((m, i) => i !== index && m < at).length;
    if (index >= first) to = Math.max(first, to);
    const gap = to > index ? to + 1 : to; // the line goes before this row or column
    const edgeAt = gap < lines.length ? (column ? lines[gap].left : lines[gap].top) : column ? box.right : box.bottom;
    Object.assign(line.style, column
      ? { left: `${edgeAt + start.sx - 1}px`, top: `${box.top + start.sy}px`, width: '2px', height: `${box.height}px` }
      : { left: `${box.left + start.sx}px`, top: `${edgeAt + start.sy - 1}px`, width: `${box.width}px`, height: '2px' });
    line.hidden = to === index;
    frame = requestAnimationFrame(draw);
  };
  const end = (ok: boolean) => {
    cancelAnimationFrame(frame);
    ghost.remove();
    line.remove();
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onCancel);
    removeEventListener('keydown', onKey, true);
    done(ok ? to : index);
  };
  const onMove = (ev: PointerEvent) => { x = ev.clientX; y = ev.clientY; };
  const onUp = () => end(true);
  const onCancel = () => end(false);
  const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end(false); } };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onCancel);
  addEventListener('keydown', onKey, true);
  draw();
}

export function TableHandle({ orientation, hideOtherElements }: TableHandleProps) {
  const Components = useComponentsContext()!;
  const editor = useBlockNoteEditor();
  const portal = usePortalElement();
  const handles = useExtension(TableHandlesExtension);
  const state = useExtensionState(TableHandlesExtension);
  const dragged = useRef(false); // the click that ends a drag does not open the menu
  const column = orientation === 'column';
  const index = column ? state?.colIndex : state?.rowIndex;
  // A key-value block is always two columns: only its rows have handles.
  if (!state || index === undefined || (column && editor.domElement?.closest('.rt-keyvalue'))) return null;
  const label = column ? 'Column options' : 'Row options';
  // A row handle stays at the visible edge of a table that is scrolled sideways.
  const scrolled = document.querySelector(`.bn-editor [data-id="${CSS.escape(state.block.id)}"] .tableWrapper`)?.scrollLeft ?? 0;

  const onPointerDown = (e: React.PointerEvent) => {
    dragged.current = false;
    if (e.button !== 0 || (!column && index < 1)) return; // the header row stays first
    const id = state.block.id, from = { x: e.clientX, y: e.clientY };
    const stop = () => { removeEventListener('pointermove', onMove); removeEventListener('pointerup', stop); };
    const onMove = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 4) return;
      stop();
      const table = document.querySelector<HTMLTableElement>(`.bn-editor [data-id="${CSS.escape(id)}"] table`);
      if (!table) return;
      dragged.current = true;
      handles.freezeHandles();
      hideOtherElements(true);
      document.documentElement.classList.add('dragging-table');
      startDrag(table, column, index, ev, (to) => {
        document.documentElement.classList.remove('dragging-table');
        handles.unfreezeHandles();
        hideOtherElements(false);
        // The caret goes to the moved cells, before and after, so undo and the drop leave the page where it is.
        const caretIn = (at: number) => {
          const now = document.querySelector(`.bn-editor [data-id="${CSS.escape(id)}"] table`);
          const cell = now?.querySelectorAll('tr')[column ? 1 : at]?.children[column ? at : 0];
          if (cell) editor._tiptapEditor.commands.setTextSelection(editor.prosemirrorView.posAtDOM(cell.querySelector('p') ?? cell, 0));
        };
        if (to !== index) {
          caretIn(index);
          moveLine(editor, id, column, index, to);
          caretIn(to);
        }
        focusStill(editor);
      });
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', stop);
  };

  return (
    <span className="contents" onPointerDown={onPointerDown}
      onClickCapture={(e) => { if (dragged.current) { dragged.current = false; e.preventDefault(); e.stopPropagation(); } }}>
      {/* A row menu opens on the left of its handle, off the text; a column menu below it. */}
      <Components.Generic.Menu.Root position={column ? 'bottom' : 'left'} portalElement={portal}
        onOpenChange={(open) => {
          if (open) handles.freezeHandles();
          else { handles.unfreezeHandles(); focusStill(editor); }
          hideOtherElements(open);
        }}>
        <Components.Generic.Menu.Trigger>
          <Components.TableHandle.Root className="bn-table-handle" draggable={false} onDragStart={() => {}} onDragEnd={() => {}}
            style={column ? { transform: 'rotate(0.25turn)' } : scrolled ? { position: 'relative', left: scrolled } : undefined}>
            <span title={label} className="flex"><EllipsisVertical size={14} className="icon" role="img" aria-label={label} /></span>
          </Components.TableHandle.Root>
        </Components.Generic.Menu.Trigger>
        <TableMenu orientation={orientation} />
      </Components.Generic.Menu.Root>
    </span>
  );
}

/** The add row and add column buttons, inside the table's own scrolling area, so its scrollbar is below them.
    BlockNote reacts to the 20px past the table's bottom or right edge: each button fills that band, and shows
    only while the pointer is on it (index.css). */
export function TableExtendButton(props: ExtendButtonProps) {
  const id = useExtensionState(TableHandlesExtension, { selector: (state) => state?.block.id });
  const wrap = id ? document.querySelector<HTMLElement>(`.bn-editor [data-id="${CSS.escape(id)}"] .tableWrapper`) : null;
  const box = wrap?.querySelector<HTMLElement>('.table-widgets-container'), table = wrap?.querySelector('table');
  if (!box || !table) return null;
  const column = props.orientation === 'addOrRemoveColumns';
  const t = table.getBoundingClientRect(), b = box.getBoundingClientRect();
  return createPortal(
    <div className="table-add" style={column
      ? { left: t.right - b.left + 1, top: t.top - b.top, height: t.height, width: 18 }
      : { left: t.left - b.left, top: t.bottom - b.top + 1, width: t.width, height: 18 }}>
      <ExtendButton {...props}><Plus size={14} className="icon" role="img" aria-label={column ? 'Add a column' : 'Add a row'} /></ExtendButton>
    </div>,
    box,
  );
}
