import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eyesIn } from './wild.ts';

test('eyes look out of a few plants, others each night, not all the time, and never near anybody', () => {
  const plants = Array.from({ length: 200 }, (_, n) => ({ i: n % 20, j: Math.floor(n / 20) }));
  const night = (day: number, feared: { i: number; j: number }[] = []) => new Set(Array.from({ length: 140 }, (_, n) => eyesIn(plants, day, n * 100, feared)).flat());
  const first = night(1), second = night(2);
  assert.ok(first.size > 70 && first.size < 130, `${first.size} of 200`);
  assert.ok([...second].some((p) => !first.has(p)));
  assert.ok(eyesIn(plants, 1, 0, []).length < first.size);
  assert.ok([...night(1, [{ i: 10, j: 5 }])].every((p) => Math.hypot(p.i - 10, p.j - 5) >= 4));
});
