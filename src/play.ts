// What the parts of a running game share: main.ts makes it and hands it to actions.ts and travel.ts. What changes while it is
// played (the game, the world the survivor is in, what is in hand) is read from here each time, never kept.
import type { Actor } from '@pixel/engine/world/actor.ts';
import type { World } from '@pixel/engine/world/world.ts';
import type { Goal } from './quests.ts';
import type { BagItem } from './crafts.ts';
import type { Game } from './save.ts';

export interface Spot { i: number; j: number }

export interface Play {
  readonly game: Game;
  /** The world the survivor is in; `island` is the island's, wherever they are. */
  readonly world: World;
  readonly island: World;
  readonly actor: Actor;
  readonly hand: BagItem | null;
  /** Puts something of the bag into the survivor's hand, or nothing. */
  hold(item: BagItem | null): void;
  /** The bag on the page, drawn again after it changed. */
  showBag(): void;
  /** A passing thought over the survivor's head, by its text's key. */
  think(key: string): void;
  /** A story thought in the box, by its text's key: the game stands still until it is read. */
  tell(key: string): void;
  /** Something happened a quest may be waiting for. */
  reach(goal: Goal): void;
  /** Where the survivor was going is given up. */
  stop(): void;
}
