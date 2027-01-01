import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BAG_ITEMS, BAG_SLOTS, type BagItem } from './crafts.ts';
import { BUNDLES, ROCKY, SCENE_OF, TUTORIAL } from './islands.ts';
import { alwaysAt, chartOf, laidAt, passed, spotsAt, stateAt, storyOf, usesOf } from './story-view.ts';
import { atNight, dayOf, type Loca, type Quest } from './quests.ts';

const shared: Loca = JSON.parse(readFileSync(new URL('./content/loca.json', import.meta.url), 'utf8'));

const nth = (id: string) => ROCKY.quests.findIndex((q) => q.id === id);
const there = (scene: string, quest: string) => spotsAt(ROCKY, scene, nth(quest)).map((s) => s.id);
const groups = (scene: string, marker: string) => [...new Set(usesOf(scene, marker).map((u) => u.group))];
const words = (scene: string, marker: string, group: string) => usesOf(scene, marker).filter((u) => u.group === group).map((u) => u.words);

test('a scene belongs to the story played on it, or whose spots are in it', () => {
  assert.equal(storyOf('tutorial'), TUTORIAL);
  assert.equal(storyOf('rocky-island'), ROCKY);
  assert.equal(storyOf('smuggler-cave'), ROCKY);
  assert.equal(storyOf('somewhere'), null);
});

test('a quest leaves its flags once and its things in the bag, what has no room beside it', () => {
  const g = { bag: ['pot', ...BAG_ITEMS.filter((k) => k !== 'pot' && k !== 'map').slice(0, BAG_SLOTS - 1)] as BagItem[], flags: ['a'] };
  const over: string[] = [];
  passed(g, { skip: [{ flag: 'a' }, { flag: 'b' }, { give: 'pot' }, { give: 'map' }] } as Quest, (it) => over.push(it));
  assert.deepEqual([g.flags, g.bag.length, over], [['a', 'b'], BAG_SLOTS, ['map']]);
});

test('the story at a quest has what the quests before it left, and nothing of its own end', () => {
  const g = stateAt(ROCKY.quests, nth('cave'));
  assert.ok(g.flags.includes('burnt.web1') && g.flags.includes('kitchen4') && !g.flags.includes('burnt.caveWeb'));
  assert.ok(g.bag.includes('lantern') && !g.bag.includes('pot'));
  assert.equal(g.quest.quest, nth('cave'));
});

test('the spots shown are those of the scene at that quest', () => {
  assert.ok(there('rocky-island', 'wreck').includes('web1') && !there('rocky-island', 'cave').includes('web1'));
  assert.ok(there('rocky-island', 'cave').includes('caveWeb') && !there('rocky-island', 'dog').includes('caveWeb'));
  assert.ok(there('dog-cave', 'dog').includes('cage') && !there('dog-cave', 'compass').includes('cage'));
  assert.ok(!there('dog-cave', 'dog').includes('caveWeb'));
});

test('a quest lays its first thing at the marker, on its island only', () => {
  assert.deepEqual(laidAt(ROCKY, 'rocky-island', nth('wreck')), [{ at: 'wreck', item: 'pot' }]);
  assert.deepEqual(laidAt(ROCKY, 'rocky-island', nth('meal')), [{ at: 'stones', item: 'stone' }]);
  assert.deepEqual(laidAt(ROCKY, 'dog-cave', nth('wreck')), []);
});

test('what uses a marker: quests, spots, rules, dialogues and the code', () => {
  assert.deepEqual(groups('rocky-island', 'wreck'), ['Quests']);
  assert.deepEqual(words('rocky-island', 'wreck', 'Quests'), ['1 wreck: washUp pot, flint, flint']);
  assert.deepEqual(words('rocky-island', 'web1', 'Quests'), ['7 spiders: flag burnt.web1']);
  assert.deepEqual(words('rocky-island', 'web1', 'Stands here'), ['web1: not flag:burnt.web1']);
  assert.deepEqual(words('rocky-island', 'web1', 'Rules')[0], 'web, fire/lantern → flag burnt.web1, think i2.webBurnt');
  assert.ok(words('rocky-island', 'smugglerCove', 'Dialogues').includes('smuggler.soupEaten'));
  assert.ok(words('rocky-island', 'smugglerCove', 'Quests').includes('4 soup: waits for favour:soup'));
  assert.deepEqual(groups('tutorial', 'hut'), ['Game code']);
  assert.deepEqual(groups('tutorial', 'wood3'), ['Game code']);
  assert.deepEqual(usesOf('dog-cave', 'wood3'), []);
  assert.deepEqual(usesOf('somewhere', 'hut'), []);
});

test('every marker the content names has a use, and every marker of the scenes can be asked about', () => {
  for (const b of [TUTORIAL, ROCKY]) {
    const home = SCENE_OF[b.id];
    for (const s of b.spots) assert.ok(usesOf(s.scene ?? home, s.at).length, s.id);
    b.quests.forEach((q, n) => { for (const l of laidAt(b, home, n)) assert.ok(usesOf(home, l.at).some((u) => u.group === 'Quests'), q.id); });
  }
  for (const scene of ['tutorial', 'rocky-island', 'dog-cave', 'smuggler-cave']) {
    const { markers } = JSON.parse(readFileSync(new URL(`./content/scenes/${scene}.json`, import.meta.url), 'utf8')).scene;
    for (const m of markers) for (const u of usesOf(scene, m.name)) assert.ok(u.group && u.words && !u.words.includes('undefined'), `${scene} ${m.name}`);
  }
});

test('what stands in a scene through the whole story', () => {
  const always = (scene: string) => alwaysAt(ROCKY, scene).map((s) => s.id);
  assert.ok(always('smuggler-cave').includes('bed') && !always('smuggler-cave').includes('spider'));
  assert.ok(always('rocky-island').includes('smugglerCave') && !always('rocky-island').includes('web1'));
});

test('what is left more than once is there as often, and no more', () => {
  const g = { bag: ['log'] as BagItem[], flags: [] };
  passed(g, TUTORIAL.quests.find((q) => q.id === 'axe')!);
  assert.deepEqual(g.bag, ['log', 'axe', 'log', 'log', 'log']);
});

test('the story chart: one line, and one that parts, runs side by side and meets again', () => {
  assert.deepEqual(chartOf([[], [0], [1]]).map((p) => [p.col, p.row]), [[0, 0], [1, 0], [2, 0]]);
  assert.deepEqual(chartOf([[], [0], [0], [2], [1, 3]]).map((p) => [p.col, p.row]), [[0, 0], [1, 0], [1, 1], [2, 1], [3, 0]]);
});

test('every quest has a title, in both languages, under a name of its own', () => {
  for (const b of BUNDLES) for (const q of b.quests) {
    const title = { ...shared, ...b.loca }[`title.${q.id}`];
    assert.ok(title?.en && title.de, `title.${q.id}`);
  }
  const ids = BUNDLES.flatMap((b) => b.quests.map((q) => q.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('a quest starts on its day, by day or by night', () => {
  const when = (id: string) => { const n = TUTORIAL.quests.findIndex((q) => q.id === id); return [dayOf(TUTORIAL.quests, n), atNight(TUTORIAL.quests, n)]; };
  assert.deepEqual(['eat', 'crab', 'sleep', 'crate', 'hut', 'storm', 'fire', 'axe', 'raft'].map(when), [[1, false], [1, false], [1, true], [2, false], [2, false], [2, true], [2, true], [3, false], [3, false]]);
});
