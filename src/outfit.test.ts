// The shop's clothes rules (engine/character/outfit.ts): whoever is rolled looks good and can be kept, and what hangs on a rack
// suits what is worn. Loaded through Vite, as the catalogue is (see clothes.test.ts).
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
after(() => server.close());
const load = (path: string) => server.ssrLoadModule(`${root}engine/engine/${path}`);
const { cleanState, defaultState } = await load('character/character.ts') as typeof import('@pixel/engine/character/character.ts');
const { readContent } = await load('core/content.ts') as typeof import('@pixel/engine/core/content.ts');
const O = await load('character/outfit.ts') as typeof import('@pixel/engine/character/outfit.ts');

/** A steady stand-in for Math.random. */
const steady = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('someone rolled wears at most one bright piece, holds nothing and survives being saved', () => {
  const random = steady(7);
  for (let n = 0; n < 300; n++) {
    const s = defaultState();
    O.rollOutfit(s, random);
    const colors = O.DRESSED.map((slot) => O.colorOf(s, slot));
    assert.ok(colors.filter((c) => O.BRIGHT.includes(c!)).length <= 1, colors.join());
    assert.ok(colors.every((c) => c === null || O.SHOP_COLORS.includes(c)), colors.join());
    assert.ok(s.worn.top && s.worn.bottom && !s.worn.tool);
    if (s.frame === 'm') assert.equal(s.worn.bottom, 'bottom-trousers');
    else assert.equal(s.worn.beard, null);
    const plain = JSON.parse(JSON.stringify(s));
    assert.deepEqual(JSON.parse(JSON.stringify(cleanState(plain))), plain);
  }
});

test('beside something bright a rack hangs only in quiet colours', () => {
  const s = defaultState();
  O.putOn(s, 'top', 'top-sweater', 'red');
  assert.equal(O.colorOf(s, 'top'), 'red');
  for (const id of O.piecesFor('bottom')) assert.ok(O.QUIET.includes(O.hangingColor(s, 'bottom', id)), id);
  // Its own colour does not count against it.
  O.putOn(s, 'hat', null);
  O.putOn(s, 'bottom', 'bottom-trousers', 'navy');
  assert.ok(O.piecesFor('top').some((id) => O.BRIGHT.includes(O.hangingColor(s, 'top', id))));
});

test('a costume hangs in its own colours beside anything, and nobody is rolled in it', () => {
  const s = defaultState(), random = steady(3);
  O.putOn(s, 'bottom', 'bottom-trousers', 'red');
  for (const [slot, id] of [['top', 'top-santa'], ['hat', 'hat-santa']] as const) {
    assert.ok(O.piecesFor(slot).includes(id), `${id} is for sale`);
    assert.equal(O.hangingColor(s, slot, id), 'red');
  }
  for (let n = 0; n < 300; n++) {
    O.rollOutfit(s, random);
    assert.ok(!Object.values(s.worn).some((id) => id?.endsWith('-santa')));
  }
});

test('Santa survives being saved, white beard and all', () => {
  const s = defaultState();
  O.putOn(s, 'top', 'top-santa', 'red');
  O.putOn(s, 'hat', 'hat-santa', 'red');
  Object.assign(s.worn, { beard: 'beard-bushy' });
  Object.assign(s, { hairColor: 'white', beardColor: 'white' });
  const back = cleanState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual([back.worn.top, back.worn.hat, back.worn.beard, back.hairColor, back.beardColor], ['top-santa', 'hat-santa', 'beard-bushy', 'white', 'white']);
});

test('the grip goes through every length and back to the start', () => {
  const s = defaultState();
  O.putOn(s, 'bottom', 'bottom-trousers', 'navy');
  const seen = Array.from({ length: 5 }, () => { O.nextLength(s, 'bottom'); return O.lengthOf(s, 'bottom'); });
  assert.deepEqual(seen, [0.3, 0.5, 0.7, 1, 0.3]);
  // Another piece starts in its own cut.
  O.putOn(s, 'bottom', 'bottom-skirt', 'navy');
  assert.equal(s.cut?.bottom, undefined);
  O.putOn(s, 'bottom', null);
  O.nextLength(s, 'bottom');
  assert.equal(O.lengthOf(s, 'bottom'), undefined);
});

test('a pull sets the nearest length', () => {
  const s = defaultState();
  O.putOn(s, 'top', 'top-plain', 'red');
  O.setLength(s, 'top', 0.9);
  assert.equal(O.lengthOf(s, 'top'), 1);
  O.setLength(s, 'top', -3);
  assert.equal(O.lengthOf(s, 'top'), 0);
  // Back at its own length nothing is kept.
  O.setLength(s, 'top', 0.45);
  assert.equal(s.cut?.top, undefined);
});

