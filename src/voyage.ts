// The islands there are, as the address and the browser's storage know them: each island has an address of its own
// (/tutorial, /rocky-island), each player's own saved game, and is marked once its story has been played to the end. Without an island in the
// address the one played last opens. The functions of an address are plain, so the tests can use them (voyage.test.ts).
import { readLocal, writeLocal } from '@pixel/shared/files.ts';
import { keyFor } from './players.ts';
import list from './content/islands.json' with { type: 'json' };

export interface IslandEntry {
  /** Its story's id (islands.ts). */
  id: string;
  /** Its name in the address, which is also its scene's file name. */
  slug: string;
  /** Its name: a text id. */
  name: string;
  /** Where its middle lies on the sea chart, in the sheet's pixels (chart-map.ts `SHEET`). */
  x: number;
  y: number;
}
export const ISLANDS: readonly IslandEntry[] = list;
export const islandOf = (id: string): IslandEntry | undefined => ISLANDS.find((i) => i.id === id);

/** The island an address path names (its last part), with or without a slash or `index.html` at the end; null for none. */
export function islandAt(path: string): IslandEntry | null {
  const last = path.replace(/index\.html$/, '').split('/').filter(Boolean).pop();
  return ISLANDS.find((i) => i.slug === last) ?? null;
}
/** The address path of an island, from a page's path: beside it if that is another island's, under it if it is the game's own. Ends in a slash, as the built pages do. */
export function pathTo(slug: string, path: string): string {
  const base = path.replace(/index\.html$/, '').replace(/\/?$/, '/');
  const here = islandAt(path);
  return `${here ? base.slice(0, -(here.slug.length + 1)) : base}${slug}/`;
}

/** Where who plays has their game of each island saved; the tutorial's key is from before there were others. */
export const saveKey = (id: string) => keyFor(id === 'tutorial' ? 'pixel-island-save' : `pixel-island-save-${id}`);

const LAST = 'pixel-island-last', DONE = 'pixel-island-done';
/** The island played last, by its id; the first island before any. */
export const lastPlayed = (): string => { const id = readLocal<unknown>(keyFor(LAST), null); return ISLANDS.some((i) => i.id === id) ? (id as string) : ISLANDS[0].id; };
export const playing = (id: string): void => void writeLocal(keyFor(LAST), id);
/** The islands whose story has been played to the end. */
export const finishedIslands = (): string[] => { const ids = readLocal<unknown>(keyFor(DONE), []); return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []; };
export function finishIsland(id: string): void {
  const done = finishedIslands();
  if (!done.includes(id)) writeLocal(keyFor(DONE), [...done, id]);
}
/** How an island's game stands, for the chart: the day its saved game is on, or null with none. */
export function savedDay(id: string): number | null {
  const g = readLocal<{ day?: unknown } | null>(saveKey(id), null);
  return typeof g?.day === 'number' && Number.isFinite(g.day) && g.day >= 1 ? Math.floor(g.day) : null;
}
