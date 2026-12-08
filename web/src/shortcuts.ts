// Every keyboard shortcut, in one list: the key handler (App.tsx), the tooltips, the menus and the shortcuts
// dialog all read it.
const mac = /Mac|iPhone|iPad/.test(navigator.platform);

export const SHORTCUTS = {
  undo: { keys: ['Mod', 'Z'], label: 'Undo', group: 'Document' },
  redo: { keys: ['Mod', 'Shift', 'Z'], label: 'Redo', group: 'Document' },
  save: { keys: ['Mod', 'S'], label: 'Save now', group: 'Document' },
  chat: { keys: ['Mod', 'J'], label: 'New chat with the agent', group: 'Document' },
  comment: { keys: ['Mod', 'Alt', 'M'], label: 'Comment on the selection', group: 'Document' },
  open: { keys: ['Mod', 'O'], label: 'Open folder', group: 'Document' },
  newDoc: { keys: ['Mod', 'Alt', 'N'], label: 'New document', group: 'Document' },
  help: { keys: ['Mod', '/'], label: 'Keyboard shortcuts', group: 'Document' },
  search: { keys: ['Mod', 'K'], label: 'Search the documents and the code', group: 'Document' },
  jot: { keys: ['Mod', 'Alt', 'J'], label: 'Take meeting notes (Project Charter)', group: 'Document' },
  side: { keys: ['['], label: 'Close or open the side bar', group: 'Document' },
  problems: { keys: ['Mod', 'Shift', 'M'], label: 'Problems: what validate found', group: 'Document' },
  quickFix: { keys: ['Mod', '.'], label: 'Show the problem at the caret', group: 'Text' },
  select: { keys: ['Esc'], label: 'Select the block you are editing, then deselect it', group: 'Selected block' },
  next: { keys: ['↑', '↓'], label: 'Select the block above or below', group: 'Selected block' },
  edit: { keys: ['Enter'], label: 'Edit the block', group: 'Selected block' },
  move: { keys: ['Alt', '↑', '↓'], label: 'Move the block up or down', group: 'Selected block' },
  duplicate: { keys: ['Mod', 'D'], label: 'Duplicate the block', group: 'Selected block' },
  delete: { keys: ['Del'], label: 'Delete the block', group: 'Selected block' },
  full: { keys: ['F'], label: 'Full screen', group: 'Diagram (zoom and pan in full screen)' },
  zoomIn: { keys: ['+'], label: 'Zoom in', group: 'Diagram (zoom and pan in full screen)' },
  zoomOut: { keys: ['-'], label: 'Zoom out', group: 'Diagram (zoom and pan in full screen)' },
  fit: { keys: ['0'], label: 'Fit', group: 'Diagram (zoom and pan in full screen)' },
  pan: { keys: ['←', '↑', '↓', '→'], label: 'Pan (or drag)', group: 'Diagram (zoom and pan in full screen)' },
  bold: { keys: ['Mod', 'B'], label: 'Bold', group: 'Text' },
  italic: { keys: ['Mod', 'I'], label: 'Italic', group: 'Text' },
  strike: { keys: ['Mod', 'Shift', 'S'], label: 'Strikethrough', group: 'Text' },
  slash: { keys: ['/'], label: 'Insert a heading, list, table…', group: 'Text' },
  mention: { keys: ['@'], label: 'Mention a section, code or a file', group: 'Text' },
} as const;
export type Shortcut = keyof typeof SHORTCUTS;

const MAC_KEYS: Record<string, string> = { Mod: '⌘', Alt: '⌥', Shift: '⇧' };
/** The keys as this computer names them. */
export const keysOf = (id: Shortcut): string[] => SHORTCUTS[id].keys.map((k) => (mac ? MAC_KEYS[k] : k === 'Mod' ? 'Ctrl' : undefined) ?? k);
export const mod = (e: KeyboardEvent) => (mac ? e.metaKey : e.ctrlKey);
