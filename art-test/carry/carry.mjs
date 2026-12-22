// Art test: can paint be carried through the 3D body? Draws a dressed character (1) in views nobody painted, from the two
// diagonal paintings alone, beside the hand-painted ones, and (2) through the walk, beside the game's bone rig.
// Prototype only: nothing in the game or the engine uses it. Usage, from the game's root: node art-test/carry/carry.mjs [out dir]
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const root = path.resolve(import.meta.dirname, '../..'), out = path.resolve(process.argv[2] ?? import.meta.dirname);
const server = await createServer({
  root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false },
  // The mesh's posing and rasterising are private to the engine: exposed here only.
  plugins: [{ name: 'expose', enforce: 'pre', transform: (code, id) => (id.endsWith('/character/mesh-body.ts') ? `${code}\nexport { posedMesh, rasterise };` : null) }],
});
const load = (p) => server.ssrLoadModule(path.join(root, 'engine', p));
const { posedMesh, rasterise, FACING_ANGLE } = await load('engine/character/mesh-body.ts');
const { BODY_PARTS } = await load('engine/character/primitives.ts');
const { bakeShape } = await load('engine/character/body-bake.ts');
const { bakedAt, DEFAULT_TYPE, drawBody } = await load('engine/character/body-sprites.ts');
const { dressedImg, fromClothes, clothKey } = await load('engine/character/garments.ts');
const { sheet, picture } = await load('engine/core/images.ts');
const { PALETTE } = await load('engine/core/palette.ts');
const { AUTHORED, STAND } = await load('engine/core/poses.ts');
const { SPRITE_W: W, SPRITE_H: H, BODY_WINDOW: B } = await load('engine/core/puppet.ts');
const { lookOf, defaultState } = await load('engine/character/character.ts');
const { encodePng } = await load('shared/png.ts');

// ---- the character: a striped sweater (its trim shows where paint lands) and trousers
const state = defaultState();
state.wear = 0; state.hair = 'short'; state.colors = { ...state.colors, top: { navy: 'red' } };
state.worn = { ...state.worn, top: 'parts-sweater-1', bottom: 'sprite-everyday-bottoms-0', shoes: null, hat: null, beard: null, tool: null };


const look = lookOf(state), shape = bakeShape('slim'), find = (n) => sheet('body-parts').images[n];
const worn = look.items.filter((i) => i.parts);
console.log('worn', worn.map((i) => JSON.stringify(i.parts)).join(' '));

const PIECE = { torso: ['torso'], upperArm: ['upperArm'], forearm: ['forearm'], hand: ['hand', 'thumb'], thigh: ['thigh'], shin: ['shin'], foot: ['foot'] };
const pieceOfPart = BODY_PARTS.map((p) => Object.keys(PIECE).find((k) => PIECE[k].includes(p)));
const REST = AUTHORED.idle.frames[0];

/** A view's painting of a piece, dressed, as sprite pixels, with how it lies on the mesh. */
function painting(piece, view) {
  const name = `${piece}-slim${piece === 'torso' ? '-m' : ''}-${view}`, img = dressedImg(find(name), name, worn, fromClothes);
  if (!img) return null;
  const p = picture(img, 0), ox = B.x + (Number(img.data.x) || 0), oy = B.y + (Number(img.data.y) || 0), px = new Map();
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const c = p.get(x, y); if (c) px.set((oy + y) * W + ox + x, c); }
  const side = piece === 'torso' ? null : img.data.side === 'L' ? 'L' : 'R';
  // Lined up by the middles of the two silhouettes: a painting may sit a pixel or two off the mesh.
  const mesh = [];
  rasterise(REST, FACING_ANGLE[view], shape, 8, true, new Set(PIECE[piece]), 1, { x: 0, y: 0, w: W, h: H }, (at) => mesh.push(at), side ?? undefined);
  const box = (list) => { const xs = list.map((i) => i % W), ys = list.map((i) => Math.floor(i / W)); return [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1]; };
  return { px, side, angle: FACING_ANGLE[view], from: box(mesh), to: box([...px.keys()]) };
}
/** The painting's pixel at a point of the mesh's own picture, stretched from the mesh's box to the painting's; the nearest where it is empty. */
function sample(s, x, y) {
  const [a0, a1, b0, b1] = s.from, [c0, c1, d0, d1] = s.to;
  const u = Math.floor(c0 + ((x - a0) / (a1 - a0)) * (c1 - c0)), v = Math.floor(d0 + ((y - b0) / (b1 - b0)) * (d1 - d0));
  for (let r = 0; r < 6; r++) {
    let best = null, bd = Infinity;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const c = s.px.get((v + j) * W + u + i), d = i * i + j * j * 1.5;
      if (c && d < bd) { best = c; bd = d; }
    }
    if (best) return best;
  }
  return null;
}
const dotN = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const down = (hex) => {
  const key = hex.length === 9 ? clothKey(hex) : 'skinB';
  const r = key && PALETTE[key], h = hex.slice(0, 7).toLowerCase();
  return !r ? h : h === r.light.toLowerCase() ? r.base : r.shade;
};

