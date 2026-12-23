// What the pointer is on: the tile of the edited scene or of another one, the ground's top or a face, and the spot in a tile.
import { isRock, TILE_H, TILE_W } from '../../engine/world/terrain.ts';
import type { Scene } from '../../engine/world/scene.ts';
import { rockWallAt } from '../../engine/world/cave.ts';
import { world } from './store.ts';
import { mods, type Target } from './prefs.ts';
import { groundPixel } from './view.ts';

/** Whether the pointer is on the top of the ground or on a face (a step's, or rock): what the Material tool paints there. */
export let aimed: 'floor' | 'walls' = 'floor';
export const setAimed = (at: 'floor' | 'walls') => { aimed = at; };
export function aimAt(e: { clientX: number; clientY: number }): 'floor' | 'walls' {
  const p = groundPixel(e), g = world.ground;
  if (world.scene.cave && rockWallAt(world, p.x, p.y) !== null) return 'walls';
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return 'floor';
  const c = g.cell[y * g.w + x];
  // A cave's rock is drawn flat, but what is painted on it is what its walls are built of.
  if (c >= 0 && isRock(world.map.levels[c])) return 'walls';
  return g.tops[y * g.w + x] ? 'floor' : 'walls';
}
/** What the Material tool paints now: what the pointer is on, or with Shift held the top and faces both. */
export const aimNow = (): Target => (mods.shift ? 'both' : aimed);
/** The tile of the edited scene under the pointer. */
export let hover: { i: number; j: number } | null = null;
export const setHover = (tile: typeof hover) => { hover = tile; };
/** The tile under the pointer in another open scene: the tools work there too, a press there edits that scene. */
export let away: { scene: Scene; tile: { i: number; j: number } } | null = null;
export const setAway = (at: typeof away) => { away = at; };

/**
 * The view point under a ground-image pixel: the tile drawn there, and within it the spot the
 * pixel stands for at that tile's height.
 */
export function pointAt(x: number, y: number): { i: number; j: number } | null {
  const tile = world.tileAt(x, y);
  if (!tile) return null;
  const mid = world.screenOf(tile.i + 0.5, tile.j + 0.5);
  const dx = (x - mid.x) / TILE_W;
  const dy = (y - mid.y) / TILE_H;
  const clamp = (v: number) => Math.max(-0.49, Math.min(0.49, v));
  return { i: tile.i + 0.5 + clamp(dx + dy), j: tile.j + 0.5 + clamp(dy - dx) };
}
