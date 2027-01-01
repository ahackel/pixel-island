import { test } from 'node:test';
import assert from 'node:assert/strict';
import { optionsOf, withoutQuest } from './options.ts';

const TEN = ['eat', 'fish', 'crab', 'sleep', 'crate', 'hut', 'storm', 'fire', 'axe', 'raft'];

test('no options: a real game at normal speed from the first quest', () => {
  assert.deepEqual(optionsOf('', TEN), {
    speed: 1, tryout: false, startQuest: 0, cave: false, island: null, scene: null, fresh: false, cheats: false, seed: null,
  });
});

test('the speed is a number, at least 0.1', () => {
  assert.equal(optionsOf('?speed=30', TEN).speed, 30);
  assert.equal(optionsOf('?speed=0.01', TEN).speed, 0.1);
  assert.equal(optionsOf('?speed=fast', TEN).speed, 1);
});

test('a tryout starts at its quest, by its name, or counted from 1 and kept within the quests there are', () => {
  assert.deepEqual([optionsOf('?quest=storm', TEN).tryout, optionsOf('?quest=storm', TEN).startQuest], [true, 6]);
  assert.equal(optionsOf('?quest=nothing', TEN).startQuest, 0);
  assert.equal(optionsOf('?quest=3', []).startQuest, 0);
  assert.deepEqual([optionsOf('?quest=5', TEN).tryout, optionsOf('?quest=5', TEN).startQuest], [true, 4]);
  assert.equal(optionsOf('?quest=99', TEN).startQuest, 9);
  assert.equal(optionsOf('?quest=0', TEN).startQuest, 0);
  assert.equal(optionsOf('?quest', TEN).startQuest, 0);
  assert.equal(optionsOf('?quest=2.7', TEN).startQuest, 1);
});

test('the cave is on the rocky island; options combine', () => {
  const o = optionsOf('?cave&cheats&speed=5&new&scene=smuggler-cave', TEN);
  assert.ok(o.cave && o.island === 'rocky' && o.cheats && o.fresh);
  assert.equal(o.speed, 5);
  assert.equal(o.scene, 'smuggler-cave');
  // By its number, its name in the address or its id; one there is not is none.
  for (const [x, id] of [['2', 'rocky'], ['rocky-island', 'rocky'], ['rocky', 'rocky'], ['1', 'tutorial'], ['0', null], ['9', null], ['atlantis', null]]) assert.equal(optionsOf(`?island=${x}`, TEN).island, id, x!);
});

test('ending a tryout drops the quest from the address and keeps the rest, flags bare', () => {
  assert.equal(withoutQuest('?quest=5'), '');
  assert.equal(withoutQuest('?quest=5&cheats&speed=3'), '?cheats&speed=3');
  assert.equal(withoutQuest('?cheats&quest=2'), '?cheats');
});

test('a seed is a whole number; anything else is none (a new one each load)', () => {
  assert.equal(optionsOf('?seed=42', TEN).seed, 42);
  assert.equal(optionsOf('?seed=0', TEN).seed, 0);
  for (const bad of ['?seed', '?seed=', '?seed=-3', '?seed=1.5', '?seed=abc', '?seed=12345678901']) assert.equal(optionsOf(bad, TEN).seed, null, bad);
});
