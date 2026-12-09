// The icon and color of a document or a kind: a button that shows them, and the picker it opens.
import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { COLORS, ICONS, docLook, iconOf, kindLook, type Look } from '@/components/KindIcon';
import { IconButton } from '@/IconButton';
import { setDocLook, toast } from '@/state';
import type { DocInfo } from '@/types';

/** The colors and the icons, as a panel. Each pick calls `onPick` at once: there is nothing to save. */
export function LookPanel({ value, onPick, onClose }: { value: Look; onPick: (l: Look) => void; onClose?: () => void }) {
  const tint = value.color || 'var(--color-ink)';
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <h2 className="m-0 text-[13px] font-semibold">Icon and color</h2>
        {onClose && <IconButton icon={X} alt="Close" size="icon-xs" onClick={onClose} />}
      </div>
      <div role="group" aria-label="Color" className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground">Color</span>
        <div className="flex flex-wrap gap-2">
          {COLORS.map(([name, hex]) => {
            const on = value.color === hex;
            return (
              <button key={name} type="button" aria-label={name} aria-pressed={on} title={name} onClick={() => onPick({ ...value, color: hex })}
                className="grid size-6 place-items-center rounded-full border-0 p-0 transition-shadow duration-150"
                style={{ background: hex || 'var(--color-ink)', boxShadow: on ? `0 0 0 2px var(--color-page), 0 0 0 4px ${hex || 'var(--color-ink)'}` : 'none' }}>
                {on && <Check size={12} aria-hidden="true" className="text-page" />}
              </button>
            );
          })}
        </div>
      </div>
      <div role="group" aria-label="Icon" className="flex flex-col gap-2">
        <span className="flex justify-between text-xs text-muted-foreground"><span>Icon</span><span>{value.icon}</span></span>
        <div className="grid grid-cols-9 gap-1">
          {Object.entries(ICONS).map(([name, Icon]) => {
            const on = value.icon === name;
            return (
              <button key={name} type="button" aria-label={name} aria-pressed={on} title={name} onClick={() => onPick({ ...value, icon: name })}
                className={'grid h-8 place-items-center rounded-lg border p-0 ' + (on ? 'bg-soft' : 'border-transparent bg-transparent hover:bg-soft')}
                style={on ? { borderColor: tint } : undefined}>
                <Icon size={16} aria-hidden="true" style={{ color: on ? tint : undefined }} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** An icon in its color that opens the picker: a thin outline on hover, and while the picker is open. */
export function LookButton({ value, onPick, label, size = 15, box = 'size-[22px]' }: { value: Look; onPick: (l: Look) => void; label: string; size?: number; box?: string }) {
  const [open, setOpen] = useState(false);
  const Icon = iconOf(value.icon);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={
        <button type="button" aria-label={label} title={label}
          className={box + ' grid shrink-0 place-items-center rounded-md border-0 bg-transparent p-0 shadow-[0_0_0_1px_transparent] transition-shadow duration-150 hover:bg-page hover:shadow-[0_0_0_1px_var(--color-line)] data-popup-open:bg-page data-popup-open:shadow-[0_0_0_1px_var(--color-line)]'} />
      }>
        <Icon size={size} aria-hidden="true" className={value.color ? '' : 'text-muted-foreground'} style={value.color ? { color: value.color } : undefined} />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[344px] rounded-xl p-3.5">
        <LookPanel value={value} onPick={onPick} onClose={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

/** A document's icon in the Explorer and its header. A pick that equals the kind's is stored as empty, so
    the document follows later changes of its kind. */
export function DocLookButton({ doc, size, box }: { doc: Pick<DocInfo, 'id' | 'kind' | 'title' | 'icon' | 'color'>; size?: number; box?: string }) {
  const k = kindLook(doc.kind);
  const pick = (l: Look) => setDocLook(doc.id, l.icon === k.icon ? '' : l.icon, l.color === k.color ? '' : l.color).catch((e) => toast(String(e), 6000));
  return <LookButton value={docLook(doc)} onPick={pick} label={`Icon and color of ${doc.title}`} size={size} box={box} />;
}
