import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSpots, doneAlready, holdsNow, overnight, spotsNow, type SpotDef } from './spots.ts';
import { checkDialogue, effectsIn, type Dialogue } from './dialogue.ts';
import loca from './content/loca.json' with { type: 'json' };
import type { Quest } from './quests.ts';

const quests = ['a', 'b', 'c'].map((id) => ({ id }) as Quest);
const game = (quest: number, flags: string[] = [], done = false) => ({ bag: ['egg' as const], flags, quest: { quest, count: 0, done } });

test('conditions ask the story, the flags and the bag; what only the game knows is left to it', () => {
  assert.equal(holdsNow('quest:b', game(1), quests), true);
  assert.equal(holdsNow('quest:b', game(1, [], true), quests), false);
  assert.equal(holdsNow('from:b', game(1, [], true), quests), true);
  assert.equal(holdsNow('from:b', game(0), quests), false);
  assert.equal(holdsNow('from:nowhere', game(2), quests), false);
  assert.equal(holdsNow('has:egg', game(0), quests), true);
  assert.equal(holdsNow('flag:burnt.$', game(0, ['burnt.web1']), quests, 'web1'), true);
  assert.equal(holdsNow('flag:burnt.$', game(0, ['burnt.web1']), quests, 'web2'), false);
  assert.equal(holdsNow('tall', game(0), quests), undefined);
});

test('spots at one marker take turns by their conditions, and what was of the day is gone in the morning', () => {
  const spots: SpotDef[] = [{ id: 'nest', at: 'n', unless: 'flag:day.$' }, { id: 'empty', at: 'n', when: 'flag:day.$' }, { id: 'later', at: 'n', when: 'from:c' }];
  const ids = (flags: string[], quest = 0) => spotsNow(spots, game(quest, flags), quests).map((s) => s.id);
  assert.deepEqual(ids([]), ['nest']);
  assert.deepEqual(ids(['day.n']), ['empty']);
  assert.deepEqual(ids([], 2), ['nest', 'later']);
  assert.deepEqual(overnight(['day.n', 'dogFree']), ['dogFree']);
});

test('bad spots are caught', () => {
  const lines = checkSpots([{ id: 'a', at: 'gone' }, { id: 'a', at: 'n', look: 'dragon' }, { id: 'b', at: 'n', scene: 'moon' }, { id: 'c', at: 'n', person: 'nobody', animal: 'dog' }, { id: 'd', at: 'n', when: 'tall' }, { id: 'e', at: 'n', r: 1, stand: 0.5 }, { id: 'f', at: 'n', comes: { from: 'nowhere', when: 'flag:a' } }, 5],
    'home', (s) => (s === 'home' ? ['n'] : null), ['a'], { images: ['web'], people: ['smuggler'], animals: ['dog'] });
  for (const part of ['no marker "gone"', 'no marker "nowhere" to come from', 'the id is taken', 'no image "dragon"', 'no scene "moon"', 'no person "nobody"', 'one of look', 'unknown condition "tall"', 'stands nearer', 'needs an id']) assert.ok(lines.some((l) => l.includes(part)), part);
});

test('a malformed dialogue is caught', () => {
  const d = { with: 'nobody', start: 'nowhere', nodes: {
    a: { say: 'nope', replies: [{ text: 'long', go: 'zzz' }] },
    b: { say: 'think.yum', go: 'a', end: true },
    c: { say: 'think.yum', do: [{ reach: 'dance' }], end: true },
  } } as Dialogue;
  const bad = checkDialogue('x', d, { loca: { ...loca, long: { en: 'A reply far too long for a phone', de: 'Kurz' } }, goals: ['eat'], items: [] }, ['smuggler']);
  for (const part of ['whom nobody knows', 'no node', 'unknown text "nope"', 'can never be reached', 'exactly one', 'offers 2 or 3', 'too wide for a phone', 'goal "dance"']) assert.ok(bad.some((l) => l.includes(part)), part);
  assert.deepEqual(effectsIn(d), [{ reach: 'dance' }]);
  assert.deepEqual(effectsIn(undefined), []);
});

test('a quest whose goal was missed is done by what has happened since', () => {
  const missed = [{ id: 'cave', already: 'flag:cageOpen' }, { id: 'dog' }] as Quest[];
  assert.equal(doneAlready(game(0), missed), false);
  assert.equal(doneAlready(game(0, ['cageOpen']), missed), true);
  assert.equal(doneAlready(game(0, ['cageOpen'], true), missed), false, 'once is enough');
  assert.equal(doneAlready(game(1, ['cageOpen']), missed), false);
});
