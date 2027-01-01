// Whether a story can be finished, from its data alone: walks the quests in order and, at each, works out what can be had
// by then (what earlier quests washed up or gave, what is always to be had, what recipes and rules make) and asks whether
// the quest's goal can be reached with that. It says what a goal lacks, so a quest that waits for something nothing
// brings, or brings too late, shows up in `npm test` and not in the middle of a game.
//
// It is a model of what main.ts does, small on purpose, and it can only be as true as that: it knows what is always to
// be had (NATURAL), what the game's own handlers yield (HANDLER_YIELDS) and what each goal the game's code reports takes
// (`codeGoal`). It does not count (four logs, four leaves) and does not use things up: what an earlier quest brought is
// taken to be still there. Plain data and rules, no page or engine code, so the tests can use it.
import { BUILDS, FISH_ITEMS, FOOD, holds, RECIPES, type BagItem, type BuildKind, type Recipe } from './crafts.ts';
import { effectsIn, type Dialogues } from './dialogue.ts';
import type { Effect, Handler } from './effects.ts';
import { HELD, type Condition, type Rule } from './interactions.ts';
import type { Bundle } from './islands.ts';
import { weatherOf, type Quest } from './quests.ts';
import { DOG_FREE, holdsNow, named, type SpotDef } from './spots.ts';

/** What every island always has: coconuts fall from the palms, the sea leaves wood each morning. */
export const NATURAL: readonly BagItem[] = ['coconut', 'wood'];

/** What the game's handlers put on the ground or in the bag (actions.ts): one entry for each, so a new handler must say. */
export const HANDLER_YIELDS: Record<Handler, readonly BagItem[]> = {
  smashCrate: ['rope', 'wood'],
  priseCrate: ['rope'],
  removeItem: [],
  fell: ['log'],
  lightTorch: ['fire'],
  lightFire: [],
  // What is made at the stump and in the pot comes from the recipes.
  craft: [],
  cook: [],
};

/** What is to be had, and what stands in the world, at some point of the story. */
interface World {
  items: Set<BagItem>;
  /** A campfire can burn (a torch can be put to wood). */
  lit: boolean;
  /** A crate has washed up. */
  crate: boolean;
  /** Lightning has struck a palm, which burns as a stump. */
  stump: boolean;
  /** Goals that some rule that can be done reaches. */
  reached: Set<string>;
  /** Flags some rule that can be done sets. */
  flags: Set<string>;
  /** The quest under way, by index. */
  quest: number;
  quests: readonly Quest[];
}

const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const have = (w: World, name: string) => holds([...w.items], name);

/** What an island has that its rules name. */
export type Places = Partial<Pick<Bundle, 'spots' | 'dialogues' | 'extra'>>;
/** Whether a condition can hold: about the story, the flags or the bag; one only the game can answer is taken to. */
const can = (c: Condition, w: World, at?: string) =>
  holdsNow(c, { bag: [...w.items], flags: [...w.flags], quest: { quest: w.quest, count: 0, done: false } }, w.quests, at) ?? true;
/** Whether one that must not hold is sure to: only the story's own place is, as a flag may not be set yet and a bag may be empty. */
const must = (c: Condition, w: World) => /^(quest|from):/.test(c) && can(c, w);
/** A rule's effects, with those of the dialogues it opens. */
const effectsOf = (r: Rule, dialogues: Dialogues = {}): Effect[] => r.do.flatMap((e) => ('talk' in e ? [e, ...effectsIn(dialogues[e.talk])] : [e]));
/** The spots a rule is for that can be there. */
const spotsFor = (r: Rule, w: World, spots: readonly SpotDef[] = []) =>
  spots.filter((s) => (r.who === s.id || r.who === s.who) && list(s.when).every((c) => can(c, w, s.at)) && !list(s.unless).some((c) => must(c, w)));

/** Why a rule cannot be done with what is to be had, or null if it can. */
function blocked(r: Rule, w: World, at?: string): string | null {
  if ((r.on === 'spot' || r.on === 'near') && at === undefined) return `no ${r.who} to be found`;
  const target = { spot: true, near: true, crate: w.crate, palm: true, stump: w.stump, wood: w.items.has('wood'), campfire: w.lit }[r.on];
  if (!target) return `no ${r.on === 'campfire' ? 'lit campfire' : r.on === 'stump' ? 'burning stump (no lightning)' : r.on === 'crate' ? 'crate' : r.on}`;
  const hands = list(r.hand).filter((h) => h !== 'empty');
  if (r.hand !== undefined && !list(r.hand).includes('empty') && !hands.some((h) => (HELD.includes(h) ? w.items.has(h as BagItem) : w.flags.has(DOG_FREE)))) return `nothing to hold of ${hands.join(', ')}`;
  for (const c of list(r.when)) if (!can(c, w, at)) return c.startsWith('has:') ? `no ${c.slice(4)} in the bag` : `${c} does not hold`;
  for (const c of list(r.unless)) if (must(c, w)) return `${c} holds`;
  for (const e of r.do) if ('take' in e && !have(w, e.take)) return `no ${e.take} to take`;
  return null;
}

