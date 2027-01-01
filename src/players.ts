// The players on this device: each a named character, with games of their own (voyage.ts puts the player into the keys). Who
// plays is set for the page: another player is another page load, so two tabs never write into each other's games.
import { cleanRoster, type Saved, type State } from '@pixel/engine/character/character.ts';
import { isBagItem, type BagItem } from './crafts.ts';
import { readLocal, writeLocal } from '@pixel/shared/files.ts';

const LIST = 'pixel-island-players', NOW = 'pixel-island-player', NOTEBOOK = 'pixel-island-notebook';
/** Who played before there were several: their keys name no player. */
export const FIRST = 'first';
let now = readLocal<unknown>(NOW, null);

export const players = (): Saved[] => cleanRoster(readLocal(LIST, null));
export const keepPlayers = (list: Saved[]): void => void writeLocal(LIST, list);
/** Whether there has ever been a player here. */
export const anyKept = () => Array.isArray(readLocal<unknown>(LIST, null));
/** Who plays, null before anyone does. */
export const player = (): Saved | null => players().find((p) => p.id === now) ?? null;
export function playAs(id: string): void {
  now = id;
  writeLocal(NOW, id);
}
/** Gives who plays new looks, on every island. */
export const dressPlayer = (state: State) => keepPlayers(players().map((p) => (p.id === now ? { ...p, state } : p)));

/** A key of the browser's storage, for who plays. */
export function keyFor(key: string): string {
  const id = player()?.id ?? FIRST;
  return id === FIRST ? key : `${key}:${id}`;
}
/** What who plays has found out how to make, on every island. */
export const notebook = (): BagItem[] => {
  const kept = readLocal<unknown>(keyFor(NOTEBOOK), null);
  return Array.isArray(kept) ? kept.filter(isBagItem) : [];
};
/** Whether it was new. */
export function writeDown(item: BagItem): boolean {
  if (notebook().includes(item)) return false;
  writeLocal(keyFor(NOTEBOOK), [...notebook(), item]);
  return true;
}
/** Clears away the games of players who were let go: on the next load, as until then it can be undone. */
export function clearGames(): void {
  if (!anyKept()) return;
  const ids = players().map((p) => p.id);
  for (const k of Object.keys(localStorage)) if (/^pixel-island-(save|last|done|notebook)/.test(k) && !ids.includes(k.split(':')[1] ?? FIRST)) localStorage.removeItem(k);
}
