import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DARK_AT, DAY_S, MORNING_AT } from './clock.ts';
import { farLight } from './far-light.ts';

test('the far light shows for a while in the first night only, coming and going softly', () => {
  const seen = (day: number) => Array.from({ length: MORNING_AT }, (_, t) => farLight(day, t));
  const first = seen(1);
  assert.ok(first.every((k, t) => k === 0 || (t > DARK_AT && t < MORNING_AT)));
  assert.equal(Math.max(...first), 1);
  assert.equal(first[DAY_S / 2], 0);
  assert.ok(first.some((k) => k > 0 && k < 1));
  assert.ok(seen(2).every((k) => k === 0));
});
