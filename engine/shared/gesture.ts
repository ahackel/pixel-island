// Whether a finger or button is down, and which press it is: a drag on a slider changes a value many times but is one
// change to undo and to save.
let press = 0;
let down = false;
if (typeof window !== 'undefined') {
  addEventListener('pointerdown', () => { down = true; press++; }, true);
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => { down = false; }, true);
}
/** The number of the press going on; null while nothing is pressed. */
export const pressNow = (): number | null => (down ? press : null);
