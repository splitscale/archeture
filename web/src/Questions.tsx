// Questions that the agent asks with ask_user: one at a time, in the chat. The answers go out as a message.
import { useState } from 'react';
import { sendMessage } from './state';
import { Button } from '@/components/ui/button';

export interface Question { question: string; options: string[]; multiple?: boolean }

export function Questions({ list }: { list: Question[] }) {
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string[][]>(list.map(() => []));
  const [own, setOwn] = useState<string[]>(list.map(() => ''));
  const q = list[at];
  const set = <T,>(all: T[], v: T) => all.map((x, i) => (i === at ? v : x));
  const toggle = (o: string) => {
    const now = picked[at];
    setPicked(set(picked, q.multiple ? (now.includes(o) ? now.filter((x) => x !== o) : [...now, o]) : [o]));
    if (!q.multiple) setOwn(set(own, ''));
  };
  const answer = (i: number) => [...picked[i], own[i].trim()].filter(Boolean).join(', ');
  const last = at === list.length - 1;
  const next = () => {
    if (!last) return setAt(at + 1);
    sendMessage(list.map((x, i) => `${x.question}\n${answer(i)}`).join('\n\n')).catch(() => {});
  };
  return (
    <form className="questions flex flex-col gap-3 rounded-xl border border-line p-3" onSubmit={(e) => { e.preventDefault(); next(); }}>
      {list.length > 1 && <span className="text-xs text-muted-foreground">Question {at + 1} of {list.length}</span>}
      <fieldset key={at} className="m-0 flex flex-col gap-1 border-0 p-0">
        <legend className="mb-1.5 p-0 font-semibold">{q.question}</legend>
        {q.options.map((o) => (
          <label key={o} className="flex cursor-pointer items-start gap-2 rounded-lg px-1.5 py-1 hover:bg-soft">
            <input type={q.multiple ? 'checkbox' : 'radio'} name="answer" className="mt-1" checked={picked[at].includes(o)} onChange={() => toggle(o)} />{o}
          </label>
        ))}
        <input aria-label="Your own answer" placeholder="Your own answer" className="mt-1 h-8 border border-line px-2.5" value={own[at]}
          onInput={(e) => { setOwn(set(own, e.currentTarget.value)); if (!q.multiple && e.currentTarget.value) setPicked(set(picked, [])); }} />
      </fieldset>
      <div className="flex gap-2">
        <Button type="button" variant="ghost" size="sm" className="mr-auto" onClick={() => sendMessage('I will write this part myself. Continue with the other sections.').catch(() => {})}>I will write it myself</Button>
        {at > 0 && <Button type="button" variant="outline" size="sm" onClick={() => setAt(at - 1)}>Back</Button>}
        <Button type="submit" size="sm" disabled={!answer(at)}>{last ? 'Send answers' : 'Next'}</Button>
      </div>
    </form>
  );
}
