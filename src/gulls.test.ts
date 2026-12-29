import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stream } from './chance.ts';
import { flockOf, FLOCK, SHY, type About } from './gulls.ts';
import type { Lying } from './save.ts';

/** A flock over flat land 20 metres square with a step up to a plateau, and `run`, which lets seconds go by. */
function setUp(seed: number) {
  const ground = ({ i }: { i: number }) => (i > 14 ? 6 : 1);
  const inside = (s: { i: number; j: number }) => s.i > 0 && s.j > 0 && s.i < 20 && s.j < 20;
  const land = Array.from({ length: 100 }, (_, k) => ({ i: 1 + (k % 10) * 2 - 0.5, j: 1 + Math.floor(k / 10) * 2 - 0.5 }));
  const swims = (s: { i: number }) => s.i < 0 && s.i > -4;
  const sea = Array.from({ length: 8 }, (_, k) => ({ i: -2, j: 2 + 2 * k }));
  const flock = flockOf({ sea, swims, ground, walks: (_, to) => inside(to), land, roosts: [{ i: 16, j: 4 }, { i: 16, j: 8 }, { i: 17, j: 12 }, { i: 18, j: 6 }, { i: 18, j: 9 }] }, stream(seed));
  const o: About & { lying: Lying[] } = { night: false, feared: [], lit: [], lying: [], open: true };
  let ms = 0;
  const run = (seconds: number, each?: () => boolean | void) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      ms += 1000 / 60;
      const stolen = flock.update(1 / 60, ms, o);
      if (stolen) o.lying = o.lying.filter((l) => l !== stolen);
      for (const g of flock.gulls) assert(g.level >= ground(g) - 1e-6, 'under the ground');
      if (each?.()) return true;
    }
    return false;
  };
  return { flock, o, run, ground };
}
const SEEDS = [1, 2, 3, 4, 5, 6];

test('by day they circle, come down, walk and take off again, and stay about the island', () => {
  for (const seed of SEEDS) {
    const { flock, run } = setUp(seed);
    const seen = new Set<string>();
    run(180, () => { for (const g of flock.gulls) { seen.add(g.clip); assert(g.i > -14 && g.i < 34 && g.j > -14 && g.j < 34, `far off at ${g.i}, ${g.j}`); } });
    assert.equal(flock.gulls.length, FLOCK);
    for (const clip of ['fly', 'glide', 'walk', 'eat', 'idle']) assert(seen.has(clip), `none seen to ${clip}`);
  }
});

test('one gull takes food left lying out, circling over it first; coconuts, wood and stones it leaves', () => {
  for (const seed of SEEDS) {
    const { flock, o, run } = setUp(seed);
    const junk: Lying[] = (['coconut', 'wood', 'stone'] as const).map((item, k) => ({ item, i: 4 + k, j: 4 }));
    o.lying = [...junk, { item: 'fish', i: 8, j: 8 }];
    let over = 0;
    const gone = run(60, () => {
      const g = flock.thief();
      if (g?.mode === 'soar' && Math.hypot(g.i - 8, g.j - 8) < 3.5) over += 1 / 60;
      return o.lying.length === 3;
    });
    assert(gone, `seed ${seed}: never stolen`);
    assert(over >= 3.9, `seed ${seed}: circled only ${over} s`);
    assert.equal(flock.gulls.filter((g) => g.carries === 'fish').length, 1);
    run(60);
    assert.deepEqual(o.lying, junk);
    assert(flock.gulls.every((g) => !g.carries));
  }
});

test('food is safe by the survivor, by a fire, at night and while the game stands still', () => {
  const near = { i: 8 + SHY / 2, j: 8 };
  const cases: Partial<About>[] = [{ feared: [near] }, { lit: [{ i: 9, j: 9, fear: 3.5 }] }, { night: true }, { open: false }];
  for (const [k, change] of cases.entries()) {
    const { o, run } = setUp(k + 1);
    Object.assign(o, change);
    o.lying = [{ item: 'fish', i: 8, j: 8 }];
    run(120);
    assert.equal(o.lying.length, 1, `stolen with ${JSON.stringify(change)}`);
  }
});

test('a thief run at before it has the food flies off without it', () => {
  for (const seed of SEEDS) {
    const { flock, o, run } = setUp(seed);
    o.lying = [{ item: 'egg', i: 8, j: 8 }];
    assert(run(60, () => flock.thief()?.mode === 'ground'), 'never came down');
    const g = flock.thief()!;
    o.feared = [{ i: 8.5, j: 8 }];
    run(3);
    assert.equal(flock.thief(), null);
    assert.equal(g.mode, 'soar');
    assert(g.level > 4 && !g.carries);
    assert.equal(o.lying.length, 1);
  }
});

test('they come down on the sea too, swim there and take off again, at once when frightened', () => {
  for (const seed of SEEDS) {
    const { flock, o, run, ground } = setUp(seed);
    assert(run(300, () => flock.gulls.some((g) => g.mode === 'swim')), `seed ${seed}: none swims`);
    const g = flock.gulls.find((g) => g.mode === 'swim')!, landed = g.splashed, from = { i: g.i, j: g.j };
    assert(landed > 0, 'no splash as it lands');
    run(3, () => { assert(g.i < 0 && g.i > -4 && g.level === ground(g) && g.clip === 'idle'); });
    assert(Math.hypot(g.i - from.i, g.j - from.j) > 0.2, 'does not move');
    o.feared = [{ i: g.i + 0.5, j: g.j }];
    run(0.1);
    assert.equal(g.mode, 'soar');
    assert(g.splashed > landed, 'no splash as it takes off');
  }
});

test('at night they all sleep on the ground by the nests, and are up again by day', () => {
  const { flock, o, run, ground } = setUp(3);
  o.night = true;
  run(90);
  for (const g of flock.gulls) assert(g.mode === 'roost' && g.clip === 'lie' && g.i > 14 && g.level === ground(g), `${g.mode} at ${g.i}`);
  o.night = false;
  run(2);
  assert(flock.gulls.every((g) => g.mode === 'soar'));
});

test('the dog is shown the thief before a gull nearer by', () => {
  const { flock, o, run } = setUp(2);
  o.lying = [{ item: 'crab', i: 8, j: 8 }];
  assert(run(60, () => flock.thief()?.mode === 'ground'));
  assert.equal(flock.quarry({ i: 9, j: 9 }, 5), flock.thief());
  assert.equal(flock.quarry({ i: 60, j: 60 }, 5), null);
});