test('what comes off hangs on a hook, but never over what was hung by hand', () => {
  const s = defaultState(), hooks: import('@pixel/engine/character/outfit.ts').Hooks = [null, null];
  const top = (id: string) => ({ slot: 'top' as const, id });
  const hung = () => hooks.map((h) => h?.piece.id);
  O.putOn(s, 'top', 'top-plain');
  O.change(s, hooks, 'top', top('top-shirt'));
  O.change(s, hooks, 'top', top('top-hoodie'));
  assert.deepEqual(hung(), ['top-plain', 'top-shirt']);
  // Full: the one that came off first makes room.
  O.change(s, hooks, 'top', top('top-vest'));
  assert.deepEqual(hung(), ['top-hoodie', 'top-shirt']);
  // Put on again, it leaves its hook to what comes off.
  O.change(s, hooks, 'top', top('top-shirt'));
  assert.deepEqual(hung(), ['top-hoodie', 'top-vest']);
  O.hang(hooks, top('top-chef'), 0);
  O.change(s, hooks, 'top', top('top-jacket'));
  O.change(s, hooks, 'top', null);
  assert.deepEqual(hung(), ['top-chef', 'top-jacket']);
  O.swapHook(s, hooks, 0);
  assert.equal(s.worn.top, 'top-chef');
  assert.deepEqual(hung(), [undefined, 'top-jacket']);
});

test('a garment taken off and put on again is as it was', () => {
  const s = defaultState();
  O.putOn(s, 'bottom', 'bottom-trousers', 'red');
  O.setLength(s, 'bottom', 0.5);
  const was = structuredClone(s), piece = O.pieceOn(s, 'bottom')!;
  O.putOn(s, 'bottom', null);
  O.wearPiece(s, piece);
  assert.deepEqual(s, was);
});

test('a garment without its star is neither on a rack nor on anyone rolled, and the other racks stay as they were', () => {
  const s = defaultState(), rest = O.piecesFor('hat').filter((id) => id !== 'hat-chef');
  const colors = rest.map((id) => O.hangingColor(s, 'hat', id));
  O.sell('hat-chef', false);
  assert.deepEqual(O.piecesFor('hat'), rest);
  assert.deepEqual(rest.map((id) => O.hangingColor(s, 'hat', id)), colors);
  // Without trousers a man takes what there is; without anything at all, nothing.
  O.sell('bottom-trousers', false);
  for (const id of O.allPieces('shoes')) O.sell(id, false);
  const random = steady(3);
  for (let n = 0; n < 100; n++) {
    O.rollOutfit(s, random);
    assert.ok(s.worn.bottom && s.worn.bottom !== 'bottom-trousers' && s.worn.hat !== 'hat-chef');
    assert.equal(s.worn.shoes, null);
  }
  for (const id of ['hat-chef', 'bottom-trousers', ...O.allPieces('shoes')]) O.sell(id, true);
  assert.ok(O.forSale('hat-chef'));
  assert.equal(readContent(O.SHOP_FILE, null), null);
});

test('the tip of the Santa hat hangs behind the head where the face is seen, and over it from behind', async () => {
  const { sheet } = await load('core/images.ts') as typeof import('@pixel/engine/core/images.ts');
  const { drawBody } = await load('character/body-sprites.ts') as typeof import('@pixel/engine/character/body-sprites.ts');
  const { lookOf } = await load('character/character.ts') as typeof import('@pixel/engine/character/character.ts');
  const { STAND } = await load('core/poses.ts') as typeof import('@pixel/engine/core/poses.ts');
  assert.ok(sheet('clothes'));
  const picture = (view: 0 | 3 | 4 | 6 | 7, hat: string | null) => {
    const s = defaultState();
    s.hair = null; // hair tucks in under any hat
    s.worn = { ...s.worn, hat };
    return drawBody(lookOf(s), STAND, view);
  };
  // Below the brim the hat hides nothing of the bare head from the front and the side, and some of it from behind.
  const hidden = (view: 0 | 3 | 4 | 6 | 7) => {
    const bare = picture(view, null), worn = picture(view, 'hat-santa');
    let n = 0;
    for (let y = 20; y < 26; y++) for (let x = 0; x < 64; x++) if (bare.get(x, y) && bare.get(x, y) !== worn.get(x, y)) n++;
    return n;
  };
  for (const view of [0, 4, 7] as const) assert.equal(hidden(view), 0, `view ${view}`);
  for (const view of [3, 6] as const) assert.ok(hidden(view) > 0, `view ${view}`);
});

test('every hairstyle has an id of its own, and a cloth set no list names is a garment too', async () => {
  const { CATALOG, unlisted } = await load('character/catalog.ts') as typeof import('@pixel/engine/character/catalog.ts');
  const ids = CATALOG.map((e) => e.id);
  assert.deepEqual(ids.filter((id, n) => ids.indexOf(id) !== n), []);
  assert.deepEqual(unlisted(['hat-santa-hat-round-0', 'top-coat-torso-slim-m-0', 'new', 'hat-santa2-hat-round-0', 'hat-santa2-tail-round-0', 'top-jacket2-torso-slim-m-0', 'top-shirt2-torso-slim-m-0', 'top-shirt2-upperArm-slim-0']), [
    { id: 'hat-santa2', label: 'Santa2', colors: ['white'] },
    { id: 'top-jacket2', label: 'Jacket2', colors: ['white'], length: 1, sleeves: 'plain' },
    { id: 'top-shirt2', label: 'Shirt2', colors: ['white'], length: 1 },
  ]);
});
