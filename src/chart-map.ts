// The sea chart's pictures: the sheet of old paper, and an island drawn small on it, a pixel for each cell (for every second on a big one), seen from the same side as the game (a cell's +i runs right and
// down, +j left and down), from the scene's own ground.
import { ocean } from '@pixel/engine/world/ocean.ts';
import { levelAt, surfaceAt, type HeightMap, type Surface } from '@pixel/engine/world/terrain.ts';
import { World } from '@pixel/engine/world/world.ts';
import { savedScene } from './island.ts';

export const hexOfOcean = ocean.deep;
/** The sheet's size in its own pixels: as much as an iPad held sideways shows, wide open sea for the islands still to come. */
export const SHEET = { w: 272, h: 148 };
export const INK = '#5a3b28', RED = '#a8402e';
const PAPER = { base: '#e8d3a2', worn: '#dfc792', edge: '#c9a86f', line: '#d8bf8a', wave: '#b9a277' };
/** Washes of paint on paper. */
const COLOR: Partial<Record<Surface, string>> = {
  shallow: '#b5c9ac', beach: '#f5e6bb', sand: '#f5e6bb', grass: '#9aa862', dirt: '#b98d5e', rock: '#b3a48d',
};
const CLIFF = '#86705a';
/** The widest an island is drawn; a bigger one is drawn at half the size, and so on. */
const WIDEST = 80;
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
    const c = cliff ? CLIFF : color;
    if (!colors.includes(c)) colors.push(c);
    return colors.indexOf(c);
  };
  const rows = Array.from({ length: map.w + map.h }, () => new Array<number>((map.w + map.h) * 2).fill(-1));
  for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) {
    const c = colorOf(i, j);
    // Two pixels across to one down, as the ground's tiles lie; the next row's fill the gaps between.
    if (c >= 0) for (const x of [0, 1]) rows[i + j][i - j + map.h + x] = c;
  }
  // A palm is a tuft of green over its foot.
  const green = colors.push('#6f8746') - 1;
  for (const q of scene.plants) if (q.plant.startsWith('plant-palms-')) {
    const x = Math.round(q.i - q.j) + map.h, y = Math.round(q.i + q.j);
    for (const [dx, dy] of [[0, -2], [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0]]) rows[y + dy][x + dx] = green;
  }
  const used = rows.filter((r) => r.some((c) => c >= 0));
  const from = Math.min(...used.map((r) => r.findIndex((c) => c >= 0))), to = Math.max(...used.map((r) => r.length - 1 - [...r].reverse().findIndex((c) => c >= 0)));
  const nth = Math.ceil((to - from + 1) / WIDEST), every = <T>(_: T, k: number) => k % nth === 0;
  const cut = rows.slice(rows.indexOf(used[0]), rows.indexOf(used[used.length - 1]) + 1).filter(every).map((r) => r.slice(from, to + 1).filter(every));
  m = { rows: inked(cut, colors), colors };
  made.set(slug, m);
  return m;
}

/** With the land's edge drawn in ink, one pixel into the shallows. */
function inked(rows: number[][], colors: string[]): number[][] {
  const wet = colors.indexOf(COLOR.shallow!), ink = colors.push(INK) - 1;
  const land = (x: number, y: number) => (rows[y]?.[x] ?? -1) >= 0 && rows[y][x] !== wet;
  return rows.map((r, y) => r.map((c, x) => (!land(x, y) && (land(x - 1, y) || land(x + 1, y) || land(x, y - 1) || land(x, y + 1)) ? ink : c)));
}

type Point = { x: number; y: number };
/** A number from 0 to 1 that is always the same for `x`, `y`. */
const chance = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Draws the sheet: worn paper with a scale round its edge, faint lines, waves on the open sea, a compass, and the way from each of `stops` to the next, in red once it was sailed. */
export function drawSheet(ctx: CanvasRenderingContext2D, stops: readonly (Point & { left: boolean })[]): void {
  const { w, h } = SHEET, dot = (x: number, y: number, c: string, n = 1, m = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), n, m); };
  // Torn a little all round, browner toward the edge.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const side = Math.min(x, w - 1 - x, y, h - 1 - y), along = side === x || side === w - 1 - x ? y : x;
    const torn = side - Math.floor(chance(along >> 2, side === x || side === y ? 1 : 2) * 2);
    if (torn < 0) continue;
    dot(x, y, torn === 0 || torn / 6 < chance(x, y) * 0.6 ? PAPER.edge : chance(x >> 1, y) < 0.06 ? PAPER.worn : PAPER.base);
  }
  const m = 6, step = 26;
  for (let x = m + step; x < w - m; x += step) dot(x, m, PAPER.line, 1, h - 2 * m);
  for (let y = m + step; y < h - m; y += step) dot(m, y, PAPER.line, w - 2 * m, 1);
  // The scale: a double line, every other stretch of it filled.
  for (const y of [m, h - m - 3]) { dot(m, y, INK, w - 2 * m, 1); dot(m, y + 2, INK, w - 2 * m, 1); for (let x = m; x < w - m; x += step) dot(x, y, INK, Math.min(step / 2, w - m - x), 3); }
  for (const x of [m, w - m - 3]) { dot(x, m, INK, 1, h - 2 * m); dot(x + 2, m, INK, 1, h - 2 * m); for (let y = m; y < h - m; y += step) dot(x, y, INK, 3, Math.min(step / 2, h - m - y)); }
  const rose = { x: w - 34, y: h - 34 };
  for (let y = 16; y < h - 18; y += 20) for (let x = 16; x < w - 26; x += 28) {
    const at = { x: x + Math.floor(chance(x, y) * 16), y: y + Math.floor(chance(y, x) * 10) };
    if (chance(x + 1, y) < 0.45 || Math.hypot(at.x - rose.x, at.y - rose.y) < 28) continue;
    for (const [dx, dy] of [[0, 1], [1, 0], [2, 0], [3, 1], [4, 1], [5, 0], [6, 0], [7, 1]]) dot(at.x + dx, at.y + dy, PAPER.wave);
  }
  // The compass: four long points and four short, each half in ink.
  const R = 19, r = 11;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const u = (x + y) * Math.SQRT1_2, v = (y - x) * Math.SQRT1_2, d = Math.hypot(x, y);
    const point = (a: number, b: number, long: number) => Math.min(Math.abs(a), Math.abs(b)) <= (long - Math.max(Math.abs(a), Math.abs(b))) * 0.24;
    const dark = (a: number, b: number) => (Math.abs(a) < Math.abs(b) ? a * b > 0 : a * b < 0);
    if (point(x, y, R)) dot(rose.x + x, rose.y + y, dark(x, y) ? INK : '#f8eccb');
    else if (point(u, v, r + 2)) dot(rose.x + x, rose.y + y, dark(u, v) ? INK : PAPER.edge);
    else if (point(x, y, R + 2)) dot(rose.x + x, rose.y + y, PAPER.wave);
    else if (Math.abs(d - r) < 0.5) dot(rose.x + x, rose.y + y, INK);
  }
  // The ways, bowed upward, dashed.
  stops.slice(1).forEach((to, k) => {
    const from = stops[k], n = Math.hypot(to.x - from.x, to.y - from.y);
    for (let s = 0; s < n; s++) {
      if (s % 6 > 2) continue;
      const q = s / n, bow = -10 * 4 * q * (1 - q);
      dot(from.x + (to.x - from.x) * q, from.y + (to.y - from.y) * q + bow, from.left ? RED : PAPER.wave);
    }
  });
}
