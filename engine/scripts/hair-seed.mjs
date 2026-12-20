// Seeds the engine's `hair` sheet (engine/character/images/hair.png, read by engine/character/hair-sheet.ts) with every
// hairstyle as the rules draw it on the round head, to be painted over: an image per style and drawn view (frame 0 over the
// head, frame 1 behind the body), in grey (HAIR_KEY)
// where the style is in its hair colour. Images the sheet already has are kept, so nothing painted is overwritten.
// Usage: node scripts/hair-seed.mjs
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { sheets } from '../dev/sheet-plugin.ts';

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'engine', 'character', 'images');
const server = await createServer({ root, configFile: false, plugins: [sheets()], server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(path.join(root, p));
const { writeSheetFiles } = await load('scripts/sheet-files.mjs');
const { cropped, imgFromRows, nameOfCell, readSheet } = await load('engine/core/images.ts');
const { HEAD_FRAME } = await load('engine/core/puppet.ts');
const { sheetSource } = await load('dev/sheet-module.ts');

// hair-sheet.ts imports the sheet, so there must be one before the character code loads.
const png = path.join(dir, 'hair.png');
const images = {};
if (existsSync(png)) {
  const raw = await import('data:text/javascript,' + encodeURIComponent(sheetSource(png)));
  Object.assign(images, readSheet(raw.default, 'engine').images);
} else writeSheetFiles(dir, 'hair', 'game', [imgFromRows('hair-placeholder', 'game', [['a']], { a: 'grey' })]);

const { CATALOG } = await load('engine/character/catalog.ts');
const { HAIR_STYLES } = await load('engine/character/base.ts');
const { HAIR_KEY, HAIR_VIEWS, hairBase } = await load('engine/character/hair-sheet.ts');

const styles = [...HAIR_STYLES.map((s) => [s.id, s.make('hairBrown')]), ...CATALOG.filter((e) => e.slot === 'hair').map((e) => [e.id, e.item])];
let added = 0;
for (const [id, item] of styles) {
  // A style renamed in the image editor keeps its name: it is found by the hair id its view 0 image keeps.
  const base = hairBase(images, id);
  // A style already in the sheet is left as it is.
  if (images[`${base}-0`]) continue;
  // [view, over the head, behind the body]: the two layers of an image.
  const stamps = [
    [0, item.head?.front, item.headBehind?.front], [3, item.head?.back, item.headBehind?.back],
    ...Object.entries(HAIR_VIEWS).map(([v, k]) => [v, item.views?.[k]?.head, item.views?.[k]?.behind]),
  ];
  const blank = Array.from({ length: HEAD_FRAME.h }, () => Array(HEAD_FRAME.w).fill(null));
  for (const [view, head, behind] of stamps) {
    const name = `${base}-${view}`;
    if (!head || ![head, behind].some((st) => st?.some((row) => row.some(Boolean))) || images[name]) continue;
    // The hair's own colour becomes grey; anything else it has (a band) keeps its colour.
    const legend = {}, chars = new Map();
    const rows = (stamp) => stamp.map((row) => row.map((c) => {
      if (!c) return '.';
      const n = c.key === 'hairBrown' ? nameOfCell({ ...c, key: HAIR_KEY }) : nameOfCell(c);
      if (!chars.has(n)) { chars.set(n, String.fromCharCode(65 + chars.size)); legend[chars.get(n)] = n; }
      return chars.get(n);
    }).join(''));
    const img = imgFromRows(name, 'game', [rows(head), rows(behind ?? blank)], legend);
    if (Number(view) === 0) img.data = { name: item.name };
    images[name] = img;
    added++;
  }
}
// Beards (`<beard id>-<view>`): each view as the puppet draws it now on the game's default man's round head, the beard's own colour
// in grey. Bald, as in the game, where painted hair is not the puppet's: so the rule beard's ear masking is painted in.
const { drawCharacter } = await load('engine/core/puppet.ts');
const { AUTHORED, poseAt } = await load('engine/core/poses.ts');
const { wear } = await load('engine/character/base.ts');
const { defaultState, lookOf } = await load('engine/character/character.ts');
for (const entry of CATALOG.filter((e) => e.slot === 'beard')) {
  // Stubble, which the rule draws as a tint over the skin, is seeded as solid pixels to be dithered by hand.
  if (images[`${entry.id}-0`]) continue;
  const seen = {};
  for (const view of [0, 3, 4, 6, 7]) {
    const bald = { ...defaultState(), hair: null, frame: 'm', worn: { ...defaultState().worn, beard: null, hat: null } };
    drawCharacter(wear(lookOf(bald), entry.item), poseAt(AUTHORED.idle, 0), view, { seen: (item, stamp) => { if (item.slot === 'beard') seen[view] = stamp; } });
  }
  for (const [view, stamp] of Object.entries(seen)) {
    const legend = {}, chars = new Map();
    const lines = stamp.map((row) => row.map((c) => {
      if (!c) return '.';
      const n = nameOfCell(c.key === entry.colors[0] ? { ...c, key: HAIR_KEY } : c);
      if (!chars.has(n)) { chars.set(n, String.fromCharCode(65 + chars.size)); legend[chars.get(n)] = n; }
      return chars.get(n);
    }).join(''));
    // Frame 1, what hangs behind the body, left empty to paint.
    const img = imgFromRows(`${entry.id}-${view}`, 'game', [lines, lines.map((l) => '.'.repeat(l.length))], legend);
    if (view === '0') img.data = { name: entry.label };
    images[img.name] = img;
    added++;
  }
}
delete images['hair-placeholder'];
// Pivot on the head's anchor, then cropped as the image editor saves it. An image with no pivot yet is a whole head frame.
for (const [n, img] of Object.entries(images)) images[n] = img.points.foot ? img : cropped(img, 0, { x: HEAD_FRAME.ax, y: HEAD_FRAME.ay });
writeSheetFiles(dir, 'hair', 'game', Object.values(images));
console.log(`hair: ${added} images added, ${Object.keys(images).length} in all`);
await server.close();
