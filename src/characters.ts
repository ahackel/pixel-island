// The player's characters: kept on this device as a game starts, beside the project's own (characters.json), and picked again
// in the shop (engine/character/shop.ts).
import { cleanRoster, loadRoster, newId, type Saved, type State } from '@pixel/engine/character/character.ts';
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

export interface Characters {
  /** The player's own, then the project's. */
  all(): Saved[];
  /** The id of the one played last or picked since; null for someone new. */
  picked(): string | null;
  pick(id: string | null): void;
  /** Keeps the one about to be played: as the one picked, else as a new one. */
  keep(s: State): void;
}
export function characters(): Characters {
  const mine = cleanRoster(read(KEY));
  const all = () => [...mine, ...loadRoster()];
  const last = read(PICKED);
  let picked = all().find((c) => c.id === last)?.id ?? null;
  return {
    all,
    picked: () => picked,
    pick: (id) => { picked = id; },
    keep(s) {
      const was = all().find((c) => c.id === picked), own = mine.find((c) => c.id === picked);
      if (own) own.state = s;
      // One of the project's is copied here only once it is changed.
      else if (!was || JSON.stringify(was.state) !== JSON.stringify(s)) {
        // shortcut: everyone has the same name, which only a tooltip shows; ask for one again once there are player profiles.
        const c = { id: newId(), name: was?.name ?? t('who.default'), state: s };
        mine.push(c);
        picked = c.id;
      }
      write(KEY, mine);
      write(PICKED, picked);
    },
  };
}
