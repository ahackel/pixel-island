// A wall of natural rock standing on a cell edge, for caves: the `rock` texture (textures.ts `rockTexture`) standing on the wall's
// foot, up to one ceiling over the cave's highest floor, so every wall's top is one straight line however high its floor.
// Where it is sampled follows the outline of the floor (how far round it a wall is, i + j), unmirrored, so a run of
// edges and the rock round a corner run on without a seam. Drawn by rule per screen column like the plank wall. It can be built of brick or shored up as in a
// mine instead (`material`, their textures).
import { rockTexture, texture } from '../../textures.ts';
import { isRock, LEVEL_PX, type HeightMap } from '../../terrain.ts';
import { dissolved, endHeights, HALF_H, HALF_W, mul, shadowAt, STUB_PX, TONE, type Box, type EdgeKind } from '../building.ts';

export interface RockWallOptions {
  /** Its texture's colours swapped (images' `swap`): a cave's rock in the cave's tones (textures.ts `CAVE_STONE`). */
  swap: Record<string, string>;
  /**
   * How many cells back, at most, a black top covers behind the wall, over cells lower than its foot: the rock it
   * stands for is solid, so whatever lies behind it (the faces of walls further back) does not show over its top.
   */
  cap: number;
  /** What it is built of: natural stone (the default), brick, or stone shored up as in a mine. */
  material: 'stone' | 'brick' | 'mine';
}

/** How much of the wall's height, under the ceiling, fades to black, as if it went up into the dark. */
const FADE = 1;
/** The level of a cave's highest floor, which its ceiling stands over (cave.ts draws its rock's black top there too). */
const highest = new WeakMap<ArrayLike<number>, number>();
export function highestFloor(map: HeightMap): number {
  let high = highest.get(map.levels);
  if (high === undefined) {
    high = -Infinity;
    for (const l of map.levels) if (!isRock(l) && l > high) high = l;
    highest.set(map.levels, high);
  }
  return high;
}

