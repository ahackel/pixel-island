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
