// The week's new things as the game uses them (their pictures are the items sheet's, src/content/images/items.png):
// the blanket, the marked place of the hut, the survivor's hat on the sand, the raft at each stage of building, the cave
// mouth; and the hut, laid from the engine's building pieces.
import { CAST, hexOf, PALETTE, SHADOW } from '@pixel/engine/core/palette.ts';
import { lookOf, type State } from '@pixel/engine/character/character.ts';
import { hatStamp } from '@pixel/engine/character/body-sprites.ts';
import { ocean } from '@pixel/engine/world/ocean.ts';
import type { Picture } from '@pixel/engine/world/island.ts';
import { lockedPicture } from '@pixel/engine/world/prop.ts';
import type { Thing, World } from '@pixel/engine/world/world.ts';
import { LEVEL_PX, standingHeight, TILE_H, TILE_W } from '@pixel/engine/world/terrain.ts';
import { HUT_AT, HUT_PLAN } from './crafts.ts';
import { cellKey, edgeKey, emptyBuilding, type Building, type PieceKind } from '@pixel/engine/world/building/building.ts';
import { plankWall } from '@pixel/engine/world/building/pieces/plank-wall.ts';
import { wallKind } from '@pixel/engine/world/building/walls.ts';
import { thatchRoof } from '@pixel/engine/world/building/pieces/thatch-roof.ts';
import { item, itemPicture, thingOf } from './rows.ts';
import { BOULDERS } from './spots.ts';

/** Marks on the ground, see-through webs and a way into a cliff, which throw no shadow. */
const FLAT = ['dig-mark', 'dig-hole', 'kitchen-0', 'web', 'smuggler-cave'];
/** Rows of the boat's picture, from its lowest up, that lie under water amidships. */
const DRAUGHT = 8;
/** A thing afloat: a line of foam round its hull, bowed as it is seen from above, and what lies under it see-through and gone by its lowest row. It stands `rise` pixels higher out of the water than at rest. */
function afloat(thing: Thing, rise: number): Thing {
  const { picture, w, h, spot } = thing, middle = h - DRAUGHT + rise;
  const line = (x: number) => middle - Math.round(3 * ((2 * x) / (w - 1) - 1) ** 2);
  const see = (k: number) => Math.round(255 * k).toString(16).padStart(2, '0');
  return {
    ...thing, spot: { ...spot, level: spot.level + rise / LEVEL_PX }, under: middle + 1,
    picture: {
      get(x, y) {
        const c = picture.get(x, y), down = y - line(x);
        if (!c || down < 0) return c;
        return down === 0 ? ocean.wave + see(0.7) : c.slice(0, 7) + see(0.55 * (1 - down / (DRAUGHT + 3)));
      },
    },
  };
}
/** How far, in whole pixels, the sea lifts a boat now: a pixel up and down, not quite evenly. */
export const swell = (ms: number) => Math.round(0.9 * Math.sin(ms / 640) + 0.5 * Math.sin(ms / 1090));
/** What a spot (spots.ts) with a `look` shows, standing at `at` as the view has it: on the ground, or on an island's water, where a boat floats, `rise` pixels up on a swell (`swell`). */
export function spotThing(look: string, at: { i: number; j: number }, world: World, rise = 0): Thing {
  const level = Math.max(standingHeight(world.map, at.i, at.j), world.scene.cave ? -Infinity : world.water);
  if (BOULDERS.includes(look)) {
    // Painted from all round: which side it shows goes by where it lies.
    const picture = lockedPicture(look, Math.floor(at.i * 7 + at.j * 13) % 8)!;
    return { spot: { i: at.i, j: at.j, level }, picture, w: picture.w, h: picture.h, foot: picture.foot };
  }
  const thing = thingOf(look)({ i: at.i, j: at.j, level });
  if (look === 'boat' && level === world.water) return afloat(thing, rise);
  // Long, so what stands round it goes in front or behind by its footprint.
  if (look === 'bed') return { ...thing, box: { x0: at.i - 0.95, x1: at.i + 0.95, y0: at.j - 0.48, y1: at.j + 0.48, key: at.i + at.j } };
  return FLAT.includes(look) ? { ...thing, shadow: [] } : thing;
}

