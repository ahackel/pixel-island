import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDS, HUT_AT, type BagItem } from './crafts.ts';
import { hintNow, stepsOf } from './hints.ts';
import { ROCKY, TUTORIAL } from './islands.ts';
import type { Loca } from './quests.ts';
import loca from './content/loca.json' with { type: 'json' };

const QUESTS = TUTORIAL.quests;
const at = (id: string, bag: BagItem[] = [], more = {}) => ({ bag, flags: [], builds: [], quest: { quest: QUESTS.findIndex((q) => q.id === id), count: 0, done: false }, ...more });
const hint = (id: string, bag?: BagItem[], dark = false, more = {}) => hintNow(at(id, bag, more), QUESTS, dark);

test('every quest of the tutorial has a hint, whatever is in the bag, by day and by night', () => {
  const bags: BagItem[][] = [[], ['wood'], ['stone'], ['wood', 'stone'], ['spear'], ['coconut'], ['fire'], ['fire', 'wood'], ['axe'], ['vine'], ['wood', 'stone', 'vine'], ['log', 'log', 'log', 'log'], ['hammer', 'wood', 'leaf']];
  for (const q of QUESTS) for (const bag of bags) for (const dark of [false, true]) {
    const say = hint(q.id, bag, dark);
    assert.ok(say && say in loca, `${q.id}, ${bag}, ${dark ? 'night' : 'day'}: ${say}`);
  }
});

test('a hint names the next step only: it changes as the player gets on', () => {
  const steps = [hint('fish'), hint('fish', ['wood']), hint('fish', ['wood', 'stone']), hint('fish', ['spear'])];
  assert.equal(new Set(steps).size, steps.length);
  assert.notEqual(hint('crab', ['spear']), hint('crab', ['spear'], true));
  assert.equal(hint('hut'), 'lack.hammer');
  assert.equal(hint('hut', ['hammer', 'wood']), 'think.toSite');
  assert.equal(hint('raft', [], false, { builds: [{ kind: 'raft', i: 3, j: 3, stage: BUILDS.raft.stages.length }] }), 'hint.sail');
  assert.equal(hint('eat', [], false, { quest: { quest: 0, count: 1, done: true } }), null);
});

test('a quest of several steps says how far it is', () => {
  assert.deepEqual(stepsOf(at('axe', [], { quest: { quest: QUESTS.findIndex((q) => q.id === 'axe'), count: 2, done: false } }), QUESTS), [2, 4]);
  assert.deepEqual(stepsOf(at('hut', [], { builds: [{ kind: 'hut', ...HUT_AT, stage: 3 }] }), QUESTS), [3, 8]);
  assert.equal(stepsOf(at('eat'), QUESTS), null);
});

test('the survivor knows of no game: only hints say what to tap, and they are nobody\'s thoughts', () => {
  for (const [id, { en, de }] of Object.entries({ ...loca, ...ROCKY.loca } as Loca)) {
    if (!id.startsWith('hint.')) assert.doesNotMatch(`${en} ${de}`, /\btap|\btipp/i, id);
    else assert.doesNotMatch(`${en} ${de}`, /\b(I|I’m|I’ll|my|ich|mein\w*|mich|mir)\b/, id);
  }
});
