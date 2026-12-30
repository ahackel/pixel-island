import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reactions, REACTIONS } from './react.ts';

test('the survivor reacts to one thing at a time, seldom to the same, and at once to a theft', () => {
  const pick = reactions(), at = { i: 1, j: 2 };
  assert.equal(pick({}, 0, 1e6), null);
  assert.deepEqual(pick({ shark: at, dog: at }, 0, 0), { what: REACTIONS.shark, at });
  assert.equal(pick({ dog: at }, 1000, 0), null, 'too soon after the last');
  assert.deepEqual(pick({ theft: at, dog: at }, 1000, 0)?.what, REACTIONS.theft);
  assert.equal(pick({ shark: at }, 30_000, 0), null, 'a shark again too soon');
  assert.equal(pick({ thunder: true }, 30_000, 0)?.at, null);
});

test('they look at what matters only after standing still a while', () => {
  const pick = reactions(), at = { i: 1, j: 2 };
  assert.equal(pick({ sight: at }, 0, 9000), null);
  assert.deepEqual(pick({ sight: at }, 0, 10_000)?.at, at);
});
