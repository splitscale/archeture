// Row and column handles of rich tables: shown on hover, with a menu on click. While the menu is open, the
// row or column it acts on is outlined. Each action is one update of the table block, so one undo step.
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import {
  ArrowDown, ArrowDownAZ, ArrowDownZA, ArrowLeft, ArrowRight, ArrowUp, Bold, Code, Copy, EllipsisVertical,
  Italic, Strikethrough, Trash2, Type,
} from 'lucide-react';
import { TableHandlesExtension } from '@blocknote/core/extensions';
import {
  TableHandle as BaseHandle, useBlockNoteEditor, useComponentsContext, useExtensionState, usePortalElement, type TableHandleProps,
} from '@blocknote/react';
import { toast } from './state';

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
      <Menu.Root position="right" sub portalElement={portal}>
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
      {!header && count > 1 && <Menu.Divider className="bn-menu-divider" />}
      {!header && count > 1 && item(<Trash2 {...ic} />, `Delete ${orientation}`, remove)}
    </Menu.Dropdown>
  );
}

export function TableHandle(props: TableHandleProps) {
  const editor = useBlockNoteEditor();
  // A key-value block is always two columns: only its rows have handles.
  if (props.orientation === 'column' && editor.domElement?.closest('.rt-keyvalue')) return null;
  const label = props.orientation === 'column' ? 'Column options' : 'Row options';
  return (
    <BaseHandle {...props} tableHandleMenu={TableMenu as TableHandleProps['tableHandleMenu']}>
      <span title={label} className="flex"><EllipsisVertical size={14} className="icon" role="img" aria-label={label} /></span>
    </BaseHandle>
  );
}
