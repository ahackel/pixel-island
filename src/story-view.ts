// The story as the scene editor shows it (content/scene-editor.ts): how things stand as each quest starts, what is at the
// markers then, and everything that names a marker. Plain rules, no page or engine code, so the tests can use them.
import { hasRoom, takeOne, type BagItem } from './crafts.ts';
import { effectsIn } from './dialogue.ts';
import { idle, run, type Effect } from './effects.ts';
import type { Rule } from './interactions.ts';
import { BUNDLES, SCENE_OF, type Bundle } from './islands.ts';
import type { Quest } from './quests.ts';
import type { Game } from './save.ts';
import { named, spotsNow, type SpotDef } from './spots.ts';
import { L } from '@pixel/shared/lang.ts';

/** What a quest leaves the survivor with, for a game that begins after it (`Quest.skip`); `over` is given what the bag has no room for. */
export function passed(g: Pick<Game, 'bag' | 'flags'>, q: Quest, over: (item: BagItem) => void = () => {}): void {
  const left: BagItem[] = [];
  run(q.skip ?? [], {
    ...idle, flag: (f) => void (g.flags.includes(f) || g.flags.push(f)), take: (name) => void takeOne(g.bag, name),
    // What is there already is not given twice.
    give: (it) => {
      left.push(it);
      const count = (of: readonly BagItem[]) => of.filter((x) => x === it).length;
      if (count(g.bag) < count(left)) hasRoom(g.bag, it) ? g.bag.push(it) : over(it);
    },
  });
}

/** The bag, the flags and the quest as quest `n` starts, as a game begun there (`?quest=`) has them. */
export function stateAt(quests: readonly Quest[], n: number): Pick<Game, 'bag' | 'flags' | 'quest'> {
  const g: Pick<Game, 'bag' | 'flags' | 'quest'> = { bag: [], flags: [], quest: { quest: n, count: 0, done: false } };
  for (let k = 0; k <= n && k < quests.length; k++) {
    run(quests[k].start ?? [], { ...idle, flag: (f) => void g.flags.push(f) });
    if (k < n) passed(g, quests[k]);
  }
  return g;
}

/**
 * Where the quests stand on the story chart: each a column after the furthest of those it comes `after` (their indexes), in
 * the row of the first of them, or in the next free one below where the story parts.
 */
export function chartOf(after: readonly (readonly number[])[]): { col: number; row: number }[] {
  const out: { col: number; row: number }[] = [];
  for (const from of after) {
    const col = from.length ? Math.max(...from.map((k) => out[k].col)) + 1 : 0;
    let row = from.length ? Math.min(...from.map((k) => out[k].row)) : 0;
    while (out.some((o) => o.col === col && o.row === row)) row++;
    out.push({ col, row });
  }
  return out;
}

/** The island whose story a scene belongs to: its own scene, or one its spots are in (a cave); null for any other scene. */
export const storyOf = (scene: string): Bundle | null => BUNDLES.find((b) => SCENE_OF[b.id] === scene || b.spots.some((s) => s.scene === scene)) ?? null;
const sceneOf = (b: Bundle, s: SpotDef) => s.scene ?? SCENE_OF[b.id];

/** What stands at the markers of a scene as quest `n` starts: the spots there then. */
export const spotsAt = (b: Bundle, scene: string, n: number): SpotDef[] => spotsNow(b.spots, stateAt(b.quests, n), b.quests).filter((s) => sceneOf(b, s) === scene);

/** What stands in a scene through the whole story, so as good as part of it. */
export const alwaysAt = (b: Bundle, scene: string): SpotDef[] => b.spots.filter((s) => sceneOf(b, s) === scene && !s.when && !s.unless);

/** What quest `n` lays at markers of the island as it starts: the first thing of each, which lies on the marker itself. */
export const laidAt = (b: Bundle, scene: string, n: number): { at: string; item: string }[] =>
  SCENE_OF[b.id] !== scene ? [] : (b.quests[n]?.start ?? []).flatMap((e) => {
    const at = markerIn(e);
    return at === undefined ? [] : [{ at, item: 'washUp' in e && !Array.isArray(e.washUp) ? e.washUp.items[0] : 'stone' }];
  });

/** The marker an effect names, if it does. */
function markerIn(e: Effect): string | undefined {
  if ('washUp' in e) return Array.isArray(e.washUp) ? undefined : e.washUp.at;
  if ('stones' in e) return typeof e.stones === 'number' ? undefined : e.stones.at;
  return undefined;
}

