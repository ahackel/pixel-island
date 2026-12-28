import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { createServer } from 'vite';

// The scenes saved from the scene editor are what the game plays: each must pass the engine's checks as the game reads
// it. A scene that fails them would make the game play another island (and lose every saved game) or not start. The
// scene code reads its catalogues with import.meta.glob, so it is loaded through Vite as the game loads it.
const viteServer = () => createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });

test('every saved scene is read back whole, as the game reads it', async () => {
  const vite = await viteServer();
  try {
    const { savedScene, tutorialIsland, rockyIsland, caveScene } = await vite.ssrLoadModule('/src/island.ts');
    const names = readdirSync(new URL('./content/scenes/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
    assert.ok(names.includes('tutorial'), 'tutorial.json is the island the game plays');
    for (const name of names) assert.ok(savedScene(name), `${name}.json is not a valid scene`);
    assert.ok(tutorialIsland() && rockyIsland().scene && caveScene().scene);
  } finally {
    await vite.close();
  }
});

test('every way between scenes leads somewhere and back, and can be walked to', async () => {
  const vite = await viteServer();
  try {
    const { savedScene, caveScene } = await vite.ssrLoadModule('/src/island.ts');
    const { World } = await vite.ssrLoadModule('@pixel/engine/world/world.ts');
    const { setUpCave } = await vite.ssrLoadModule('@pixel/engine/world/cave.ts');
    const { findPath } = await vite.ssrLoadModule('@pixel/engine/world/path.ts');
    type Spot = { i: number; j: number };
    type Way = Spot & { id?: string; to?: { scene: string; id: string } };
    const names = readdirSync(new URL('./content/scenes/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
    const waysOf = (name: string): Way[] => { const s = savedScene(name); return [...s.items, ...(s.doors ?? [])]; };
    /** Whether the survivor gets from the scene's start to a spot, or beside it (nobody stands on a hole). */
    const reached = (scene: { spawn: Spot; cave?: unknown }, to: Spot) => {
      const w = new World(scene);
      if (scene.cave) setUpCave(w);
      return [[0, 0], [0, 1], [1, 0], [0, -1], [-1, 0]].some(([i, j]) => findPath(w, scene.spawn, { i: to.i + i, j: to.j + j }).length > 0);
    };
    for (const name of names) for (const way of waysOf(name)) {
      if (!way.to) continue;
      const other = names.includes(way.to.scene) ? waysOf(way.to.scene).find((o) => o.id === way.to!.id) : undefined;
      assert.ok(other, `${name}: ${way.id} leads to ${way.to.scene} ${way.to.id}, which is not there`);
      assert.deepEqual(other.to, { scene: name, id: way.id }, `${way.to.scene}: ${way.to.id} does not lead back to ${name} ${way.id}`);
      if ('i' in way) assert.ok(reached(savedScene(name), way), `${name}: ${way.id} cannot be walked to`);
    }
    // The cave walked into at its mouth: without an exit, or one at its entry, the survivor is put straight out again.
    const { scene, entry, exit } = caveScene();
    assert.ok(scene.cave.exits.length, 'the cave has no exit');
    assert.ok(Math.hypot(exit.i - entry.i, exit.j - entry.j) > 1.5, 'the cave is left where it is entered');
    assert.ok(reached(scene, exit), 'the exit of the cave cannot be walked to');
  } finally {
    await vite.close();
  }
});

test('of several places a way goes to one that can be reached, and a hopeless search is over soon', async () => {
  const vite = await viteServer();
  try {
    const { rockyIsland } = await vite.ssrLoadModule('/src/island.ts');
    const { World } = await vite.ssrLoadModule('@pixel/engine/world/world.ts');
    const { findPath } = await vite.ssrLoadModule('@pixel/engine/world/path.ts');
    const { scene } = rockyIsland();
    const w = new World(scene), { i, j } = scene.spawn;
    // Somewhere to walk to, and a spot fenced in by a ring of rocks, which can be stood on but not reached.
    const all = Array.from({ length: w.map.w * w.map.h }, (_, k) => ({ i: (k % w.map.w) + 0.5, j: Math.floor(k / w.map.w) + 0.5 }));
    const reached = (p: { i: number; j: number }) => Math.hypot(p.i - i, p.j - j) > 8 && findPath(w, scene.spawn, p).length;
    const shut = all.find(reached)!, open = all.reverse().find(reached)!;
    w.obstacles = Array.from({ length: 12 }, (_, k) => ({ i: shut.i + 1.5 * Math.cos((k * Math.PI) / 6), j: shut.j + 1.5 * Math.sin((k * Math.PI) / 6), r: 0.5 }));
    assert.ok(w.canWalk(shut, shut));
    assert.deepEqual(findPath(w, scene.spawn, []), []);
    assert.deepEqual(findPath(w, scene.spawn, [shut, open]).at(-1), open);
    const t = performance.now();
    assert.deepEqual(findPath(w, scene.spawn, Array(12).fill(shut)), []);
    // It takes some 50 ms; it took seconds when each place was searched for on its own.
    assert.ok(performance.now() - t < 1000);
  } finally {
    await vite.close();
  }
});

test('a dark scene can be lit, cave or not', async () => {
  const vite = await viteServer();
  try {
    const { World } = await vite.ssrLoadModule('@pixel/engine/world/world.ts');
    const { createScene, setSettings, settingsOf } = await vite.ssrLoadModule('@pixel/engine/world/scene.ts');
    const { caveLamps, caveTint } = await vite.ssrLoadModule('@pixel/engine/world/cave.ts');
    const { lightByTile } = await vite.ssrLoadModule('@pixel/engine/world/daylight.ts');
    const scene = createScene('dark', 12, 12, true);
    const world = new World(scene);
    // Made dark once it is shown, as the scene editor's settings do.
    setSettings(scene, { ...settingsOf(scene), light: 'dark' });
    const image = world.compose({ x: 0, y: 0, w: 64, h: 64 }, []);
    assert.ok(world.spots, 'the world says where each pixel lies');
    lightByTile(image, caveTint(scene), 0, world.spots, world.lightField(caveLamps(world, 0)));
  } finally {
    await vite.close();
  }
});
