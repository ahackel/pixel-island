// The player's characters: named and kept on this device, beside the project's own (characters.json) to start from. Picked
// in a tab of the character editor; named as a game starts, which keeps the one played on this device.
import { cleanRoster, loadRoster, newId, type Saved, type State } from '@pixel/engine/character/character.ts';
import type { Tab } from '@pixel/engine/character/editor.ts';
import { formDialog, textField } from '@pixel/ui/components.ts';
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

/** The character picked last (to start the editor from), the editor's tab of characters to pick, and `keep`, which names the one about to be played and keeps it. */
export function characters(): { picked?: State; tab: Tab; keep(s: State, then: () => void): void } {
  const mine = cleanRoster(read(KEY));
  const all = (): Saved[] => [...mine, ...loadRoster()];
  let picked = read(PICKED);
  if (!all().some((c) => c.id === picked)) picked = null;
  const tab: Tab = { key: 'who', icon: 'person', title: t('who.tab'), rows: [{
    key: 'who', title: t('who.pick'), values: [null, ...all().map((c) => c.id)],
    // A random roll is a new character.
    none: 1,
    get: () => picked as string | null,
    set: (s, v) => {
      picked = v;
      const c = all().find((x) => x.id === v);
      if (!c) return;
      for (const k of Object.keys(s)) delete (s as unknown as Record<string, unknown>)[k];
      Object.assign(s, structuredClone(c.state));
    },
    nameOf: (v) => all().find((c) => c.id === v)?.name ?? t('who.new'),
  }] };
  const keep = (s: State, then: () => void) => {
    const was = all().find((c) => c.id === picked);
    let typed = was?.name ?? '';
    formDialog(t('who.name'), [textField(t('who.name'), typed, (v) => (typed = v), { width: 120, placeholder: t('who.default') })], () => {
      const name = typed.trim().slice(0, 40) || t('who.default');
      const own = mine.find((c) => c.id === picked);
      if (own) Object.assign(own, { name, state: s });
      // One of the project's is copied here only once it is changed or renamed.
      else if (!was || was.name !== name || JSON.stringify(was.state) !== JSON.stringify(s)) {
        const c = { id: newId(), name, state: s };
        mine.push(c);
        picked = c.id;
      }
      write(KEY, mine);
      write(PICKED, picked);
      then();
    });
  };
  return { picked: all().find((c) => c.id === picked)?.state, tab, keep };
}
