// Converts the old picture formats into image sheets, once (docs/image-spec.md, Converting what exists). Each step reads
// the old files, writes the sheets and removes what it read; the engine keeps no reader of the old formats.
// Run from the game's root: node --import ./scripts/pixel-alias.mjs engine/scripts/to-sheets.mjs <step>...
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { imgFromRows } from '../engine/core/images.ts';
import { PAINT_LETTERS } from '../ui/theme.ts';
import { writeSheetFiles } from './sheet-files.mjs';

const engine = path.resolve(import.meta.dirname, '..');
const game = path.resolve(engine, '..');
const content = path.join(game, 'src', 'content');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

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
};

for (const step of process.argv.slice(2)) {
  if (!STEPS[step]) throw new Error(`no step ${step}: ${Object.keys(STEPS).join(', ')}`);
  await STEPS[step]();
}
