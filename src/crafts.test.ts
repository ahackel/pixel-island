import { test } from 'node:test';
import assert from 'node:assert/strict';
import loca from './content/loca.json' with { type: 'json' };
import items from './content/items.json' with { type: 'json' };
import { BAG_ITEMS, BUILDS, checkItems, checkRecipes, FISH_ITEMS, FOOD, GROUPS, holds, HUT_PLAN, isA, isThing, lacking, LOOSE, takeOne, almost, canMake, isPart, partsOf, RECIPES, recipeOf, cellsOf, hasRoom, kindsIn, BAG_SLOTS, takeFrom, type BagItem } from './crafts.ts';
import { LOOT } from '@pixel/engine/world/loot.ts';

test('every thing the scene editor can put in a chest is a bag item', () => {
  for (const l of LOOT) assert.ok(BAG_ITEMS.includes(l.id as BagItem), l.id);
});

test('stick and stone make a spear, with a vine an axe, in any order and with nothing over', () => {
  assert.equal(recipeOf(['wood', 'stone'], 'stump')?.makes, 'spear');
  assert.equal(recipeOf(['vine', 'stone', 'wood'], 'stump')?.makes, 'axe');
  assert.equal(recipeOf(['wood', 'wood'], 'stump'), undefined);
  assert.equal(recipeOf(['wood', 'stone', 'stone'], 'stump'), undefined);
  assert.equal(recipeOf([], 'stump'), undefined);
});

test('a build stage takes exactly what it needs', () => {
  const bag: BagItem[] = ['leaf', 'leaf', 'axe'];
  assert.deepEqual(lacking('hut', 0, bag), ['wood', 'hammer']);
  bag.push('hammer');
  assert.deepEqual(lacking('hut', 0, bag), ['wood']);
  // The roof goes on a leaf at a time.
  assert.deepEqual(lacking('hut', 4, bag), []);
  takeFrom(bag, BUILDS.hut.stages[4]);
  assert.deepEqual(lacking('hut', 5, bag), []);
  takeFrom(bag, BUILDS.hut.stages[5]);
  assert.deepEqual(lacking('hut', 6, bag), ['leaf']);
  // The hammer is not used up.
  assert.deepEqual(bag, ['axe', 'hammer']);
  assert.deepEqual(lacking('raft', 1, ['log', 'rope']), ['log']);
});

test('the hut plan has a stage for every cost', () => {
  assert.equal(HUT_PLAN.length, BUILDS.hut.stages.length);
  // Four leaves after the walls, each thatching more of the roof until it is whole.
  assert.deepEqual(HUT_PLAN.slice(-4).map((s) => 'roof' in s && s.roof), [0.25, 0.5, 0.75, 1]);
});

test('with something missing it is almost right, and only a bag with all of it is enough', () => {
  assert.ok(almost(['vine', 'stone'], 'stump') && almost(['wood', 'stone'], 'stump') && almost(['wood'], 'stump'));
  assert.ok(!almost(['wood', 'wood'], 'stump') && !almost(['coconut', 'stone'], 'stump') && !almost(['wood', 'stone', 'vine'], 'stump'));
  assert.ok(canMake(['coconut', 'stone', 'wood'], 'stump') && !canMake(['stone', 'vine'], 'stump'));
});

test('the pot has recipes of its own, and any fish will do for the soup', () => {
  for (const fish of ['fish', 'wrasse', 'snapper'] as const) assert.equal(recipeOf([fish], 'pot')?.makes, 'fishSoup');
  assert.equal(recipeOf(['coconut', 'crab'], 'pot')?.makes, 'crabStew');
  assert.ok(almost(['crab'], 'pot') && !almost(['fish'], 'pot') && !almost(['crab', 'fish'], 'pot'));
  assert.equal(recipeOf(['wood', 'stone'], 'pot'), undefined);
  assert.equal(recipeOf(['fish'], 'stump'), undefined);
  assert.ok(isPart('snapper', 'pot') && !isPart('snapper', 'stump') && !isPart('wood', 'pot'));
  assert.deepEqual(partsOf(['crab', 'fish'], ['wrasse', 'wood']), [null, 'wrasse']);
});

test('things of a kind share a slot, so a full bag still takes more of what is in it', () => {
  assert.deepEqual(kindsIn(['wood', 'stone', 'wood']), ['wood', 'stone']);
  const bag = BAG_ITEMS.slice(0, BAG_SLOTS - 1), [next, last] = BAG_ITEMS.slice(BAG_SLOTS - 1);
  bag.push(bag[0], bag[0]);
  assert.ok(hasRoom(bag) && hasRoom(bag, next));
  bag.push(next);
  assert.ok(!hasRoom(bag) && !hasRoom(bag, last) && hasRoom(bag, next));
});

test('things stay where they were put in the bag, new ones take the first free place', () => {
  const cells = cellsOf(['wood', 'stone', 'wood'], [null, null, 'stone', 'vine', 'stone']);
  assert.equal(cells.length, BAG_SLOTS);
  assert.deepEqual(cells.slice(0, 5), ['wood', null, 'stone', null, null]);
  assert.deepEqual(cellsOf([], cells), Array(BAG_SLOTS).fill(null));
});

