// The frame of the pixel-interface pages (image editor, component overview): the same header as every tool page.
import { header, type HeaderOptions } from './components.ts';
import { toolLinks } from '../shared/tools.ts';
import { pageKeys } from '../shared/shell.ts';

export type PageId = 'images' | 'ui';

/** The page's root with its header. Links come from `toolHref`; `/` is the game (or the start page); F2 goes back to the game (shared/return.ts). */
export function uiPage(current: PageId, actions: Partial<HeaderOptions> = {}): HTMLElement {
  document.body.className = 'upage';
  pageKeys();
  const main = document.createElement('main');
  main.className = 'upage__main';
  document.body.append(header({ tools: toolLinks(), tool: current, ...actions }).bar, main);
  return main;
}
