// The list of a field with options (fields.ts): type to filter, or to add a value where the field allows it.
import { useEffect, useRef, useState, type JSX } from 'react';
import { Check, Ellipsis, MessageSquareWarning, Plus } from 'lucide-react';
import type { Menu } from './types';
import { closeMenus } from './state';
import { FIELDS, optionsOf } from './fields';

/** Three bars, the first `n` of them strong. */
const Bars = ({ n }: { n: number }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    {[0, 1, 2].map((i) => <rect key={i} x={1.5 + i * 5} y={9 - i * 3.5} width="3" height={5 + i * 3.5} rx="1" opacity={i < n ? 1 : 0.35} />)}
  </svg>
);
const ICON: Record<string, () => JSX.Element> = {
  'No priority': () => <Ellipsis size={16} aria-hidden="true" />,
  Urgent: () => <MessageSquareWarning size={16} aria-hidden="true" />,
  High: () => <Bars n={3} />, Medium: () => <Bars n={2} />, Low: () => <Bars n={1} />,
};

export function FieldMenu({ menu }: { menu: Extract<Menu, { kind: 'field' }> }) {
  const { field, value, rect, pick } = menu;
  const [q, setQ] = useState('');
  const text = q.trim().replace(/\s+/g, ' ');
  const all = optionsOf(field);
  const found = all.filter((o) => o.toLowerCase().includes(text.toLowerCase()));
  const add = FIELDS[field].add && text && !all.some((o) => o.toLowerCase() === text.toLowerCase());
  const items = add ? [...found, text] : found;
  const [at, setAt] = useState(Math.max(0, all.indexOf(value)));
  const now = Math.min(at, items.length - 1);
  const box = useRef<HTMLDivElement>(null);
  const done = (v: string) => { closeMenus(); pick(v); };
  useEffect(() => {
    box.current?.querySelector('input')?.focus({ preventScroll: true });
    const out = (e: Event) => { if (!box.current?.contains(e.target as globalThis.Node)) closeMenus(); };
    document.addEventListener('mousedown', out);
    window.addEventListener('scroll', closeMenus);
    return () => { document.removeEventListener('mousedown', out); window.removeEventListener('scroll', closeMenus); };
  }, []);
  const bottom = rect.bottom ?? rect.top;
  const place = bottom + 280 > window.innerHeight ? { bottom: window.innerHeight - rect.top + 4 } : { top: bottom + 4 };
  return (
    <div ref={box} id="field-menu" style={{ left: Math.min(rect.left, window.innerWidth - 256), ...place }}
      className="menu fixed z-50 w-60 rounded-xl border border-line bg-page p-1 shadow-float animate-pop">
      <input role="combobox" aria-label={field} aria-expanded="true" aria-controls="field-options" aria-activedescendant={items.length ? `field-option-${now}` : undefined}
        className="mb-1 h-8 w-full border border-line px-2" placeholder={FIELDS[field].add ? `Change ${field.toLowerCase()}, or type a new one…` : `Change ${field.toLowerCase()} to…`} value={q}
        onInput={(e) => { setQ(e.currentTarget.value); setAt(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setAt((now + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length));
          else if (!q && /^\d$/.test(e.key) && all[+e.key]) done(all[+e.key]); // the number beside an option
          else if (e.key === 'Enter') { if (items[now]) done(items[now]); }
          else if (e.key === 'Escape' || e.key === 'Tab') done('');
          else return;
          e.preventDefault();
          e.stopPropagation();
        }} />
      <div id="field-options" role="listbox" aria-label={field} className="max-h-52 overflow-auto">
        {items.map((o, i) => (
          <div key={o} id={`field-option-${i}`} role="option" aria-selected={o === value}
            className={'flex min-h-8 cursor-pointer items-center gap-2 rounded-lg px-2 ' + (i === now ? 'bg-soft' : '')}
            onMouseEnter={() => setAt(i)} onMouseDown={(e) => { e.preventDefault(); done(o); }}>
            {add && i === items.length - 1 ? <><Plus size={14} aria-hidden="true" /><span className="min-w-0 truncate">Add “{o}”</span></> : <Option o={o} />}
            <span className="ml-auto flex items-center gap-2 text-muted-foreground">
              {o === value && <Check size={14} aria-hidden="true" className="text-ink" />}
              {!q && i < 10 && <span aria-hidden="true" className="font-mono text-xs">{i}</span>}
            </span>
          </div>
        ))}
        {!items.length && <p className="m-0 px-2 py-1.5 text-muted-foreground">No option matches.</p>}
      </div>
    </div>
  );
}

function Option({ o }: { o: string }) {
  const Icon = ICON[o];
  return <>{Icon && <span className="inline-flex shrink-0 text-muted-foreground"><Icon /></span>}<span className="min-w-0 truncate">{o}</span></>;
}
