// The debug options in the page's address (README: Debug URL options), read once at the start. Plain functions of the
// query string, so the tests can use them (options.test.ts).

import { ISLANDS } from './voyage.ts';

export interface Options {
  /** `?speed=20`: the game clock 20 times faster (0.1 at least). */
  speed: number;
  /** `?quest=storm`, or `?quest=5` for the fifth: a new game begun at that quest at once, with what the ones before brought; never saved, so the real save is kept. */
  tryout: boolean;
  /** The quest a new game starts at, by index: 0, or the tryout's. */
  startQuest: number;
  /** `?cave`: straight into the rocky island's cave, lantern in hand, with no menu, editor or intro. */
  cave: boolean;
  /** `?island=2`, `?island=rocky-island`: the island, by its number, name in the address or id (voyage.ts), over the one the address names; `?cave` is on the rocky one. */
  island: string | null;
  /** `?scene=<name>`: a scene saved from the editor: one of an island's story (its caves) with all that stands in it, any other bare, as the island; never saved. */
  scene: string | null;
  /** `?new`: a new game, not saved until its first sleep. */
  fresh: boolean;
  /** `?cheats`: the orange cheat buttons. */
  cheats: boolean;
  /**
   * `?seed=42`: what is left to chance in a new game (where the sea leaves things without a marker, the fish, the crabs,
   * a grab's luck) the same every time; null, a new seed for each new game. A saved game keeps its own seed (with
   * `?new` the seed given starts a new one). The playthrough plays with a fixed one.
   */
  seed: number | null;
}

/** The island `?island=` names, by its story's id. */
const islandNamed = (x: string | null): string | null => (ISLANDS[Number(x) - 1] ?? ISLANDS.find((i) => i.slug === x || i.id === x))?.id ?? null;

/** The debug options in the address; `quests`: the ids of the story's quests, in order. */
export function optionsOf(search: string, quests: readonly string[]): Options {
  const params = new URLSearchParams(search);
  const cave = params.has('cave');
  const named = quests.indexOf(params.get('quest') ?? '');
  return {
    speed: Math.max(0.1, Number(params.get('speed')) || 1),
    tryout: params.has('quest'),
    startQuest: named >= 0 ? named : Math.max(0, Math.min(quests.length, Math.floor(Number(params.get('quest'))) || 1) - 1),
    cave,
    island: cave ? 'rocky' : islandNamed(params.get('island')),
    scene: params.get('scene') || null,
    fresh: params.has('new'),
    cheats: params.has('cheats'),
    seed: /^\d{1,9}$/.test(params.get('seed') ?? '') ? Number(params.get('seed')) : null,
  };
}

/** The query string without the tryout's `quest`, flags like `cheats` kept in their bare form (not `cheats=`). */
export function withoutQuest(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('quest');
  const rest = `${params}`.replace(/=(?=&|$)/g, '');
  return rest ? `?${rest}` : '';
}
