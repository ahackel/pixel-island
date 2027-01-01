import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDS } from './crafts.ts';
import { TUTORIAL } from './islands.ts';

const kept = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
const { loadGame, saveGame } = await import('./save.ts');

const SIZE = 24, PALMS = 3, ISLAND = 7, KEY = 'pixel-island-save';
/** The least an old save had. */
const old = { day: 3, hunger: 0.5, energy: 0.4, bag: ['wood', 'nonsense'], items: [], at: { i: 9, j: 8 }, quest: { quest: 2, count: 0, done: false } };
const read = (save: object, island = ISLAND) => { kept.set(KEY, JSON.stringify(save)); return loadGame(SIZE, PALMS, island); };

test('a saved game comes back as it was, on its own island only', () => {
  const g = {
    ...read({ v: 7, ...old })!, time: 640, seed: 5, chance: [1, 2, 3], struck: 1, felled: [0], cells: [null, null, 'wood' as const, ...Array(21).fill(null)], hat: { i: 4, j: 5 }, flags: ['heapDug'], chests: { '2.5,11.5': ['map' as const] }, doors: { 'dog-cave|H3,4': 'open' as const },
    lying: [{ item: 'stone' as const, i: 3, j: 3 }], fires: [{ i: 6, j: 6 }, { i: 8, j: 6, pot: true as const }], builds: [{ kind: 'raft' as const, i: 7, j: 7, stage: 2 }], items: [{ item: 'crate', i: 5, j: 5 }],
  };
  assert.ok(saveGame(g, ISLAND));
  assert.deepEqual(loadGame(SIZE, PALMS, ISLAND), g);
  assert.equal(loadGame(SIZE, PALMS, ISLAND + 1), null);
});

test('saves of versions 4 and 5 still load: things lay apart then, and the roof was one stage', () => {
  const apart = { ...old, coconuts: [{ i: 1, j: 2 }], wood: [{ i: 2, j: 2 }], stones: [{ i: 3, j: 2 }], builds: [{ kind: 'hut', i: 10, j: 11, stage: 5 }] };
  const four = read({ v: 4, ...apart })!, five = read({ v: 5, ...apart })!;
  for (const g of [four, five]) {
    assert.deepEqual(g.lying.map((l) => l.item), ['coconut', 'wood', 'stone']);
    assert.deepEqual([g.day, g.bag, g.quest.quest], [3, ['wood'], 1]);
  }
  assert.equal(four.builds[0].stage, BUILDS.hut.stages.length);
  assert.equal(five.builds[0].stage, 5);
});

test('a broken save starts a new game', () => {
  for (const bad of [{ v: 3 }, { v: 6, hunger: 2 }, { v: 6, at: { i: -1, j: 0 } }, { v: 6, quest: { quest: 99, count: 0, done: false } }, { v: 6, bag: null }]) assert.equal(read({ ...old, ...bad }), null);
  kept.set(KEY, '{half');
  assert.equal(loadGame(SIZE, PALMS, ISLAND), null);
});

test('a save from before version 7: driftwood is wood, and the tutorial goes on at the same quest in its new place', () => {
  const g = read({ v: 6, ...old, bag: ['drift', 'wood'], lying: [{ item: 'drift', i: 3, j: 3 }] })!;
  assert.deepEqual([g.bag, g.lying], [['wood', 'wood'], [{ item: 'wood', i: 3, j: 3 }]]);
  const at = (quest: number) => read({ v: 6, ...old, quest: { quest, count: 0, done: false } })!.quest;
  assert.deepEqual([0, 2, 3, 4, 5, 6, 7, 8, 9].map((q) => TUTORIAL.quests[at(q).quest].id), ['eat', 'fish', 'crab', 'crate', 'hut', 'storm', 'fire', 'axe', 'raft']);
  // The sleep quest came second: it goes on with the next one the next morning.
  assert.deepEqual(at(1), { quest: 0, count: 1, done: true });
});
