// Row and column handles of rich tables: shown on hover, with a menu on click. While the menu is open, the
// row or column it acts on is outlined. Each action is one update of the table block, so one undo step.
import { createPortal } from 'react-dom';
import { useState, type ReactNode } from 'react';
import { getColspan, getRowspan } from '@blocknote/core';
import {
  ArrowDown, ArrowDownAZ, ArrowDownZA, ArrowLeft, ArrowRight, ArrowUp, Bold, Code, Copy, GripVertical,
  Italic, MoveHorizontal, Plus, Strikethrough, Trash2, Type, WrapText,
} from 'lucide-react';
import { TableHandlesExtension } from '@blocknote/core/extensions';
import {
  ExtendButton, TableHandleMenu, useBlockNoteEditor, useComponentsContext, useExtension, useExtensionState, usePortalElement, type ExtendButtonProps, type TableHandleProps,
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
  const handles = useExtension(TableHandlesExtension);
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

  // Insert and delete are BlockNote's own table commands: one transaction each, so one undo step.
  const insert = (after: boolean) => handles.addRowOrColumn(i, column
    ? { orientation: 'column', side: after ? 'right' : 'left' }
    : { orientation: 'row', side: after ? 'below' : 'above' });
  const shift = (to: number) => (column
    ? save({ rows: eachRow((c) => move(c, i, to)), ...widths((w) => move(w, i, to)) })
    : save({ rows: move(t.rows, i, to) }));
  const remove = () => handles.removeRowOrColumn(i, orientation);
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
    <TableHandleMenu orientation={orientation}>
      <Outline blockId={blk.id} column={column} index={i} />
      {column && item(<ArrowDownAZ {...ic} />, 'Sort ascending', () => sort(1))}
      {column && item(<ArrowDownZA {...ic} />, 'Sort descending', () => sort(-1))}
      {column && <Menu.Divider className="bn-menu-divider" />}
      {item(<Copy {...ic} />, `Copy ${orientation}`, copy)}
      <Menu.Divider className="bn-menu-divider" />
      {!header && item(column ? <ArrowLeft {...ic} /> : <ArrowUp {...ic} />, column ? 'Insert column before' : 'Insert row above', () => insert(false))}
      {item(column ? <ArrowRight {...ic} /> : <ArrowDown {...ic} />, column ? 'Insert column after' : 'Insert row below', () => insert(true))}
      {!header && i > (column ? 0 : heads) && item(column ? <ArrowLeft {...ic} /> : <ArrowUp {...ic} />, column ? 'Move left' : 'Move up', () => shift(i - 1))}
      {!header && i < count - 1 && item(column ? <ArrowRight {...ic} /> : <ArrowDown {...ic} />, column ? 'Move right' : 'Move down', () => shift(i + 1))}
      <Menu.Divider className="bn-menu-divider" />
      <Menu.Root position="left" sub portalElement={portal}>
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
    </TableHandleMenu>
  );
}

/** BlockNote's row and column handle, made of BlockNote's own parts as its TableHandle is, so it keeps
    the default place, look and drag. The one change: the menu always opens on the left of the handle
    (BlockNote's own puts it on the right, with no option). Around it: a key-value block has no column
    handles (it is always two columns), and the header row cannot be dragged (a Markdown table keeps it
    first). */
export function TableHandle({ orientation, hideOtherElements }: TableHandleProps) {
  const Components = useComponentsContext()!;
  const editor = useBlockNoteEditor();
  const portal = usePortalElement();
  const handles = useExtension(TableHandlesExtension);
  const state = useExtensionState(TableHandlesExtension);
  const [dragging, setDragging] = useState(false);
  const column = orientation === 'column';
  const index = column ? state?.colIndex : state?.rowIndex;
  if (!state || index === undefined || state.block.type !== 'table' || (column && editor.domElement?.closest('.rt-keyvalue'))) return null;
  // As BlockNote: a row or column with merged cells does not drag. And the header row stays first.
  const cells = column ? handles.getCellsAtColumnHandle(state.block, index) : handles.getCellsAtRowHandle(state.block, index);
  const draggable = (column || index > 0) && cells.every(({ cell }) => (column ? getColspan(cell) : getRowspan(cell)) === 1);
  return (
    <Components.Generic.Menu.Root position="left" portalElement={portal}
      onOpenChange={(open: boolean) => {
        if (open) { handles.freezeHandles(); hideOtherElements(true); }
        else { handles.unfreezeHandles(); hideOtherElements(false); editor.focus(); }
      }}>
      <Components.Generic.Menu.Trigger>
        <Components.TableHandle.Root draggable={draggable}
          className={'bn-table-handle' + (dragging ? ' bn-table-handle-dragging' : '') + (draggable ? '' : ' bn-table-handle-not-draggable')}
          onDragStart={(e) => { setDragging(true); hideOtherElements(true); if (column) handles.colDragStart(e); else handles.rowDragStart(e); }}
          onDragEnd={() => { handles.dragEnd(); hideOtherElements(false); setDragging(false); }}
          style={column ? { transform: 'rotate(0.25turn)' } : undefined}>
          <GripVertical size={24} aria-hidden="true" />
        </Components.TableHandle.Root>
      </Components.Generic.Menu.Trigger>
      <TableMenu orientation={orientation} />
    </Components.Generic.Menu.Root>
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
