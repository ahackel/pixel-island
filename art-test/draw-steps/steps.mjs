// Records every pixel drawCharacter sets, in order, labelled with the part and item being drawn: steps.json for the artifact.
import fs from 'node:fs';
const { createServer } = await import('/Users/andreas/Projects/pixel-island/node_modules/vite/dist/node/index.js');
const root = '/Users/andreas/Projects/pixel-island/engine/';
const game = '/Users/andreas/Projects/pixel-island';
const server = await createServer({ root: game, configFile: game + '/vite.config.ts', server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(root + p);
const { lookOf, defaultState } = await load('engine/character/character.ts');
const { drawCharacter, Sprite, PART_COLORS, FACING_VIEWS, BODY_WINDOW: B } = await load('engine/core/puppet.ts');
const { AUTHORED } = await load('engine/core/poses.ts');

const s = defaultState();
Object.assign(s, { skin: 'skinB', build: 'slim', frame: 'f', hair: 'recipe-hair-loose-0', hairColor: 'hairBrown', colors: { top: { teal: 'navy' }, bottom: { tan: 'blue' } } });
s.worn = { ...s.worn, top: 'recipe-tops-1', bottom: 'recipe-everyday-4', tool: null, hat: null }; s.wear = 0;
const dressed = lookOf(s);
const bare = lookOf({ ...s, hair: null, worn: { ...s.worn, top: null, bottom: null, shoes: null } });

// Log every set; items announce themselves when the puppet reads their torso or head stamp.
let log = null, current = '';
const set = Sprite.prototype.set;
Sprite.prototype.set = function (x, y, c) { set.call(this, x, y, c); if (log && x >= 0 && y >= 0 && x < 64 && y < 64) log.push([x, y, this.get(x, y), current]); };
const announced = (item) => {
  const o = { ...item };
  for (const k of ['torso', 'head']) if (item[k]) Object.defineProperty(o, k, { get() { current = item.name; return item[k]; }, enumerable: true });
  return o;
};
const traced = (look) => ({ ...look, items: look.items.map(announced), ...(look.body ? { body: new Proxy(look.body, { get(t, k) { current = 'painted body'; return t[k]; } }) } : {}) });

const colors = [];
const colorIndex = (c) => (colors.includes(c) ? colors : (colors.push(c), colors)).indexOf(c);
const partOf = Object.fromEntries(Object.entries(PART_COLORS).map(([k, v]) => [v, k]));
function record(look, pose, facing) {
  const run = (opts) => { log = []; current = ''; const sp = drawCharacter(traced(look), pose, facing, opts); const l = log; log = null; return { sp, l }; };
  const real = run({}), parts = run({ parts: true });
  // The parts drawing sets a few more pixels (ears, features): line the two logs up by position.
  const steps = [];
  let j = 0, label = parts.l[0];
  real.l.forEach(([x, y, c]) => {
    const k = parts.l.slice(j, j + 40).findIndex((p) => p[0] === x && p[1] === y);
    if (k >= 0) { label = parts.l[j + k]; j += k + 1; }
    const part = partOf[label[2]] ?? 'shadow';
    const item = ['clothes', 'hair', 'hat', 'beard', 'behind'].includes(part) ? label[3] : '';
    let last = steps.at(-1);
    if (!last || last.part !== part || last.item !== item) steps.push(last = { part, item, px: [] });
    // Drawn views only: a mirrored facing is drawn in its twin and flipped at the end.
    last.px.push([x - B.x, y - B.y, c]);
  });
  const fv = FACING_VIEWS[facing];
  if (fv.mirror) steps.push({ part: 'mirror', item: '', px: [] });
  // Flat [x, y, colour index, ...] to keep the file small.
  for (const st of steps) st.px = st.px.flatMap(([x, y, c]) => [x, y, colorIndex(c)]);
  return { drawn: fv.drawn, steps };
}

const looks = { dressed: { ...dressed, body: undefined }, painted: dressed, bare: { ...bare, body: undefined } };
const poses = { stand: AUTHORED.idle.frames[0], walk: AUTHORED.walk.frames[1] };
const out = {};
for (const [ln, look] of Object.entries(looks)) for (const [pn, pose] of Object.entries(poses)) for (let f = 0; f < 8; f++) out[`${ln}/${pn}/${f}`] = record(look, pose, f);
out.colors = colors;
out.items = Object.fromEntries(Object.entries(looks).map(([k, l]) => [k, l.items.map((i) => `${i.slot}: ${i.name}`)]));
fs.writeFileSync('/Users/andreas/Projects/pixel-island/art-test/draw-steps/steps.json', JSON.stringify(out));
console.log(['dressed/stand/0','dressed/walk/2','bare/stand/6'].map(k=>k+'\n'+out[k].steps.map((s) => `  ${s.part}${s.item ? ' (' + s.item + ')' : ''} ${s.px.length/3}`).join('\n')).join('\n'), out.items, fs.statSync('/Users/andreas/Projects/pixel-island/art-test/draw-steps/steps.json').size);
await server.close();