/** Someone too far off or too briefly seen to be known: all their pixels one dark colour, only the shape left. */
export const shade = (thing: Thing): Thing => ({
  ...thing, picture: { get: (x, y) => { const c = thing.picture.get(x, y); return c && c !== SHADOW ? '#1a1d2b' : c; } },
});

/**
 * The blanket the survivor sleeps on, lying flat at `spot`, long across the screen as the survivor lies. Its picture is
 * centred under a sleeper, a little up the screen from the spot. Shadows fall on it as on the ground; it casts none.
 */
export function blanketThing(spot: Thing['spot']): Thing {
  const { w, h } = item('blanket');
  return { spot, picture: itemPicture('blanket'), w, h, foot: { x: Math.floor(w / 2), y: Math.floor(h / 2) + 3 }, shadow: [], cloth: true };
}

const hats = new WeakMap<State, (spot: Thing['spot']) => Thing>();
/**
 * The survivor's own hat lying on the sand, just as they wear it: as it is painted seen from the front right.
 */
export function hatThing(who: State): (spot: Thing['spot']) => Thing {
  let made = hats.get(who);
  if (made) return made;
  const hat = lookOf(who).items.find((i) => i.slot === 'hat'), cells: [number, number, string][] = [];
  ((hat && hatStamp(hat)) ?? []).forEach((row, y) => row.forEach((c, x) => { if (c && c.hex !== CAST) cells.push([x, y, hexOf(c)]); }));
  // A hat that draws nothing in 3/4 front still needs a pixel to tap.
  if (!cells.length) cells.push([0, 0, PALETTE.straw.base]);
  const x0 = Math.min(...cells.map((c) => c[0])), y0 = Math.min(...cells.map((c) => c[1]));
  const w = Math.max(...cells.map((c) => c[0])) - x0 + 1, h = Math.max(...cells.map((c) => c[1])) - y0 + 1;
  const at = new Map(cells.map(([x, y, c]) => [`${x - x0},${y - y0}`, c]));
  const picture: Picture = { get: (x, y) => at.get(`${x},${y}`) ?? null };
  made = (spot) => ({ spot, picture, w, h, foot: { x: Math.floor(w / 2), y: h - 1 } });
  hats.set(who, made);
  return made;
}

// ------------------------------------------------------------------ the hut

/** How the hut's pieces look: planks and a hipped roof of palm thatch, knocked together from what there was. */
export const PIECE_KINDS: Record<string, PieceKind> = {
  // The planks as frozen and painted over in the wall editor, when they are locked there.
  plank: wallKind('plank', plankWall({ overhang: 3, top: 'slope', seed: 1, rough: true })),
  // The back and the left side show their insides, with the rails the planks are nailed to.
  plankInside: wallKind('plank', plankWall({ overhang: 3, top: 'slope', seed: 1, rough: true, rails: true })),
  thatch: thatchRoof({ rise: 3, eaves: 0.3, seed: 1 }),
};
/** Wall height, in levels: about the survivor's height. */
const HUT_HEIGHT = 4;

const huts = new Map<string, Building>();
/**
 * The hut as laid in its first `stage` stages, on the map; `low`, its walls knee-high and no roof, to see behind it.
 * Made once for each, as it is asked for every frame.
 */
