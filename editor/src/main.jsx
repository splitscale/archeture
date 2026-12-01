// BlockNote editor for one archeture block. Built with Vite into ui/vendor/editor.js.
// The plain-JS window (ui/app.js) imports mountEditor and owns saving, revs and live updates.
import { render } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import {
  BasicTextStyleButton,
  BlockTypeSelect,
  DragHandleMenu,
  RemoveBlockItem,
  SideMenu,
  SideMenuController,
  CreateLinkButton,
  FormattingToolbar,
  FormattingToolbarController,
  NestBlockButton,
  SuggestionMenuController,
  UnnestBlockButton,
  getDefaultReactSlashMenuItems,
  useComponentsContext,
  useCreateBlockNote,
} from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import { filterSuggestionItems } from '@blocknote/core/extensions';
import { MessageSquare, PenLine, Sparkles } from 'lucide-preact';
import '@fontsource-variable/inter/wght.css';
import '@blocknote/mantine/style.css';
import './editor.css';

// Slash items whose result Markdown can store. Colors, media and toggles have no Markdown form.
const SLASH_KEEP = new Set(['heading', 'heading_2', 'heading_3', 'heading_4', 'paragraph', 'bullet_list', 'numbered_list', 'check_list', 'code_block', 'table', 'quote', 'divider']);
const ACTION_ICONS = { ask: Sparkles, comment: MessageSquare, rewrite: PenLine };

function ActionButton({ editor, action }) {
  const Components = useComponentsContext();
  const Icon = ACTION_ICONS[action.id];
  return (
    <Components.FormattingToolbar.Button
      mainTooltip={action.label}
      label={action.label}
      icon={Icon ? <Icon size={16} /> : null}
      onClick={() => action.run(editor.getSelectedText())}
    />
  );
}

/// Drag handle menu item that opens archeture's own block menu next to the handle.
function BlockActionsItem({ onBlockMenu }) {
  const Components = useComponentsContext();
  return (
    <Components.Generic.Menu.Item
      className="bn-menu-item"
      onClick={() => onBlockMenu(document.querySelector('.bn-side-menu')?.getBoundingClientRect())}
    >
      Block actions…
    </Components.Generic.Menu.Item>
  );
}

/// Formatting toolbar with only the styles Markdown keeps, then archeture's actions.
function Toolbar({ editor, actions }) {
  return (
    <FormattingToolbar>
      <BlockTypeSelect key="type" />
      <BasicTextStyleButton basicTextStyle="bold" key="bold" />
      <BasicTextStyleButton basicTextStyle="italic" key="italic" />
      <BasicTextStyleButton basicTextStyle="strike" key="strike" />
      <BasicTextStyleButton basicTextStyle="code" key="code" />
      <CreateLinkButton key="link" />
      <NestBlockButton key="nest" />
      <UnnestBlockButton key="unnest" />
      {actions.map((a) => <ActionButton key={a.id} editor={editor} action={a} />)}
    </FormattingToolbar>
  );
}

function Editor({ markdown, onChange, actions, onBlockMenu, onReady }) {
  const editor = useCreateBlockNote();
  // Markdown the editor last loaded or reported. Equal output means no user change.
  const state = useMemo(() => ({ last: null, loading: false }), []);

  const load = (md) => {
    state.loading = true;
    editor.replaceBlocks(editor.document, editor.tryParseMarkdownToBlocks(md || ''));
    state.last = editor.blocksToMarkdownLossy();
    state.loading = false;
  };

  useEffect(() => {
    load(markdown);
    onReady({
      setMarkdown: load,
      getMarkdown: () => editor.blocksToMarkdownLossy(),
      focus: () => editor.focus(),
      editor,
    });
  }, []);

  return (
    <BlockNoteView
      editor={editor}
      theme="light"
      formattingToolbar={false}
      slashMenu={false}
      sideMenu={false}
      onChange={() => {
        if (state.loading) return;
        const md = editor.blocksToMarkdownLossy();
        if (md !== state.last) {
          state.last = md;
          onChange(md);
        }
      }}
    >
      <FormattingToolbarController formattingToolbar={() => <Toolbar editor={editor} actions={actions} />} />
      {/* No color item: Markdown cannot store block colors. */}
      <SideMenuController
        sideMenu={(props) => (
          <SideMenu
            {...props}
            dragHandleMenu={() => (
              <DragHandleMenu>
                <RemoveBlockItem>Delete</RemoveBlockItem>
                <BlockActionsItem onBlockMenu={onBlockMenu} />
              </DragHandleMenu>
            )}
          />
        )}
      />
      <SuggestionMenuController
        triggerCharacter="/"
        getItems={async (q) => filterSuggestionItems(getDefaultReactSlashMenuItems(editor).filter((i) => SLASH_KEEP.has(i.key)), q)}
      />
    </BlockNoteView>
  );
}

/// Mounts an editor in `el`. Returns a promise of a handle: setMarkdown, getMarkdown, focus, destroy.
/// opts: { markdown, onChange(md), actions: [{ id, label, run(selectedText) }], onBlockMenu(rect) }
export function mountEditor(el, opts) {
  return new Promise((resolve) => {
    render(
      <Editor
        markdown={opts.markdown}
        onChange={opts.onChange || (() => {})}
        actions={opts.actions || []}
        onBlockMenu={opts.onBlockMenu || (() => {})}
        onReady={(h) => resolve({ ...h, destroy: () => render(null, el) })}
      />,
      el,
    );
  });
}
