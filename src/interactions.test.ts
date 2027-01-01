import { test } from 'node:test';
import assert from 'node:assert/strict';
import loca from './content/loca.json' with { type: 'json' };
import { checkRules, hasRule, ruleFor, RULES, type Condition, type Rule } from './interactions.ts';
import { HANDLERS, idle, run, type Doer } from './effects.ts';
import { BUNDLES } from './islands.ts';
import { knownGoals } from './quests.ts';
import type { BagItem } from './crafts.ts';

/** Every goal that exists: the game's own, and those quests wait for. */
const GOALS = knownGoals(BUNDLES.flatMap((b) => b.quests));

const none = () => false;
/** What a rule does, as a list of lines. `full`: the bag has no room. */
function doing(rule: Rule, full = false): string[] {
  const log: string[] = [];
  const d: Doer = { ...idle, think: (id) => log.push(`think ${id}`), reach: (g) => log.push(`reach ${g}`), give: (i) => log.push(`give ${i}`), take: (n) => log.push(`take ${n}`), full: () => full, call: (h) => log.push(`call ${h}`) };
  run(rule.do, d);
  return log;
}
const on = (target: Rule['on'], hand: BagItem | null, yes: Condition[] = []) => {
  const r = ruleFor(target, hand, (c) => yes.includes(c));
  return r && doing(r);
};

test('the shipped interactions are valid', () => {
  assert.deepEqual(checkRules(RULES, loca, GOALS), []);
});

test('every handler is used by a rule, so none is left over', () => {
  const used = new Set(BUNDLES.flatMap((b) => b.rules).flatMap((r) => r.do.flatMap((e) => ('call' in e ? [e.call] : []))));
  assert.deepEqual(HANDLERS.filter((h) => !used.has(h)), []);
});

test('bad interactions are caught', () => {
  const bad = checkRules(
    [{ on: 'door', do: [{ think: 'think.crate' }] }, { on: 'crate', hand: 'sword', do: [{ think: 'nope' }, { reach: 'dance' }, { give: 'gold' }, { call: 'explode' }, { room: 1 }, { think: 'think.crate', reach: 'eat' }, { wave: 1 }] }, { on: 'palm', when: 'rainy', do: [] }, 5],
    loca,
    GOALS,
  );
  for (const part of ['target "door"', 'hand "sword"', 'text "nope"', 'goal "dance"', 'item "gold"', 'handler "explode"', 'room is written as true', 'exactly one', 'effect "wave"', 'condition "rainy"', 'list of effects', 'not an object']) {
    assert.ok(bad.some((l) => l.includes(part)), part);
  }
  assert.deepEqual(checkRules('nope', loca, GOALS), ['interactions: not a list']);
  // What belongs to a quest's start is not for a hand on a thing.
  const start = checkRules([{ on: 'crate', do: [{ weather: 'rain' }, { washUp: ['crate'] }, { stones: 2 }, { strike: true }] }], loca, GOALS);
  assert.equal(start.filter((l) => l.includes('is not for an interaction')).length, 4);
});

test('a rule an earlier one always wins over is caught', () => {
  const rules: Rule[] = [
    { on: 'crate', do: [{ think: 'think.crate' }] },
    { on: 'crate', hand: 'stone', do: [{ think: 'think.smashed' }] },
    { on: 'palm', hand: ['axe', 'stone'], do: [{ think: 'think.tooSmall' }] },
    { on: 'palm', hand: 'axe', do: [{ think: 'think.felled' }] },
    { on: 'palm', hand: 'axe', when: 'tall', do: [{ think: 'think.felled' }] },
    { on: 'stump', hand: 'wood', when: 'tall', do: [{ think: 'think.haveFire' }] },
    { on: 'stump', hand: 'wood', do: [{ think: 'think.needStick' }] },
  ];
  const lines = checkRules(rules, loca, GOALS);
  assert.deepEqual(lines.map((l) => l.slice(0, 14)), ['interaction 2:', 'interaction 4:', 'interaction 5:']);
});

test('the first rule that fits wins, and a hand that fits none gets none', () => {
  const rules: Rule[] = [
    { on: 'palm', hand: 'axe', when: 'tall', do: [{ think: 'a' }] },
    { on: 'palm', hand: 'axe', do: [{ think: 'b' }] },
  ];
  assert.equal(ruleFor('palm', 'axe', () => true, rules), rules[0]);
  assert.equal(ruleFor('palm', 'axe', none, rules), rules[1]);
  assert.equal(ruleFor('palm', null, none, rules), null);
  assert.equal(ruleFor('crate', 'axe', none, rules), null);
});

test('a full bag stops a rule at its room effect, saying so', () => {
  const r = ruleFor('palm', null, none)!;
  assert.deepEqual(doing(r, false), ['give leaf', 'think think.leaf']);
  assert.deepEqual(doing(r, true), ['think think.full']);
});

// The story's first week as the game plays it: these are what the code did before the rules were data.
test('a crate: smashed by a stone or the hammer, prised by the axe, taken by an empty hand, else left shut', () => {
  for (const hand of ['stone', 'hammer'] as const) assert.deepEqual(on('crate', hand), ['call smashCrate', 'think think.smashed', 'reach open']);
  assert.deepEqual(on('crate', 'axe'), ['call priseCrate', 'think think.opened', 'reach open']);
  assert.deepEqual(on('crate', null), ['call removeItem', 'give crate', 'think think.crateTaken']);
  for (const hand of ['wood', 'fire', 'spear', 'coconut'] as const) assert.deepEqual(on('crate', hand), ['think think.crate']);
});

