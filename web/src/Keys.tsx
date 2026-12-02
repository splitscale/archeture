// The keys of a shortcut, and the dialog that lists them all.
import { Fragment } from 'react';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { S, update } from './state';
import { SHORTCUTS, keysOf, type Shortcut } from './shortcuts';

export function Keys({ id, className }: { id: Shortcut; className?: string }) {
  return <KbdGroup className={className}>{keysOf(id).map((k) => <Kbd key={k}>{k}</Kbd>)}</KbdGroup>;
}

export function ShortcutsDialog() {
  const ids = Object.keys(SHORTCUTS) as Shortcut[];
  const groups = [...new Set(ids.map((i) => SHORTCUTS[i].group))];
  return (
    <Dialog open={S.help} onOpenChange={(open) => { S.help = open; update(); }}>
      <DialogContent id="shortcuts" className="max-h-[80vh] overflow-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Undo and redo of typing work inside each editor. Outside an editor they undo block actions.</DialogDescription>
        </DialogHeader>
        {groups.map((g) => (
          <Fragment key={g}>
            <h3 className="m-0 text-xs font-medium text-muted-foreground">{g}</h3>
            <dl className="m-0 flex flex-col gap-1.5">
              {ids.filter((i) => SHORTCUTS[i].group === g).map((i) => (
                <div key={i} className="flex items-center justify-between gap-4"><dt>{SHORTCUTS[i].label}</dt><dd className="m-0"><Keys id={i} /></dd></div>
              ))}
            </dl>
          </Fragment>
        ))}
      </DialogContent>
    </Dialog>
  );
}