export function rockWall(opt: Partial<RockWallOptions> = {}): EdgeKind {
  const material = opt.material ?? 'stone';
  const tex = material === 'stone' ? rockTexture(!!opt.swap) : texture(material, opt.swap);
  const capMax = opt.cap ?? 0;
  return {
    on: 'edge',
    draw(site, e, height, { cut, fade = 0 }) {
      const { map, ground } = site;
      const sd = map.seed ?? { i: 0, j: 0 };
      const [h0, h1] = endHeights(map, e);
      const o = ground.origin;
      // Where a texture painted as seen on the screen starts: at the map's own corner, however the map was resized.
      const seedX = o.x + (sd.i - sd.j) * HALF_W, seedY = o.y + (sd.i + sd.j) * HALF_H;
      const xmin = o.x + (e.axis === 'H' ? e.i - e.j : e.i - e.j - 1) * HALF_W;
      const sy = o.y + (e.i + e.j) * HALF_H; // the row of the first end at level 0
      const pad = 1;
      const tall = (cut ? height / 2 : height) * LEVEL_PX;
      // The ceiling, in pixels over level 0: `tall` over the highest floor.
      const ceiling = highestFloor(map) * LEVEL_PX + tall;
      // The cap: how many cells behind the wall are rock (or ground below its foot).
      let n = 0;
      const low = Math.min(h0, h1);
      while (n < capMax) {
        const ci = e.axis === 'H' ? e.i : e.i - 1 - n, cj = e.axis === 'H' ? e.j - 1 - n : e.j;
        const level = ci >= 0 && cj >= 0 && ci < map.w && cj < map.h ? map.levels[cj * map.w + ci] : -Infinity;
        if (!isRock(level) && level >= low) break;
        n++;
      }
      const w = 16 + 2 * pad + n * HALF_W;
      const y0 = Math.floor(sy - ceiling) - 12 - n * HALF_H;
      const y1 = Math.ceil(sy + HALF_H - Math.min(h0, h1) * LEVEL_PX) + 2;
      const h = y1 - y0;
      const rgba = new Uint8ClampedArray(w * h * 4);
      const baseOf = new Float32Array(w * h);
      const x0 = xmin - pad - (e.axis === 'V' ? n * HALF_W : 0);
      const ux = e.axis === 'V' ? n * HALF_W : 0; // where the wall's own columns start in the picture
      const tOf = (u: number) => Math.max(0, Math.min(1, e.axis === 'H' ? (u + 0.5) / 16 : 1 - (u + 0.5) / 16));
      const levelAt = (t: number) => h0 + (h1 - h0) * t;
      const footRow = (u: number) => {
        const t = tOf(u);
        return Math.round(sy + HALF_H * t - levelAt(t) * LEVEL_PX);
      };
      // Where along the wall a column is, in pixels (i + j at its ends, so two walls meeting at a corner turn the same
      // way); its variant by the tile it counts along, so the texture runs on round corners.
      const along = (u: number) => (e.axis === 'H' ? (e.i - sd.i + e.j - sd.j) * 16 + u : (e.i - sd.i + e.j - sd.j + 1) * 16 - u - 1);
      const turn = e.axis === 'H' ? TONE['+j'] : TONE['+i'];
      // Flat and black at the ceiling, so no wall in front reaches into it; over
      // the lower end it is filled black down to the wall's top from the wall's own columns.
      const top = ceiling;
      if (n > 0) {
        for (let ly = 0; ly < h; ly++) for (let lx = 0; lx < w; lx++) {
          const a = (x0 + lx + 0.5 - o.x) / HALF_W, b = (y0 + ly + 0.5 - o.y + top) / HALF_H;
          const x = (a + b) / 2, y = (b - a) / 2;
          const on = e.axis === 'H' ? x >= e.i && x <= e.i + 1 && y >= e.j - n && y <= e.j : x >= e.i - n && x <= e.i && y >= e.j && y <= e.j + 1;
          if (!on || dissolved(x0 + lx, y0 + ly, fade)) continue;
          const p = ly * w + lx;
          rgba[p * 4 + 3] = 255;
          baseOf[p] = Math.max(h0, h1);
        }
      }
      for (let u = -pad; u < 16 + pad; u++) {
        const a = along(u);
        const foot = footRow(u);
        // The texture stands on the wall's lower end and runs level along it, however a ramp lifts the foot.
        const lift = Math.round(sy + HALF_H * tOf(u) - low * LEVEL_PX) - foot;
        const sky = Math.round(ceiling - levelAt(tOf(u)) * LEVEL_PX);
        if (n > 0) for (let v = sky + 1; v <= top - levelAt(tOf(u)) * LEVEL_PX; v++) {
          const lx = u + pad + ux, ly = foot - v - y0;
          if (lx < 0 || lx >= w || ly < 0 || ly >= h || (v > STUB_PX && dissolved(x0 + lx, y0 + ly, fade))) continue;
          const p = ly * w + lx;
          rgba[p * 4] = rgba[p * 4 + 1] = rgba[p * 4 + 2] = 0; rgba[p * 4 + 3] = 255;
          baseOf[p] = levelAt(tOf(u));
        }
        for (let v = -1; v <= sky; v++) {
          // Dissolving, it goes down to a stub a level high.
          if (v > STUB_PX && dissolved(x0 + u + pad + ux, foot - v, fade)) continue;
          // The texture (the row under the foot its foot row too), turned from the light on the side faces
          // and fading to black under the ceiling.
          const dim = Math.max(0, Math.min(1, (sky - v) / (FADE * tall)));
          const lx = u + pad + ux, ly = foot - v - y0;
          const c = tex.screen ? tex.at(x0 + lx - seedX, seedY - y0 - ly, undefined, false) : tex.at(a, Math.max(0, v) + lift, undefined, false);
          const px = mul(c ?? [0, 0, 0], turn * dim);
          if (lx < 0 || lx >= w || ly < 0 || ly >= h) continue;
          const p = ly * w + lx;
          rgba[p * 4] = px[0]; rgba[p * 4 + 1] = px[1]; rgba[p * 4 + 2] = px[2]; rgba[p * 4 + 3] = 255;
          baseOf[p] = levelAt(tOf(u));
        }
      }

      // Its shadow on the ground: the wall as a sheet from its foot to its top.
      const shadow: number[] = [];
      // Dissolving, a little less of it stands to cast one.
      const high = ceiling - Math.min(h0, h1) * LEVEL_PX;
      const levels = (high + (STUB_PX - high) * fade) / LEVEL_PX;
      for (let s = 0; s <= 1; s += 1 / 48) {
        const g = h0 + (h1 - h0) * s;
        const [x, y] = e.axis === 'H' ? [e.i + s, e.j] : [e.i, e.j + s];
        for (let up = 0; up <= levels; up += 1 / 10) shadowAt(site, shadow, x, y, g, up);
      }
      const t = 0.2; // a rock wall is thick on the plan
      const box: Box = e.axis === 'H' ? { x0: e.i, x1: e.i + 1, y0: e.j - t, y1: e.j + t } : { x0: e.i - t, x1: e.i + t, y0: e.j, y1: e.j + 1 };
      return { x: x0, y: y0, w, h, rgba, base: baseOf, ci: e.i, cj: e.j, box, key: e.i + e.j + 0.5, edge: e, shadow };
    },
  };
}
