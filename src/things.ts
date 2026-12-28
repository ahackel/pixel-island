// The week's new things as the game uses them (their pictures are the items sheet's, src/content/images/items.png):
// driftwood, the blanket, the survivor's hat on the sand, the raft at each stage of building, the cave
// mouth; and the hut, laid from the engine's building pieces.
import { CAST, hexOf, PALETTE } from '@pixel/engine/core/palette.ts';
import { lookOf, type State } from '@pixel/engine/character/character.ts';
import { hatStamp } from '@pixel/engine/character/body-sprites.ts';
import { ocean } from '@pixel/engine/world/ocean.ts';
import type { Picture } from '@pixel/engine/world/island.ts';
import type { Thing, World } from '@pixel/engine/world/world.ts';
import { LEVEL_PX, standingHeight } from '@pixel/engine/world/terrain.ts';
import { HUT_AT, HUT_PLAN } from './crafts.ts';
import { cellKey, edgeKey, emptyBuilding, type Building, type PieceKind } from '@pixel/engine/world/building/building.ts';
import { plankWall } from '@pixel/engine/world/building/pieces/plank-wall.ts';
import { wallKind } from '@pixel/engine/world/building/walls.ts';
import { thatchRoof } from '@pixel/engine/world/building/pieces/thatch-roof.ts';
import { item, itemPicture, thingOf } from './rows.ts';

/** Marks on the ground and see-through webs, which throw no shadow. */
const FLAT = ['dig-mark', 'dig-hole', 'kitchen-0', 'web'];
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
  const thing = thingOf(look)({ i: at.i, j: at.j, level });
  if (look === 'boat' && level === world.water) return afloat(thing, rise);
  return FLAT.includes(look) ? { ...thing, shadow: [] } : thing;
}

/** Driftwood lying on the ground, one of its painted ways round by where it lies. */
export const driftThing = (spot: Thing['spot']): Thing => thingOf('drift-lying', Math.floor(spot.i * 7 + spot.j * 13) % item('drift-lying').frames)(spot);
/**
 * The blanket the survivor sleeps on, lying flat: red, cream and blue stripes across, an edge of shade in front.
 * Long across the screen, as the survivor lies.
 */
/**
 * The blanket at `spot`. Its picture is centred on the spot, but the thing is placed half a metre back, so
 * whoever lies on it is drawn over it; it casts no shadow.
 */
export function blanketThing(spot: Thing['spot']): Thing {
  const { w, h } = item('blanket');
  // Half a metre back along i and j is 8 ground pixels up the screen.
  return { spot: { ...spot, i: spot.i - 0.5, j: spot.j - 0.5 }, picture: itemPicture('blanket'), w, h, foot: { x: Math.floor(w / 2), y: Math.floor(h / 2) - 8 }, shadow: [] };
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

/** How the hut's pieces look: driftwood planks and a hipped roof of palm thatch. */
export const PIECE_KINDS: Record<string, PieceKind> = {
  // The planks as frozen and painted over in the wall editor, when they are locked there.
  plank: wallKind('plank', plankWall({ overhang: 3, top: 'slope', seed: 1 })),
  thatch: thatchRoof({ rise: 3, eaves: 0.3, seed: 1 }),
  // The same thatch under another name: neighbouring cells of one kind are roofed as one rectangle, so a lone third
  // leaf beside the back two takes this, to be a small roof of its own rather than the whole roof at once.
  thatchApart: thatchRoof({ rise: 3, eaves: 0.3, seed: 2 }),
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
  const leaves = plan.filter((s) => 'roof' in s).length;
  for (const s of plan) {
    if ('roof' in s) {
      // Two leaves make a rectangle and four the whole roof; the third alone is apart.
      const i = i0 + s.roof.i, j = j0 + s.roof.j;
      const kind = leaves === 3 && s.roof.j === 1 ? 'thatchApart' : 'thatch';
      if (!low) b.cells.set(cellKey(i, j), { kind, i, j });
    } else {
      for (const w of s) {
        const edge = { axis: w.axis, i: i0 + w.i, j: j0 + w.j };
        b.edges.set(edgeKey(edge), { kind: 'plank', edge });
      }
    }
  }
  return b;
}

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
