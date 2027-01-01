// The one vocabulary of what happens in the game's content. An interaction (a hand on a thing, interactions.ts) and a
// quest as it starts (quests.ts) are both short lists of these effects, done in the order written. What an effect does
// to the game is actions.ts's (the `Doer`); what a list may say, and its checks, are here. Plain rules, no page or engine
// code, so the tests can use them.
import { RECIPES, BAG_ITEMS, isThing, type BagItem } from './crafts.ts';

/** The weather of a day. */
export const KINDS = ['sunny', 'cloudy', 'windy', 'fog', 'rain', 'storm'] as const;
export type Kind = (typeof KINDS)[number];

export const LOCA_ID = /^[A-Za-z][\w.-]*$/;

/** What only the game can do, by name (actions.ts has one function for each). Everything else is an effect in the data. */
export const HANDLERS = ['smashCrate', 'priseCrate', 'removeItem', 'fell', 'lightTorch', 'lightFire', 'craft', 'cook'] as const;
export type Handler = (typeof HANDLERS)[number];

/**
 * One step, written as an object with one key:
 * - `think`: a thought (a text id).
 * - `reach`: a quest goal reached (a goal is any name; a quest waits for it).
 * - `give`: a thing into the bag.
 * - `take`: the first thing called so (an item, or a group such as `fish`) out of the bag.
 * - `call`: a named handler (`HANDLERS`).
 * - `room`: stop here, saying so, if the bag is full.
 * - `weather`: the weather that lasts from now.
 * - `washUp`: things the sea leaves on the beach: a list, or `{ items, near }` for those within `near` metres of the survivor
 *   (on an island too big to leave them anywhere), or `{ items, at }` at a marker of the island's scene (set in the scene
 *   editor), the first on it and the rest close round it, the same every game.
 * - `stones`: stones laid on the beach, a number or `{ n, near }` or `{ n, at }` likewise; from then on there is always one to find.
 * - `strike`: lightning waits to strike a palm.
 * - `flag`: something that is so from now on, by name (`Game.flags`), which conditions ask for (`flag:<name>`). One starting
 *   `day.` is forgotten in the morning (a nest emptied). `$` in it is the marker the spot acted on stands at.
 * - `talk`: a dialogue (dialogue.ts), by its id.
 * - `tell`: a story thought, which holds the game still (a text id); at a quest's start, before the quest's own.
 * - `note`: how something is made goes into the notebook, by what it makes.
 * - `scare`: the survivor starts, lets go of what is in hand and runs a few steps off.
 * - `end`: the island's story is over: the end card, and the menu.
 */
export type Effect =
  | { think: string }
  | { reach: string }
  | { give: BagItem }
  | { take: string }
  | { call: Handler }
  | { room: true }
  | { weather: Kind }
  | { washUp: string[] | { items: string[]; near?: number; at?: string } }
  | { stones: number | { n: number; near?: number; at?: string } }
  | { strike: true }
  | { flag: string }
  | { talk: string }
  | { tell: string }
  | { note: BagItem }
  | { scare: true }
  | { end: true };

/** What an effect does to the game. */
export interface Doer {
  think(id: string): void;
  reach(goal: string): void;
  give(item: BagItem): void;
  take(name: string): void;
  /** Whether the bag has no room, for `item` if one is named. */
  full(item?: BagItem): boolean;
  call(handler: Handler): void;
  weather(kind: Kind): void;
  /** `near`: within so many metres of the survivor; `at`: at the marker of that name, the first on it and the rest round it. */
  washUp(items: readonly string[], near?: number, at?: string): void;
  stones(n: number, near?: number, at?: string): void;
  strike(): void;
  flag(name: string): void;
  talk(id: string): void;
  tell(id: string): void;
  note(item: BagItem): void;
  scare(): void;
  end(): void;
}

/** A doer that does nothing: spread it and fill in what matters (`{ ...idle, stones }`). */
export const idle: Doer = {
  think() {}, reach() {}, give() {}, take() {}, full: () => false, call() {}, weather() {}, washUp() {}, stones() {}, strike() {},
  flag() {}, talk() {}, tell() {}, note() {}, scare() {}, end() {},
};

/** Does effects in order. A `room` effect with no room in the bag for what the list gives says so and stops there. */
export function run(effects: readonly Effect[], d: Doer): void {
  for (const e of effects) {
    if ('think' in e) d.think(e.think);
    else if ('reach' in e) d.reach(e.reach);
    else if ('give' in e) d.give(e.give);
    else if ('take' in e) d.take(e.take);
    else if ('call' in e) d.call(e.call);
    else if ('weather' in e) d.weather(e.weather);
    else if ('washUp' in e) (Array.isArray(e.washUp) ? d.washUp(e.washUp) : d.washUp(e.washUp.items, e.washUp.near, e.washUp.at));
    else if ('stones' in e) (typeof e.stones === 'number' ? d.stones(e.stones) : d.stones(e.stones.n, e.stones.near, e.stones.at));
    else if ('strike' in e) d.strike();
    else if ('flag' in e) d.flag(e.flag);
    else if ('talk' in e) d.talk(e.talk);
    else if ('tell' in e) d.tell(e.tell);
    else if ('note' in e) d.note(e.note);
    else if ('scare' in e) d.scare();
    else if ('end' in e) d.end();
    else if (d.full(effects.find((g) => 'give' in g)?.give)) return d.think('think.full');
  }
}

/** A flag's name, `$` standing for the marker of the spot acted on. */
export const FLAG = /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9$]+)*$/;
/** Flags starting so are forgotten in the morning. */
export const DAILY = 'day.';

