// A painted picture at the size it is placed with: a frozen rock placed bigger is drawn bigger, standing on the same pixel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scaled, type Painted } from '../engine/core/stamp.ts';

const solid: Painted = { w: 11, h: 9, foot: { x: 4, y: 7 }, get: (x, y) => (x < 0 || y < 0 || x > 10 || y > 8 ? null : x === 4 && y === 7 ? '#ff0000' : '#808080') };

test('a scaled picture keeps its foot, is filled to its edges and grows with the size', () => {
  assert.equal(scaled(solid, 1), solid);
  for (const size of [0.5, 1.6, 2]) {
    const p = scaled(solid, size);
    assert.equal(scaled(solid, size), p, 'the same picture again, so its shadow is kept');
    assert.equal(p.get(p.foot.x, p.foot.y), '#ff0000');
    assert.ok(Math.abs(p.w - solid.w * size) <= 2 && Math.abs(p.h - solid.h * size) <= 2, `${size}: ${p.w}x${p.h}`);
    for (let y = 1; y < p.h - 1; y++) for (let x = 1; x < p.w - 1; x++) assert.ok(p.get(x, y), `${size}: a gap at ${x},${y}`);
  }
});
