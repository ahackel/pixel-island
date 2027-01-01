// The tutorial, the first island: a low patch of sand in the sea with a few palms, the same every time from a seed.
// The island is shaped in a square of its own and set in the middle of a larger map, with the sea bed
// round it laid by hand (see `seaBed`), so there is open water on every side. Driftwood is the game's
// own, to pick up (see fire.ts), so it is not among the decorations.
import { createScene, markerOf, readSceneFile, refreshLinks, type PlacedPlant, type Scene } from '@pixel/engine/world/scene.ts';
import type { PlacedDecor } from '@pixel/engine/world/decor.ts';
import { createHeightMap, generateIsland, levelAt, MIN_LEVEL, SEA_LEVEL, setLevel, surfaceAt, type HeightMap } from '@pixel/engine/world/terrain.ts';
import { grows } from '@pixel/engine/world/world.ts';
import { mouthFace } from './spots.ts';
import { rng } from '@pixel/shared/random.ts';

/** How an island is made: the square it is shaped in, the map it is set in the middle of, its seed and its hills. */
interface Shape { island: number; size: number; seed: number; peak: number; land: number }
const TUTORIAL: Shape = { island: 16, size: 24, seed: 7, peak: 2, land: 0.55 };
/** How many tiles of sea bed there are to a level: how far the shallows reach, and how gently the bed falls away. */
const SHELF = 2;
/** The palms, from the flora catalogue: three tall leaning ones (no bushy palm, no sapling), each grown from its own seed. */
const PALMS = ['plant-palms-0', 'plant-palms-0', 'plant-palms-0'];
/** Things lying about, by where they go: the beach, the sand above it, the shallows. */
const DECOR: [string[], (map: HeightMap, i: number, j: number) => boolean][] = [
  [['starfish-orange', 'starfish-pink', 'shell-spiral', 'shell-scallop', 'shell-spiral'], (m, i, j) => surfaceAt(m, i, j) === 'beach'],
  [['pebbles-grey', 'pebbles-brown', 'shell-scallop'], (m, i, j) => levelAt(m, i, j) > SEA_LEVEL],
  [['coral', 'coral', 'coral', 'starfish-orange', 'pebbles-grey'], (m, i, j) => levelAt(m, i, j) === SEA_LEVEL - 1],
];

/**
 * The sea bed: every water tile is set from its distance to the nearest land, so the bed falls away from the shore
 * gently and has reached the deep before the map ends. Two things hang on that. The water's colours go by depth, so
 * a bed that is still shelving where the map stops leaves a visible edge against the open sea painted beyond it.
 * And the shallows are where the crabs walk: the wider they are, the further out a crab can wade, sinking and
 * washing out with the water as it goes.
 */
function seaBed(map: HeightMap): void {
  const land: { i: number; j: number }[] = [];
  for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) if (levelAt(map, i, j) >= SEA_LEVEL) land.push({ i, j });
  for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) {
    if (levelAt(map, i, j) >= SEA_LEVEL) continue;
    let near = Infinity;
    for (const l of land) near = Math.min(near, Math.hypot(l.i - i, l.j - j));
    setLevel(map, i, j, Math.max(MIN_LEVEL, -Math.ceil(near / SHELF)));
  }
}

/**
 * The scene editor's scenes (it writes `content/scenes/<name>.json`), by file name without `.json`.
 * Null when there is no such file; a file that fails the scene checks throws, rather than the game quietly playing
 * another island (which would also lose every saved game of this one). `scenes.test.ts` reads them all.
 */
const SAVED = import.meta.glob('./content/scenes/*.json', { eager: true, import: 'default' });
export const savedScene = (slug: string): Scene | null => {
  const file = SAVED[`./content/scenes/${slug}.json`];
  if (!file) return null;
  const scene = readSceneFile(JSON.stringify(file));
  if (!scene) throw new Error(`src/content/scenes/${slug}.json is not a valid scene`);
  // Who was dressed anew in the wardrobe since the scene was saved shows it.
  refreshLinks(scene);
  return scene;
};

/** The tutorial island: the scene saved as `tutorial` when there is one, else the one made from its seed. */
export const tutorialIsland = (): Scene => savedScene('tutorial') ?? islandOf(TUTORIAL, 'Tutorial');