/** The goals a list of effects reaches. */
export const goalsOf = (effects: readonly Effect[]): string[] => effects.flatMap((e) => ('reach' in e ? [e.reach] : []));

/** Where a list stands, which says what it may use: a hand on a thing (`rule`), or a quest as it starts (`start`). */
export type Where = 'rule' | 'start';
export const ALLOWED: Record<Where, readonly string[]> = {
  rule: ['think', 'reach', 'give', 'take', 'call', 'room', 'flag', 'talk', 'tell', 'note', 'scare', 'end'],
  start: ['think', 'tell', 'give', 'take', 'call', 'weather', 'washUp', 'stones', 'strike', 'flag'],
};
const ALL = ['think', 'reach', 'give', 'take', 'call', 'room', 'weather', 'washUp', 'stones', 'strike', 'flag', 'talk', 'tell', 'note', 'scare', 'end'];
const NAMES: Record<Where, string> = { rule: 'an interaction', start: "a quest's start" };

/** The farthest `near` may say, in metres. */
export const MAX_NEAR = 40;
/** Whether an effect's object form has no key but its own, a sensible `near` (or none), and not both `near` and `at`. */
const nearOk = (v: any): boolean =>
  !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every((k) => ['items', 'n', 'near', 'at'].includes(k)) && (v.near === undefined || (typeof v.near === 'number' && v.near >= 1 && v.near <= MAX_NEAR)) && !(v.near !== undefined && v.at !== undefined);

/**
 * What a list's effects may name: the texts, the goals that exist, the items the sea may wash up, and the markers of the
 * island's scene (`at`); without `markers` an `at` is only checked to be a name. `dialogues`: those the island has (none if left out).
 */
export interface Known { loca: object; goals: readonly string[]; items: readonly string[]; markers?: readonly string[]; dialogues?: readonly string[] }
/** Why an `at` cannot be used, or null. */
const atWrong = (v: any, known: Known): string | null => {
  if (!v || typeof v !== 'object' || v.at === undefined) return null;
  if (typeof v.at !== 'string' || !/^[A-Za-z][\w-]{0,31}$/.test(v.at)) return `"${v.at}" is not a marker name`;
  return known.markers && !known.markers.includes(v.at) ? `no marker "${v.at}" in the island's scene` : null;
};

/** What is wrong with a list of effects, as lines starting with `label`; empty when it is fine. */
export function checkEffects(effects: unknown, where: Where, label: string, known: Known): string[] {
  if (!Array.isArray(effects) || !effects.length) return [`${label}: needs a list of effects`];
  const out: string[] = [];
  effects.forEach((e: any, k: number) => {
    const x = `${label}, effect ${k + 1}`;
    const keys = e && typeof e === 'object' ? Object.keys(e) : [];
    if (keys.length !== 1) return void out.push(`${x}: needs exactly one of ${ALL.join(', ')}`);
    const [key] = keys;
    const v = e[key];
    if (!ALL.includes(key)) return void out.push(`${x}: unknown effect "${key}"`);
    if (!ALLOWED[where].includes(key)) return void out.push(`${x}: "${key}" is not for ${NAMES[where]}`);
    if ((key === 'think' || key === 'tell') && !(typeof v === 'string' && LOCA_ID.test(v) && v in known.loca)) out.push(`${x}: unknown text "${v}"`);
    else if (key === 'reach' && !known.goals.includes(v)) out.push(`${x}: unknown goal "${v}"`);
    else if (key === 'give' && !BAG_ITEMS.includes(v)) out.push(`${x}: unknown item "${v}"`);
    else if (key === 'note' && !RECIPES.some((r) => r.makes === v)) out.push(`${x}: no recipe makes "${v}"`);
    else if (key === 'take' && !isThing(v)) out.push(`${x}: unknown thing "${v}"`);
    else if (key === 'call' && !HANDLERS.includes(v)) out.push(`${x}: unknown handler "${v}"`);
    else if (key === 'room' && v !== true) out.push(`${x}: room is written as true`);
    else if (key === 'weather' && !KINDS.includes(v)) out.push(`${x}: unknown weather "${v}"`);
    else if (key === 'washUp') {
      const items = Array.isArray(v) ? v : v?.items;
      if (!Array.isArray(items) || !items.length || items.some((it: unknown) => typeof it !== 'string' || !known.items.includes(it))) out.push(`${x}: unknown wash-up in ${JSON.stringify(items)}`);
      if (!Array.isArray(v) && !nearOk(v)) out.push(`${x}: wash-up is a list, or items and near (1–${MAX_NEAR} metres) or at (a marker)`);
      const at = Array.isArray(v) ? null : atWrong(v, known);
      if (at) out.push(`${x}: ${at}`);
    } else if (key === 'stones') {
      const n = typeof v === 'object' && v ? v.n : v;
      if (!(Number.isInteger(n) && n >= 1 && n <= 10)) out.push(`${x}: stones must be 1–10`);
      if (typeof v === 'object' && !nearOk(v)) out.push(`${x}: stones is a number, or n and near (1–${MAX_NEAR} metres) or at (a marker)`);
      const at = typeof v === 'object' ? atWrong(v, known) : null;
      if (at) out.push(`${x}: ${at}`);
    }
    else if (['strike', 'scare', 'end'].includes(key) && v !== true) out.push(`${x}: ${key} is written as true`);
    else if (key === 'flag' && !(typeof v === 'string' && FLAG.test(v))) out.push(`${x}: "${v}" is not a flag's name`);
    else if (key === 'talk' && !known.dialogues?.includes(v)) out.push(`${x}: unknown dialogue "${v}"`);
  });
  return out;
}