// ---- drafts: a cloth part's image in a view nobody painted, on the body piece painted there
const boxOf = (keys) => { const xs = keys.map((i) => i % W), ys = keys.map((i) => Math.floor(i / W)); return [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1]; };
const pixels = (img) => { const m = new Map(), st = img.w * img.frames, ox = B.x + (Number(img.data.x) || 0), oy = B.y + (Number(img.data.y) || 0); for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.px[y * st + x]) m.set((oy + y) * W + ox + x, img.px[y * st + x]); return m; };
const across = ([a0, a1, b0, b1], [c0, c1, d0, d1], x, y) => [c0 + ((x - a0) / (a1 - a0)) * (c1 - c0), d0 + ((y - b0) / (b1 - b0)) * (d1 - d0)];
const meshHits = (piece, side, angle) => { const hits = new Map(); rasterise(REST, angle, shape, 8, true, new Set(PIECE[piece]), 1, { x: 0, y: 0, w: W, h: H }, (i, _l, _p, _d, _f, t, w0, w1, w2) => hits.set(i, { t, w: [w0, w1, w2] }), side ?? undefined); return hits; };
const nearest = (map, x, y) => { let b = null, bd = Infinity; for (const [i, v] of map) { const d = (i % W + 0.5 - x) ** 2 + (Math.floor(i / W) + 0.5 - y) ** 2; if (d < bd) { bd = d; b = v; } } return b; };
const span = (map, y) => { const xs = [...map.keys()].filter((i) => Math.floor(i / W) === y).map((i) => i % W); return xs.length ? [Math.min(...xs), Math.max(...xs)] : null; };
/** Draft of `set`'s `part` on body image `body` (`torso-slim-m-4`), read off its paintings in `views`. */
function draft(name, body, piece, view, views) {
  const bodyImg = find(body), side = piece === 'torso' ? null : bodyImg.data.side === 'L' ? 'L' : 'R', onto = pixels(bodyImg), hits = meshHits(piece, side, FACING_ANGLE[view]);
  const tMesh = boxOf([...hits.keys()]), tBox = boxOf([...onto.keys()]), sources = [];
  for (const v of views) {
    const at = (n) => n.replace(/-\d$/, `-${v}`), cloth = fromClothes(at(name)), b = find(at(body));
    if (!cloth || !b) continue;
    const s = piece === 'torso' ? null : b.data.side === 'L' ? 'L' : 'R', px = pixels(cloth), on = pixels(b);
    for (const mirror of [false, true]) {
      if (s && (s === side) === mirror) continue; // the other limb is seen in the mirrored picture only
      const angle = mirror ? (360 - FACING_ANGLE[v]) % 360 : FACING_ANGLE[v];
      sources.push({ mirror, px, on, img: cloth, box: boxOf([...on.keys()]), from: boxOf([...meshHits(piece, s, FACING_ANGLE[v]).keys()]), m: posedMesh(REST, angle, shape, 8) });
    }
  }
  if (!sources.length) return undefined;
  const out = new Map(), read = (x, y) => {
    const h = nearest(hits, ...across(tBox, tMesh, x + 0.5, y + 0.5)), e = [0, 1, 2];
    let best = 0, most = -Infinity;
    for (const s of sources) {
      const t = s.m.mesh.tris[h.t], n = e.map((q) => e.reduce((a, k) => a + h.w[k] * s.m.normals[t[k]][q], 0)), facing = dotN(n, s.m.toViewer) / (Math.hypot(...n) || 1);
      if (facing <= most) continue;
      const [sx, sy] = e.slice(0, 2).map((q) => e.reduce((a, k) => a + h.w[k] * s.m.screen[t[k]][q], 0)), [u, v] = across(s.from, s.box, s.mirror ? 65 - sx : sx, sy).map(Math.floor);
      most = facing;
      // Just past the body's outline: the nearest pixel of the body there.
      let q = v * W + u;
      if (!s.on.has(q)) { let bd = Infinity; for (const i of s.on.keys()) { const d = (i % W - u) ** 2 + 2 * (Math.floor(i / W) - v) ** 2; if (d < bd) { bd = d; q = i; } } }
      best = s.px.get(q) ?? 0;
    }
    return best;
  };
  for (const i of onto.keys()) { const c = read(i % W, Math.floor(i / W)); if (c) out.set(i, c); }
  // Cloth standing off the body: as far, row by row, as it does in every painting on both sides (one side alone may be the
  // painting's own, such as the cloth between the legs).
  for (let y = tBox[2]; y < tBox[3]; y++) {
    const t = span(onto, y);
    if (!t) continue;
    const off = Math.min(...sources.flatMap((s) => {
      const row = Math.floor(s.box[2] + ((y + 0.5 - tBox[2]) / (tBox[3] - tBox[2])) * (s.box[3] - s.box[2])), c = span(s.px, row), b = span(s.on, row);
      return c && b ? [b[0] - c[0], c[1] - b[1]] : [0];
    }));
    for (const [edge, dir] of [[t[0], -1], [t[1], 1]]) for (let k = 1; k <= off; k++) { const e = out.get(y * W + edge); if (e) out.set(y * W + edge + dir * k, e); }
  }
  if (!out.size) return undefined;
  const [x0, x1, y0, y1] = boxOf([...out.keys()]), px = new Uint8Array((x1 - x0) * (y1 - y0));
  for (const [i, c] of out) px[(Math.floor(i / W) - y0) * (x1 - x0) + (i % W) - x0] = c;
  return { ...sources[0].img, name, w: x1 - x0, h: y1 - y0, frames: 1, px, data: { ...sources[0].img.data, x: x0 - B.x, y: y0 - B.y, ...(side && { side }) } };
}
const drafts = new Map();
const drafted = (name) => {
  const m = name.match(/^(\w+)-(torso|waist|upperArm|forearm|thigh|shin)-slim(-m)?-([467])$/);
  if (!m) return fromClothes(name);
  const piece = m[2] === 'waist' ? 'torso' : m[2];
  if (!drafts.has(name)) drafts.set(name, draft(name, `${piece}-slim${m[3] ?? ''}-${m[4]}`, piece, Number(m[4]), [0, 3]));
  return drafts.get(name);
};

