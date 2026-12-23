// An island drawn small for the sea chart: a pixel for each cell, seen from the same side as the game (a cell's +i runs right and
// down, +j left and down), from the scene's own ground.
import { PALETTE } from '@pixel/engine/core/palette.ts';
import { ocean } from '@pixel/engine/world/ocean.ts';
import { levelAt, surfaceAt, type HeightMap, type Surface } from '@pixel/engine/world/terrain.ts';
import { World } from '@pixel/engine/world/world.ts';
import { savedScene } from './island.ts';

export const hexOfOcean = ocean.deep;
const COLOR: Partial<Record<Surface, string>> = {
  shallow: ocean.shallow, beach: PALETTE.straw.light, sand: PALETTE.straw.light, grass: PALETTE.leaf.base, dirt: PALETTE.brown.base, rock: PALETTE.stone.base,
};
const made = new Map<string, { rows: number[][]; colors: string[] }>();

/** The picture as rows of colour numbers (-1 for the open sea), cut to the island and its shallows. */
export function mapOf(slug: string): { rows: number[][]; colors: string[] } {
  let m = made.get(slug);
  if (m) return m;
  const scene = savedScene(slug);
  if (!scene) throw new Error(`No scene for the island ${slug}`);
  const map: HeightMap = new World(scene).map;
  const colors: string[] = [];
  const colorOf = (i: number, j: number): number => {
    const color = COLOR[surfaceAt(map, i, j)];
    if (!color) return -1;
    // Ground higher than the cell in front of it stands out by a darker edge.
    const cliff = levelAt(map, i, j) - levelAt(map, i, j + 1) >= 3 && surfaceAt(map, i, j) !== 'shallow';
    const c = cliff ? PALETTE.stone.shade : color;
    if (!colors.includes(c)) colors.push(c);
    return colors.indexOf(c);
  };
  const rows = Array.from({ length: map.w + map.h }, () => new Array<number>((map.w + map.h) * 2).fill(-1));
  for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) {
    const c = colorOf(i, j);
    // Two pixels across to one down, as the ground's tiles lie; the next row's fill the gaps between.
    if (c >= 0) for (const x of [0, 1]) rows[i + j][i - j + map.h + x] = c;
  }
  const used = rows.filter((r) => r.some((c) => c >= 0));
  const from = Math.min(...used.map((r) => r.findIndex((c) => c >= 0))), to = Math.max(...used.map((r) => r.length - 1 - [...r].reverse().findIndex((c) => c >= 0)));
  m = { rows: rows.slice(rows.indexOf(used[0]), rows.indexOf(used[used.length - 1]) + 1).map((r) => r.slice(from, to + 1)), colors };
  made.set(slug, m);
  return m;
}
