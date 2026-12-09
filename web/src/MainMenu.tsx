// The main menu, at the start of the side bar's tabs: the commands of the app by name, as in VS Code.
import { useState } from 'react';
import { Menu } from 'lucide-react';
import type { RecentDoc } from './types';
import {
  S, ago, call, copyDoc, docTablesFit, goHome, openCompose, openProject, pickFolder, saveNow, setDocTablesFit, setTheme, setWatchCode, setWeb,
  themeSetting, toast, update, type Theme,
} from './state';
import { redo, undo } from './actions';
import { toggleProblems } from './Issues';
import { openDialog } from './Docs';
import { Keys } from './Keys';
import type { Shortcut } from './shortcuts';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** Prints the HTML export from a hidden frame, so the page shows the document only. */
export async function printDoc() {
  const html = await call<string>('print_html').catch((err) => { toast(String(err)); return null; });
  if (html == null) return;
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  f.onload = () => {
    const w = f.contentWindow!;
    w.addEventListener('afterprint', () => f.remove());
    setTimeout(() => w.print(), 50);
  };
  f.srcdoc = html;
  document.body.appendChild(f);
}

export async function exportAs(kind: string) {
  toast('Exporting…', 60000);
  const path = await call<string>('export', { kind });
  const open = (folder: boolean) => call('open_export', { path, folder }).catch(() => {});
  toast(`Wrote ${path}`, 12000, [{ label: 'Open', run: () => open(false) }, { label: 'Show in folder', run: () => open(true) }]);
}

export async function rebuildGraph() {
  toast('Rebuilding the code graph…');
  await call<string>('rebuild_graph').then(toast, (e) => toast(`The graph could not be rebuilt. ${e}`, 7000));
}

const Item = ({ children, keys, run, off }: { children: string; keys?: Shortcut; run: () => unknown; off?: boolean }) => (
  <DropdownMenuItem disabled={off} onClick={() => { run(); }}>{children}{keys && <DropdownMenuShortcut className="pl-6"><Keys id={keys} /></DropdownMenuShortcut>}</DropdownMenuItem>
);
const Sub = ({ label, children, off }: { label: string; children: React.ReactNode; off?: boolean }) => (
  <DropdownMenuSub>
    <DropdownMenuSubTrigger disabled={off}>{label}</DropdownMenuSubTrigger>
    <DropdownMenuSubContent className="menu min-w-56">{children}</DropdownMenuSubContent>
  </DropdownMenuSub>
);

export function MainMenu() {
  const [recent, setRecent] = useState<RecentDoc[]>([]);
  const D = S.D!, doc = D.doc, none = !doc;
  return (
    <DropdownMenu modal={false} onOpenChange={(open) => { if (open) call<RecentDoc[]>('recent_docs').then(setRecent).catch(() => {}); }}>
      <DropdownMenuTrigger render={<Button id="main-menu" variant="ghost" size="icon-sm" aria-label="Menu" title="Menu" className="text-muted-foreground" />}><Menu aria-hidden="true" className="icon" /></DropdownMenuTrigger>
      <DropdownMenuContent id="main-menu-list" className="menu min-w-40" align="start">
        <Sub label="File">
          <Item keys="newDoc" off={D.no_project} run={() => openDialog({ kind: 'new' })}>New document…</Item>
          <Item keys="open" run={pickFolder}>Open folder…</Item>
          <Sub label="Open recent" off={!recent.length}>
            {recent.slice(0, 12).map((r) => (
              <DropdownMenuItem key={r.path + r.id} title={r.folder} onClick={() => { openProject(r.path, r.id).catch(() => {}); }}>
                <span className="max-w-72 min-w-0 flex-1 truncate">{r.title}</span><span className="pl-6 text-xs text-muted-foreground">{ago(r.at)}</span>
              </DropdownMenuItem>
            ))}
          </Sub>
          <DropdownMenuSeparator />
          <Item keys="save" off={none} run={saveNow}>Save now</Item>
          <Item off={none} run={() => openDialog({ kind: 'rename', id: doc!.id })}>Rename…</Item>
          <Item off={none} run={async () => { const id = await copyDoc(doc!.id); openDialog({ kind: 'rename', id }); }}>Duplicate</Item>
          <Item off={none} run={() => openDialog({ kind: 'template', doc: doc!.id })}>Save as template…</Item>
          <Item off={D.no_project} run={() => openDialog({ kind: 'kinds' })}>Document kinds…</Item>
          <Sub label="Export" off={none}>
            <Item run={() => exportAs('pdf')}>PDF</Item><Item run={() => exportAs('md')}>Markdown</Item><Item run={() => exportAs('html')}>HTML</Item>
          </Sub>
          <Item off={none} run={printDoc}>Print…</Item>
          <DropdownMenuSeparator />
          <Item off={none} run={goHome}>Close document</Item>
        </Sub>
        <Sub label="Edit">
          <Item keys="undo" off={none} run={undo}>Undo</Item><Item keys="redo" off={none} run={redo}>Redo</Item>
        </Sub>
        <Sub label="View">
          <Item keys="problems" off={none} run={toggleProblems}>Problems</Item>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem disabled={none} checked={!none && docTablesFit()} onCheckedChange={setDocTablesFit}>Wrap all tables to fit</DropdownMenuCheckboxItem>
          <Sub label="Theme">
            <DropdownMenuRadioGroup value={themeSetting()} onValueChange={(t) => setTheme(t as Theme)}>
              <DropdownMenuRadioItem value="light" closeOnClick>Light</DropdownMenuRadioItem><DropdownMenuRadioItem value="dark" closeOnClick>Dark</DropdownMenuRadioItem><DropdownMenuRadioItem value="system" closeOnClick>Same as system</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </Sub>
        </Sub>
        <Sub label="Agent" off={none}>
          <Item keys="chat" run={() => openCompose()}>New chat</Item><Item run={() => openCompose(doc!.write)}>Write with agent</Item>
          <DropdownMenuSeparator />
          <Item run={rebuildGraph}>Rebuild the graph now</Item>
          <DropdownMenuCheckboxItem checked={D.watch_code} onCheckedChange={setWatchCode}>Rebuild the graph when code changes</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={D.web !== false} onCheckedChange={setWeb}>Let the agent search the web</DropdownMenuCheckboxItem>
        </Sub>
        <Sub label="Help">
          <Item run={() => openDialog({ kind: 'guide' })}>Document guide</Item>
          <Item keys="help" run={() => { S.help = true; update(); }}>Keyboard shortcuts</Item>
        </Sub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