const cache = new Map();
/** The body below the neck in `pose` from `angle`, every pixel read off the paintings of `views` (each also mirrored). */
function carried(pose, angle, views) {
  const rest = new Map(), at = (a) => rest.get(a) ?? rest.set(a, posedMesh(REST, a, shape, 8)).get(a);
  const hits = [];
  const keep = new Set(BODY_PARTS.filter((p, i) => pieceOfPart[i]));
  const target = posedMesh(pose, angle, shape, 8);
  rasterise(pose, angle, shape, 8, true, keep, 1, { x: 0, y: 0, w: W, h: H }, (i, _l, _p, d, far, t, w0, w1, w2) => { hits[i] = { t, w: [w0, w1, w2], far, d }; });
  const sprite = new Array(W * H).fill(null);
  hits.forEach((h, i) => {
    const [a, b, c, part] = target.mesh.tris[h.t], piece = pieceOfPart[part], bone = target.mesh.verts[a].b, side = /[LR]$/.test(bone) ? bone.slice(-1) : null;
    let best = null, most = -Infinity;
    for (const v of views) for (const mirror of [false, true]) {
      const key = `${piece}${v}`, s = cache.get(key) ?? cache.set(key, painting(piece, v)).get(key);
      if (!s) continue;
      // A mirrored painting is the other limb seen from the mirrored angle.
      const sees = s.side && mirror ? (s.side === 'L' ? 'R' : 'L') : s.side;
      if (sees && sees !== side) continue;
      const m = at(mirror ? (360 - s.angle) % 360 : s.angle), k = [0, 1, 2], n = [0, 1, 2].map((q) => k.reduce((sum, e) => sum + h.w[e] * m.normals[[a, b, c][e]][q], 0));
      const facing = dotN(n, m.toViewer) / (Math.hypot(...n) || 1);
      if (facing <= most) continue;
      const x = k.reduce((sum, e) => sum + h.w[e] * m.screen[[a, b, c][e]][0], 0), y = k.reduce((sum, e) => sum + h.w[e] * m.screen[[a, b, c][e]][1], 0);
      // The sprite's middle line is 32.5, so its mirror is 65 - x.
      const hex = sample(s, mirror ? 65 - x : x, y);
      if (hex) { best = hex; most = facing; }
    }
    if (best) sprite[i] = h.far ? down(best) : best.slice(0, 7);
  });
  return sprite;
}
/** With the game's own head on it (rows down to the neck). */
function withHead(body, game, clip, n, view) {
  const neck = Math.round(bakedAt(DEFAULT_TYPE, view, clip, n).h[1]);
  return body.map((c, i) => (Math.floor(i / W) < neck ? game.get(i % W, Math.floor(i / W))?.slice(0, 7) ?? null : c));
}

