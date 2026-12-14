// Seeds a game's `body-parts` sheet with rig pieces (engine/character/bone-rig.ts) for a build, to be painted over: upper and
// lower limb, hand and foot, each cut from the build's idle limb sprite of a view (`legs-slim-0-idle`), the pixels nearest its bone on the nearer limb and, so the
// two pieces overlap where a bend would open a gap, those of the other piece within JOIN of the elbow or knee. Its rest bone is the
// baked rig's idle one (bone-rig.ts). Images the sheet already has are kept, so nothing painted is overwritten.
// Usage: node scripts/rig-seed.mjs <content dir> [build]   (e.g. node engine/scripts/rig-seed.mjs src/content slim, from a game)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { sheets } from '../dev/sheet-plugin.ts';

const [content, build = 'slim'] = process.argv.slice(2);
if (!content) throw new Error('Usage: node scripts/rig-seed.mjs <content dir> [build]');
const root = path.resolve(import.meta.dirname, '..');
const dir = path.resolve(content, 'images');
const server = await createServer({ root, configFile: false, plugins: [sheets()], server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(path.join(root, p));
const { writeSheetFiles } = await load('scripts/sheet-files.mjs');
const { picture, readSheet } = await load('engine/core/images.ts');
const { BODY_WINDOW } = await load('engine/core/puppet.ts');
const { RIG_PIECES, rigPieceName } = await load('engine/character/bone-rig.ts');
const { sheetSource } = await load('dev/sheet-module.ts');

const raw = await import('data:text/javascript,' + encodeURIComponent(sheetSource(path.join(dir, 'body-parts.png'))));
const { images, palette } = readSheet(raw.default, 'game');
const rig = JSON.parse(readFileSync(path.resolve(content, 'body-rig.json'), 'utf8'));
const added = [], JOIN = 2;
for (const view of [0, 3, 4, 6, 7]) {
  const idle = rig.baked[build]?.[view]?.clips.idle?.[0];
  if (!idle?.j) continue;
  for (const kind of ['arm', 'leg']) {
    const src = images[`${kind}s-${build}-${view}-idle`];
    if (!src) continue;
    // The nearer limb is the one the rig lays last.
    const letter = kind === 'arm' ? 'a' : 'l', near = idle.o.indexOf(letter.toUpperCase()) > idle.o.indexOf(letter) ? 'R' : 'L';
    // The nearer limb first, so it keeps the pixels where both limbs' bones lie on one another (side on).
    const bones = [near, near === 'L' ? 'R' : 'L'].flatMap((side) => [0, 1].map((i) => ({ side, from: i, a: idle.j[`${kind}${side}`][i], b: idle.j[`${kind}${side}`][i + 1] })));
    const far = (x, y, { a, b }) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, k = l2 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
      return (x - a[0] - k * dx) ** 2 + (y - a[1] - k * dy) ** 2;
    };
    const ox = BODY_WINDOW.x + (Number(src.data.x) || 0), oy = BODY_WINDOW.y + (Number(src.data.y) || 0), p = picture(src, 0);
    for (const r of RIG_PIECES.filter((q) => q.kind === kind)) {
      const name = rigPieceName(r.id, build, view);
      if (images[name]) continue;
      // The lower bone ends at the wrist or ankle: past it the hand or foot, which overlaps JOIN back up the limb.
      const j = idle.j[`${kind}${near}`], low = Math.hypot(j[2][0] - j[1][0], j[2][1] - j[1][1]) || 1;
      const mine = (x, y) => {
        const X = ox + x + 0.5, Y = oy + y + 0.5, best = bones.reduce((m, o) => (far(X, Y, o) < far(X, Y, m) ? o : m));
        if (best.side !== near) return false;
        const atKnee = Math.hypot(X - j[1][0], Y - j[1][1]) <= JOIN;
        const along = ((X - j[1][0]) * (j[2][0] - j[1][0]) + (Y - j[1][1]) * (j[2][1] - j[1][1])) / low ** 2;
        if (r.from === 0) return best.from === 0 || atKnee;
        if (r.from === 1) return (best.from === 1 && along < 1) || (best.from === 0 && atKnee);
        return best.from === 1 && along >= 1 - JOIN / low;
      };
      const kept = [];
      for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (p.get(x, y) && mine(x, y)) kept.push([x, y]);
      if (!kept.length) continue;
      const x0 = Math.min(...kept.map((k) => k[0])), y0 = Math.min(...kept.map((k) => k[1]));
      const w = Math.max(...kept.map((k) => k[0])) - x0 + 1, h = Math.max(...kept.map((k) => k[1])) - y0 + 1, px = new Uint8Array(w * h);
      for (const [x, y] of kept) px[(y - y0) * w + x - x0] = src.px[y * src.w + x];
      images[name] = { ...src, name, w, h, frames: 1, fps: 0, px, points: {},
        data: { x: (Number(src.data.x) || 0) + x0, y: (Number(src.data.y) || 0) + y0, side: near } };
      added.push(name);
    }
  }
}
if (added.length) writeSheetFiles(dir, 'body-parts', palette, Object.values(images));
console.log(added.length ? `Added ${added.join(', ')}` : 'Nothing to add');
await server.close();
