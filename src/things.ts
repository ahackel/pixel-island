// The week's new things as the game uses them (their pictures are the items sheet's, src/content/images/items.png):
// driftwood, held tools, the blanket, the survivor's hat on the sand, the raft at each stage of building, the cave
// mouth; and the hut, laid from the engine's building pieces.
import { PALETTE, PALETTE_KEYS } from '@pixel/engine/core/palette.ts';
import { rgb } from '@pixel/engine/world/ocean.ts';
import { lookOf, type State } from '@pixel/engine/character/character.ts';
import { withHatSprite } from '@pixel/engine/character/body-sprites.ts';
import { STAND } from '@pixel/engine/core/poses.ts';
import { drawCharacter, PART_COLORS, SPRITE_H, SPRITE_W } from '@pixel/engine/core/puppet.ts';
import type { Picture } from '@pixel/engine/world/island.ts';
import { rasterOf, type Thing, type World } from '@pixel/engine/world/world.ts';
import { standingHeight } from '@pixel/engine/world/terrain.ts';
import { TURNS } from '@pixel/engine/flora/flora.ts';
import { tool } from './fire.ts';
import { HUT_AT, HUT_PLAN } from './crafts.ts';
import { cellKey, edgeKey, emptyBuilding, type Building, type PieceKind } from '@pixel/engine/world/building/building.ts';
import { plankWall } from '@pixel/engine/world/building/pieces/plank-wall.ts';
import { wallKind } from '@pixel/engine/world/building/walls.ts';
import { thatchRoof } from '@pixel/engine/world/building/pieces/thatch-roof.ts';
import { item, itemPicture, spriteRowsOf, thingOf, type Rows } from './rows.ts';

/** Marks on the ground, which throw no shadow. */
const FLAT = ['dig-mark', 'dig-hole', 'kitchen-0'];
/** What a spot (spots.ts) with a `look` shows, standing at `at` as the view has it: on the ground, or on an island's water (a boat floats). */
export function spotThing(look: string, at: { i: number; j: number }, world: World): Thing {
  const level = Math.max(standingHeight(world.map, at.i, at.j), world.scene.cave ? -Infinity : world.water);
  const thing = thingOf(look)({ i: at.i, j: at.j, level });
  return FLAT.includes(look) ? { ...thing, shadow: [] } : thing;
}

const driftInBag = thingOf('drift');
/** Driftwood lying on the ground: the engine's bleached log or forked branch, small, turned by where it lies. */
export function driftThing(spot: Thing['spot']): Thing {
  const n = Math.floor(spot.i * 7 + spot.j * 13);
  const r = rasterOf({ plant: n % 2 ? 'plant-driftwood-1' : 'plant-driftwood-0', seed: n, size: 0.5, turn: n % TURNS }, 0);
  if (!r) return driftInBag(spot);
  return { spot, picture: r, w: r.w, h: r.h, foot: r.foot };
}
/** The palette colour, and whether its shade, nearest a colour: held things are painted in the palette. */
function nearest(hex: string): [string, boolean] {
  const [r, g, b] = rgb(hex);
  let best: [string, boolean] = ['wood', false], d = Infinity;
  for (const key of PALETTE_KEYS) for (const shade of [false, true]) {
    const [r2, g2, b2] = rgb(PALETTE[key][shade ? 'shade' : 'base']);
    const e = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (e < d) [best, d] = [[key, shade], e];
  }
  return best;
}
/** A bag thing held in one hand, hanging from it: its bag picture repainted in palette colours. */
export function heldOf(name: string, r: Rows): ReturnType<typeof tool> {
  const letters = Object.keys(r.colors);
  const legend: Record<string, string> = {};
  const map: Record<string, string> = {};
  letters.forEach((ch, n) => {
    const [key, shade] = nearest(r.colors[ch]);
    const letter = String.fromCharCode(65 + n);
    legend[letter] = key;
    map[ch] = shade ? letter.toLowerCase() : letter;
  });
  const rows = r.rows.map((row) => [...row].map((ch) => map[ch] ?? '.').join(''));
  // The fist is round row 35: the thing hangs just below it, so it is seen.
  return tool(name, rows, legend, { bottom: 37 + rows.length, hold: 'carry', fx: r.fx });
}

const held = (name: string, image: string) => { const r = spriteRowsOf(image); return tool(name, r.rows, r.legend, { hold: item(image).data.hold === 'carry' ? 'carry' : 'pole' }); };
/** The hammer held upright in one hand, like the axe: its iron head on top of the handle. */
export const HAMMER_HELD = held('Hammer', 'hammer-held');
/** The axe held upright in one hand, its stone head on top. */
export const AXE = held('Axe', 'axe-held');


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
 * The survivor's own hat lying on the sand, just as they wear it: their 3/4 front view drawn twice, plainly
 * and in the parts colours, keeping only the pixels the parts drawing marks as hat.
 */
export function hatThing(who: State): (spot: Thing['spot']) => Thing {
  let made = hats.get(who);
  if (made) return made;
  const look = withHatSprite(lookOf(who));
  const plain = drawCharacter(look, STAND, 0);
  const parts = drawCharacter(look, STAND, 0, { parts: true });
  const cells: [number, number, string][] = [];
  for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) {
    const c = plain.get(x, y);
    if (c && parts.get(x, y) === PART_COLORS.hat) cells.push([x, y, c]);
  }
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
