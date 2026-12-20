// Partial alpha painted in a sheet reaches characters: a beard or glasses pixel painted see-through is a cell that blends (`mix`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { blankImg, withAlpha, type Img } from '../engine/core/images.ts';
import { DEFAULT_FACE, faceImage, FACE_SHAPES, FACE_VIEWS, facesFor, GLASSES_STYLES, setFaceImages } from '../engine/character/base.ts';
import { HAIR, hairOf } from '../engine/character/hair-sheet.ts';
import type { Item } from '../engine/core/puppet.ts';
import facesSheet from '../engine/character/images/faces.png?sheet';
import { sheet } from '../engine/core/images.ts';

/** Every slot of an image at 43% alpha. */
const seeThrough = (img: Img): Img => ({ ...img, colors: img.colors.map((c, i) => (i ? withAlpha(c, 0x6e) : c)) });
const mixes = (stamp: ({ mix?: number } | null)[][]) => stamp.flat().filter((c) => c?.mix).map((c) => c!.mix!);

test('a beard painted see-through blends', () => {
  const name = Object.keys(HAIR.images).find((n) => /^beard-.+-0$/.test(n))!;
  const id = name.slice(0, -2), images = { ...HAIR.images };
  for (const v of [0, 3, 4, 6, 7]) if (images[`${id}-${v}`]) images[`${id}-${v}`] = seeThrough(images[`${id}-${v}`]);
  const opaque = hairOf(HAIR.images, id, 'hairBrown', 'beard')!, clear = hairOf(images, id, 'hairBrown', 'beard')!;
  assert.equal(mixes(opaque.head!.front).length, 0);
  const m = mixes(clear.head!.front);
  assert.ok(m.length > 0 && m.every((k) => Math.abs(k - 0x6e / 255) < 1e-9));
});

test('glasses painted see-through blend', () => {
  const images = { ...sheet('faces', facesSheet).images }, style = GLASSES_STYLES[0];
  const look = { ...DEFAULT_FACE, glasses: true };
  assert.equal(mixes(facesFor('skinB', look).neutral).length, 0);
  for (const v of FACE_VIEWS) images[faceImage('glasses', v, style)] = seeThrough(images[faceImage('glasses', v, style)]);
  setFaceImages(images);
  try {
    const m = mixes(facesFor('skinB', look).neutral);
    assert.ok(m.length > 0 && m.every((k) => Math.abs(k - 0x6e / 255) < 1e-9));
  } finally { setFaceImages(sheet('faces', facesSheet).images); }
  assert.ok(FACE_SHAPES.glassesAlpha.diagonal[style].flat().every((a) => a === 1 || a === 0));
});

test('a see-through lens lies over the eyes, not only the skin', () => {
  const images = { ...sheet('faces', facesSheet).images }, style = GLASSES_STYLES[0];
  // A lens over the whole glasses region, so it covers the eyes.
  for (const v of FACE_VIEWS) {
    const lens = blankImg(faceImage('glasses', v, style), 21, 9, 1, 'game', [{ hex: '#000000' }, { hex: '#80808060', name: 'neutral' }]);
    lens.px.fill(1);
    images[lens.name] = lens;
  }
  setFaceImages(images);
  try {
    const cells = facesFor('skinB', { ...DEFAULT_FACE, glasses: true }).neutral.flat();
    assert.ok(cells.some((c) => c?.mix && c.under && !c.under.key.startsWith('skin')));
  } finally { setFaceImages(sheet('faces', facesSheet).images); }
});

test('a beard painted behind the body shows where nothing else is drawn', async () => {
  const { drawBody } = await import('../engine/character/body-sprites.ts');
  const { STAND } = await import('../engine/core/poses.ts');
  const { baseLook } = await import('../engine/character/base.ts');
  const id = Object.keys(HAIR.images).find((n) => /^beard-.+-0$/.test(n))!.slice(0, -2), images = { ...HAIR.images };
  // Behind the body: every pixel of the head frame's frame 1, in red.
  for (const v of [0, 3, 4, 6, 7]) {
    const img = images[`${id}-${v}`];
    if (!img) continue;
    const red = img.colors.length, px = img.px.slice(), st = img.w * img.frames;
    for (let y = 0; y < img.h; y++) for (let x = img.w; x < st; x++) px[y * st + x] = red;
    images[`${id}-${v}`] = { ...img, px, colors: [...img.colors, { hex: '#ff0000', name: 'red' }] };
  }
  const beard = hairOf(images, id, 'hairBrown', 'beard')!;
  assert.ok(beard.headBehind || beard.views?.S?.behind);
  const draw = (items: Item[]) => drawBody({ ...baseLook(), items }, STAND, 0, { face: 'neutral' }, 'idle', 0, { on: true });
  const plain = draw([hairOf(HAIR.images, id, 'hairBrown', 'beard')!]), behind = draw([beard]);
  // Laid under the body sprites as hair's behind layer is: it shows mostly round them, where nothing was drawn.
  let shown = 0, empty = 0;
  plain.pixels.forEach((was, i) => { if (behind.pixels[i] !== was) { shown++; if (!was) empty++; } });
  assert.ok(shown > 0 && empty > shown / 2, `${empty} of ${shown}`);
});
