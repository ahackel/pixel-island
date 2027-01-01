// An island's spots: what stands at a marker of a scene and can be acted on that is neither ground nor a thing of the
// bag: a person, a web, a nest, rocks in the way, a place to dig. They are data (content/islands/<island>/spots.json): where
// each stands, how it looks and when it is there; what a hand does to one is an interaction rule (`on: "spot"`,
// interactions.ts). A thing with stages is several spots at one marker, each with its own conditions. Plain rules, no
// page or engine code, so the tests can use them.
import { holds } from './crafts.ts';
import { DAILY } from './effects.ts';
import { FLAGGED, FROM, HAS, isCondition, QUEST, type Condition } from './interactions.ts';
import type { Quest } from './quests.ts';
import type { Game } from './save.ts';

export interface SpotDef {
  id: string;
  /** What rules call it, when several are the same kind of thing (`web`); its id does too. */
  who?: string;
  /** The scene it is in (its file name); the island's own if left out. */
  scene?: string;
  /** The marker it stands at. */
  at: string;
  /** Its picture: an image of the items sheet or one of `BOULDERS`, a person (people.ts) or an animal of the engine's presets. None: it does not show, and only the dog finds it. */
  look?: string;
  person?: string;
  animal?: string;
  /** It is there while these hold / do not hold. */
  when?: Condition | Condition[];
  unless?: Condition | Condition[];
  /** Someone who comes walking from another marker while this holds (else they are there already). */
  comes?: { from: string; when: Condition };
  /** Someone who keeps to the last campfire lit, and stands at the marker only without one. */
  byFire?: boolean;
  /** How far round it nobody can walk, in metres; none if left out. */
  r?: number;
  /** How far from it the survivor stops to act on it, in metres (just outside `r`, or half a metre). */
  stand?: number;
  /** The dog goes in and out of sight there for a moment (a gap in the rock). */
  inside?: boolean;
}

/** The engine's painted boulders a spot can look like, besides the images of the items sheet. */
export const BOULDERS = ['plant-rocks-0', 'plant-rocks-2', 'plant-rocks-4'];

/** Where the picture of a cave's mouth in a cliff facing down the map is, from the marker to stand on before it: at the cliff's foot. */
export const mouthFace = (m: { i: number; j: number }) => ({ i: m.i, j: Math.floor(m.j) + 0.02 });

/** The dog follows the survivor from when this flag is set (dog.ts). */
export const DOG_FREE = 'dogFree';

const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

/** What a condition or flag names at marker `at`: `$` is the marker. */
export const named = (name: string, at = '') => name.replaceAll('$', at);

/** Whether a condition about the bag, the flags or the story holds; undefined for one only the game can answer (`tall`). `at`: the marker of the spot asked about. */
export function holdsNow(c: Condition, g: Pick<Game, 'bag' | 'flags' | 'quest'>, quests: readonly Quest[], at?: string): boolean | undefined {
  if (c.startsWith(HAS)) return holds(g.bag, c.slice(HAS.length));
  if (c.startsWith(FLAGGED)) return g.flags.includes(named(c.slice(FLAGGED.length), at));
  if (c.startsWith(QUEST)) return quests[g.quest.quest]?.id === c.slice(QUEST.length) && !g.quest.done;
  if (c.startsWith(FROM)) {
    const k = quests.findIndex((q) => q.id === c.slice(FROM.length));
    return k >= 0 && g.quest.quest >= k;
  }
  return undefined;
}

/** Whether the quest under way is done already (its `already` holds), though its goal was never reported. */
export const doneAlready = (g: Pick<Game, 'bag' | 'flags' | 'quest'>, quests: readonly Quest[]): boolean => {
  const c = quests[g.quest.quest]?.already;
  return !!c && !g.quest.done && !!holdsNow(c, g, quests);
};

/** The spots there now, in every scene. */
export const spotsNow = (spots: readonly SpotDef[], g: Pick<Game, 'bag' | 'flags' | 'quest'>, quests: readonly Quest[]): SpotDef[] =>
  spots.filter((s) => list(s.when).every((c) => holdsNow(c, g, quests, s.at)) && !list(s.unless).some((c) => holdsNow(c, g, quests, s.at)));

/** The flags left in the morning. */
export const overnight = (flags: readonly string[]) => flags.filter((f) => !f.startsWith(DAILY));

/** What is wrong with the spots, as lines. `markers`: the names of the markers of a scene, or null for a scene there is not; `home`: the island's own. */
export function checkSpots(spots: unknown, home: string, markers: (scene: string) => readonly string[] | null, quests: readonly string[], looks: { images: readonly string[]; people: readonly string[]; animals: readonly string[] }): string[] {
  if (!Array.isArray(spots)) return ['spots: not a list'];
  const out: string[] = [];
  const ids = new Set<string>();
  for (const [n, s] of spots.entries()) {
    const w = `spot ${n + 1} "${s?.id}"`;
    if (!s || typeof s !== 'object' || typeof s.id !== 'string') { out.push(`spot ${n + 1}: needs an id`); continue; }
    if (ids.has(s.id)) out.push(`${w}: the id is taken`);
    ids.add(s.id);
    const there = markers(s.scene ?? home);
    if (!there) out.push(`${w}: no scene "${s.scene}"`);
    else if (!there.includes(s.at)) out.push(`${w}: no marker "${s.at}" in ${s.scene ?? home}`);
    if ([s.look, s.person, s.animal].filter((x) => x !== undefined).length > 1) out.push(`${w}: one of look, person, animal`);
    if (s.look !== undefined && !looks.images.includes(s.look)) out.push(`${w}: no image "${s.look}"`);
    if (s.person !== undefined && !looks.people.includes(s.person)) out.push(`${w}: no person "${s.person}"`);
    if (s.animal !== undefined && !looks.animals.includes(s.animal)) out.push(`${w}: no animal "${s.animal}"`);
    if (s.comes !== undefined && !there?.includes(s.comes.from)) out.push(`${w}: no marker "${s.comes.from}" to come from`);
    for (const c of [...list<unknown>(s.when), ...list<unknown>(s.unless), ...list<unknown>(s.comes?.when)]) if (!isCondition(c, quests) || holdsNow(c, { bag: [], flags: [], quest: { quest: 0, count: 0, done: false } }, []) === undefined) out.push(`${w}: unknown condition "${c}"`);
    if (s.r !== undefined && s.stand !== undefined && s.stand <= s.r) out.push(`${w}: stands nearer than it lets anyone`);
  }
  return out;
}
