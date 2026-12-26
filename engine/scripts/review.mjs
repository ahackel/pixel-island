// Review sheet of real wardrobe characters: each in all eight facings standing, then walking side
// on, in 3/4 and face on. Loads the code through Vite, so a game's own sheets are read too. Usage: node scripts/review.mjs <out.png> [scale]
import { createServer } from 'vite';
import { sheets } from '../dev/sheet-plugin.ts';
import { writeSheet } from './sheet.mjs';

const root = new URL('..', import.meta.url).pathname;
const server = await createServer({ root, configFile: false, plugins: [sheets()], server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (path) => server.ssrLoadModule(root + path);
const { cleanState, lookOf, defaultState } = await load('engine/character/character.ts');
const { drawBody } = await load('engine/character/body-sprites.ts');
const { FACING_RING } = await load('engine/core/puppet.ts');
const { AUTHORED, STAND } = await load('engine/core/poses.ts');

// Characters as the wardrobe would save them: changes to the default survivor.
const CHARACTERS = [
  {},
  { state: { frame: 'f', skin: 'skinC', hair: 'recipe-hair-loose-0', hairColor: 'hairBlack' }, worn: { hat: 'hat-captain', tool: null, top: 'top-plain', bottom: 'bottom-skirt' } },
  { state: { build: 'sturdy', skin: 'skinA', hair: 'recipe-hair-tied-0', hairColor: 'hairRed' }, worn: { hat: 'hat-sailor', tool: 'sprite-axe-0', beard: 'beard-short' } },
];
// The body window and a margin, so swung tools still show.
const CELL = { w: 40, h: 56 };
const crop = (sprite) => ({ get: (x, y) => sprite.get(x + 12, y + 4) });

const rows = [];
for (const change of CHARACTERS) {
  const state = defaultState();
  Object.assign(state, change.state ?? {});
  Object.assign(state.worn, change.worn ?? {});
  const look = lookOf(cleanState(state));
  rows.push(FACING_RING.map((f) => crop(drawBody(look, STAND, f))));
  for (const f of [7, 0, 4]) rows.push(AUTHORED.walk.frames.map((pose, n) => crop(drawBody(look, pose, f, {}, 'walk', n))));
}
writeSheet(process.argv[2], rows, Number(process.argv[3] ?? 4), undefined, CELL);
await server.close();
