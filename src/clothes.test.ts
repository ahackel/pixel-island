// The wardrobe's clothes: every garment is painted in all its views, and characters saved in clothes from before they were made
// of parts stay dressed. The catalogue reads its files with import.meta.glob, so it is loaded through Vite.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
after(() => server.close());
const load = (path: string) => server.ssrLoadModule(`${root}engine/engine/${path}`);
const { CATALOG } = await load('character/catalog.ts') as typeof import('@pixel/engine/character/catalog.ts');
const { cleanState, defaultState } = await load('character/character.ts') as typeof import('@pixel/engine/character/character.ts');
const { fromClothes, ownSleeves, PART_ON, partName, setParts, setSlot } = await load('character/garments.ts') as typeof import('@pixel/engine/character/garments.ts');

const VIEWS = [0, 3, 4, 6, 7];
/** The body pieces a part is painted on, a torso's for both frames. */
const bodies = (part: string) => VIEWS.flatMap((v) => (PART_ON[part] === 'torso' ? [`torso-slim-m-${v}`, `torso-slim-f-${v}`] : [`${PART_ON[part]}-${PART_ON[part] === 'head' ? 'round' : 'slim'}-${v}`]));

test('every garment is painted in all its views', () => {
  for (const e of CATALOG.filter((c) => c.item.parts)) {
    const { set } = e.item.parts!, slot = setSlot(set);
    assert.equal(slot, e.slot, e.id);
    const painted = setParts(set).filter((part) => bodies(part).some((b) => fromClothes(partName(set, part, b))));
    assert.ok(painted.length, `${e.id} has no part painted`);
    for (const part of painted) for (const b of bodies(part)) assert.ok(fromClothes(partName(set, part, b)), partName(set, part, b));
    if (slot === 'top') for (const arm of ['upperArm', 'forearm']) for (const b of bodies(arm)) {
      const name = partName(`top-${ownSleeves(set)}`, arm, b);
      assert.ok(fromClothes(name), `${e.id}: ${name}`);
    }
  }
});

test('all clothes are made of parts', () => {
  for (const e of CATALOG) if (['top', 'bottom', 'shoes', 'hat'].includes(e.slot)) assert.ok(e.item.parts, e.id);
});

const saved = (worn: Record<string, string | null>, colors = {}) => cleanState({ ...defaultState(), cut: undefined, colors, worn: { ...defaultState().worn, ...worn } } as never);

test('a character saved in old clothes wears the closest new ones, in their colours', () => {
  const s = saved({ top: 'parts-hoodie-1', bottom: 'recipe-everyday-4', shoes: 'recipe-footwear-2', hat: 'sprite-hat-1' }, { top: { cream: 'red' } });
  assert.deepEqual([s.worn.top, s.worn.bottom, s.worn.shoes, s.worn.hat], ['top-hoodie', 'bottom-trousers', 'shoes-boots', 'hat-cone']);
  assert.equal(s.colors.top?.green, 'blue');
  assert.equal(s.colors.top?.pink, 'red');
  assert.equal(s.cut?.top?.length, 0.4);
  assert.equal(s.cut?.bottom?.length, 0.5);
  assert.deepEqual(cleanState(s), s, 'reading it again changes nothing');
});

test('an old dress becomes a top and a skirt', () => {
  const s = saved({ top: 'sprite-dresses-0', bottom: null });
  assert.deepEqual([s.worn.top, s.worn.bottom], ['top-plain', 'bottom-skirt']);
  assert.equal(s.colors.top?.white, 'yellow');
  assert.equal(s.colors.bottom?.teal, 'yellow');
});

test('an old jacket keeps its painted trim', () => {
  assert.equal(saved({ top: 'sprite-formal-1' }).colors.top?.yellow, 'yellow');
});
