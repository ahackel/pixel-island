// The page of an editor: header, panels, language, undo keys. An editor gives what is its own (what stands in the header and
// the panels, how to redraw) and calls `start()`; nothing else of the frame is written twice. The scene and image editors have
// frames of their own.
import { currentLang } from './lang.ts';
import { h, topBar, undoKeys, type TopBar } from './shell.ts';
import { toolName, type ToolId } from './tools.ts';
import type { Saver } from './autosave.ts';
import { workspace } from '../ui/components.ts';

/** What the header shows that is the editor's own; `message` is its line of status. */
export type BarParts = Pick<TopBar, 'about' | 'name' | 'more' | 'actions' | 'shuffle' | 'extra' | 'keys'> & { message?: string };

export interface EditorPage {
  /** The entry in tools.ts; the page's root element has the same id. */
  tool: ToolId;
  saver: Saver;
  undo?: { undo: () => void; redo: () => void; canUndo: () => boolean; canRedo: () => boolean };
  /** Asked at every `renderBar()`. */
  bar: () => BarParts;
  /** Builds the panels, again after the language changed: the parts of a `workspace`, or a `main` of the editor's own. */
  layout: () => Omit<Parameters<typeof workspace>[0], 'key'> | HTMLElement;
  /** Redraws everything that shows the state; it calls `renderBar()`. */
  render: () => void;
}

export function editorPage(o: EditorPage): { renderBar: () => void; syncUndo: () => void; mount: () => void; start: () => void } {
  const root = document.getElementById(o.tool)!;
  const barSlot = h('div', { style: 'display: contents' });
  let buttons: { undo: HTMLButtonElement | null; redo: HTMLButtonElement | null } | null = null;

  const syncUndo = () => {
    if (!o.undo || !buttons) return;
    buttons.undo!.disabled = !o.undo.canUndo();
    buttons.redo!.disabled = !o.undo.canRedo();
  };
  const renderBar = () => {
    const { message, ...parts } = o.bar();
    const { bar, undo, redo, pops } = topBar({
      ...parts, tool: o.tool, sidebar: true, saver: o.saver, undo: o.undo?.undo, redo: o.undo?.redo,
      status: h('span', { class: 'bar__status', 'aria-live': 'polite' }, message),
      relabel: () => { mount(); o.render(); },
    });
    buttons = { undo, redo };
    syncUndo();
    barSlot.replaceChildren(bar, ...pops);
  };
  const mount = () => {
    document.documentElement.lang = currentLang();
    document.title = toolName(o.tool);
    const parts = o.layout();
    root.replaceChildren(h('div', { class: 'shell' }, barSlot, parts instanceof HTMLElement ? parts : workspace({ key: `pixel-${o.tool}`, ...parts })));
  };
  return {
    renderBar,
    /** After a change that did not redraw the header. */
    syncUndo,
    /** Builds the panels again. */
    mount,
    /** Shows the page; call it once, at the end of the module. */
    start() {
      if (o.undo) undoKeys(o.undo.undo, o.undo.redo);
      mount();
      o.render();
      document.body.dataset.ready = '1';
    },
  };
}
