// The islands' stories, one bundle each: its chain of quests, the interaction rules it adds to the shared ones
// (content/interactions.json), its spots and dialogues, and the texts it brings. A game says which island's story it is on (`Game.story`), and
// everything that reads the quests asks the bundle. Plain data, so the tests can use it.
import tutorialQuests from './content/islands/tutorial/quests.json' with { type: 'json' };
import tutorialRules from './content/islands/tutorial/interactions.json' with { type: 'json' };
import tutorialSpots from './content/islands/tutorial/spots.json' with { type: 'json' };
import rockyQuests from './content/islands/rocky/quests.json' with { type: 'json' };
import rockyLoca from './content/islands/rocky/loca.json' with { type: 'json' };
import rockyRules from './content/islands/rocky/interactions.json' with { type: 'json' };
import rockySpots from './content/islands/rocky/spots.json' with { type: 'json' };
import rockyDialogues from './content/islands/rocky/dialogues.json' with { type: 'json' };
import islands from './content/islands.json' with { type: 'json' };
import type { BagItem } from './crafts.ts';
import type { Dialogues } from './dialogue.ts';
import { RULES, type Condition, type Rule } from './interactions.ts';
import type { Loca, Quest } from './quests.ts';
import type { SpotDef } from './spots.ts';

export interface Bundle {
  id: string;
  quests: readonly Quest[];
  /** The island's own rules first, then the shared ones: the first rule that fits wins, so an island can override. */
  rules: readonly Rule[];
  /** Texts only this island's content names. */
  loca: Loca;
  /** What stands at the markers of its scenes (spots.ts), and who says what (dialogue.ts). */
  spots: readonly SpotDef[];
  dialogues: Dialogues;
  /** What only this island has, for the few things no content file says. */
  extra: Extra;
}
export interface Extra {
  /** The end card's title and line (text ids); without one the sea chart opens, to sail on. */
  end?: [title: string, more: string];
  /** Hidden doors found once the story has told of them, by the door's id; until then a tap thinks `think`. */
  doors?: Record<string, { when: Condition; think: string }>;
  /** What lies in the chests of its caves, and what is needed to get there: for story.ts, which does not read scenes. */
  finds?: { needs: BagItem[]; gives: BagItem[] }[];
  /** The survivor knows how they got there: no wondering as it starts. */
  arrives?: boolean;
  /** What whoever stands at a spot says to themselves now and then: a joke's start and its end (text ids). */
  jokes?: [start: string, end: string][];
}

/** A bundle of `id` with its own `quests`, `rules` and `loca`; the shared rules follow its own. */
export const bundle = (id: string, quests: readonly Quest[], own: readonly Rule[] = [], loca: Loca = {}, more: { spots?: readonly SpotDef[]; dialogues?: Dialogues; extra?: Extra } = {}): Bundle =>
  ({ id, quests, rules: [...own, ...RULES], loca, spots: more.spots ?? [], dialogues: more.dialogues ?? {}, extra: more.extra ?? {} });

/** The tutorial, the first island: the demo's week. */
export const TUTORIAL = bundle('tutorial', tutorialQuests as Quest[], tutorialRules as Rule[], {}, { spots: tutorialSpots as SpotDef[] });
/** The rocky island: the smuggler's favours, the dog, and the map in the stash. */
export const ROCKY = bundle('rocky', rockyQuests as Quest[], rockyRules as Rule[], rockyLoca, {
  spots: rockySpots as SpotDef[],
  dialogues: rockyDialogues as Dialogues,
  extra: {
    end: ['i2.end', 'i2.end.more'],
    jokes: [['smuggler.joke1a', 'smuggler.joke1b'], ['smuggler.joke2a', 'smuggler.joke2b'], ['smuggler.joke3a', 'smuggler.joke3b'], ['smuggler.joke4a', 'smuggler.joke4b'], ['smuggler.joke5a', 'smuggler.joke5b'], ['smuggler.joke6a', 'smuggler.joke6b'], ['smuggler.joke7a', 'smuggler.joke7b'], ['smuggler.joke8a', 'smuggler.joke8b'], ['smuggler.joke9a', 'smuggler.joke9b']],
    doors: { stashDoor: { when: 'from:stash', think: 'i2.hollow' } },
    finds: [{ needs: ['key'], gives: ['map', 'coin'] }],
    arrives: true,
  },
});

export const BUNDLES: readonly Bundle[] = [TUTORIAL, ROCKY];
/**
 * The scene each story is played on (content/scenes/<name>.json, made in the scene editor): its markers are what the quests' `at`
 * may name. It is the island's name in the address too (content/islands.json, voyage.ts).
 */
export const SCENE_OF: Readonly<Record<string, string>> = Object.fromEntries(islands.map((i) => [i.id, i.slug]));
export const isStory = (id: unknown): id is string => BUNDLES.some((b) => b.id === id);
/** The bundle for a story id; the tutorial's for one nobody knows (a save from before there were bundles, or from when it was called `first`). */
export const bundleOf = (id: unknown): Bundle => BUNDLES.find((b) => b.id === id) ?? TUTORIAL;
/** The quests of the story a game is on. */
export const questsOf = (g: { story: string }): readonly Quest[] => bundleOf(g.story).quests;
