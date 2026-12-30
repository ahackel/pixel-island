import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BIT_S, DARK_AT, DAWN_S, DAY_S, drain, faints, LOW, MORNING_AT, phaseAt, rested, restsAt, speedOf, wake, wakesAt } from './clock.ts';

test('day, sunset, dusk, night, dawn', () => {
  assert.equal(phaseAt(0).phase, 'day');
  assert.equal(phaseAt(DAY_S - 30).phase, 'sunset');
  assert.equal(phaseAt(DAY_S + 10).phase, 'dusk');
  assert.equal(phaseAt(DARK_AT + 60).phase, 'night');
  assert.equal(phaseAt(MORNING_AT - DAWN_S / 2).phase, 'dawn');
  assert.ok(Math.abs(phaseAt(MORNING_AT - DAWN_S / 2).k - 0.5) < 1e-9);
});

test('tired 5 minutes into the night, not before', () => {
  const full = { hunger: 1, energy: 1 };
  assert.ok(drain(full, DAY_S + 290).energy > LOW);
  assert.ok(drain(full, DAY_S + 310).energy < LOW);
});

test('slow when low, faint when empty, rested after sleep', () => {
  assert.equal(speedOf({ hunger: 0.1, energy: 1 }), 0.5);
  assert.equal(speedOf({ hunger: 1, energy: 1 }), 1);
  assert.ok(faints({ hunger: 0, energy: 1 }));
  assert.equal(wake({ hunger: 0.5, energy: 0.1 }, false).energy, 1);
  assert.ok(wake({ hunger: 0, energy: 0 }, true).hunger > 0);
});

test('the rests to choose from: until dark by day, a little while by night, until morning always', () => {
  assert.deepEqual(restsAt(0), ['dark', 'morning']);
  assert.deepEqual(restsAt(DAY_S), ['dark', 'morning']);
  assert.deepEqual(restsAt(DARK_AT), ['bit', 'morning']);
  assert.deepEqual(restsAt(MORNING_AT - 1), ['morning']);
  assert.equal(wakesAt(100, 'dark'), DARK_AT);
  assert.equal(wakesAt(DARK_AT, 'bit'), DARK_AT + BIT_S);
  assert.equal(wakesAt(DARK_AT, 'morning'), null);
  // A little while that would run into the dawn lasts until the morning.
  assert.equal(wakesAt(MORNING_AT - DAWN_S - 10, 'bit'), null);
});

test('a rest gives back energy for as long as it lasts, and never costs more food than a night', () => {
  const n = { hunger: 0.5, energy: 0.2 };
  assert.ok(rested(n, 50).energy > n.energy && rested(n, 50).energy < rested(n, 100).energy);
  assert.equal(rested(n, 500).energy, 1);
  assert.ok(Math.abs(rested(n, 5000).hunger - 0.35) < 1e-9);
  // Someone starving is not fed by it.
  assert.equal(rested({ hunger: 0.05, energy: 1 }, 100).hunger, 0.05);
});
