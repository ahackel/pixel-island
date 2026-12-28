// A painted stem with fronds of their own (stamp.ts `fronded`): each bobs by itself, hangs on the stem's top and is never cut off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fronded, type Painted } from '../engine/core/stamp.ts';

const strip = (w: number, h: number, foot: { x: number; y: number }, hex: string): Painted => ({ w, h, foot, get: (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? hex : null) });
const stem = strip(1, 41, { x: 0, y: 40 }, 'stem'), left = strip(11, 1, { x: 10, y: 0 }, 'left'), right = strip(11, 1, { x: 0, y: 0 }, 'right');
/** Where a colour lies, from the foot. */
const at = (p: Painted, hex: string) => Array.from({ length: p.w * p.h }, (_, k) => ({ x: k % p.w, y: Math.floor(k / p.w) })).filter((q) => p.get(q.x, q.y) === hex).map((q) => ({ x: q.x - p.foot.x, y: q.y - p.foot.y }));

test('each frond bobs by its own push, most at its tip, and keeps every pixel', () => {
  const p = fronded(stem, [left], [right], 0, (n) => (n ? 3 : -3));
  const l = at(p, 'left'), r = at(p, 'right');
  assert.deepEqual([l.find((q) => q.x === -10)?.y, r.find((q) => q.x === 10)?.y], [-43, -37]);
  assert.equal(r.find((q) => q.x === 0)?.y, -40, 'it hangs on the top of the stem');
  assert.equal(r.length, 11);
});

test('a leaning stem takes its fronds along, beyond the edge of its own picture', () => {
  const p = fronded(stem, [], [right], 4, () => 0);
  assert.deepEqual([Math.min(...at(p, 'right').map((q) => q.x)), Math.max(...at(p, 'right').map((q) => q.x))], [4, 14]);
  assert.deepEqual(at(p, 'stem').find((q) => q.y === 0), { x: 0, y: 0 }, 'its foot stays put');
});

test('a low stem stands still, and only the upper part of what grows on it sways', () => {
  const p = fronded(strip(1, 5, { x: 0, y: 4 }, 'stem'), [], [strip(1, 11, { x: 0, y: 10 }, 'blade')], 4, () => 3);
  assert.ok(at(p, 'stem').every((q) => q.x === 0));
  assert.deepEqual([-4, -14].map((y) => at(p, 'blade').find((q) => q.y === y)?.x), [0, 3]);
});
