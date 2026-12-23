import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, inflateSync } from 'node:zlib';
import { decodePng, encodePng } from '../shared/png.ts';
import { blankImg, colorOfName, cropped, framed, imgFromRows, pack, picture, rawOf, readSheet, swapped, cells } from '../engine/core/images.ts';
import { PALETTE } from '../engine/core/palette.ts';

const inflate = (b: Uint8Array) => new Uint8Array(inflateSync(b));
const deflate = (b: Uint8Array) => new Uint8Array(deflateSync(b));

test('an indexed PNG reads back as written', () => {
  const img = { w: 3, h: 2, pixels: new Uint8Array([0, 1, 2, 2, 1, 0]), colors: ['#000000', '#ff0000', '#00ff7f'] };
  const back = decodePng(encodePng(img, deflate), inflate);
  assert.deepEqual(back, img);
});

test('see-through colours keep their alpha through a PNG, named ones too', () => {
  const img = { w: 3, h: 1, pixels: new Uint8Array([0, 1, 2]), colors: ['#000000', '#ff000080', '#00ff7f'] };
  assert.deepEqual(decodePng(encodePng(img, deflate), inflate).colors, img.colors);
  const glass = blankImg('glass', 2, 1, 1, 'game', [{ hex: '#000000' }, { hex: '#00000040', name: 'blue' }]);
  glass.px.set([1, 1]);
  assert.equal(picture(glass).get(0, 0), colorOfName('game', 'blue') + '40');
});

test('a packed sheet reads back with its frames, points, names and data', () => {
  const torch = imgFromRows('torch', 'game', [['.a.', 'bab'], ['a..', 'bab']], { a: 'flame', b: 'wood-' });
  torch.fps = 8;
  torch.points = { foot: { x: 1, y: 1 }, fx: { x: 1, y: 0 } };
  torch.data = { hold: 'raised' };
  const stone = imgFromRows('stone', 'game', [['cc', 'cd']], { c: '#c9c5bd', d: 'stone' });
  const packed = pack('items', 'game', [torch, stone]);
  const png = decodePng(encodePng(packed, deflate), inflate);
  const sheet = readSheet({ ...rawOf('items', packed), colors: png.colors });
  const t = sheet.images.torch;
  assert.equal(t.frames, 2);
  assert.equal(t.fps, 8);
  assert.deepEqual(t.points, torch.points);
  assert.deepEqual(t.data, { hold: 'raised' });
  assert.equal(picture(t, 1).get(0, 0), PALETTE.flame.base);
  assert.equal(picture(t, 0).get(0, 1), PALETTE.wood.shade);
  assert.equal(picture(t, 0).get(0, 0), null);
  assert.equal(picture(sheet.images.stone).get(0, 0), '#c9c5bd');
  assert.deepEqual(cells(t, 0)[1][0], { key: 'wood', shade: true });
  assert.equal(packed.atlas.frames['torch 1'].duration, 125);
});

test('names resolve through the palette and swap with their tones', () => {
  assert.equal(colorOfName('game', 'red+'), PALETTE.red.light);
  assert.equal(swapped('red-', { red: 'blue' }), 'blue-');
  const shirt = imgFromRows('shirt', 'game', [['r']], { r: 'red-' });
  assert.equal(picture(shirt, 0, { red: 'blue' }).get(0, 0), PALETTE.blue.shade);
});

test('the palette is 62 colours besides transparent, and the UI and icons use only those', async () => {
  const { BLACK, TRIPLE_KEYS, WHITE } = await import('../engine/core/palette.ts');
  const { C, EDITOR_COLORS } = await import('../ui/theme.ts');
  const colors = new Set([WHITE, BLACK, ...TRIPLE_KEYS.flatMap((k) => Object.values(PALETTE[k]))]);
  assert.equal(colors.size, 62);
  // Every name, old ones included, shows a palette colour.
  for (const [key, tones] of Object.entries(PALETTE)) for (const hex of Object.values(tones)) assert.ok(colors.has(hex), `${key}: ${hex}`);
  // The UI's colours too, but the see-through ones and `track`, which takes the palette's free slot.
  for (const [name, hex] of Object.entries(C)) if (hex.length === 7 && name !== 'track') assert.ok(colors.has(hex), `C.${name}: ${hex}`);
  for (const [name, hex] of Object.entries(EDITOR_COLORS)) assert.ok(colors.has(hex), `icon ${name}: ${hex}`);
});

test('cropping keeps an image where it stands; framing lays it back at its old size', () => {
  const img = blankImg('a', 10, 8, 2, 'game');
  img.px[3 * 20 + 4] = 1; // frame 0 (4, 3)
  img.px[5 * 20 + 10 + 6] = 1; // frame 1 (6, 5)
  img.data = { x: 7, y: 9 };
  const c = cropped(img);
  assert.deepEqual([c.w, c.h, c.points.foot, c.data], [3, 3, { x: 1, y: 4 }, { x: 11, y: 12 }]);
  assert.equal(c.px[0], 1);
  const m = cropped(img, 2);
  assert.deepEqual([m.w, m.h, m.points.foot], [7, 7, { x: 3, y: 6 }]);
  const back = framed(c, 10, 8);
  assert.deepEqual([...back.px], [...img.px]);
});
