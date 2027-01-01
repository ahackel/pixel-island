// The clothes rules (engine/character/outfit.ts) and the wardrobe's table (parts.ts): whoever is rolled looks good and can be
// kept, and everything there is to choose does what it says. Loaded through Vite, as the catalogue is (see clothes.test.ts).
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
const { characterFile, readCharacterFile } = await load('character/character.ts') as typeof import('@pixel/engine/character/character.ts');
const { give, partsOf } = await load('character/parts.ts') as typeof import('@pixel/engine/character/parts.ts');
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

test('a costume hangs in its own colours and nobody is rolled in it', () => {
  const s = defaultState(), random = steady(3);
  for (const [slot, id] of [['top', 'top-santa'], ['hat', 'hat-santa']] as const) {
    assert.ok(O.piecesFor(slot).includes(id), `${id} is for sale`);
    assert.equal(O.hangingColor(slot, id), 'red');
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

test('picked, exactly one thing of a choice is on, a colour is the one given, and nothing is lost in saving or copying', () => {
  const random = steady(5), extras = { parts: [], nameOf: (id: string) => id };
  for (const parts of [partsOf(), partsOf(extras)]) for (let n = 0; n < 12; n++) {
    const base = defaultState();
    O.rollOutfit(base, random);
    for (const part of parts) {
      const rack = part.groups(base)[0].things[0];
      const worn = structuredClone(base);
      if (part.slot) give(worn, rack);
      const check = (s: typeof base, what: string) => {
        const plain = JSON.parse(JSON.stringify(s));
        assert.deepEqual(JSON.parse(JSON.stringify(readCharacterFile(characterFile({ id: '', name: '', state: s })).state)), plain, what);
      };
      part.groups(worn).forEach((group, g) => group.things.forEach((thing) => {
        const s = structuredClone(worn);
        give(s, thing);
        assert.deepEqual(part.groups(s)[g].things.filter((t) => t.on(s)).map((t) => t.id), [thing.id], `${part.id} ${group.name}`);
        check(s, `${part.id} ${thing.id}`);
      }));
      for (const paint of part.paints(worn)) for (const key of paint.all) {
        const s = structuredClone(worn);
        paint.set(s, key);
        assert.equal(paint.get(s), key, `${part.id} ${paint.name}`);
        check(s, `${part.id} ${key}`);
      }
    }
  }
});

test('the trim follows the colour until it is given one of its own', () => {
  const s = defaultState(), paints = () => partsOf().find((p) => p.id === 'top')!.paints(s);
  O.putOn(s, 'top', 'top-sailor', 'red');
  paints()[0].set(s, 'white');
  assert.equal(paints()[1].get(s), O.trimFor('white'));
  paints()[1].set(s, 'green');
  paints()[0].set(s, 'navy');
  assert.equal(paints()[1].get(s), 'green');
});

test('a garment taken off and put on again is as it was', () => {
  const s = defaultState();
  O.putOn(s, 'bottom', 'bottom-trousers', 'red');
  s.cut = { bottom: { length: 0.5 } };
  const was = structuredClone(s), piece = O.pieceOn(s, 'bottom')!;
  O.putOn(s, 'bottom', null);
  O.wearPiece(s, piece);
  assert.deepEqual(s, was);
});

test('a garment without its star is neither for players nor on anyone rolled, and the other racks stay as they were', () => {
  const s = defaultState(), rest = O.piecesFor('hat').filter((id) => id !== 'hat-chef');
  const colors = rest.map((id) => O.hangingColor('hat', id));
  O.sell('hat-chef', false);
  assert.deepEqual(O.piecesFor('hat'), rest);
  assert.deepEqual(rest.map((id) => O.hangingColor('hat', id)), colors);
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
  const { PALETTE, ramp } = await load('core/palette.ts') as typeof import('@pixel/engine/core/palette.ts');
  assert.ok(sheet('clothes'));
  const picture = (view: 0 | 3 | 4 | 6 | 7, hat: string | null) => {
    const s = defaultState();
    s.hair = null; // hair tucks in under any hat
    s.worn = { ...s.worn, hat };
    return drawBody(lookOf(s), STAND, view);
  };
  // The skin a tone darker: the hat's shadow falls on it, which hides nothing.
  const skin = PALETTE[defaultState().skin];
  const shadow = (hex: string) => (hex === skin.base ? skin.shade : ramp(hex).shade);
  // Below the brim the hat hides nothing of the bare head from the front and the side, and some of it from behind.
  const hidden = (view: 0 | 3 | 4 | 6 | 7) => {
    const bare = picture(view, null), worn = picture(view, 'hat-santa');
    let n = 0;
    for (let y = 20; y < 26; y++) for (let x = 0; x < 64; x++) {
      const was = bare.get(x, y), is = worn.get(x, y);
      if (was && is !== was && is !== shadow(was)) n++;
    }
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

test('a missing tooth and an eye patch are kept, and the patch stays on its eye in the mirrored views', async () => {
  const { facesFor, GLASSES_STYLES } = await load('character/base.ts') as typeof import('@pixel/engine/character/base.ts');
  const { lookOf } = await load('character/character.ts') as typeof import('@pixel/engine/character/character.ts');
  const s = defaultState();
  const plain = JSON.stringify(lookOf(s).faces[4].happy);
  assert.equal(lookOf(s).mirroredFaces, undefined);
  s.face.gap = true;
  assert.notEqual(JSON.stringify(lookOf(s).faces[4].happy), plain, 'a gap in a laugh');
  assert.ok(GLASSES_STYLES.includes('eyepatch-left') && GLASSES_STYLES.includes('eyepatch-right'));
  Object.assign(s.face, { glasses: true, glassesStyle: 'eyepatch-right' });
  assert.deepEqual(cleanState(JSON.parse(JSON.stringify(s))).face, s.face);
  assert.deepEqual(lookOf(s).mirroredFaces, facesFor(s.skin, { ...s.face, glassesStyle: 'eyepatch-left' }, s.hairColor, s.mood));
});
