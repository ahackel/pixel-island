// The player's characters: kept on this device as a game starts, beside the project's own (characters.json), and picked again
// in the gallery (engine/character/gallery.ts). `play` notes who is played, to have them picked the next time;
// `change` gives one the new looks they got on the island, if they are kept.
import { cleanRoster, cleanState, loadRoster, newId, type State } from '@pixel/engine/character/character.ts';
import type { People } from '@pixel/engine/character/gallery.ts';
import { t } from './i18n.ts';

const KEY = 'pixel-island-characters';
const PICKED = 'pixel-island-character';
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    // Unreadable or no storage: nothing kept.
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Without storage they last for this visit only.
  }
}

export function characters(): People & { play(id: string): void; change(from: State, to: State): void } {
  const mine = cleanRoster(read(KEY));
  const all = () => [...mine, ...loadRoster()];
  const store = () => write(KEY, mine);
  return {
    all,
    picked: () => { const last = read(PICKED); return all().find((c) => c.id === last)?.id ?? null; },
    own: (id) => mine.some((c) => c.id === id),
    keep(id, s) {
      const was = all().find((c) => c.id === id), own = mine.find((c) => c.id === id);
      if (own) own.state = s;
      // One of the project's is copied here only once it is changed.
      else if (was && JSON.stringify(was.state) === JSON.stringify(s)) return was.id;
      // shortcut: everyone has the same name, which only a tooltip shows; ask for one again once there are player profiles.
      else mine.push({ id: (id = newId()), name: was?.name ?? t('who.default'), state: s });
      store();
      return id!;
    },
    remove(id) {
      const at = mine.findIndex((c) => c.id === id), [gone] = mine.splice(at, 1);
      store();
      return () => { mine.splice(at, 0, gone); store(); };
    },
    play: (id) => write(PICKED, id),
    change(from, to) {
      const looks = (s: State) => JSON.stringify(cleanState(s)), own = mine.find((c) => looks(c.state) === looks(from));
      if (!own) return;
      own.state = to;
      store();
    },
  };
}