test('the shipped items and recipes are valid', () => {
  assert.deepEqual(checkItems(items, loca), []);
  assert.deepEqual(checkRecipes(RECIPES, loca), []);
  // Every bag slot says something there is text for, and every food its thought.
  for (const item of BAG_ITEMS) assert.ok(item in loca, item);
});

// What the lists were while they were written in code: the data must give the same.
test('the items as data give the bag, the loose things, the fish and the food the game had, and the Island 2 additions', () => {
  assert.deepEqual(BAG_ITEMS, ['coconut', 'wood', 'fire', 'stone', 'spear', 'fish', 'wrasse', 'snapper', 'crab', 'leaf', 'vine', 'axe', 'rope', 'cloth', 'log', 'hammer', 'crate', 'lantern', 'key', 'pot', 'flint', 'fishSoup', 'crabStew', 'omelette', 'mushroomStew', 'grilledFish', 'grilledCrab', 'egg', 'mushroom', 'shovel', 'map', 'compass', 'silk', 'net', 'coin', 'skull']);
  assert.deepEqual(LOOSE, ['wood', 'vine', 'rope', 'cloth', 'log', 'hammer', 'pot', 'flint']);
  assert.deepEqual(FISH_ITEMS, ['fish', 'wrasse', 'snapper']);
  assert.deepEqual(FOOD, {
    coconut: { fills: 0.35, yum: 'think.yum' },
    fish: { fills: 0.5, yum: 'think.yumFish' },
    wrasse: { fills: 0.5, yum: 'think.yumFish' },
    snapper: { fills: 0.5, yum: 'think.yumFish' },
    crab: { fills: 0.5, yum: 'think.yumCrab' },
    fishSoup: { fills: 0.8, yum: 'think.yumSoup' },
    crabStew: { fills: 0.9, yum: 'think.yumStew' },
    omelette: { fills: 0.7, yum: 'think.yumOmelette' },
    mushroomStew: { fills: 0.8, yum: 'think.yumStew' },
    grilledFish: { fills: 0.7, yum: 'think.yumGrilled' },
    grilledCrab: { fills: 0.7, yum: 'think.yumGrilled' },
  });
  assert.deepEqual(RECIPES.map((r) => [r.needs, r.makes]), [[['wood', 'stone'], 'spear'], [['wood', 'stone', 'vine'], 'axe'], [['wood', 'flint'], 'fire'], [['wood', 'silk'], 'net'], [['fish'], 'fishSoup'], [['crab', 'coconut'], 'crabStew'], [['egg'], 'omelette'], [['mushroom'], 'mushroomStew']]);
});

test('bad items and recipes are caught', () => {
  const bad = checkItems({ 'bad id': {}, a: 5, b: { loose: 'yes', group: 3, sparkle: 1 }, e: { loose: true }, c: { food: { fills: 2, yum: 'nada' } }, d: {} }, loca);
  for (const part of ['bad id', 'not an object', 'loose is true or false', 'group is a name', 'unknown field "sparkle"', 'needs the pickup thought "think.e"', 'fills 0 to 1', 'text "nada"', 'no name']) assert.ok(bad.some((l) => l.includes(part)), part);
  assert.deepEqual(checkItems([], loca), ['items: not an object']);
  const worse = checkRecipes([{ needs: ['wood'], makes: 'gold', thought: 'nope' }, { needs: ['wood', 'stone'], makes: 'wood', thought: 'think.spear' }, 4], loca);
  for (const part of ['two or more', 'unknown item "gold"', 'unknown text "nope"', 'makes what it needs', 'not an object']) assert.ok(worse.some((l) => l.includes(part)), part);
  assert.deepEqual(checkRecipes({}, loca), ['recipes: not a list']);
});

test('an item is called by its own name or its group: "fish" is every kind of fish', () => {
  assert.deepEqual(GROUPS, ['fish', 'dish']);
  assert.ok(isA('wrasse', 'fish') && isA('fish', 'fish') && isA('wrasse', 'wrasse'));
  assert.ok(!isA('crab', 'fish') && !isA('wrasse', 'snapper'));
  assert.ok(isThing('fish') && isThing('pot') && !isThing('gold') && !isThing(3));
  assert.ok(holds(['stone', 'snapper'], 'fish') && holds(['stone', 'snapper'], 'snapper') && !holds(['stone', 'snapper'], 'wrasse') && !holds([], 'fish'));
});

test('taking a thing out of the bag takes the first, by item or group, and says which', () => {
  const bag: BagItem[] = ['stone', 'wrasse', 'fish', 'pot'];
  assert.equal(takeOne(bag, 'fish'), 'wrasse');
  assert.deepEqual(bag, ['stone', 'fish', 'pot']);
  assert.equal(takeOne(bag, 'pot'), 'pot');
  assert.equal(takeOne(bag, 'crab'), null);
  assert.deepEqual(bag, ['stone', 'fish']);
});

test('a stick and flint make a torch, the way to a fire on an island with no lightning', () => {
  assert.equal(recipeOf(['flint', 'wood'], 'stump')?.makes, 'fire');
  assert.equal(recipeOf(['stone', 'flint'], 'stump'), undefined);
  const bag: BagItem[] = ['wood', 'stone', 'flint'];
  const r = recipeOf(['wood', 'flint'], 'stump')!;
  takeFrom(bag, r.needs);
  assert.deepEqual(bag, ['stone']);
});