export function hutBuilding(stage: number, low = false): Building {
  const key = `${stage}|${low}`;
  let b = huts.get(key);
  if (!b) huts.set(key, (b = layHut(stage, low)));
  return b;
}
function layHut(stage: number, low: boolean): Building {
  const b = emptyBuilding(low ? 1 : HUT_HEIGHT);
  const i0 = HUT_AT.i - 1, j0 = HUT_AT.j - 1;
  const plan = HUT_PLAN.slice(0, stage);
  for (const s of plan) {
    if ('roof' in s) {
      if (!low) for (const i of [i0, i0 + 1]) for (const j of [j0, j0 + 1]) b.cells.set(cellKey(i, j), { kind: 'thatch', i, j, laid: s.roof });
    } else {
      for (const w of s) {
        const edge = { axis: w.axis, i: i0 + w.i, j: j0 + w.j };
        // The front and the right side have the hut behind them. All stand as high over its floor, a cliff beside it or not.
        const front = (w.axis === 'H' ? w.j : w.i) > 0;
        b.edges.set(edgeKey(edge), { kind: front ? 'plank' : 'plankInside', edge, floor: front ? 'behind' : 'ahead' });
      }
    }
  }
  return b;
}

/** Half the hut's outline on the screen, in pixels: two cells each way. */
const SITE = { x: TILE_W, y: TILE_H };
/**
 * The hut's place marked out before its walls stand: a peg at each corner and either side of the doorway, a white string
 * from peg to peg, and its line on the sand below.
 */
const site = (() => {
  const { x, y } = SITE, peg = 9, string = 6, w = 2 * x + 6, h = 2 * y + peg + 5;
  const cells = new Map<string, string>();
  const set = (px: number, py: number, c: string) => cells.set(`${Math.round(px)},${Math.round(py)}`, c);
  const at = (i: number, j: number): [number, number] => [x + 2 + ((i - j) * x) / 2, peg + 2 + ((i + j) * y) / 2];
  const strings: [[number, number], [number, number]][] = [[[0, 0], [2, 0]], [[0, 0], [0, 2]], [[2, 0], [2, 2]], [[0, 2], [0.5, 2]], [[1.5, 2], [2, 2]]];
  const along = (draw: (px: number, py: number) => void) => {
    for (const [from, to] of strings) for (let k = 0; k <= 2 * x; k++) {
      const [px, py] = at(from[0] + ((to[0] - from[0]) * k) / (2 * x), from[1] + ((to[1] - from[1]) * k) / (2 * x));
      draw(px, py);
    }
  };
  along((px, py) => { set(px, py, PALETTE.wood.shade); });
  along((px, py) => { set(px, py - string, PALETTE.white.base); set(px, py - string + 1, PALETTE.white.shade); });
  for (const [i, j] of [[0, 0], [2, 0], [0, 2], [2, 2], [0.5, 2], [1.5, 2]]) {
    const [px, py] = at(i, j);
    for (let k = 0; k <= peg; k++) for (const [dx, tone] of [[0, 'light'], [1, 'base'], [2, 'shade']] as const) set(px - 1 + dx, py + 1 - k, PALETTE.wood[tone]);
  }
  return { picture: { get: (px: number, py: number) => cells.get(`${px},${py}`) ?? null } as Picture, w, h, foot: { x: x + 2, y: peg + 2 + y } };
})();
export const hutSiteThing = (spot: Thing['spot']): Thing => ({ spot, ...site, shadow: [], cloth: true });

// ------------------------------------------------------------------ the raft

/** The raft at each stage: two logs, then four lashed with rope, then a mast with the sail. */
const RAFT = [1, 2, 3].map((s) => thingOf(`raft-${s}`));

/** The raft as built so far (at least one stage). */
export const raftThing = (stage: number, spot: Thing['spot']): Thing => RAFT[Math.min(RAFT.length, stage) - 1](spot);

/**
 * A cave mouth in a cliff face that looks down the screen to the left (the side toward +j): an arch sheared down half a
 * pixel per pixel to the right, the way that face runs. One picture for every frame, so the engine's caches keyed by
 * picture (packing, shadow) keep it.
 */
export const mouthThing = thingOf('cave-mouth');
