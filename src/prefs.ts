// What the player set for themselves, the same for every island and game: kept in this browser, apart from the saved games.
export interface Prefs {
  /** What is said is written larger, as far as the screen has room. */
  largeText: boolean;
  /** Lightning only brightens the sky a little instead of flashing. */
  softFlashes: boolean;
}
const KEY = 'pixel-island-prefs';

function read(): Prefs {
  // Who asked their device for less motion gets soft lightning unless they say otherwise.
  const out: Prefs = { largeText: false, softFlashes: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    for (const k of Object.keys(out) as (keyof Prefs)[]) if (typeof kept?.[k] === 'boolean') out[k] = kept[k];
  } catch { /* A broken or refused store: as if nothing was set. */ }
  return out;
}
export const prefs: Prefs = read();

/** Changes one, from now on and for the next visit. */
export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
  prefs[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* It holds until the page is closed. */ }
}
