// The reserved shadow colour in a character's sprite shows what lies under it a tone darker, and draws nothing on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import bodySheet from '../engine/character/images/body-parts.png?sheet';
import { DEFAULT_TYPE, drawBody, typeLook } from '../engine/character/body-sprites.ts';
import { paintedHair } from '../engine/character/hair-sheet.ts';
import { fromClothes } from '../engine/character/garments.ts';
import { AUTHORED, STAND } from '../engine/core/poses.ts';
import { BLACK, CAST, PALETTE, type PaletteKey } from '../engine/core/palette.ts';
import { type Facing, type Item } from '../engine/core/puppet.ts';
import facesSheet from '../engine/character/images/faces.png?sheet';
import { DEFAULT_FACE, facesFor, setFaceImages, type FaceOptions } from '../engine/character/base.ts';
import { sheet, type Img } from '../engine/core/images.ts';

const BODY = sheet('body-parts', bodySheet).images;
const light = (hex: string) => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0);
/** An image with a row of shadow just under its lowest painted pixels. */
function hemmed(img: Img): Img {
  const st = img.w * img.frames, h = img.h + 1, px = new Uint8Array(st * h), k = img.colors.length;
  px.set(img.px);
  for (let x = 0; x < st; x++) for (let y = h - 1; y > 0; y--) if (px[(y - 1) * st + x]) { px[y * st + x] = k; break; }
  return { ...img, h, px, colors: [...img.colors, { hex: CAST, name: 'role.shadow' }] };
}
type Finds = NonNullable<Parameters<typeof drawBody>[6]>;
const wear = (slot: Item['slot'], set: string, color: PaletteKey, more = {}): Item => ({ name: set, slot, parts: { set, color, ...more } });
const draw = (items: Item[], finds: Finds = {}, facing: Facing = 0, clip = 'idle', n = 0, skin: PaletteKey = 'skinB') =>
  drawBody({ ...typeLook(DEFAULT_TYPE, skin), items }, clip === 'idle' ? STAND : AUTHORED[clip].frames[n], facing, {}, clip, n, finds).pixels;
/** Every pixel a drawing with shadows differs in, checked to be the plain one darkened; how many. */
function darkened(plain: (string | null)[], cast: (string | null)[], what: string): number {
  let n = 0;
  cast.forEach((hex, i) => {
    if (hex === plain[i]) return;
    assert.ok(plain[i], `${what}: a shadow on nothing`);
    assert.ok(hex && hex !== CAST && light(hex) < light(plain[i]!) && plain[i] !== BLACK, `${what}: ${plain[i]} became ${hex}`); n++;
  });
  return n;
}
const casting = (test: RegExp) => { const made = new Map<string, Img>(); return (name: string) => {
  const img = fromClothes(name);
  if (!img || !test.test(name)) return img;
  if (!made.has(name)) made.set(name, hemmed(img));
  return made.get(name);
}; };

test('a trouser hem darkens the foot, in every facing and step, and nothing round it', () => {
  const items = [wear('bottom', 'bottom-trousers', 'blue')], findCloth = casting(/^bottom-trousers-shin/);
  for (let f = 0; f < 8; f++) {
    assert.ok(darkened(draw(items, {}, f as Facing), draw(items, { findCloth }, f as Facing), `facing ${f}`) > 0, `no shadow facing ${f}`);
    for (let n = 0; n < AUTHORED.walk.frames.length; n++) darkened(draw(items, {}, f as Facing, 'walk', n), draw(items, { findCloth }, f as Facing, 'walk', n), `walk ${n} facing ${f}`);
  }
});

test('a shirt hem darkens the trousers, also where a leg is laid over them', () => {
  const items = [wear('bottom', 'bottom-trousers', 'blue'), wear('top', 'top-plain', 'white')], findCloth = casting(/^top-plain-torso/);
  for (let f = 0; f < 8; f++) {
    const plain = draw(items, {}, f as Facing), cast = draw(items, { findCloth }, f as Facing);
    assert.ok(darkened(plain, cast, `facing ${f}`) > 0, `no shadow facing ${f}`);
  }
});

