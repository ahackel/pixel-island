// Characters are drawn from sprites alone: every build offered has all of them, and glasses take their colour by tone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { glassesCell } from '../engine/character/base.ts';
import { DEFAULT_TYPE, drawBody, OFFERED_BUILDS, SKELETON, typeLook } from '../engine/character/body-sprites.ts';
import { AUTHORED } from '../engine/core/poses.ts';
import type { Facing } from '../engine/core/puppet.ts';

test('every build offered is painted from head to foot, in every facing and clip', () => {
  assert.ok(OFFERED_BUILDS.includes('slim'));
  for (const build of [...OFFERED_BUILDS, SKELETON]) for (const frame of ['m', 'f'] as const) for (const [clip, { frames }] of Object.entries(AUTHORED)) for (let f = 0; f < 8; f++) {
    const drawn = drawBody(typeLook({ ...DEFAULT_TYPE, build, frame }), frames[0], f as Facing, {}, clip).pixels.filter(Boolean).length;
    // The least of a whole figure is a skeleton's sitting up, 224; the very slim build, without limbs, has 204 there.
    assert.ok(drawn > 220, `${build} ${frame} ${clip} facing ${f}: ${drawn} pixels`);
  }
});

test('glasses tint their neutral greys by tone and keep other colours as painted', () => {
  assert.deepEqual(glassesCell('neutral-', 'red'), { key: 'red', shade: true });
  assert.deepEqual(glassesCell('neutral+', 'red'), { key: 'red', shade: false, light: true });
  assert.deepEqual(glassesCell('face.glasses', 'red'), { key: 'red', shade: false });
  assert.equal(glassesCell('black', 'red').key, 'black');
});

test('sitting down, sitting and lying back keep both feet on the ground, neither sunk in nor floating', () => {
  for (const clip of ['sitDown', 'sit', 'lieDown']) for (const [n, { footL, footR }] of AUTHORED[clip].frames.entries())
    for (const [, y] of [footL, footR]) assert.ok(y >= 0 && y <= 2, `${clip} ${n}: ${y}`);
});
