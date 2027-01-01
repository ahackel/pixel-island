import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLANKET, burning, burnPalm, byFire, canSail, fireNear, FIRE_FEAR, hutOpen, onBlanket, type HutOpen, sheltered, sleepRefused, stormWakes, TORCH_FEAR } from './camp.ts';
import { BUILDS, HUT_AT, HUT_PLAN, placeHut, type Build } from './crafts.ts';
import { startProgress } from './quests.ts';

import type { Shore } from './shore.ts';
import type { Game } from './save.ts';

const game = (more: Partial<Game> = {}): Game => ({
  day: 1, hunger: 1, energy: 1, bag: [], items: [], chests: {}, doors: {}, struck: null, fires: [], lying: [], felled: [], builds: [],
  at: { i: 8, j: 8 }, hat: null, who: {} as Game['who'], quest: startProgress(), story: 'tutorial', weather: 'sunny', flags: [], ...more,
});
const hut = (stage: number = BUILDS.hut.stages.length): Build => ({ kind: 'hut', ...HUT_AT, stage });
const raft = (stage: number = BUILDS.raft.stages.length): Build => ({ kind: 'raft', i: 3, j: 3, stage });
const DRY = { rain: 0 };
const RAIN = { rain: 0.8 };

test('the blanket is slept on from its middle only', () => {
  assert.ok(onBlanket(BLANKET));
  assert.ok(onBlanket({ i: BLANKET.i + 0.3, j: BLANKET.j }));
  assert.ok(!onBlanket({ i: BLANKET.i + 0.6, j: BLANKET.j }));
});

test('only the finished hut shelters, and only on its 2×2 cells', () => {
  assert.ok(!sheltered(game({ builds: [hut(1)] }), HUT_AT));
  const g = game({ builds: [hut()] });
  assert.ok(sheltered(g, HUT_AT));
  assert.ok(sheltered(g, { i: HUT_AT.i - 0.9, j: HUT_AT.j - 0.9 }));
  assert.ok(!sheltered(g, { i: HUT_AT.i + 1.1, j: HUT_AT.j }));
});

test('in the rain the survivor sleeps only under the finished hut', () => {
  assert.equal(sleepRefused(game(), BLANKET, RAIN), 'think.rainSleep');
  assert.equal(sleepRefused(game({ builds: [hut()] }), BLANKET, RAIN), null);
  assert.equal(sleepRefused(game(), BLANKET, DRY), null);
});

test('a storm wakes the survivor unless they sleep under the hut or by a fire', () => {
  const out = { i: 2, j: 2 };
  assert.ok(stormWakes(game(), out, 'storm'));
  assert.ok(!stormWakes(game(), out, 'rain'));
  assert.ok(!stormWakes(game({ fires: [{ i: 3, j: 2 }] }), out, 'storm'));
  assert.ok(byFire(game({ fires: [{ i: 3, j: 2 }] }), out));
  assert.ok(!stormWakes(game({ builds: [hut()] }), HUT_AT, 'storm'));
});

test('the raft sails when it is finished, the survivor is by it and there is no storm', () => {
  const by = { i: 3.5, j: 3.5 };
  assert.ok(canSail(game({ builds: [raft()] }), by, 'sunny'));
  assert.ok(!canSail(game({ builds: [raft(1)] }), by, 'sunny'));
  assert.ok(!canSail(game({ builds: [raft()] }), { i: 8, j: 8 }, 'sunny'));
  assert.ok(!canSail(game({ builds: [raft()] }), by, 'storm'));
  assert.ok(!canSail(game(), by, 'sunny'));
});

test('fires frighten within their reach, the nearest one counting; a torch less far', () => {
  const palms = [{ i: 20, j: 20 }];
  const lit = burning(game({ fires: [{ i: 0, j: 0 }], struck: 0 }), palms, { i: 10, j: 0 });
  assert.deepEqual(lit.map((f) => f.fear), [FIRE_FEAR, FIRE_FEAR, TORCH_FEAR]);
  assert.equal(fireNear({ i: 1, j: 0 }, lit)?.i, 0);
  assert.equal(fireNear({ i: 20, j: 21 }, lit)?.i, 20);
  assert.equal(fireNear({ i: 10 + TORCH_FEAR + 0.1, j: 0 }, lit), null);
  assert.equal(fireNear({ i: 5, j: 10 }, lit), null);
});

