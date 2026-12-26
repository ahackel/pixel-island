// Converts the old picture formats into image sheets, once (docs/image-spec.md, Converting what exists). Each step reads
// the old files, writes the sheets and removes what it read; the engine keeps no reader of the old formats.
// Run from the game's root: node --import ./scripts/pixel-alias.mjs engine/scripts/to-sheets.mjs <step> [files]
// (steps: icons, faces, repack).
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { imgFromRows, readSheet } from '../engine/core/images.ts';
import { sheetSource } from '../dev/sheet-module.ts';
import { PAINT_LETTERS } from '../ui/theme.ts';
import { writeSheetFiles } from './sheet-files.mjs';

const engine = path.resolve(import.meta.dirname, '..');
const game = path.resolve(engine, '..');
const content = path.join(game, 'src', 'content');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** The images of a sheet already written, by name (none when there is no sheet yet). */
async function existing(dir, name) {
  const png = path.join(dir, `${name}.png`);
  if (!existsSync(png)) return {};
  const raw = await import('data:text/javascript,' + encodeURIComponent(sheetSource(png)));
  return readSheet(raw.default, 'engine').images;
}

/** Rows cut or padded to w by h, as the sheet has them. */
const fit = (rows, w, h) => Array.from({ length: h }, (_, y) => (rows[y] ?? '').padEnd(w, '.').slice(0, w));

/** The face roles: the letters of a face stamp and their names in the game palette. */
export const FACE_ROLES = { I: 'face.ink', C: 'face.eye', T: 'face.white', M: 'face.mouth', '%': 'face.skin-', e: 'face.brow', G: 'face.glasses' };

const STEPS = {
  /** The 9 by 9 icons: ui/icons.json and the game's src/content/icons.json. */
  icons() {
    for (const [file, dir] of [[path.join(engine, 'ui', 'icons.json'), path.join(engine, 'ui', 'images')], [path.join(content, 'icons.json'), path.join(content, 'images')]]) {
      if (!existsSync(file)) continue;
      const lib = read(file);
      const images = Object.entries(lib).map(([name, rows]) => imgFromRows(name, 'editor', [rows], PAINT_LETTERS));
      writeSheetFiles(dir, 'icons', 'editor', images, { grid: 9 });
      rmSync(file);
      console.log(`${path.relative(game, file)} -> ${path.relative(game, dir)}/icons.png (${images.length} icons)`);
    }
  },
  /** The eyes, mouths and brows (`face-shapes.json`, the engine's and a game's) into the `faces` sheets, in the face roles. */
  async faces() {
    const { EYE_STATES, MOODS, BROW_STATES, FACE_REGIONS, faceImage } = await import('../engine/character/base.ts');
    for (const [file, dir] of [[path.join(engine, 'engine', 'character', 'face-shapes.json'), path.join(engine, 'engine', 'character', 'images')], [path.join(content, 'face-shapes.json'), path.join(content, 'images')]]) {
      if (!existsSync(file)) continue;
      const shapes = read(file);
      const images = [];
      const add = (name, frames, [, , w, h]) => images.push(imgFromRows(name, 'game', frames.map((rows) => fit(rows ?? [], w, h)), FACE_ROLES));
      for (const [view, byShape] of Object.entries(shapes.eyes)) for (const [shape, states] of Object.entries(byShape)) add(faceImage('eyes', view, shape), EYE_STATES.map((s) => states[s]), FACE_REGIONS.eyes[view]);
      for (const [view, moods] of Object.entries(shapes.mouths)) add(faceImage('mouths', view), MOODS.map((m) => moods[m]), FACE_REGIONS.mouths[view]);
      for (const [view, byStyle] of Object.entries(shapes.brows)) for (const [style, states] of Object.entries(byStyle)) add(faceImage('brows', view, style), BROW_STATES.map((s) => states[s]), FACE_REGIONS.brows[view]);
      writeSheetFiles(dir, 'faces', 'game', images);
      rmSync(file);
      console.log(`${path.relative(game, file)} -> ${path.relative(game, dir)}/faces.png (${images.length} images)`);
    }
  },
  /** Writes sheets again as they are (the PNG's stored colours become the palette's current ones): give their PNGs. */
  async repack(...pngs) {
    for (const png of pngs) {
      const name = path.basename(png, '.png');
      const images = await existing(path.dirname(path.resolve(png)), name);
      const palette = Object.values(images)[0]?.palette ?? 'game';
      writeSheetFiles(path.dirname(path.resolve(png)), name, palette, Object.values(images), name === 'icons' ? { grid: 9 } : {});
      console.log(`${png}: ${Object.keys(images).length} images written again`);
    }
  },
};

const [step, ...args] = process.argv.slice(2);
if (!STEPS[step]) throw new Error(`no step ${step}: ${Object.keys(STEPS).join(', ')}`);
await STEPS[step](...args);