/** Something that names a marker: which kind of thing it is, and which one, in words. */
export interface Use { group: string; words: string }

/** The markers the code itself looks for on an island: the hut's and the raft's places, the caves' mouths, and where the morning's gifts lie (shore.ts). */
const IN_CODE: [RegExp, () => string][] = [
  [/^hut$/, () => L('where the hut is built', 'wo die Hütte gebaut wird')],
  [/^raft$/, () => L('where the raft is built', 'wo das Floß gebaut wird')],
  [/^(caveMouth|smugglerCave)$/, () => L('the way into the cave', 'der Eingang der Höhle')],
  [/^(wood|coconut|stone)\d+$/, () => L("where a morning's gift lies", 'wo morgens etwas angespült liegt')],
];

const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
/** An effect in short: `take pot`, `flag burnt.web1`; `$` is the marker. */
function brief(e: Effect, at: string): string {
  const [key, v] = Object.entries(e)[0];
  if (v === true) return key;
  const what = Array.isArray(v) ? v : typeof v === 'object' ? (v.items ?? [v.n]) : [v];
  return `${key} ${named(what.join(', '), at)}`;
}
/** The conditions of a spot or a rule in words. */
const conditions = (c: { when?: string | string[]; unless?: string | string[] }, at: string): string => [
  ...list(c.when).map((w) => named(w, at)),
  ...list(c.unless).map((w) => `${L('not', 'nicht')} ${named(w, at)}`),
].join(', ');

/**
 * Everything of the game that would miss marker `at` of a scene, or act on what stands there: the spots at it, the rules for them
 * and the dialogues those lead to, the quests that lay something there or wait for what happens there, and the code. Empty if
 * nothing names it, so it can be renamed or deleted.
 */
export function usesOf(scene: string, at: string): Use[] {
  const b = storyOf(scene);
  if (!b) return [];
  const own = SCENE_OF[b.id] === scene;
  const spots = b.spots.filter((s) => sceneOf(b, s) === scene && s.at === at);
  const names = new Set(spots.flatMap((s) => [s.id, ...(s.who ? [s.who] : [])]));
  const rules = b.rules.filter((r: Rule) => r.who !== undefined && names.has(r.who));
  const talks = [...new Set(rules.flatMap((r) => r.do.flatMap((e) => ('talk' in e ? [e.talk] : []))))];
  const done = [...rules.flatMap((r) => r.do), ...talks.flatMap((id) => effectsIn(b.dialogues[id]))];
  const goals = new Set(done.flatMap((e) => ('reach' in e ? [e.reach] : [])));
  // The flags told apart by the marker's name (`burnt.$`), which a quest names in full.
  const flags = new Set([
    ...spots.flatMap((s) => [...list(s.when), ...list(s.unless)]).filter((c) => c.startsWith('flag:') && c.includes('$')).map((c) => named(c.slice(5), at)),
    ...done.flatMap((e) => ('flag' in e && e.flag.includes('$') ? [named(e.flag, at)] : [])),
  ]);
  const quests = b.quests.flatMap((q, n) => {
    const why = [
      ...(own ? (q.start ?? []).filter((e) => markerIn(e) === at).map((e) => brief(e, at)) : []),
      ...(goals.has(q.goal) ? [`${L('waits for', 'wartet auf')} ${q.goal}`] : []),
      ...[...(q.start ?? []), ...(q.skip ?? [])].filter((e) => 'flag' in e && flags.has(e.flag)).map((e) => brief(e, at)),
    ];
    return why.length ? [`${n + 1} ${q.id}: ${why.join(', ')}`] : [];
  });
  const group = (name: string, lines: string[]): Use[] => lines.map((words) => ({ group: name, words }));
  return [
    ...group(L('Quests', 'Aufgaben'), quests),
    ...group(L('Stands here', 'Steht hier'), spots.map((s) => [s.id, conditions(s, at)].filter(Boolean).join(': '))),
    ...group(L('Rules', 'Regeln'), rules.map((r) => `${[r.who, list(r.hand).join('/'), conditions(r, at)].filter(Boolean).join(', ')} → ${r.do.map((e) => brief(e, at)).join(', ')}`)),
    ...group(L('Dialogues', 'Dialoge'), talks),
    ...group(L('Game code', 'Spielcode'), own ? IN_CODE.filter(([name]) => name.test(at)).map(([, words]) => words()) : []),
  ];
}
