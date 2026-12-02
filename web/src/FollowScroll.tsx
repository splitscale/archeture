// A scrolling list that follows its end while the user is at the end, and leaves the user alone otherwise.
// (shadcn's MessageScroller loses its position on Preact when the last item is replaced.)
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown } from 'lucide-react';
import { IconButton } from './IconButton';

export function FollowScroll({ id, label, busy, children }: { id: string; label: string; busy: boolean; children: ReactNode }) {
  const view = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [away, setAway] = useState(false);
  const toEnd = (behavior: ScrollBehavior = 'auto') => view.current!.scrollTo({ top: view.current!.scrollHeight, behavior });
  useLayoutEffect(() => {
    const v = view.current!;
    const left = () => v.scrollHeight - v.scrollTop - v.clientHeight;
    let top = v.scrollTop;
    toEnd();
    const onScroll = () => {
      // Only the user scrolls up. Growing content does not change scrollTop.
      if (v.scrollTop < top - 1 && left() > 24) follow.current = false;
      else if (left() < 24) follow.current = true;
      top = v.scrollTop;
      setAway(left() > 80);
    };
    const ro = new ResizeObserver(() => { if (follow.current) toEnd(); setAway(left() > 80 && !follow.current); });
    ro.observe(content.current!);
    ro.observe(v);
    v.addEventListener('scroll', onScroll, { passive: true });
    return () => { ro.disconnect(); v.removeEventListener('scroll', onScroll); };
  }, []);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div id={id} ref={view} tabIndex={0} aria-label={label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div ref={content} role="log" aria-live="polite" aria-busy={busy} className="flex min-h-full flex-col gap-3 p-3.5">{children}</div>
      </div>
      <div className={'absolute bottom-3 left-1/2 -translate-x-1/2 transition-opacity duration-200 ' + (away ? '' : 'pointer-events-none opacity-0')}>
        <IconButton icon={ArrowDown} alt="Go to the latest message" variant="outline" className="to-latest rounded-full bg-background shadow-soft" tabIndex={away ? 0 : -1}
          onClick={() => { follow.current = true; toEnd('smooth'); }} />
      </div>
    </div>
  );
}
