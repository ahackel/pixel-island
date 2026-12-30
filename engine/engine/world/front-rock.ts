// Which of a cave's rock is drawn (cave.ts draws it). The rock is seen from the front: rock with only more rock between it
// and the camera (front rock) is never drawn, so a cave's front just ends in black, and the rest stands over the floor
// behind it, but only where it hides none: rock in front of any floor is cut down to a stub, for good. So all of the floor
// is always in view, and nothing comes and goes as the survivor walks. What each cell of rock hides is found along its own
// screen column, once per ground.
import { BRICK, inside, isRock, LEVEL_PX, MINE, TILE_H, type HeightMap } from './terrain.ts';

/** What a cell is to the view: floor, rock never drawn (front rock), rock standing, and a lone cell of rock (a stalagmite). */
export const FLOOR = 0, FRONT = 1, STANDS = 2, LONE = 3;

export interface RockView {
  w: number;
  h: number;
  /** Per cell: FLOOR, FRONT, STANDS or LONE. */
  kind: Uint8Array;
  /** Per cell of rock, what it is built of: 0 stone, else `BRICK` or `MINE` (its paint). */
  material: Uint8Array;
  /** Per cell of standing rock that hides some floor behind it on screen, the floor cells it hides. This rock is only a stub. */
  hides: Map<number, number[]>;
}

/** The cells `d` rows of the screen nearer the camera than a cell (further for negative `d`), on its column or one off it. */
const column = (d: number): [number, number][] => {
  const a = Math.floor(d / 2), b = Math.ceil(d / 2);
  return a === b ? [[a, d - a]] : [[a, d - a], [b, d - b]];
};

/**
 * How a cave's rock shows, from its ground; `top` is the level its black top stands at. Rock with some floor in front
 * of it on screen stands; rock with none, only more rock up to the camera, is not drawn. A floor cell is hidden by
 * rock in front of it whose top stands higher on screen than the floor's own.
 */
export function rockView(map: HeightMap, top: number): RockView {
  const { w, h } = map;
  const kind = new Uint8Array(w * h);
  const material = new Uint8Array(w * h);
  const hides = new Map<number, number[]>();
  const open = (i: number, j: number) => inside(map, i, j) && !isRock(map.levels[j * w + i]);
  let lowest = top;
  for (const l of map.levels) if (!isRock(l)) lowest = Math.min(lowest, l);
  // No floor further back than this can be hidden: a row of cells is half a tile high on screen.
  const reach = Math.ceil(((top - lowest) * LEVEL_PX) / (TILE_H / 2));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = j * w + i;
    if (open(i, j)) continue;
    const paint = map.paint?.[c] ?? 0;
    material[c] = paint === BRICK || paint === MINE ? paint : 0;
    if (open(i + 1, j) && open(i - 1, j) && open(i, j + 1) && open(i, j - 1)) {
      kind[c] = LONE;
      continue;
    }
    let seen = false;
    for (let d = 1; d < w + h && !seen; d++) seen = column(d).some(([di, dj]) => open(i + di, j + dj));
    kind[c] = seen ? STANDS : FRONT;
    if (!seen) continue;
    const hidden: number[] = [];
    for (let d = 1; d <= reach; d++) for (const [di, dj] of column(-d)) {
      const fi = i + di, fj = j + dj;
      if (open(fi, fj) && d * (TILE_H / 2) <= (top - map.levels[fj * w + fi]) * LEVEL_PX) hidden.push(fj * w + fi);
    }
    if (hidden.length) hides.set(c, hidden);
  }
  return { w, h, kind, material, hides };
}
