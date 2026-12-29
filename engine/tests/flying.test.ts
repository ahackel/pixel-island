// Animals that fly (engine/animals/animal.ts): who has the flying clips, and that their wings spread and beat.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLIP_IDS, CLIPS, clipsOf, drawAnimal, type ClipId } from '../engine/animals/animal.ts';
import { PRESETS } from '../engine/animals/animal-presets.ts';

const gull = PRESETS.find((p) => p.id === 'gull')!.animal;
const box = (clip: ClipId, n: number, facing: 0 | 4) => {
  const { sprite } = drawAnimal(gull, clip, n, facing);
  let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
  sprite.pixels.forEach((color, at) => {
    if (!color) return;
    const x = at % sprite.w, y = Math.floor(at / sprite.w);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  });
  return { w: x1 - x0 + 1, top: y0, bottom: y1 };
};

test('only animals with wings that spread fly', () => {
  assert.deepEqual(PRESETS.filter((p) => clipsOf(p.animal).includes('fly')).map((p) => p.id), ['gull']);
  assert.deepEqual(clipsOf({ ...gull, wingSpan: 0 }), CLIP_IDS);
});

test('gliding, the wings are far wider than the standing bird', () => {
  assert.ok(box('glide', 0, 4).w > box('idle', 0, 4).w * 3);
});

test('flapping, the wings go up and down', () => {
  const beats = Array.from({ length: CLIPS.fly.frames }, (_, n) => box('fly', n, 4));
  assert.ok(Math.max(...beats.map((b) => b.top)) - Math.min(...beats.map((b) => b.top)) >= 5);
});
