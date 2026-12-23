// Whatever the survivor takes out of the bag is in the hand that is drawn: in every facing, all through every clip. The catalogue
// reads its files with import.meta.glob, so the character is loaded through Vite.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
after(() => server.close());
const load = (path: string) => server.ssrLoadModule(`${root}${path}`);
const { drawBody } = await load('engine/engine/character/body-sprites.ts') as typeof import('@pixel/engine/character/body-sprites.ts');
const { defaultState, lookOf } = await load('engine/engine/character/character.ts') as typeof import('@pixel/engine/character/character.ts');
const { AUTHORED } = await load('engine/engine/core/poses.ts') as typeof import('@pixel/engine/core/poses.ts');
const { FACING_VIEWS, HOLDS, SPRITE_W, TOOL_FRAME } = await load('engine/engine/core/puppet.ts') as typeof import('@pixel/engine/core/puppet.ts');
const { heldThing } = await load('src/pictures.ts') as typeof import('./pictures.ts');
const { BAG_ITEMS } = await load('src/crafts.ts') as typeof import('./crafts.ts');
const { ITEMS } = await load('src/rows.ts') as typeof import('./rows.ts');
type Facing = Parameters<typeof drawBody>[2];
type Bones = NonNullable<NonNullable<Parameters<typeof drawBody>[6]>['bones']>;

const FACINGS = [0, 1, 2, 3, 4, 5, 6, 7] as Facing[];
const base = lookOf(defaultState()), bare = base.items.filter((i) => i.slot !== 'tool');
const upright = Object.entries(AUTHORED).filter(([, c]) => !c.frames[0].lie);
/** The middles of both hands as the rig laid them, on the finished picture. */
const handsOf = (bones: Bones, facing: Facing) => (['armL', 'armR'] as const).map((l) => {
  const [a, b] = bones[l]![2], x = (a[0] + b[0]) / 2;
  return { x: FACING_VIEWS[facing].mirror ? SPRITE_W + 1 - x : x, y: (a[1] + b[1]) / 2 };
});

test('the grip of everything held is in a drawn hand, in every facing and frame', () => {
  // One of each way to hold: a mark at the grip tells the pixel it landed on, half a pixel before its middle.
  const grip = { x: TOOL_FRAME.ax, y: TOOL_FRAME.ay };
  for (const k of ['spear', 'axe', 'coconut'] as const) {
    const item = { ...heldThing(k), fx: { system: 'mark', front: grip, back: grip } };
    for (const [clip, c] of upright) for (const [n, pose] of c.frames.entries()) for (const facing of FACINGS) {
      const bones: Bones = {};
      const { fx } = drawBody({ ...base, items: [...bare, item] }, pose, facing, { swing: c.swing }, clip, n, { bones });
      const off = fx ? Math.min(...handsOf(bones, facing).map((h) => Math.hypot(h.x - fx.x - 0.5, h.y - fx.y - 0.5))) : Infinity;
      assert.ok(off <= 2.5, `${k} ${clip} ${n}, facing ${facing}: ${off.toFixed(1)} pixels from the hand`);
    }
  }
});

test('everything held is seen, standing, walking and sitting', () => {
  for (const k of BAG_ITEMS) for (const clip of ['idle', 'walk', 'sit']) for (const facing of FACINGS) {
    const item = heldThing(k), mark = (st: NonNullable<typeof item.tool>['front']) => st.map((row) => row.map((c) => c && { ...c, hex: '#ff00ff' }));
    const seen = drawBody({ ...base, items: [...bare, { ...item, tool: { front: mark(item.tool!.front), back: mark(item.tool!.back) } }] }, AUTHORED[clip as 'idle'].frames[0], facing, {}, clip, 0)
      .pixels.filter((c) => c === '#ff00ff').length;
    assert.ok(seen >= 4, `${k} ${clip}, facing ${facing}: ${seen} pixels`);
  }
});

test('something carried in both arms is laid between the drawn hands', () => {
  for (const clip of ['carry', 'hold'] as const) for (const [n, pose] of AUTHORED[clip].frames.entries()) for (const facing of FACINGS) {
    const bones: Bones = {}, s = drawBody({ ...base, items: bare }, pose, facing, {}, clip, n, { bones }), [l, r] = handsOf(bones, facing);
    assert.ok(s.hands && Math.hypot(s.hands.x - (l.x + r.x) / 2, s.hands.y - (l.y + r.y) / 2) <= 2.5, `${clip} ${n}, facing ${facing}`);
    if (!FACING_VIEWS[facing].back) assert.ok(s.nearArm.some(Boolean), `${clip} ${n}, facing ${facing}: no arm over it`);
  }
});

test('every way to hold in the items sheet is one the engine knows', () => {
  for (const img of Object.values(ITEMS.images)) if ('hold' in img.data) assert.ok((HOLDS as readonly unknown[]).includes(img.data.hold), img.name);
});
