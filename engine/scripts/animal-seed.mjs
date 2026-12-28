// Seeds a game's `animals` sheet with the parts of a four-legged preset (engine/animals/animal-sprites.ts), to be painted over:
// each cut from the animal as it is drawn, with what other parts hide of it from drawing it alone. Images the sheet already
// has are kept, so nothing painted is overwritten; delete one in the image editor to have it cut anew.
// Usage: node engine/scripts/animal-seed.mjs [preset] (from the game's folder)
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { sheets } from '../dev/sheet-plugin.ts';

const [id = 'dog'] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..'), dir = path.resolve('src/content/images');
// Drawing some parts only, and which part owns a pixel, are of no use outside this script: opened up here, not in animal.ts.
const swap = (code, from, to) => { assert.equal(code.split(from).length, 2, `animal.ts has changed, look for: ${from}`); return code.replace(from, to); };
const opened = {
  name: 'open-animal', enforce: 'pre',
  transform(code, file) {
    if (!file.endsWith('/animals/animal.ts')) return;
    code = swap(code, 'const model = build(a, poseAt(a, clip, frame));\n  if (facing', 'const model = build(a, poseAt(a, clip, frame)); if (probe.only) model.prims = model.prims.filter(probe.only);\n  if (facing');
    code = swap(code, 'const sprite = new AnimalSprite();\n', 'const sprite = new AnimalSprite(); probe.partAt = (x: number, y: number) => model.prims[owner[y * W + x]];\n');
    return `${code}\nexport const probe: any = {};\n`;
  },
};
const server = await createServer({ root, configFile: false, plugins: [opened, sheets()], server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(path.join(root, p));
const { drawAnimal, probe, ANIMAL_W: W, ANIMAL_H: H } = await load('engine/animals/animal.ts');
const { PRESETS } = await load('engine/animals/animal-presets.ts');
const { PALETTE } = await load('engine/core/palette.ts');
const { layersOf } = await load('engine/animals/animal-sprites.ts');
const { blankImg, colorOfName, cropped, readSheet } = await load('engine/core/images.ts');
const { writeSheetFiles } = await load('scripts/sheet-files.mjs');
const { sheetSource } = await load('dev/sheet-module.ts');

const preset = PRESETS.find((p) => p.id === id)?.animal;
assert(preset?.plan === 'quad', `no four-legged preset "${id}"`);
// No ragged fur: the people's outlines are clean.
const animal = { ...preset, fur: 0 };
const file = path.join(dir, 'animals.png');
const images = existsSync(file) ? readSheet((await import('data:text/javascript,' + encodeURIComponent(sheetSource(file)))).default, 'game').images : {};

/** The layer a piece of the animal is drawn in (animal-sprites.ts) in a clip: folded legs with the body, a bent head's ears with the head. */
function layerOf(p, clip, headOn) {
  const far = p.far && !headOn ? 'Far' : '';
  if (p.part === 'tail') return 'tail';
  if (p.part === 'ear') return clip === 'eat' ? 'head' : `ear${far}`;
  if (p.part === 'leg' || p.part === 'foot') {
    const kind = p.c[2] < 0 ? 'hind' : 'front';
    return clip === 'lie' || (clip === 'sit' && kind === 'hind') ? 'body' : kind + far;
  }
  return p.part === 'head' || p.part === 'muzzle' ? 'head' : 'body';
}
/** Each part: its layer, and the frames it is cut from. */
const PARTS = {
  body: ['body', ['idle', 0]], 'body-sit': ['body', ['sit', 0]], 'body-lie': ['body', ['lie', 0]], 'body-eat': ['body', ['eat', 0]],
  head: ['head', ['idle', 0], ['idle', 10]], 'head-eat': ['head', ['eat', 0]], ear: ['ear', ['idle', 0]], earfar: ['earFar', ['idle', 0]],
  tail: ['tail', ['idle', 0]], hind: ['hind', ['idle', 0]], front: ['front', ['idle', 0]],
};
/** The paw is a leg's lowest rows; the leg reaches one row under it, so no gap opens between them. */
const PAW = 2;

/** A layer's pixels on a frame, `[x, y, hex]`: those seen, and those only layers laid over it hide. */
function cut(layer, clip, n, view) {
  const headOn = view === 4 || view === 6, order = layersOf(view, clip), layerAt = (p) => layerOf(p, clip, headOn);
  // Of a pair seen head on, the near one is painted and the other mirrored from it.
  const mine = (p) => layerAt(p) === layer && !(p.far && headOn && ['hind', 'front', 'ear'].includes(layer));
  probe.only = mine;
  const alone = drawAnimal(animal, clip, n, view).sprite;
  // Whole again; the standing frame first, as the engine keeps the eyes' places from the last one drawn.
  probe.only = null;
  drawAnimal(animal, 'idle', 0, view);
  const all = drawAnimal(animal, clip, n, view).sprite, out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = probe.partAt(x, y), hex = p && mine(p) ? all.get(x, y) : p && order.indexOf(layerAt(p)) > order.indexOf(layer) ? alone.get(x, y) : null;
    if (hex) out.push([x, y, hex]);
  }
  return out;
}
// ---- painted as the people are (character/images): calm flat colours, a soft shade one pixel wide down the sides and along the
// bottom, a little light on the crown as on their hair, a shadow under the chin.
const at = (x, y) => y * W + x;
/** The people's tones for the animal's roles; a coat in white is their cream, which is never as hard as white on grey. */
const PAINT = { white: ['cream+', 'warm+', 'cream+'], tan: ['tan', 'skin-', 'skin'] };
/** A far leg wholly in the coat's shade, as the people's is; the cream's own next tone would hardly show. */
const FAR = { 'cream+': 'warm+', 'warm+': 'warm' };
const tones = (key) => PAINT[key] ?? [key, `${key}-`, `${key}+`];
/** Which of the animal's colours a drawn hex is of. */
const keyOf = new Map(Object.values(animal.colors).flatMap((key) => Object.values(PALETTE[key]).map((hex) => [hex, key])));
const INK = PALETTE.ink.base;

/** A cut part painted: a map of colour names by pixel. `eyes`: where the open eyes are, for the blinking frame too. */
function paint(part, pixels, eyes, blink) {
  const key = new Map(pixels.map(([x, y, hex]) => [at(x, y), keyOf.get(hex) ?? null])), has = (x, y) => key.has(at(x, y));
  for (const { x, y } of blink ? [] : eyes) for (const Y of [y - 1, y]) key.set(at(x, Y), null);
  // Eyes and cheeks take the coat round them first.
  for (const [k, v] of key) if (!v) key.set(k, [k - 1, k + 1, k - W, k + W, k - 2, k + 2].map((q) => key.get(q)).find((q) => q && q !== animal.colors.nose) ?? animal.colors.fur);
  // No line of the people is a single pixel wide.
  if (part === 'tail') for (const [x, y] of pixels) if (!has(x + 1, y)) key.set(at(x + 1, y), 'tail-');
  const out = new Map(), leg = part === 'hind' || part === 'front', crown = part.startsWith('head') || part.startsWith('ear');
  for (const [k, v] of key) {
    const x = k % W, y = (k - x) / W;
    if (v === animal.colors.nose) { out.set(k, v); continue; }
    if (part === 'tail') { out.set(k, tones(animal.colors.fur)[v === 'tail-' ? 1 : 0]); continue; }
    const [base, shade, light] = tones(v);
    let above = 0;
    while (above < 4 && has(x, y - above - 1)) above++;
    const side = leg ? !has(x + 1, y) : !has(x - 1, y) || !has(x + 1, y);
    const edge = (side && above > 0) || (!leg && !has(x, y + 1));
    // A broken streak of light, as on hair: under the top edge, not on it.
    const lit = crown && above === 2 && has(x - 2, y) && has(x + 2, y) && x % 4 !== 3;
    // The belly turns under softly.
    const under = part.startsWith('body') && v === 'white' && (!has(x, y + 2) || !has(x, y + 3));
    out.set(k, edge ? shade : lit ? light : under ? 'cream' : base);
  }
  for (const { x, y } of eyes) {
    if (blink) out.set(at(x, y), tones(key.get(at(x, y)) ?? animal.colors.third)[1]);
    else for (const Y of [y - 1, y]) out.set(at(x, Y), 'ink');
  }
  // A leg reaches a pixel up over the body, so a lifted one does not come off it.
  if (leg) for (const k of [...key.keys()]) if (!key.has(k - W)) out.set(k - W, tones(key.get(k))[0]);
  // The chin's shadow on what lies under it.
  if (part === 'head') for (const [k] of key) if (!key.has(k + W) && has(k % W - 1, (k - (k % W)) / W) && has(k % W + 1, (k - (k % W)) / W)) out.set(k + W, 'role.shadow');
  return out;
}
/** The open eyes of a cut head, two pixels tall in the nose's black: the lower pixel of each. */
function eyesOf(pixels) {
  const ink = new Set(pixels.filter((p) => p[2] === INK).map(([x, y]) => at(x, y)));
  return [...ink].filter((k) => !ink.has(k + W) && ink.has(k - W)).map((k) => ({ x: k % W, y: Math.floor(k / W) }));
}
function image(name, frames) {
  const colors = [{ hex: '#000000' }], img = blankImg(name, W, H, frames.length, 'game', colors);
  frames.forEach((pixels, f) => pixels.forEach((color, k) => {
    let i = colors.findIndex((c) => c.name === color);
    if (i < 0) i = colors.push({ hex: colorOfName('game', color), name: color }) - 1;
    img.px[Math.floor(k / W) * W * frames.length + f * W + (k % W)] = i;
  }));
  img.data = { x: 0, y: 0, ...(/-(hind|front)(paw)?-/.test(name) ? { far: FAR } : {}) };
  const { points, ...rest } = cropped(img);
  return { ...rest, points: {} };
}

const added = [];
const add = (part, view, frames) => {
  const name = `${id}-${part}-${view}`;
  if (images[name] || !frames[0].size) return;
  images[name] = image(name, frames);
  added.push(name);
};
for (const view of [0, 3, 4, 6, 7]) for (const [part, [layer, ...from]] of Object.entries(PARTS)) {
  // Head on, the other ear is this one mirrored.
  if (part === 'earfar' && (view === 4 || view === 6)) continue;
  const isLeg = part === 'hind' || part === 'front', cuts = from.map(([clip, n]) => cut(layer, clip, n, view)), eyes = eyesOf(cuts[0]);
  const frames = cuts.map((pixels, f) => paint(part, pixels, eyes, f > 0)), row = ([k]) => Math.floor(k / W);
  if (!isLeg) { add(part, view, frames); continue; }
  const sole = Math.max(...[...frames[0]].map(row));
  add(part, view, [new Map([...frames[0]].filter((p) => row(p) <= sole - PAW + 1))]);
  add(`${part}paw`, view, [new Map([...frames[0]].filter((p) => row(p) > sole - PAW))]);
}
if (added.length) writeSheetFiles(dir, 'animals', 'game', Object.values(images));
console.log(added.length ? `Added ${added.length}: ${added.join(', ')}` : 'Nothing to add');
await server.close();