test('a sleeve worn short keeps its hem\'s shadow, in the colour of whichever skin is under it', () => {
  const items = [wear('top', 'top-plain', 'white', { length: 0.4 })], findCloth = casting(/^top-plain-forearm/);
  for (const skin of ['skinA', 'skinE'] as const) {
    const plain = draw(items, {}, 0, 'idle', 0, skin), cast = draw(items, { findCloth }, 0, 'idle', 0, skin);
    assert.ok(darkened(plain, cast, skin) > 0);
    const { light: l, base, shade } = PALETTE[skin];
    let bare = 0;
    plain.forEach((was, i) => { if (was === cast[i] || (was !== l && was !== base)) return; bare++; assert.equal(cast[i], was === l ? base : shade, skin); });
    assert.ok(bare > 0, `${skin}: no shaded skin`);
  }
});

test('a body part casts on what is under it: the head on the chest, bent too', () => {
  const heads = Object.fromEntries(Object.entries(BODY).map(([n, img]) => [n, n.startsWith('head-round') ? hemmed(img) : img]));
  const find = (name: string) => heads[name];
  assert.ok(darkened(draw([]), draw([], { find }), 'standing') > 0);
  // Every clip, the ones that turn the head on the neck among them.
  for (const clip of Object.keys(AUTHORED)) for (let f = 0; f < 8; f++) {
    const plain = draw([], { find: (name) => BODY[name] }, f as Facing, clip), cast = draw([], { find }, f as Facing, clip);
    darkened(plain, cast, `${clip} facing ${f}`);
  }
});

test('a hat darkens the face or hair under its brim', () => {
  const hat = 'hat-floppy', items = [wear('hat', hat, 'straw')];
  assert.ok(darkened(draw(items), draw(items, { findCloth: casting(new RegExp(`^${hat}-hat`)) }), hat) > 0);
});

test('a hat\'s shadow on hair takes the hair\'s own darker tone', () => {
  const hair = paintedHair('buzz', 'hairBrown')!, items = [hair, wear('hat', 'hat-floppy', 'straw')];
  const plain = draw(items), cast = draw(items, { findCloth: casting(/^hat-floppy-hat/) });
  darkened(plain, cast, 'hair');
  const { base, shade } = PALETTE.hairBrown;
  assert.ok(plain.some((was, i) => was === base && cast[i] === shade));
});

/** Image frames with a pixel of shadow in the row under each column's lowest painted pixel, where it has room. */
function under(img: Img): Img {
  const st = img.w * img.frames, px = img.px.slice(), k = img.colors.length;
  for (let x = 0; x < st; x++) for (let y = img.h - 1; y > 0; y--) if (px[(y - 1) * st + x]) { if (!px[y * st + x]) px[y * st + x] = k; break; }
  return { ...img, px, colors: [...img.colors, { hex: CAST, name: 'role.shadow' }] };
}

test('brows and glasses darken the face under them: skin, eyes and all', () => {
  const images = sheet('faces', facesSheet).images;
  const face = (o: Partial<FaceOptions>, f: Facing, clip: string) => drawBody({ ...typeLook(DEFAULT_TYPE), faces: facesFor('skinB', { ...DEFAULT_FACE, ...o }) }, AUTHORED[clip].frames[0], f, { face: 'neutral' }, clip).pixels;
  try {
    for (const [kind, o] of [['brows', { brows: 'thick' }], ['glasses', { glasses: true }], ['brows', { brows: 'thick', glasses: true }]] as [string, Partial<FaceOptions>][]) {
      const cast = Object.fromEntries(Object.entries(images).map(([n, img]) => [n, n.startsWith(`${kind}-`) ? under(img) : img]));
      for (const clip of ['idle', 'walk', 'run']) for (const f of [0, 1, 4, 7] as Facing[]) {
        setFaceImages(images); const plain = face(o, f, clip);
        setFaceImages(cast); const dark = face(o, f, clip);
        const n = darkened(plain, dark, `${kind} ${clip} facing ${f}`);
        assert.ok(n > 0 || o.glasses && kind === 'brows', `${kind} ${clip} facing ${f}: no shadow`);
      }
    }
  } finally { setFaceImages(images); }
});
