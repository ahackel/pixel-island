import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bent, heldFrame, holdUp, letGo, stood, swing } from '../engine/character/held.ts';
import type { Baked } from '../engine/character/body-sprites.ts';

// A standing frame: neck, pelvis, one arm bent a little, one leg.
const rest: Baked = { o: 't', h: [32, 30], p: [32, 41], j: { armR: [[36, 32], [37, 36], [36, 40]], legR: [[34, 42], [34, 47], [34, 52]] } };

test('a limb bent between its ends comes back to its rest middle', () => {
  const [r, m, e] = rest.j!.armR!, l1 = Math.hypot(m[0] - r[0], m[1] - r[1]), l2 = Math.hypot(e[0] - m[0], e[1] - m[1]);
  const c = (m[0] - r[0]) * (e[1] - r[1]) - (m[1] - r[1]) * (e[0] - r[0]), got = bent(r, e, l1, l2, Math.sign(c));
  assert.ok(Math.hypot(got[0] - m[0], got[1] - m[1]) < 1e-6);
});

test('held still it hangs under the hand; let go it falls, lands and stands', () => {
  const h = holdUp([0, 0]);
  for (let i = 0; i < 240; i++) swing(h, [0, -10], 1 / 60, rest);
  assert.ok(Math.abs(h.ang) < 0.3);
  const f = heldFrame(h, rest, 7).frame;
  // Feet hang below the hips, within the leg's reach.
  assert.ok(f.j!.legR![2][1] > f.j!.legR![0][1]);
  letGo(h);
  for (let i = 0; i < 240 && !stood(h); i++) swing(h, null, 1 / 60, rest);
  assert.ok(stood(h));
  assert.deepEqual(h.pos, [0, 0]);
});

test('the hand pulled sideways tips it the other way', () => {
  const h = holdUp([0, 0]);
  for (let i = 0; i < 10; i++) swing(h, [i * 2, 0], 1 / 60, rest);
  assert.ok(h.ang > 0);
});

test('dangling, knees bend forward and elbows back; seen from the front, neither bends sideways', () => {
  const h = holdUp([0, 0]);
  for (let i = 0; i < 120; i++) swing(h, [0, -10], 1 / 60, rest);
  // Where a joint lies across the line from its root to its end (+: further to the right on screen).
  const across = (js: [number, number][]) => { const [r, m, e] = js, k = (m[1] - r[1]) / (e[1] - r[1] || 1); return m[0] - (r[0] + (e[0] - r[0]) * k); };
  const side = heldFrame(h, rest, 7).frame.j!, front = heldFrame(h, rest, 4).frame.j!;
  assert.ok(across(side.legR!) > 0.2, 'knee forward');
  assert.ok(across(side.armR!) < -0.2, 'elbow back');
  assert.ok(Math.abs(across(front.legR!)) < 1e-6 && Math.abs(across(front.armR!)) < 1e-6);
});

test('the head bends on its own: it trails the other way as the hand speeds up, and less than the body', () => {
  const h = holdUp([0, 0]);
  for (let i = 0; i < 6; i++) swing(h, [i * 3, 0], 1 / 60, rest);
  assert.ok(h.ang > 0 && h.head < 0);
  for (let i = 0; i < 600; i++) swing(h, [15, 0], 1 / 60, rest);
  assert.ok(Math.abs(h.head) <= Math.abs(h.ang) * 0.6 + 0.2);
});

test('the head sways a pixel aside at most, never up or down from the neck', () => {
  const h = holdUp([0, 0]), seen = new Set<string>();
  for (let i = 0; i < 300; i++) { swing(h, [Math.round(12 * Math.sin(i / 6)), 0], 1 / 60, rest); const f = heldFrame(h, rest, 7).frame; seen.add(`${f.h[0] - rest.h[0]},${f.h[1] - rest.h[1]}`); }
  assert.ok([...seen].every((d) => ['-1,0', '0,0', '1,0'].includes(d)), [...seen].join(' '));
  assert.ok(seen.has('-1,0') || seen.has('1,0'));
});
