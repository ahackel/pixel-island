import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '@pixel/engine/character/character.ts';

// Its values are the object's own keys, as the browser's are.
const kept: any = Object.defineProperties({}, {
  getItem: { value: (k: string) => kept[k] ?? null }, setItem: { value: (k: string, v: string) => void (kept[k] = v) }, removeItem: { value: (k: string) => void delete kept[k] },
});
Object.defineProperty(globalThis, 'localStorage', { value: kept });
const { clearGames, dressPlayer, FIRST, keepPlayers, notebook, player, playAs, players, writeDown } = await import('./players.ts');
const { characters } = await import('./characters.ts');
const { adoptGames, loadGame } = await import('./save.ts');
const { finishedIslands, finishIsland, savedDay, saveKey } = await import('./voyage.ts');
const { PEOPLE } = await import('./people.ts');

const old = { v: 6, hunger: 0.5, energy: 0.4, bag: [], items: [], at: { i: 9, j: 8 }, quest: { quest: 2, count: 0, done: false }, hat: { i: 1, j: 1 }, who: { ...defaultState(), skin: 'skin3' } };

test('the story\'s own characters are not offered to players', () => {
  const ids = characters().all().map((c) => c.id);
  for (const id of ['survivor', 'smuggler', 'skeleton']) assert.ok(id in PEOPLE && !ids.includes(id), id);
});

test('games from before there were players go to a first one, once', () => {
  adoptGames('Castaway');
  assert.equal(player(), null);
  kept['pixel-island-save'] = JSON.stringify({ ...old, day: 3 });
  adoptGames('Castaway');
  adoptGames('Again');
  assert.deepEqual(players().map((p) => [p.id, p.name]), [[FIRST, 'Castaway']]);
  assert.equal(savedDay('tutorial'), 3);
});

test('each player has games of their own, and looks the same in all of them', () => {
  finishIsland('tutorial');
  characters().join({ id: 'x', name: 'Mara', state: defaultState() });
  assert.equal(player()?.name, 'Mara');
  assert.deepEqual([savedDay('tutorial'), finishedIslands()], [null, []]);
  kept[saveKey('tutorial')] = JSON.stringify({ ...old, day: 8 });
  const bare = defaultState();
  bare.worn.hat = null;
  dressPlayer(bare);
  const g = loadGame(24, 3, 7)!;
  assert.deepEqual([g.day, g.who, g.hat], [8, player()!.state, null]);
  playAs(FIRST);
  assert.deepEqual([savedDay('tutorial'), finishedIslands()], [3, ['tutorial']]);
});

test('the line has the players first, and keeps one another tab made meanwhile', () => {
  const line = characters();
  assert.deepEqual(line.all().slice(0, 2).map((c) => c.name), ['Castaway', 'Mara']);
  keepPlayers([...players(), { id: 'tab', name: 'Tab', state: defaultState() }]);
  line.keep(line.all().filter((c) => c.name !== 'Mara'));
  assert.deepEqual(players().map((p) => p.name), ['Castaway', 'Tab']);
});

test('each player has a notebook of their own, and what is not a thing of the bag is not in it', () => {
  assert.deepEqual(notebook(), []);
  writeDown('axe');
  writeDown('axe');
  assert.deepEqual(notebook(), ['axe']);
  playAs('tab');
  assert.deepEqual(notebook(), []);
  kept['pixel-island-notebook:tab'] = '["nothing","net"]';
  assert.deepEqual(notebook(), ['net']);
});

test('the games of a player let go are cleared away, nobody else\'s', () => {
  clearGames();
  assert.deepEqual(Object.keys(kept).filter((k) => k.startsWith('pixel-island-save')), ['pixel-island-save']);
  assert.ok('pixel-island-notebook' in kept);
});
