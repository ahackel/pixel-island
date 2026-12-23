// The way back from the editors: a game that sends someone to an editor (F2) leaves the address to come back to here, and F2
// in any editor of that tab goes there. Kept per tab and only while it is open, so another tab's game is never mixed up.
const KEY = 'pixel-return';

/** Keeps the address (a path of this site) F2 in the editors goes back to; null forgets it. */
export function setReturn(href: string | null): void {
  try {
    if (href === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, href);
  } catch { /* no storage here: F2 goes to the start page */ }
}
/** Where F2 in an editor goes: the address left by the game, else where the dev server starts. */
export function returnHref(): string {
  try {
    const href = sessionStorage.getItem(KEY);
    // A path of this site only: `//elsewhere` would be another one.
    if (href && /^\/(?![/\\])/.test(href)) return href;
  } catch { /* none */ }
  return '/';
}
