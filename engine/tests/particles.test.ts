// A thread of smoke holds together: neighbours in it stay next to each other while it curls to both sides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSystem, Particles } from '../engine/world/particles.ts';

test('particles that curl follow one another in one thread', () => {
  const system = cleanSystem({ id: 'smoke', rate: 60, speed: { x: 0, y: -10 }, sway: { amount: 4, speed: 4, curl: true }, life: { min: 3000, max: 3000 }, colors: [{ key: 'white', tone: 'base' }] })!;
  const particles = new Particles(), w = 21, h = 40;
  for (let ms = 0; ms <= 4000; ms += 20) particles.emit([{ system, x: 10, y: 35, salt: 0 }], ms, 0.02);
  const image = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  particles.draw(image, { x: 0, y: 0 }, 4000);
  // By row, how far from the middle the thread is.
  const at = Array.from({ length: 27 }, (_, r) => Array.from({ length: w }, (_, x) => x).filter((x) => image.data[((34 - r) * w + x) * 4])).filter((xs) => xs.length);
  assert.ok(at.length > 20);
  for (const xs of at) assert.ok(xs[xs.length - 1] - xs[0] <= 4, `torn: ${xs}`);
  assert.ok(at.some((xs) => xs[0] < 10) && at.some((xs) => xs[xs.length - 1] > 10));
});

test('only particles of a system with a halo shine: the others are drawn apart, before the light', () => {
  const drawn = (halo: object | null, shining: boolean) => {
    const system = cleanSystem({ id: 'x', rate: 60, life: { min: 3000, max: 3000 }, colors: [{ key: 'white', tone: 'base' }], halo })!;
    const particles = new Particles(), image = { data: new Uint8ClampedArray(36), width: 3, height: 3 };
    particles.emit([{ system, x: 1, y: 1, salt: 0 }], 0, 0.1);
    particles.draw(image, { x: 0, y: 0 }, 100, shining);
    return image.data.some((v) => v > 0);
  };
  assert.deepEqual([drawn(null, false), drawn(null, true), drawn({ r: 40 }, false), drawn({ r: 40 }, true)], [true, false, false, true]);
});
