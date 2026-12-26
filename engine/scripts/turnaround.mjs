// Character turnaround for art tests: the default survivor in the eight facings round the clock
// (front right first), standing, at 1x and at 8x, with the palette
// as a .hex file (one colour per line, as Lospec and pixel-art generators read it).
// Usage: node scripts/turnaround.mjs [outDir=../art-test/character]
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';
import { sheets } from '../dev/sheet-plugin.ts';

const root = new URL('..', import.meta.url).pathname;
const out = path.resolve(process.argv[2] ?? path.join(root, '../art-test/character'));
const server = await createServer({ root, configFile: false, plugins: [sheets()], server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(root + p);
const { lookOf, defaultState } = await load('engine/character/character.ts');
const { drawBody } = await load('engine/character/body-sprites.ts');
const { FACING_RING, BODY_WINDOW: B } = await load('engine/core/puppet.ts');
const { AUTHORED } = await load('engine/core/poses.ts');
const { PALETTE } = await load('engine/core/palette.ts');
const { encodePng } = await load('shared/png.ts');

const state = defaultState();
state.worn.tool = null; // empty hands: a held tool only confuses an AI pass
const look = lookOf(state);
const rows = [AUTHORED.idle.frames[0]];
const used = new Set();

const colors = ['#000000']; // index 0 is transparent
function sheet(scale) {
  const w = B.w * 8 * scale, h = B.h * rows.length * scale, pixels = new Uint8Array(w * h);
  rows.forEach((pose, r) => FACING_RING.forEach((facing, c) => {
    const sprite = drawBody(look, pose, facing);
    for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) {
      const hex = sprite.get(B.x + x, B.y + y)?.toLowerCase();
      if (!hex) continue;
      used.add(hex);
      if (!colors.includes(hex)) colors.push(hex);
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++)
        pixels[((r * B.h + y) * scale + dy) * w + (c * B.w + x) * scale + dx] = colors.indexOf(hex);
    }
  }));
  return encodePng({ w, h, pixels, colors }, (b) => new Uint8Array(deflateSync(b)));
}

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'turnaround-1x.png'), sheet(1));
fs.writeFileSync(path.join(out, 'turnaround-8x.png'), sheet(8));
const all = new Set(Object.values(PALETTE).flatMap((t) => Object.values(t).map((h) => h.toLowerCase())));
fs.writeFileSync(path.join(out, 'palette.hex'), [...all].map((h) => h.slice(1)).join('\n') + '\n');
fs.writeFileSync(path.join(out, 'character-colours.hex'), [...used].map((h) => h.slice(1)).join('\n') + '\n');
console.log(`${out}: ${B.w}x${B.h} per frame, ${rows.length} rows x 8 facings, ${used.size} colours used of ${all.size}`);
await server.close();