/** An island of a shape. */
function islandOf({ island: ISLAND, size: SIZE, seed: SEED, peak, land }: Shape, name = 'Island'): Scene {
  /** How far in from the map's edge the island square begins. */
  const EDGE = (SIZE - ISLAND) / 2;
  const scene = createScene(name, SIZE, SIZE, false, SEED);
  // The island is shaped in its own square and set in the middle of the map.
  const shaped = generateIsland(SEED, ISLAND, ISLAND, { peak, land });
  const map = createHeightMap(SIZE, SIZE);
  for (let j = 0; j < ISLAND; j++) for (let i = 0; i < ISLAND; i++) setLevel(map, i + EDGE, j + EDGE, levelAt(shaped, i, j));
  seaBed(map);
  scene.levels = Array.from(map.levels);
  const random = rng(SEED);
  const plants: PlacedPlant[] = [];
  // Everything is placed in the island's own square and set over by EDGE, so it stands where it always did.
  for (let tries = 0; plants.length < PALMS.length && tries < 500; tries++) {
    const i = EDGE + 1 + random() * (ISLAND - 2);
    const j = EDGE + 1 + random() * (ISLAND - 2);
    const plant = PALMS[plants.length];
    if (!grows(map, plant, Math.floor(i), Math.floor(j))) continue;
    if (plants.some((p) => Math.hypot(p.i - i, p.j - j) < 2.2)) continue;
    plants.push({ plant, i, j, seed: plants.length % 4, size: 1, turn: Math.floor(random() * 8) });
  }
  scene.plants = plants;
  const decor: PlacedDecor[] = [];
  for (const [kinds, fits] of DECOR) {
    for (let tries = 0, n = 0; n < kinds.length && tries < 500; tries++) {
      const i = EDGE + 0.5 + random() * (ISLAND - 1);
      const j = EDGE + 0.5 + random() * (ISLAND - 1);
      if (!fits(map, Math.floor(i), Math.floor(j)) || [...decor, ...plants].some((p) => Math.hypot(p.i - i, p.j - j) < 1)) continue;
      decor.push({ decor: kinds[n++], i, j });
    }
  }
  scene.decor = decor;
  // The survivor wakes on dry land nearest the middle.
  let best = { i: SIZE / 2, j: SIZE / 2 };
  let bestD = Infinity;
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const d = Math.hypot(i + 0.5 - SIZE / 2, j + 0.5 - SIZE / 2);
    if (levelAt(map, i, j) >= SEA_LEVEL && d < bestD && !plants.some((p) => Math.hypot(p.i - i - 0.5, p.j - j - 0.5) < 1.2)) {
      bestD = d;
      best = { i: i + 0.5, j: j + 0.5 };
    }
  }
  scene.spawn = best;
  return scene;
}

// ------------------------------------------------------------------ the rocky island

type Spot = { i: number; j: number };
/** A way into a cave on foot: where its picture is on the cliff's foot, where to stand to go in, where one is on coming out, and the cave. */
export interface Mouth { marker: string; face: Spot; mouth: Spot; out: Spot; cave: string; /** It can be gone into once this flag is set. */ flag?: string }

/** The rocky island (content/scenes/rocky-island.json) and its cave mouths: the dog's cave in the west (the `caveMouth` marker, to stand on), and the smuggler's own in the east (`smugglerCave`, on the cliff). */
export function rockyIsland(): { scene: Scene; mouths: [Mouth, Mouth] } {
  const scene = savedScene('rocky-island');
  const west = scene && markerOf(scene, 'caveMouth'), east = scene && markerOf(scene, 'smugglerCave');
  if (!scene || !west || !east) throw new Error('src/content/scenes/rocky-island.json is missing, or has no caveMouth or smugglerCave marker');
  return { scene, mouths: [
    { marker: 'caveMouth', face: mouthFace(west), mouth: { i: west.i, j: west.j }, out: { i: west.i, j: west.j + 0.8 }, cave: CAVE },
    { marker: 'smugglerCave', face: { i: east.i, j: east.j }, mouth: { i: east.i + 0.45, j: east.j }, out: { i: east.i + 1.3, j: east.j }, cave: 'smuggler-cave', flag: 'backDoor' },
  ] };
}

/** A cave, made in the scene editor (a cave scene, exported) and kept with the game's content. */
export interface Cave {
  scene: Scene;
  /** Where the survivor stands on coming in, and the daylight at its open side that is the way out. */
  entry: { i: number; j: number };
  exit: { i: number; j: number };
}

/** The scene behind the rocky island's west cave mouth: the dog's cave, whose hidden door leads on to the smuggler's. */
export const CAVE = 'dog-cave';
/** A cave behind one of the rocky island's mouths. */
export function caveScene(name = CAVE): Cave {
  const scene = savedScene(name);
  if (!scene) throw new Error(`src/content/scenes/${name}.json is missing`);
  const exit = scene.cave?.exits[0] ?? scene.spawn;
  return { scene, entry: scene.spawn, exit };
}
