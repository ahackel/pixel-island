// The line in the wardrobe (engine/character/wardrobe.ts): the players first (players.ts), then who else was made here, then the
// project's own (characters.json, but for the story's). One of the project's that was changed is kept here under its id and takes its place.
import { cleanRoster, cleanState, loadRoster, newId, type Saved, type State } from '@pixel/engine/character/character.ts';
import { readLocal, writeLocal } from '@pixel/shared/files.ts';
import { keepPlayers, playAs, players } from './players.ts';

const KEY = 'pixel-island-characters';
const same = (a: State, b: State) => JSON.stringify(cleanState(a)) === JSON.stringify(cleanState(b));

export function characters() {
  const named = players(), isPlayer = (id: string) => named.some((p) => p.id === id);
  // Who became a player from before there were any is not there twice.
  let mine = cleanRoster(readLocal(KEY, null)).filter((c) => !named.some((p) => same(p.state, c.state)));
  const project = loadRoster().filter((c) => !c.story), ofProject = (id: string) => project.some((p) => p.id === id);
  return {
    all: (): Saved[] => [...named, ...mine.filter((c) => !ofProject(c.id)), ...project.map((p) => mine.find((c) => c.id === p.id) ?? p)],
    isPlayer,
    /** Whether they can be let go: the player's own, not the project's. */
    own: (id: string) => !ofProject(id),
    /** Keeps these, and nobody else; the project's only once they are changed, and players another tab has made meanwhile. */
    keep(list: Saved[]): void {
      keepPlayers([...list.filter((c) => isPlayer(c.id)), ...players().filter((p) => !isPlayer(p.id))]);
      mine = list.filter((c) => !isPlayer(c.id) && !project.some((p) => p.id === c.id && same(p.state, c.state)));
      writeLocal(KEY, mine);
    },
    /** Makes someone out of the line, now with a name, the player who plays. */
    join({ id, name, state }: Saved): void {
      const made = { id: newId(), name, state };
      keepPlayers([...players(), made]);
      playAs(made.id);
      mine = mine.filter((c) => c.id !== id);
      writeLocal(KEY, mine);
    },
  };
}
