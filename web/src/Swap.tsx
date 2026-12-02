// Crossfades between states in place: the old content leaves while the new one enters (index.css, .swap).
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Swap({ id, children, className = '' }: { id: string; children: ReactNode; className?: string }) {
  const shown = useRef<{ id: string; node: ReactNode }>({ id, node: children });
  const [old, setOld] = useState<{ id: string; node: ReactNode } | null>(null);
  if (shown.current.id !== id) {
    const left = shown.current;
    shown.current = { id, node: children };
    if (old?.id !== left.id) setOld(left);
  } else shown.current.node = children;
  useEffect(() => {
    if (!old) return;
    const t = setTimeout(() => setOld(null), 160);
    return () => clearTimeout(t);
  }, [old]);
  return (
    <span className={'swap ' + className}>
      {old && old.id !== id && <span key={'out' + old.id} className="swap-out" aria-hidden="true">{old.node}</span>}
      <span key={id} className="swap-in">{children}</span>
    </span>
  );
}

/** A value that changes at most every `ms`: states that pass too fast to read are left out. */
export function useSteady(value: string, ms: number): string {
  const [v, set] = useState(value);
  const at = useRef(0);
  useEffect(() => {
    if (v === value) return;
    const t = setTimeout(() => { at.current = Date.now(); set(value); }, Math.max(0, at.current + ms - Date.now()));
    return () => clearTimeout(t);
  }, [value, v]);
  return v;
}
