// Seeds the engine's `hair` sheet (engine/character/images/hair.png, read by engine/character/hair-sheet.ts) with every
// hairstyle as the rules draw it, to be painted over: an image per style, head shape and drawn view, in grey (HAIR_KEY) where
// the style is in its hair colour. A head shape other than the round one gets the round head's hair refitted to its skull
// (base.ts headItemFor), the start for retouching. Images the sheet already has are kept, so nothing painted is overwritten.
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
const { HAIR_STYLES, HEAD_SHAPES, headItemFor } = await load('engine/character/base.ts');
const { HAIR_KEY, HAIR_VIEWS } = await load('engine/character/hair-sheet.ts');

const styles = [...HAIR_STYLES.map((s) => [s.id, s.make('hairBrown')]), ...CATALOG.filter((e) => e.slot === 'hair').map((e) => [e.id, e.item])];
let added = 0;
for (const [id, round] of styles) for (const head of HEAD_SHAPES) {
  const item = headItemFor(round, 'skinB', head);
  const stamps = [
    [0, '', item.head?.front], [0, '-back', item.headBehind?.front], [3, '', item.head?.back], [3, '-back', item.headBehind?.back],
    ...Object.entries(HAIR_VIEWS).flatMap(([v, k]) => [[v, '', item.views?.[k]?.head], [v, '-back', item.views?.[k]?.behind]]),
    ...[[0, 0], [3, 3], [7, 'E']].flatMap(([v, k]) => [[v, '-left', item.left?.[k]?.head], [v, '-left-back', item.left?.[k]?.behind]]),
  ];
  for (const [view, kind, stamp] of stamps) {
    const name = `hair-${id}-${head}-${view}${kind}`;
    if (!stamp || !stamp.some((row) => row.some(Boolean)) || images[name]) continue;
    // The hair's own colour becomes grey; anything else it has (a band) keeps its colour.
    const legend = {}, chars = new Map();
    const rows = stamp.map((row) => row.map((c) => {
      if (!c) return '.';
      const n = c.key === 'hairBrown' ? nameOfCell({ ...c, key: HAIR_KEY }) : nameOfCell(c);
      if (!chars.has(n)) { chars.set(n, String.fromCharCode(65 + chars.size)); legend[chars.get(n)] = n; }
      return chars.get(n);
    }).join(''));
    const img = imgFromRows(name, 'game', [rows], legend);
    if (view === 0 && !kind) img.data = { name: round.name };
    images[name] = img;
    added++;
  }
}
delete images['hair-placeholder'];
// Pivot on the head's anchor, then cropped as the image editor saves it. An image with no pivot yet is a whole head frame.
for (const [n, img] of Object.entries(images)) images[n] = img.points.foot ? img : cropped(img, 0, { x: HEAD_FRAME.ax, y: HEAD_FRAME.ay });
writeSheetFiles(dir, 'hair', 'game', Object.values(images));
console.log(`hair: ${added} images added, ${Object.keys(images).length} in all`);
await server.close();
