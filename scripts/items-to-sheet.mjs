// Converted the game's item pictures (letter rows and hex legends in things.ts, fire.ts, fishing.ts and pictures.ts,
// and the pictures code built: the blanket's stripes, the raft, the cave mouth, the campfire's frames, the fish and crab
// in the bag) into the `items` sheet, once (engine/docs/image-spec.md, Converting what exists, step 2). Kept for the
// record; the code it read is gone. Ran as: node scripts/items-to-sheet.mjs
import path from 'node:path';
import { createServer } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const load = (m) => vite.ssrLoadModule(m);
const { imgFromRows } = await load('/engine/engine/core/images.ts');
const { PALETTE } = await load('/engine/engine/core/palette.ts');
const { writeSheetFiles } = await import('../engine/scripts/sheet-files.mjs');
const P = await load('/src/pictures.ts');
const T = await load('/src/things.ts');
const F = await load('/src/fire.ts');
const { FLAMES, FLAME_GLOW } = await load('/engine/engine/world/flame.ts');

// A colour that is exactly a palette tone becomes that name; any other stays a free colour.
const NAMES = new Map();
for (const [key, r] of Object.entries(PALETTE)) for (const [tone, s] of [['base', ''], ['shade', '-'], ['light', '+']]) if (!NAMES.has(r[tone].toLowerCase())) NAMES.set(r[tone].toLowerCase(), key + s);
const nameOf = (hex) => NAMES.get(hex.toLowerCase()) ?? hex.toLowerCase();
const legendOf = (colors) => Object.fromEntries(Object.entries(colors).map(([ch, hex]) => [ch, nameOf(hex)]));

const images = [];
/** An image from rows, its points and data. */
function add(name, frames, colors, points = {}, data = {}) {
  const img = imgFromRows(name, 'game', frames, legendOf(colors));
  img.points = points;
  img.data = data;
  images.push(img);
  return img;
}
/** A picture as rows, read pixel by pixel. */
function rowsOfPicture(pic, w, h) {
  const colors = {}, letters = new Map();
  const rows = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    const c = pic.get(x, y);
    if (!c) return '.';
    if (!letters.has(c)) { const ch = String.fromCharCode(65 + letters.size); letters.set(c, ch); colors[ch] = c; }
    return letters.get(c);
  }).join(''));
  return { rows, colors };
}

const BAG = { fire: 'torch', fishSoup: 'fish-soup' };
const PICK = P.PICK_NEAR;
for (const [item, r] of Object.entries(P.BAG_PICTURES)) {
  const name = BAG[item] ?? item;
  const points = r.fx ? { fx: { x: r.fx.x, y: r.fx.y } } : {};
  const data = { ...(r.fx ? { fx: r.fx.system } : {}), ...(PICK[item] ? { pick: PICK[item] } : {}) };
  add(name, [r.rows], r.colors, points, data);
}
// On the ground the coconut and the stick stand on their own feet.
images.find((i) => i.name === 'coconut').points.foot = { x: 3, y: 5 };
images.find((i) => i.name === 'wood').points.foot = { x: 6, y: 3 };
add('raft-icon', [P.questPicture('raft').rows], P.questPicture('raft').colors);
// Pictures code built, baked.
const spot = { i: 0, j: 0 };
const blanket = T.blanketThing(spot);
const b = rowsOfPicture(blanket.picture, blanket.w, blanket.h);
add('blanket', [b.rows], b.colors);
for (const s of [1, 2, 3]) {
  const t = T.raftThing(s, spot);
  const r = rowsOfPicture(t.picture, t.w, t.h);
  add(`raft-${s}`, [r.rows], r.colors);
}
const mouth = T.mouthThing(spot);
const m = rowsOfPicture(mouth.picture, mouth.w, mouth.h);
add('cave-mouth', [m.rows], m.colors, { foot: mouth.foot });
// The campfire: one frame per frame of the flame.
const fires = FLAMES.map((_, f) => F.campfireThing(spot, f * 140));
const fireRows = fires.map((t) => rowsOfPicture(t.picture, t.w, t.h));
const fireColors = {};
const fireFrames = fireRows.map((r) => r.rows.map((row) => [...row].map((ch) => {
  if (ch === '.') return '.';
  const hex = r.colors[ch];
  let k = Object.keys(fireColors).find((c) => fireColors[c] === hex);
  if (!k) fireColors[(k = String.fromCharCode(97 + Object.keys(fireColors).length))] = hex;
  return k;
}).join('')));
add('campfire', fireFrames, fireColors, { foot: fires[0].foot, fx: { x: FLAME_GLOW.x + 1, y: FLAME_GLOW.y } }, { fx: 'campfire' });
// The axe and the hammer held upright in one hand: the wardrobe's tool letters (W wood, w its shade, S the head, s its shade).
const heldRows = {
  'axe-held': [['...SSS.', '...SSSS', '...WSS.', ...Array.from({ length: 11 }, (_, y) => (y === 10 ? '...w...' : '...W...'))], { S: 'stone', s: 'stone-', W: 'wood', w: 'wood-' }],
  'hammer-held': [['.SSSSS.', 'SSSSSSs', '.ssWss.', ...Array.from({ length: 8 }, (_, y) => (y === 7 ? '...w...' : '...W...'))], { S: 'steel', s: 'steel-', W: 'wood', w: 'wood-' }],
};
for (const [name, [rows, legend]] of Object.entries(heldRows)) {
  const img = imgFromRows(name, 'game', [rows], legend);
  img.data = { hold: 'pole' };
  images.push(img);
}

writeSheetFiles(path.join(root, 'src', 'content', 'images'), 'items', 'game', images);
console.log(`items: ${images.length} images`);
await vite.close();