test('a palm: the axe fells a tall one, a small one is too small, any other hand gets a leaf', () => {
  assert.deepEqual(on('palm', 'axe', ['tall']), ['call fell', 'think think.felled']);
  assert.deepEqual(on('palm', 'axe'), ['think think.tooSmall']);
  assert.deepEqual(on('palm', null), ['give leaf', 'think think.leaf']);
  assert.deepEqual(on('palm', 'stone'), ['give leaf', 'think think.leaf']);
});

test('the burning stump: a stick catches, a torch has it already, anything else needs a stick', () => {
  assert.deepEqual(on('stump', 'wood'), ['call lightTorch', 'think think.gotFire']);
  assert.deepEqual(on('stump', 'fire'), ['think think.haveFire']);
  assert.deepEqual(on('stump', null), ['think think.needStick']);
  assert.deepEqual(on('stump', 'stone'), ['think think.needStick']);
});

test('wood with a torch: a campfire, but only by the hut while the quest wants one there', () => {
  assert.deepEqual(on('wood', 'fire', ['byHut', 'wantsFire']), ['call lightFire', 'think think.campfire', 'reach campfire']);
  assert.equal(on('wood', 'fire', ['wantsFire']), null, 'picked up, to be put by the hut');
  assert.deepEqual(on('wood', 'fire'), ['call lightFire', 'think think.campfire']);
  // Without a torch it is picked up like any loose thing: no rule.
  assert.equal(on('wood', null), null);
  assert.equal(on('wood', 'wood'), null);
});

test('cooking: the pot on a lit campfire makes fish soup from a fish, else says what is missing', () => {
  for (const hand of ['pot', 'fish', null] as const) assert.deepEqual(on('campfire', hand, ['has:pot']), ['call cook']);
  // It stays over the fire: no pot in the bag is needed then.
  for (const hand of ['fish', null] as const) assert.deepEqual(on('campfire', hand, ['potOn']), ['call cook']);
  // Fish and crab are grilled as they are.
  for (const hand of ['fish', 'wrasse', 'snapper'] as const) assert.deepEqual(on('campfire', hand), [`take ${hand}`, 'give grilledFish', 'think think.grilled', 'reach made:grilledFish']);
  assert.deepEqual(on('campfire', 'crab')?.slice(0, 2), ['take crab', 'give grilledCrab']);
  // No other hand does anything to a campfire: a tap on one is to sit down by it (see hasRule).
  for (const hand of ['wood', 'fire', 'stone', null] as const) assert.equal(on('campfire', hand, ['has:fish']), null);
});

test('hasRule: a hand has a rule for a target whatever its conditions say, so the game knows a tap is for it', () => {
  assert.equal(hasRule('campfire', 'pot'), true);
  assert.equal(hasRule('stump', null), true);
  assert.equal(hasRule('campfire', 'fish'), true);
  assert.equal(hasRule('spot', 'stone'), false);
  assert.equal(hasRule('crate', null), true);
  const rules: Rule[] = [{ on: 'campfire', do: [{ think: 'think.crate' }] }];
  assert.equal(hasRule('campfire', null, rules), true);
  assert.equal(hasRule('palm', null, rules), false);
});

test('has: conditions name an item or a group, and an unknown one is caught', () => {
  const rule = (when: unknown) => checkRules([{ on: 'campfire', hand: 'pot', when, do: [{ think: 'think.crate' }] }], loca, GOALS);
  assert.deepEqual(rule('has:fish'), []);
  assert.deepEqual(rule('has:coconut'), []);
  assert.deepEqual(rule(['has:fish', 'wantsFire']), []);
  assert.deepEqual(rule(['flag:day.web1', 'flag:burnt.$', 'from:anything']), []);
  assert.equal(rule('flag:').length, 1);
  assert.equal(rule('quest:').length, 1);
  assert.equal(rule('has:gold').length, 1);
  assert.equal(rule('has:').length, 1);
  assert.equal(rule('hasfish').length, 1);
});

test('a rule for a spot names it by its id or its who, the island must have it, and only a rule that names the dog is for it', () => {
  const rules: Rule[] = [
    { on: 'spot', who: 'gap', hand: 'dog', do: [{ think: 'a' }] },
    { on: 'spot', who: 'gap', do: [{ think: 'b' }] },
    { on: 'spot', who: 'web', hand: ['fire'], do: [{ think: 'c' }] },
  ];
  const gap = { id: 'gap' }, web = { id: 'web2', who: 'web' };
  assert.equal(ruleFor('spot', 'dog', none, rules, gap), rules[0]);
  assert.equal(ruleFor('spot', null, none, rules, gap), rules[1]);
  assert.equal(ruleFor('spot', 'sniff', none, rules, gap), null);
  assert.equal(ruleFor('spot', 'fire', none, rules, web), rules[2]);
  assert.equal(ruleFor('spot', null, none, rules, web), null);
  assert.ok(hasRule('spot', 'dog', rules, gap) && !hasRule('spot', 'dog', rules, web));
  const check = (r: object, more = {}) => checkRules([{ do: [{ think: 'think.crate' }], ...r }], loca, GOALS, more).length;
  assert.equal(check({ on: 'spot', who: 'web' }, { spots: ['web'] }), 0);
  assert.equal(check({ on: 'spot', who: 'web' }), 1);
  assert.equal(check({ on: 'spot' }, { spots: ['web'] }), 1);
  assert.equal(check({ on: 'crate', who: 'web' }, { spots: ['web'] }), 1);
  assert.equal(check({ on: 'spot', who: 'web', when: 'quest:nap' }, { spots: ['web'], quests: ['eat'] }), 1);
  assert.equal(check({ on: 'spot', who: 'web', do: [{ talk: 'nobody' }] }, { spots: ['web'], dialogues: ['hello'] }), 1);
});
