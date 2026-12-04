import { Blocks, Briefcase, ClipboardList, FileText, FlaskConical, ListChecks, Network, Plug, Users, type LucideIcon } from 'lucide-react';

/** The icon of each kind of document, the same in the Explorer and in the document cards. */
const ICONS: Record<string, LucideIcon> = {
  charter: ClipboardList, brd: Briefcase, strd: Users, srs: ListChecks, sad: Network, sdd: Blocks, 'interface-spec': Plug, 'test-spec': FlaskConical,
};

/** The icon of a kind, or a plain page for a kind with none. */
export const kindIcon = (kind: string): LucideIcon => ICONS[kind] ?? FileText;
