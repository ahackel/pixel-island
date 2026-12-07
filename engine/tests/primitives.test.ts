// The primitive and mesh bodies draw from every side, and with light from above and in front a symmetric pose seen face on is symmetric.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawBody, toneAt, type BodyPart, type BodyPicture } from '../engine/character/primitives.ts';
import { drawMeshBody } from '../engine/character/mesh-body.ts';
import { AUTHORED, STAND } from '../engine/core/poses.ts';
import type { Facing } from '../engine/core/puppet.ts';

test('the primitive body draws in all eight facings', () => {
  for (let f = 0; f < 8; f++) assert.ok(drawBody(STAND, f as Facing).tone.some(Boolean), `facing ${f}`);
});

test('standing, face on and from behind, the body is lit the same on both sides', () => {
  for (const f of [4, 6] as Facing[]) symmetric(drawBody(STAND, f), `facing ${f}`);
});

test('the mesh body draws from every angle, and straight from the front or behind it is lit the same on both sides', () => {
  for (let a = 0; a < 360; a += 15) assert.ok(drawMeshBody(STAND, a).tone.some(Boolean), `angle ${a}`);
  // Even sides: with odd ones a quad straddles the back and splits one way, so from behind a pixel or two may differ.
  for (const smooth of [false, true]) for (const a of [0, 180]) symmetric(drawMeshBody(STAND, a, undefined, 8, smooth), `angle ${a}, smooth ${smooth}`);
});

/** The puppet's centre line lies between columns 32 and 33 (Sprite.mirrored). */
function symmetric(p: BodyPicture, what: string): void {
  for (let y = 0; y < 64; y++) for (let x = 1; x < 64; x++) assert.equal(toneAt(p, x, y), toneAt(p, 64 - x, y), `${what} at ${x},${y}`);
}

test('a part drawn from a sprite of its own render draws the same picture, in front of the body and behind it', () => {
  const walk = AUTHORED.walk.frames[1];
  for (const a of [0, 45, 90, 135, 180]) {
    const plain = drawMeshBody(walk, a);
    const sprites = [['upperArm', 'forearm'], ['thigh', 'shin']].map((parts) => {
      const own = drawMeshBody(walk, a, undefined, 8, true, new Set(parts as BodyPart[]));
      return { parts: parts as BodyPart[], get: (x: number, y: number) => (own.tone[y * 64 + x] ? { tone: own.tone[y * 64 + x], part: own.part[y * 64 + x], colour: null } : null) };
    });
    const drawn = drawMeshBody(walk, a, undefined, 8, true, undefined, undefined, sprites);
    for (let i = 0; i < 64 * 64; i++) assert.deepEqual([drawn.tone[i], drawn.part[i]], [plain.tone[i], plain.part[i]], `angle ${a} at ${i % 64},${Math.floor(i / 64)}`);
  }
});
