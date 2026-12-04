// The bare body (slim build, no items, no face, no hair) in every frame of every clip and the five drawn views,
// deduplicated: which distinct sprites cover all directions and movements. Writes sprites.json beside it.
import fs from 'node:fs';
const { createServer } = await import('/Users/andreas/Projects/pixel-island/node_modules/vite/dist/node/index.js');
const game = '/Users/andreas/Projects/pixel-island';
const server = await createServer({ root: game, configFile: game + '/vite.config.ts', server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(game + '/engine/' + p);
const { lookOf, defaultState } = await load('engine/character/character.ts');
const { drawCharacter, BODY_WINDOW: B } = await load('engine/core/puppet.ts');
const { AUTHORED } = await load('engine/core/poses.ts');
const VIEWS = { 0: 0, 3: 3, S: 4, N: 6, E: 7 };
const colors = [], ci = (c) => (colors.includes(c) ? colors : (colors.push(c), colors)).indexOf(c);
const out = { colors, frames: {} };
for (const frame of ['m', 'f']) {
  const s = defaultState();
  Object.assign(s, { skin: 'skinB', build: 'slim', frame, hair: null, beard: null, glasses: null });
  s.worn = Object.fromEntries(Object.keys(s.worn).map((k) => [k, null]));
  const l = lookOf(s);
  const look = { ...l, body: undefined, items: [], glasses: undefined, faces: { neutral: [] }, views: Object.fromEntries(Object.entries(l.views ?? {}).map(([v, o]) => [v, { ...o, faces: { neutral: [] } }])) };
  const seen = {}; // per view: picture -> index
  const clips = [];
  for (const [name, clip] of Object.entries(AUTHORED)) {
    const row = { name, frames: clip.frames.length, lie: !!clip.frames[0].lie, views: {} };
    for (const [v, facing] of Object.entries(VIEWS)) {
      seen[v] ??= new Map();
      // Lying is the standing figure in view 0 (or 3, from behind) turned a quarter: only those two are pictures of their own.
      if (row.lie && typeof facing === 'number' && facing > 3) continue;
      row.views[v] = clip.frames.map((pose) => {
        const sp = drawCharacter(look, { ...pose, lie: false }, facing);
        const px = [];
        for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) { const c = sp.get(B.x + x, B.y + y); px.push(c ? ci(c) + 1 : 0); }
        const key = px.join(',');
        if (!seen[v].has(key)) seen[v].set(key, { i: seen[v].size, px, from: `${name} ${clip.frames.indexOf(pose) + 1}`, lie: row.lie });
        return seen[v].get(key).i;
      });
    }
    clips.push(row);
  }
  out.frames[frame] = { clips, sprites: Object.fromEntries(Object.entries(seen).map(([v, m]) => [v, [...m.values()].map(({ px, from, lie }) => ({ px: rle(px), from, lie }))])) };
  console.log(frame, Object.entries(seen).map(([v, m]) => `${v}:${m.size}`).join(' '));
  for (const c of clips) console.log(' ', c.name.padEnd(8), c.frames, c.lie ? 'lie' : '', Object.entries(c.views).map(([v, f]) => `${v}:${new Set(f).size}`).join(' '));
}
function rle(px) { const o = []; for (const p of px) { if (o.length && o.at(-2) === p) o[o.length - 1]++; else o.push(p, 1); } return o; }
fs.writeFileSync(game + '/art-test/draw-steps/sprites.json', JSON.stringify(out));
console.log(fs.statSync(game + '/art-test/draw-steps/sprites.json').size);
await server.close();
