import { useEffect, useState } from 'react';
import type { ThemedToken } from 'shiki/core';
import { call, isDark } from '@/state';
import { tokens } from '@/highlight';
import { cn } from 'cn';

type Row = { n: number; code: string };

/** Lines of a file around a line, with syntax colors (Shiki, by the file's extension) and the line marked.
    `count` keeps only that many lines from `line` on; without it, the lines read_code gives. Used by the
    code viewer and by the code peek. */
export function CodeLines({ path, line, count, className }: { path: string; line?: number | null; count?: number; className?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [colors, setColors] = useState<ThemedToken[][] | null>(null);
  useEffect(() => {
    let live = true;
    setRows(null); setColors(null); setError('');
    // Each line comes as its number, padded to 5, two spaces, then the code (files::read).
    call<string>('read_code', { path, line: line ?? undefined }).then((text) => {
      if (!live) return;
      let r: Row[] = text.replace(/\n$/, '').split('\n').map((l) => ({ n: parseInt(l.slice(0, 5)), code: l.slice(7) }));
      if (count) r = r.filter((x) => !line || x.n >= line).slice(0, count);
      setRows(r);
      tokens(path, r.map((x) => x.code).join('\n'), isDark()).then((c) => { if (live) setColors(c); }, () => {}); // no colors: plain text
    }, (e) => { if (live) setError(String(e)); });
    return () => { live = false; };
  }, [path, line, count]);
  return (
    <pre className={cn('m-0 overflow-auto rounded-lg bg-panel py-2 font-mono text-xs leading-5', className)}>
      {error || !rows ? <div className="px-3 text-muted-foreground">{error || 'Reading…'}</div> : rows.map((r, i) => (
        <div key={i} className={'flex w-max min-w-full pr-3' + (r.n === line ? ' bg-mark' : '')}>
          <span aria-hidden="true" className="sticky left-0 w-12 shrink-0 bg-inherit pr-3 text-right text-muted-foreground select-none">{r.n || ''}</span>
          <code>{colors?.[i]?.length ? colors[i].map((t, j) => <span key={j} style={{ color: t.color }}>{t.content}</span>) : r.code || ' '}</code>
        </div>
      ))}
    </pre>
  );
}
