import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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

test('a rock blocks as wide as it is drawn, and every spot of the story can still be walked up to', async () => {
  const vite = await viteServer();
  try {
    const { savedScene } = await vite.ssrLoadModule('/src/island.ts');
    const { World, plantBlock } = await vite.ssrLoadModule('@pixel/engine/world/world.ts');
    const { setUpCave } = await vite.ssrLoadModule('@pixel/engine/world/cave.ts');
    const { findPath } = await vite.ssrLoadModule('@pixel/engine/world/path.ts');
    // The large boulder is drawn some 50 pixels wide, and a metre along the screen is 22.6 of them.
    const r = plantBlock({ plant: 'plant-rocks-0', seed: 0, size: 1 });
    assert.ok(r > 1 && r < 1.3, `a boulder blocks ${r} m`);
    const spots: { id: string; scene?: string; at: string; r?: number; stand?: number }[] = JSON.parse(readFileSync(new URL('./content/islands/rocky/spots.json', import.meta.url), 'utf8'));
    for (const name of new Set(spots.map((s) => s.scene ?? 'rocky-island'))) {
      const scene = savedScene(name), w = new World(scene);
      if (scene.cave) setUpCave(w);
      for (const s of spots.filter((o) => (o.scene ?? 'rocky-island') === name)) {
        const m = scene.markers.find((o: { name: string }) => o.name === s.at), far = s.stand ?? (s.r ?? 0) + 0.5;
        w.obstacles = s.r ? [{ i: m.i, j: m.j, r: s.r }] : [];
        const sides = Array.from({ length: 12 }, (_, k) => ({ i: m.i + far * Math.cos((k * Math.PI) / 6), j: m.j + far * Math.sin((k * Math.PI) / 6) }));
        assert.ok(findPath(w, scene.spawn, sides).length, `${name}: ${s.id} cannot be walked up to`);
      }
    }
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

test('a cloth on the ground takes the shadows cast on it, and lies under whatever stands there', async () => {
  const vite = await viteServer();
  try {
    const { World } = await vite.ssrLoadModule('@pixel/engine/world/world.ts');
    const { createScene } = await vite.ssrLoadModule('@pixel/engine/world/scene.ts');
    const { standingHeight } = await vite.ssrLoadModule('@pixel/engine/world/terrain.ts');
    const world = new World(createScene('cloth', 12, 12, true));
    const spot = { i: 6, j: 6, level: standingHeight(world.map, 6, 6) };
    const plain = (w: number, h: number, hex: string) => ({ spot, picture: { get: () => hex }, w, h, foot: { x: w >> 1, y: h - 1 } });
    const cloth = { ...plain(40, 9, '#00ff00'), foot: { x: 20, y: 4 }, shadow: [], cloth: true }, post = plain(2, 12, '#ff0000');
    const view = { x: 0, y: 0, w: world.ground.w, h: world.ground.h };
    const count = (things: object[]) => {
      const { data } = world.compose(view, things), n = { green: 0, red: 0 };
      for (let o = 0; o < data.length; o += 4) if (!data[o + 2]) { if (!data[o] && data[o + 1] === 255) n.green++; else if (data[o] === 255 && !data[o + 1]) n.red++; }
      return n;
    };
    const alone = count([cloth]), under = count([post, cloth]);
    assert.equal(alone.green, 360);
    assert.equal(under.red, 24, 'the post stands on the cloth');
    assert.ok(under.green < 360 - 10, `the post's shadow darkens the cloth: ${under.green} of 360 left bright`);
  } finally {
    await vite.close();
  }
});
