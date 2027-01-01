import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Actor } from '../engine/world/actor.ts';
import { cleanState, lookOf } from '../engine/character/character.ts';

test('a nod moves the head down and a shake aside, a few times, then it rests; a droop stays', () => {
  const a = new Actor(lookOf(cleanState({})), { i: 0, j: 0 });
  const seen = () => Array.from({ length: 40 }, (_, n) => a.headAt(1000 + n * 45));
  assert.ok(seen().every((h) => !h));
  a.gesture('nod', 1000);
  assert.deepEqual([Math.max(...seen().map((h) => h?.[1] ?? 0)), seen().some((h) => h?.[0]), seen().at(-1)], [2, false, undefined]);
  a.gesture('shake', 1000);
  assert.deepEqual([new Set(seen().map((h) => h?.[0] ?? 0)).size, seen().some((h) => h?.[1])], [3, false]);
  a.gesture('droop', 1000);
  assert.deepEqual(a.headAt(1e6), [0, 2]);
  a.gesture(undefined, 1000);
  assert.ok(seen().every((h) => !h));
});

test('the eyes follow first, then the head turns too, and nobody looks at what is behind them', async () => {
  const { gaze } = await import('../engine/world/actor.ts');
  const at = (facing: 0 | 1 | 2, eighths: number) => gaze(facing, (eighths * Math.PI) / 4);
  assert.deepEqual(at(0, 0.2), { look: 0, aside: false });
  assert.deepEqual(at(0, 1), { look: 0, aside: true });
  assert.deepEqual(at(0, 2), { look: -1, aside: true });
  assert.deepEqual(at(0, -1), { look: 1, aside: false });
  assert.deepEqual(at(0, 4), { look: 0, aside: false });
  // Front left is front right mirrored: two eighths on, its eyes go aside the other way.
  assert.deepEqual(at(1, 1), { look: 0, aside: true });
  assert.deepEqual(at(1, 3), { look: -1, aside: false });
});

test('the head turns a while after the eyes, a step at a time, and not for a moment’s look', () => {
  const a = new Actor(lookOf(cleanState({})), { i: 0, j: 0 }) as unknown as { headTurn(to: number, ms: number): number };
  assert.deepEqual([1000, 1200, 1300, 1310, 1500, 1700, 1899, 1901, 2400, 2600].map((ms) => a.headTurn(ms < 1305 ? 1 : -1, ms)), [0, 0, 1, 1, 1, 1, 1, 0, 0, -1]);
  // There and back at once: the head stays.
  assert.deepEqual([4000, 4200, 4210, 4400, 4600].map((ms) => a.headTurn(ms < 4205 ? 0 : -1, ms)), [-1, -1, -1, -1, -1]);
});