test('lightning burns the nearest tall palm still standing, never a sapling, and drops dry wood round it', () => {
  const shore: Shore = {
    beach: [],
    palms: [{ plant: 'plant-palms-2', i: 5, j: 5 }, { plant: 'plant-palms-0', i: 7, j: 5 }, { plant: 'plant-palms-1', i: 12, j: 5 }],
    dry: () => true,
    aboveWater: () => true,
    surface: () => 'grass',
    random: Math.random,
  };
  const g = game();
  assert.ok(burnPalm(shore, g, { i: 5, j: 5 }));
  assert.equal(g.struck, 1, 'the sapling at 5,5 is skipped for the tall palm next to it');
  assert.ok(g.lying.some((l) => l.item === 'wood'));
  const felled = game({ felled: [1] });
  assert.ok(burnPalm(shore, felled, { i: 5, j: 5 }));
  assert.equal(felled.struck, 2);
  assert.ok(!burnPalm(shore, game({ felled: [1, 2] }), { i: 5, j: 5 }));
});

test('the hut goes at a hut marker: its cell and the ones beside it toward +i and +j, the blanket at their shared corner', () => {
  const was = { ...HUT_AT };
  try {
    placeHut({ i: 14.5, j: 6.5 });
    assert.deepEqual(HUT_AT, { i: 15, j: 7 });
    // The blanket is the same spot, and the rules that read it follow.
    assert.deepEqual(BLANKET, { i: 15, j: 7 });
    placeHut({ i: 14.9, j: 6.1 });
    assert.deepEqual(HUT_AT, { i: 15, j: 7 });
  } finally {
    Object.assign(HUT_AT, was);
  }
});

test('each wall before the survivor shrinks for itself, by one rule inside the hut and behind it', () => {
  const walls = HUT_PLAN.flatMap((s) => ('roof' in s ? [] : s)).map((w) => ({ axis: w.axis, i: HUT_AT.i - 1 + w.i, j: HUT_AT.j - 1 + w.j }));
  const shut: HutOpen = { down: new Set(), roof: false };
  const at = (i: number, j: number, was = shut) => hutOpen(walls, { i: HUT_AT.i + i, j: HUT_AT.j + j }, { x: (i - j) * 16, y: (i + j) * 8 }, was);
  const names = (o: HutOpen) => walls.flatMap((w, k) => (o.down.has(`${w.axis}${w.i},${w.j}`) ? [k] : []));
  // 0, 1 the back wall, 2, 3 the left one, 4, 5 the right one, 6 the front one beside the doorway.
  assert.deepEqual(names(at(0, 0)), [4, 5, 6], 'on the blanket: those before it, none behind');
  assert.deepEqual(names(at(-0.5, 0.5)), [5, 6], 'in the left corner the far one of the right side stays');
  assert.deepEqual(names(at(-1.3, -1.3)), [0, 1, 2, 3, 4], 'right behind the hut: the back of it, not the front');
  assert.deepEqual([names(at(1.5, 1.5)), at(1.5, 1.5).roof], [[], false], 'before the hut all of it stands');
  assert.deepEqual([names(at(-4, -4)), at(-4, -4).roof], [[], false], 'far behind it too');
  // A step back and forth at a limit does not bring a wall back.
  let now = at(0, 0), flips = 0;
  for (let n = 0; n < 40; n++) {
    const next = at(-0.5 + (n % 2) * 0.1, 0.5 - (n % 2) * 0.1, now);
    if (n > 1 && names(next).join() !== names(now).join()) flips++;
    now = next;
  }
  assert.equal(flips, 0);
});