// ---- pictures
const cell = { x: 14, y: 6, w: 38, h: 50 };
function write(file, rows, scale) {
  const cols = Math.max(...rows.map((r) => r.length)), w = cols * cell.w * scale, h = rows.length * cell.h * scale, colors = ['#000000', '#e9d9a0'], px = new Uint8Array(w * h).fill(1);
  rows.forEach((row, r) => row.forEach((get, c) => { if (get) for (let y = 0; y < cell.h; y++) for (let x = 0; x < cell.w; x++) {
    const hex = get(cell.x + x, cell.y + y)?.slice(0, 7).toLowerCase();
    if (!hex) continue;
    if (!colors.includes(hex)) colors.push(hex);
    for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) px[((r * cell.h + y) * scale + j) * w + (c * cell.w + x) * scale + i] = colors.indexOf(hex);
  } }));
  fs.writeFileSync(path.join(out, file), encodePng({ w, h, pixels: px, colors }, deflateSync));
}
const getter = (a) => (x, y) => a[y * W + x];
const game = (pose, view, clip = 'idle', n = 0, more = {}) => drawBody(look, pose, view, { face: 'neutral' }, clip, n, more);
fs.mkdirSync(out, { recursive: true });
const N = AUTHORED.walk.frames, VIEWS = [0, 3, 4, 7, 6];
const shown = (g) => (x, y) => g.get(x, y);
const ALL = [0, 4, 7, 6, 3];
write('views.png', [ALL.map((v) => shown(game(REST, v))), ALL.map((v) => shown(game(REST, v, 'idle', 0, { findCloth: drafted })))], 6);
write('walk.png', [0, 7, 4].flatMap((v) => [N.map((p, n) => shown(game(p, v, 'walk', n))), N.map((p, n) => getter(withHead(carried(p, FACING_ANGLE[v], VIEWS), game(p, v, 'walk', n), 'walk', n, v)))]), 5);
// How many of the cloth's pixels the drafts give the colour painted by hand.
for (const v of [4, 7, 6]) {
  const bare = game(REST, v, 'idle', 0, { findCloth: () => undefined }), a = game(REST, v), b = game(REST, v, 'idle', 0, { findCloth: drafted });
  let all = 0, same = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = a.get(x, y), q = b.get(x, y); if (p === bare.get(x, y) && q === bare.get(x, y)) continue; all++; if (p === q) same++; }
  console.log(`view ${v}: ${all} cloth pixels, ${Math.round((100 * same) / all)}% as painted by hand, ${all - same} differ`);
}
await server.close();
