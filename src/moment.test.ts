import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PlacedPlant, Scene } from '@pixel/engine/world/scene.ts';
import type { Game } from './save.ts';
import { momentText, readMoment, type Moment } from './moment.ts';

const palm = (i: number, j: number): PlacedPlant => ({ plant: 'plant-palms-0', i, j, seed: 0, size: 1, turn: 0 });
const island = { w: 24, h: 24 } as Scene;
const palms = [palm(5, 5), palm(8, 8), palm(12, 6)];
/** Stands for save.ts's check: here it lets a game of the tutorial through as it is. */
const read = (g: unknown) => ((g as Game).story === 'tutorial' ? (g as Game) : null);
const moment = (): Moment => ({
  game: {
    day: 3, hunger: 0.4, energy: 0.7, bag: ['stone', 'spear'], items: [{ item: 'crate', i: 9, j: 9 }], struck: 2, fires: [{ i: 7, j: 7 }], lying: [{ item: 'wood', i: 6, j: 6 }],
    felled: [1], builds: [], at: { i: 10, j: 10 }, hat: null, who: {} as Game['who'], quest: { quest: 1, count: 0, done: false }, story: 'tutorial', weather: 'windy', chests: {}, doors: {}, flags: [], seed: 5, chance: [1, 2, 3],
  },
  time: 321, home: 'tutorial', scene: 'tutorial', at: { i: 11, j: 12 }, facing: 3, hand: 'spear', outside: null, crabs: [{ i: 4, j: 4, a: 1, walk: 0, until: 2, fleeing: false }], crabsOut: 2,
  stormWoken: false, strikeNow: true, dogStays: false, taught: ['hint.canCraft'], warned: [], pending: [{ key: 'think.rain' }, { talk: 'smuggler.soupEaten', node: 'a' }], paused: false,
});

test('a moment comes back as it was left on an island not edited', () => {
  const m = moment();
  assert.deepEqual(readMoment(momentText(m, island, palms), island, palms, read), m);
});

test('felled and burnt palms are found again after others were added or deleted, and a deleted one is forgotten', () => {
  const text = momentText(moment(), island, palms);
  const more = readMoment(text, island, [palm(1, 1), ...palms], read)!;
  assert.deepEqual([more.game.felled, more.game.struck], [[2], 3]);
  const less = readMoment(text, island, [palms[0], palms[1]], read)!;
  assert.deepEqual([less.game.felled, less.game.struck], [[1], null]);
});

test('with the borders moved, everything on the island moves along; a spot in another scene does not', () => {
  const wider = { ...island, w: 26, shift: { i: 2, j: 0 } };
  const there = palms.map((p) => palm(p.i + 2, p.j));
  const m = readMoment(momentText(moment(), island, palms), wider, there, read)!;
  assert.deepEqual([m.at, m.game.at, m.game.lying[0].i, m.game.items[0].i, m.game.fires[0].i, m.crabs[0].i], [{ i: 13, j: 12 }, { i: 12, j: 10 }, 8, 11, 9, 6]);
  assert.deepEqual(m.game.felled, [1]);
  const inCave = { ...moment(), scene: 'dog-cave', outside: { i: 3, j: 3 } };
  const c = readMoment(momentText(inCave, island, palms), wider, there, read)!;
  assert.deepEqual([c.at, c.outside], [{ i: 11, j: 12 }, { i: 5, j: 3 }]);
});

test('nonsense, and a moment of another island, are no use', () => {
  for (const text of [null, '', '{', '{}', '{"game":{}}', '[]']) assert.equal(readMoment(text, island, palms, read), null);
  assert.equal(readMoment(momentText(moment(), island, palms), island, palms, () => null), null);
});
