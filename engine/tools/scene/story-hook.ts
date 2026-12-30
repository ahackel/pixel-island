// What a game tells the scene editor of its story, so the editor shows it at the scene's markers (story.ts). A game does so
// in its own `src/content/scene-editor.ts`, whose default export is a `SceneStory`; without one the editor shows markers alone.
import type { Marker } from '../../engine/world/scene.ts';
import type { Thing, World } from '../../engine/world/world.ts';

/** One step of a story (a quest): its short name, and more about it for the tip. */
export interface StoryStep { name: string; words: string }
/** Something of the game that names a marker: the kind of thing (a heading) and which one, in the editor's language. */
export interface StoryUse { group: string; words: string }

export interface SceneStory {
  /** The steps of the story a scene (by its file name) is part of, and the story's own name; null if it is part of none. */
  story(scene: string): { id: string; steps: readonly StoryStep[] } | null;
  /** What stands at the scene's markers as a step starts, as `world` is seen now (turned, too); with no step, only what stands there through the whole story. */
  things(world: World, scene: string, step: number | null, ms: number): { marker: Marker; thing: Thing }[];
  /** Everything of the game that names a marker; empty if it can be renamed or deleted. */
  uses(scene: string, marker: string): StoryUse[];
}