/** Lets everything that follows from what is to be had happen, until nothing new does. */
function settle(w: World, rules: readonly Rule[], places: Places): void {
  for (let changed = true; changed;) {
    changed = false;
    const add = (item: BagItem) => {
      if (!w.items.has(item)) { w.items.add(item); changed = true; }
    };
    NATURAL.forEach(add);
    for (const r of RECIPES) if (!lacksFor(r, w).length) add(r.makes);
    if (w.items.has('spear')) FISH_ITEMS.forEach(add);
    // Every night, and on windy days.
    add('crab');
    for (const f of places.extra?.finds ?? []) if (!lacks(w, f.needs).length) f.gives.forEach(add);
    for (const r of rules) for (const at of r.who ? spotsFor(r, w, places.spots).map((s) => s.at) : [undefined]) {
      if (blocked(r, w, at)) continue;
      for (const e of effectsOf(r, places.dialogues)) {
        if ('give' in e) add(e.give);
        else if ('flag' in e) {
          const f = named(e.flag, at);
          if (!w.flags.has(f)) { w.flags.add(f); changed = true; }
        }
        else if ('call' in e) {
          HANDLER_YIELDS[e.call].forEach(add);
          if (e.call === 'lightFire' && !w.lit) { w.lit = true; changed = true; }
        } else if ('reach' in e && !w.reached.has(e.reach)) { w.reached.add(e.reach); changed = true; }
      }
    }
  }
}

/** What a build takes: every item of its stages, and its tools. */
const buildItems = (kind: BuildKind): BagItem[] => [...new Set([...BUILDS[kind].stages.flat(), ...(('tools' in BUILDS[kind] ? BUILDS[kind].tools : []) as readonly BagItem[])])];
const lacks = (w: World, items: readonly BagItem[]) => items.filter((i) => !w.items.has(i));
/** What is missing for a recipe: for one of the pot, that and a fire too. */
const lacksFor = (r: Recipe, w: World): string[] => [...lacks(w, r.needs), ...(r.at === 'pot' ? [...lacks(w, ['pot']), ...(w.lit ? [] : ['lit campfire'])] : [])];

/** What a goal the game's own code reports takes, as what is missing; null if it can be reached; undefined if it is not such a goal. */
function codeGoal(q: Quest, w: World, earlier: ReadonlySet<string>): string | null | undefined {
  const lacking = (items: readonly BagItem[]) => {
    const missing = lacks(w, items);
    return missing.length ? `nothing gives ${missing.join(', ')}` : null;
  };
  switch (q.goal) {
    case 'eat': return (Object.keys(FOOD) as BagItem[]).some((f) => w.items.has(f)) ? null : 'no food';
    case 'sleep': return null;
    case 'fish': return lacking(['spear']);
    case 'crab': return null;
    case 'log': return lacking(['axe']);
    case 'hut': return lacking(buildItems('hut'));
    case 'stormOver': return !earlier.has('hut') ? 'no hut built before it' : weatherOf(q) === 'storm' ? null : 'there is no storm: the quest brings none';
    case 'sail': return lacking(buildItems('raft'));
    default: return undefined;
  }
}

/** What a goal waits for, as what is missing; null if it can be reached with what is to be had. */
function unreachable(q: Quest, rules: readonly Rule[], w: World, earlier: ReadonlySet<string>, places: Places): string | null {
  if (w.reached.has(q.goal)) return null;
  const code = codeGoal(q, w, earlier);
  if (code !== undefined) return code;
  const [kind, item] = q.goal.split(':');
  if (kind === 'got' && item) return w.items.has(item as BagItem) ? null : `nothing gives ${item}`;
  if (kind === 'ate' && item) return w.items.has(item as BagItem) && FOOD[item as BagItem] ? null : `no ${item} to eat`;
  if (kind === 'made' && item) {
    const recipes = RECIPES.filter((r) => r.makes === item);
    if (recipes.some((r) => !lacksFor(r, w).length)) return null;
    const missing = recipes.map((r) => `${r.needs.join(' + ')}: ${lacksFor(r, w).join(', ')} missing`);
    const why = rules.filter((r) => effectsOf(r, places.dialogues).some((e) => 'reach' in e && e.reach === q.goal)).map((r) => blocked(r, w, spotsFor(r, w, places.spots)[0]?.at)).filter(Boolean);
    return [...missing, ...why].join('; ') || `no recipe or rule makes ${item}`;
  }
  const why = rules.filter((r) => effectsOf(r, places.dialogues).some((e) => 'reach' in e && e.reach === q.goal)).map((r) => blocked(r, w, spotsFor(r, w, places.spots)[0]?.at));
  return why.length ? `no rule that reaches it can be done: ${why.join('; ')}` : 'nothing reports it';
}

/**
 * What stops a story being finished, as lines; empty when every quest's goal can be reached, in order, with what the
 * quests before it and its own start bring.
 */
export function checkStory(quests: readonly Quest[], rules: readonly Rule[], places: Places = {}): string[] {
  const out: string[] = [];
  const w: World = { items: new Set(), lit: false, crate: false, stump: false, reached: new Set(), flags: new Set(), quest: 0, quests };
  const earlier = new Set<string>();
  quests.forEach((q, k) => {
    w.quest = k;
    for (const e of q.start ?? []) {
      if ('washUp' in e) {
        for (const item of Array.isArray(e.washUp) ? e.washUp : e.washUp.items) w.items.add(item as BagItem);
        if ((Array.isArray(e.washUp) ? e.washUp : e.washUp.items).includes('crate')) w.crate = true;
      } else if ('stones' in e) w.items.add('stone');
      else if ('give' in e) w.items.add(e.give);
      else if ('strike' in e) w.stump = true;
      else if ('flag' in e) w.flags.add(e.flag);
    }
    settle(w, rules, places);
    const why = unreachable(q, rules, w, earlier, places);
    if (why) out.push(`quest ${k + 1} "${q.id}": the goal "${q.goal}" cannot be reached: ${why}`);
    earlier.add(q.goal);
  });
  return out;
}
