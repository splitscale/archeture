import {
  Blocks, BookOpen, Briefcase, Bug, Calendar, ClipboardList, Cloud, Compass, CreditCard, Database, FileText, Flag, FlaskConical,
  Gauge, Gavel, GitBranch, Globe, GraduationCap, HeartPulse, Landmark, Layers, Lightbulb, ListChecks, Lock, Map, Megaphone,
  MessageSquare, Monitor, Network, Package, Plug, Puzzle, Rocket, Scale, Server, Settings, Shield, ShoppingCart, Smartphone,
  Star, Target, Truck, Users, Workflow, Wrench, type LucideIcon,
} from 'lucide-react';
import { S } from '@/state';
import type { DocInfo } from '@/types';

/** The icons a kind or a document can have, by the name that docs.db keeps. */
export const ICONS: Record<string, LucideIcon> = {
  'file-text': FileText, 'book-open': BookOpen, 'clipboard-list': ClipboardList, briefcase: Briefcase, users: Users,
  'list-checks': ListChecks, network: Network, blocks: Blocks, plug: Plug, 'flask-conical': FlaskConical, layers: Layers,
  workflow: Workflow, puzzle: Puzzle, 'git-branch': GitBranch, server: Server, database: Database, cloud: Cloud, globe: Globe,
  smartphone: Smartphone, monitor: Monitor, shield: Shield, lock: Lock, scale: Scale, gavel: Gavel, landmark: Landmark,
  'credit-card': CreditCard, 'shopping-cart': ShoppingCart, truck: Truck, package: Package, rocket: Rocket, target: Target,
  gauge: Gauge, flag: Flag, calendar: Calendar, map: Map, compass: Compass, lightbulb: Lightbulb, 'message-square': MessageSquare,
  megaphone: Megaphone, 'graduation-cap': GraduationCap, 'heart-pulse': HeartPulse, bug: Bug, wrench: Wrench, settings: Settings, star: Star,
};

/** The colors of the picker. An empty value is the text color. */
export const COLORS: [string, string][] = [
  ['Default', ''], ['Slate', '#475569'], ['Blue', '#0b62c4'], ['Teal', '#0f766e'], ['Green', '#1a7f37'],
  ['Amber', '#b06000'], ['Red', '#aa0000'], ['Purple', '#7c3aed'], ['Pink', '#be185d'],
];

/** The app's icon of each built-in kind. */
const BUILT_IN: Record<string, string> = {
  charter: 'clipboard-list', brd: 'briefcase', strd: 'users', srs: 'list-checks', sad: 'network', sdd: 'blocks', 'interface-spec': 'plug', 'test-spec': 'flask-conical',
};

export interface Look { icon: string; color: string }

/** A kind's icon and color: the project's, else the app's. */
export function kindLook(kind: string): Look {
  const k = S.D?.kinds.find((x) => x.id === kind);
  return { icon: k?.icon || BUILT_IN[kind] || 'file-text', color: k?.color || '' };
}

/** A document's icon and color: its own, else its kind's. */
export function docLook(d: Pick<DocInfo, 'kind' | 'icon' | 'color'>): Look {
  const k = kindLook(d.kind);
  return { icon: d.icon || k.icon, color: d.color || k.color };
}

/** The component of an icon name; a plain page for a name the app does not know. */
export const iconOf = (name: string): LucideIcon => ICONS[name] ?? FileText;

/** The icon of a kind, or a plain page for a kind with none. */
export const kindIcon = (kind: string): LucideIcon => iconOf(kindLook(kind).icon);
