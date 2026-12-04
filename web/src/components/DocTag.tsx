import { Badge } from '@/components/ui/badge';
import { docTag } from '@/lib/helpers';

/** The tag of a kind of document, the same everywhere: a badge, in capitals with no vowels (docTag). The
    full name is the title, for a pointer, and the label, for a screen reader. */
export function DocTag({ tag, name }: { tag: string; name?: string }) {
  const short = docTag(tag);
  return (
    <Badge variant="secondary" className="w-13 shrink-0 tracking-normal" title={name} aria-label={name ?? tag}>
      {short}
    </Badge>
  );
}
