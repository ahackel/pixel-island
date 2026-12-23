// The rig's RotSprite: a piece laid on its own rest bone stays as painted; turned a quarter it lies across.
import test from 'node:test';
import assert from 'node:assert/strict';
import { laidPiece, pieceBone, snapped } from '../engine/character/bone-rig.ts';
import { laid, up8 } from '../engine/core/rotsprite.ts';
import type { Img } from '../engine/core/images.ts';
import { BODY_WINDOW } from '../engine/core/puppet.ts';

// A bar one pixel wide and four long, its bone down its middle.
const bar = up8([['a'], ['b'], ['b'], ['c']]);

test('a piece on its rest bone is drawn as painted', () => {
  const px = laid(bar, [0.5, 0], [0.5, 4], [10.5, 5], [10.5, 9]);
  assert.deepEqual(px.map((p) => `${p.x},${p.y},${p.hex}`), ['10,5,a', '10,6,b', '10,7,b', '10,8,c']);
});

test('turned a quarter, it lies across, its top at the bone start', () => {
  const px = laid(bar, [0.5, 0], [0.5, 4], [5, 10.5], [1, 10.5]).sort((p, q) => q.x - p.x);
  assert.deepEqual(px.map((p) => `${p.x},${p.y},${p.hex}`), ['4,10,a', '3,10,b', '2,10,b', '1,10,c']);
});

test('stretched along its bone to the bone length', () => {
  assert.equal(laid(bar, [0.5, 0], [0.5, 4], [0.5, 0], [0.5, 8]).length, 8);
});

test('an in-between pose lies halfway, and the last frame blends back to the first', async () => {
  const { AUTHORED, poseAt } = await import('../engine/core/poses.ts');
  const walk = AUTHORED.walk, last = walk.frames.length - 1;
  const half = poseAt(walk, 0.5).footL, a = walk.frames[0].footL, b = walk.frames[1].footL;
  half.forEach((v, i) => assert.ok(Math.abs(v - (a[i] + b[i]) / 2) < 1e-9));
  const wrap = poseAt(walk, last + 0.5).footL, c = walk.frames[last].footL, d = walk.frames[0].footL;
  wrap.forEach((v, i) => assert.ok(Math.abs(v - (c[i] + d[i]) / 2) < 1e-9));
});

test('snapping keeps a bone at rest as painted, and holds it through small moves', () => {
  const r0: [number, number] = [10.3, 20.6], r1: [number, number] = [11.1, 26.2];
  assert.deepEqual(snapped(r0, r1, r0, r1), [r0, r1]);
  // A third of a pixel over and a slight turn: still exactly the rest bone.
  const [a, b] = snapped(r0, r1, [10.6, 20.8], [11.5, 26.3]);
  [[a, r0], [b, r1]].forEach(([p, q]) => p.forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 1e-9)));
});

test("a piece's bone runs through its painted middle; a hand's carries on from the wrist", () => {
  // Five rows, painted in columns 2 and 3: the bone down column 0's edge is moved to their middle, x = 3.
  const w = 5, h = 5, px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) px[y * w + 2] = px[y * w + 3] = 1;
  const img = { name: 'p', w, h, frames: 1, fps: 0, points: {}, data: {}, px, colors: [{ hex: '#000000' }, { hex: '#ffffff' }], palette: 'game', from: 'engine' } as unknown as Img;
  assert.deepEqual(pieceBone(img, [0, 0], [0, 4]), [[3, 0], [3, 4]]);
  // A hand from a wrist at the top, its rest bone pointing down: to as far down as it reaches.
  assert.deepEqual(pieceBone(img, [0, 0], [0, 4], 'hand'), [[3, 0], [3, 4.5]]);
});

test('seen straight on, a piece swung past a quarter keeps its paint on its side of the bone', () => {
  // Paint in columns 2 and 3, right of a bone down x = 1.5 (image pixels; the body window puts the image at BODY_WINDOW).
  const w = 5, h = 5, px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) px[y * w + 2] = px[y * w + 3] = 1;
  const img = { name: 'p', w, h, frames: 1, fps: 0, points: {}, data: { side: 'R' }, px, colors: [{ hex: '#000000' }, { hex: '#ffffff' }], palette: 'game', from: 'game' } as unknown as Img;
  const rest: [[number, number], [number, number]] = [[1.5, 0], [1.5, 5]].map(([x, y]) => [x + BODY_WINDOW.x, y + BODY_WINDOW.y]) as [[number, number], [number, number]];
  // Raised: the bone from (20.5, 20) up to (20.5, 15).
  const right = (view: number) => laidPiece(img, rest, [20.5, 20], [20.5, 15], 'R', view).every((q) => q.x >= 20);
  assert.ok(right(4), 'front view: still right of the bone');
  assert.ok(!right(7), 'side view: turned round, so left of it');
});

test('a clip played once ends on its last frame, and the ways down and up join the poses they lead to', async () => {
  const { AUTHORED, poseAt, STAND } = await import('../engine/core/poses.ts');
  const ends: Record<string, [unknown, unknown]> = {
    sitDown: [STAND, AUTHORED.sit.frames[0]], standUp: [AUTHORED.sit.frames[0], STAND], lieDown: [AUTHORED.sit.frames[0], null],
    sitUp: [null, AUTHORED.sit.frames[0]], lieForward: [STAND, null], pushUp: [null, STAND],
  };
  for (const [id, [from, to]] of Object.entries(ends)) {
    const c = AUTHORED[id], last = c.frames.length - 1;
    assert.equal(poseAt(c, last + 0.5), c.frames[last], `${id} blends back to its start`);
    if (from) assert.equal(c.frames[0], from, `${id} starts elsewhere`);
    if (to) assert.equal(c.frames[last], to, `${id} ends elsewhere`);
  }
});
