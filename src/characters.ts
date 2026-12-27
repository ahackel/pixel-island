// The player's characters: kept on this device as they are made in the wardrobe (engine/character/wardrobe.ts), beside the
// project's own (characters.json). One of the project's that was changed is kept here under its id and takes its place.
// `play` notes who is played, to have them picked the next time; `change` gives one the new looks they got on the island.
import { cleanRoster, cleanState, loadRoster, type Saved, type State } from '@pixel/engine/character/character.ts';
import { readLocal, writeLocal } from '@pixel/shared/files.ts';

const KEY = 'pixel-island-characters';
const PICKED = 'pixel-island-character';
const same = (a: State, b: State) => JSON.stringify(cleanState(a)) === JSON.stringify(cleanState(b));

export function characters() {
  let mine = cleanRoster(readLocal(KEY, null));
  const project = loadRoster();
  const all = (): Saved[] => [...mine.filter((c) => !project.some((p) => p.id === c.id)), ...project.map((p) => mine.find((c) => c.id === p.id) ?? p)];
  const store = () => writeLocal(KEY, mine);
  return {
    all,
    picked: (): string | null => { const last = readLocal<unknown>(PICKED, null); return all().find((c) => c.id === last)?.id ?? null; },
    /** Whether they can be let go: the player's own, not the project's. */
    own: (id: string) => !project.some((p) => p.id === id),
    /** Keeps these, and nobody else; the project's only once they are changed. */
    keep(list: Saved[]): void {
      mine = list.filter((c) => !project.some((p) => p.id === c.id && same(p.state, c.state)));
      store();
    },
    play: (id: string) => void writeLocal(PICKED, id),
    change(from: State, to: State): void {
      const own = mine.find((c) => same(c.state, from));
      if (!own) return;
      own.state = to;
      store();
    },
  };
}
