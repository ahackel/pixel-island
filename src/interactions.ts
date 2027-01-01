// What the survivor does with what is in hand on a thing in the world: a stone on the crate, the axe on a palm, a stick
// on the burning stump. The rules are data (content/interactions.json), tried in order, the first that fits wins, and
// each is a list of effects (effects.ts): a thought, a goal reached, a thing into the bag, or a named handler for what only
// the game can do (a crate falling apart, a palm cut down). Plain rules, no page or engine code, so the tests can use them.
import data from './content/interactions.json' with { type: 'json' };
import { BAG_ITEMS, isThing, type BagItem } from './crafts.ts';
import { checkEffects, FLAG, type Effect, type Known } from './effects.ts';

/**
 * The things in the world a hand can act on. `spot` is one of the island's spots (spots.ts: a person, a web, a nest), `who` says
 * which; `near` is the same spot when the survivor only comes near it: its rule runs by itself.
 */
export const TARGETS = ['crate', 'palm', 'stump', 'wood', 'campfire', 'spot', 'near'] as const;
export type Target = (typeof TARGETS)[number];

/** What a rule may ask about the thing acted on or the game (answered by actions.ts). */
export const CONDITIONS = ['tall', 'byHut', 'wantsFire', 'potOn'] as const;
export type StaticCondition = (typeof CONDITIONS)[number];
/**
 * Or one that names something: `has:<thing>`: the bag holds that item, or any item of that group (`has:fish`); `flag:<name>`:
 * the flag is set (`$` in it is the marker of the spot acted on); `quest:<id>`: that quest is under way; `from:<id>`: it is, or is over.
 */
export const HAS = 'has:', FLAGGED = 'flag:', QUEST = 'quest:', FROM = 'from:';
export type Condition = StaticCondition | `${typeof HAS | typeof FLAGGED | typeof QUEST | typeof FROM}${string}`;
/** `quests`: the ids of the quests there are; left out, any name will do. */
export function isCondition(c: unknown, quests?: readonly string[]): c is Condition {
  if (CONDITIONS.includes(c as StaticCondition)) return true;
  if (typeof c !== 'string') return false;
  if (c.startsWith(HAS)) return isThing(c.slice(HAS.length));
  if (c.startsWith(FLAGGED)) return FLAG.test(c.slice(FLAGGED.length));
  const id = c.startsWith(QUEST) ? c.slice(QUEST.length) : c.startsWith(FROM) ? c.slice(FROM.length) : '';
  return !!id && (!quests || quests.includes(id));
}

/** What a hand holds: an item, or 'empty'. */
export type Held = BagItem | 'empty';
export const HELD: readonly string[] = [...BAG_ITEMS, 'empty'];
/** Not a hand but the dog (dog.ts): sent to a spot (`dog`), or told to sniff near one (`sniff`). Only a rule that names it is for it. */
export const PAWS = ['dog', 'sniff'] as const;
export type Paw = (typeof PAWS)[number];
const isPaw = (h: unknown): h is Paw => PAWS.includes(h as Paw);

export interface Rule {
  on: Target;
  /** Which spot, by its id or its `who` (spots.ts); for `spot` and `near` only. */
  who?: string;
  /** One item, a list of them, 'empty', or the dog's `dog` and `sniff`; left out, any hand (and an empty one). */
  hand?: Held | Paw | (Held | Paw)[];
  /** Conditions that must hold / must not hold. */
  when?: Condition | Condition[];
  unless?: Condition | Condition[];
  do: Effect[];
}

export const RULES = data as Rule[];

const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

/** The first rule for `on` that fits what is in `hand` (null: empty) and the conditions `is` answers; none if no rule fits. */
export function ruleFor(on: Target, hand: BagItem | Paw | null, is: (c: Condition) => boolean, rules: readonly Rule[] = RULES, spot?: { id: string; who?: string }): Rule | null {
  return rules.find((r) => fits(r, on, hand, spot) && list(r.when).every(is) && !list(r.unless).some(is)) ?? null;
}
/** Whether a rule is for this target and hand, whatever its conditions say. */
const fits = (r: Rule, on: Target, hand: BagItem | Paw | null, spot?: { id: string; who?: string }) =>
  r.on === on && (r.who === undefined || r.who === spot?.id || r.who === spot?.who) && (r.hand === undefined ? !isPaw(hand) : list(r.hand).includes(hand ?? 'empty'));

/** Whether any rule for `on` fits a hand holding this (`null`: empty), whatever its conditions say. */
export const hasRule = (on: Target, hand: BagItem | Paw | null, rules: readonly Rule[] = RULES, spot?: { id: string; who?: string }): boolean =>
  rules.some((r) => fits(r, on, hand, spot));

/** Whether a rule for `on` names this item: then it is for that, not just for any hand. */
export const isFor = (item: BagItem, on: Target, rules: readonly Rule[] = RULES, spot?: { id: string; who?: string }): boolean =>
  rules.some((r) => r.hand !== undefined && fits(r, on, item, spot));

/**
 * What is wrong with the rules, as lines; empty when they are fine. `loca` is the table of texts, `goals` every goal that exists (see quests.ts);
 * `more`: what the island has to name: its dialogues, its spots (their ids and `who`s) and its quests. Without spots no rule may be for one.
 */
export function checkRules(rules: unknown, loca: object, goals: readonly string[], more: Pick<Known, 'dialogues'> & { spots?: readonly string[]; quests?: readonly string[] } = {}): string[] {
  const out: string[] = [];
  if (!Array.isArray(rules)) return ['interactions: not a list'];
  const ok: Rule[] = [];
  rules.forEach((r: any, n: number) => {
    const w = `interaction ${n + 1}`;
    if (!r || typeof r !== 'object') return void out.push(`${w}: not an object`);
    const before = out.length;
    if (!TARGETS.includes(r.on)) out.push(`${w}: unknown target "${r.on}"`);
    if ((r.on === 'spot' || r.on === 'near') ? !more.spots?.includes(r.who) : r.who !== undefined) out.push(`${w}: unknown spot "${r.who}"`);
    for (const h of list<unknown>(r.hand)) if (!HELD.includes(h as string) && !isPaw(h)) out.push(`${w}: unknown hand "${h}"`);
    for (const key of ['when', 'unless'] as const) {
      for (const c of list<unknown>(r[key])) if (!isCondition(c, more.quests)) out.push(`${w}: unknown condition "${c}" in ${key}`);
    }
    out.push(...checkEffects(r.do, 'rule', w, { loca, goals, items: [], dialogues: more.dialogues }));
    if (out.length === before) {
      // A rule that an earlier one for the same target always wins over can never run.
      const hands = list(r.hand);
      const shadow = ok.find((q) => q.on === r.on && q.who === r.who && !list(q.when).length && !list(q.unless).length && (q.hand === undefined ? !hands.length || !hands.every(isPaw) : (hands.length > 0 && hands.every((h) => list(q.hand).includes(h)))));
      if (shadow) out.push(`${w}: never reached, an earlier rule for "${r.on}" always fits first`);
      ok.push(r);
    }
  });
  return out;
}
