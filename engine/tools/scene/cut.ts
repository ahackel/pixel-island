// The cutaway: the levels of the ground shown while editing, and its slider. The one place that changes them.
import { rangeSlider } from '../../ui/components.ts';
import { inside, isRock } from '../../engine/world/terrain.ts';
import { h } from '../../shared/shell.ts';
import { setHover } from './aim.ts';
import { redraw, sceneNow, world } from './store.ts';
import { prefs } from './prefs.ts';
import { t } from './i18n.ts';

/**
 * Each open scene's cutaway while editing, by scene id: the level the ground is cut away above (World.cutaway) and the
 * level under which it lies out of reach (World.cutBelow), null for none. Not saved.
 */
const cuts = new Map<string, { above: number | null; below: number | null }>();
/** The levels a scene's cutaway reaches over: from its lowest floor over the water to its highest ground; null if flat. */
function cutRange(w = world): { lo: number; top: number } | null {
  let lo = Infinity, top = -Infinity;
  for (const l of w.map.levels) if (!isRock(l)) { lo = Math.min(lo, l); top = Math.max(top, l); }
  lo = Math.max(lo, w.water);
  return top > lo ? { lo, top } : null;
}
/** The cutaway in force: the level the scene's ground is cut away above, kept inside its range; none in Play. */
export function cutNow(): number | null {
  const n = cuts.get(sceneNow().id)?.above, r = cutRange();
  return prefs.mode !== 'edit' || n === null || n === undefined || !r || n >= r.top ? null : Math.max(r.lo, n);
}
/** The cutaway's floor in force: the level under which the scene's ground is out of reach; none in Play. */
export function belowNow(): number | null {
  const n = cuts.get(sceneNow().id)?.below, r = cutRange();
  return prefs.mode !== 'edit' || n === null || n === undefined || !r || n <= r.lo ? null : Math.min(cutNow() ?? r.top, n);
}
function setCut(above: number | null, below: number | null = belowNow()): void {
  if (above === null && below === null) cuts.delete(sceneNow().id);
  else cuts.set(sceneNow().id, { above, below: below !== null && above !== null ? Math.min(below, above) : below });
  setHover(null);
  redraw();
}
/** Page Up and Page Down: the cutaway a level up or down; down from none starts under the highest ground, up past it ends it. */
export function stepCut(by: number): void {
  const r = cutRange(), now = cutNow();
  if (!r) return;
  const next = now === null ? (by < 0 ? r.top - 1 : null) : now + by;
  setCut(next === null || next >= r.top ? null : Math.max(r.lo, next));
  showCut();
}
/**
 * The cutaway, floating at the left of the view: a standing slider over the scene's levels with two knobs. Ground over
 * the upper one is cut away, ground under the lower one is out of reach; both at their ends, all of it is there. Hidden
 * where there is nothing to cut.
 */
export const cutSlot = h('div', { class: 'cutaway' });
export function showCut(): void {
  const r = prefs.mode === 'edit' ? cutRange() : null;
  cutSlot.hidden = !r;
  if (!r) return void cutSlot.replaceChildren();
  cutSlot.replaceChildren(rangeSlider(t('cut'), {
    min: r.lo, max: r.top, length: 64,
    get: () => [belowNow() ?? r.lo, cutNow() ?? r.top],
    change: (lo, hi) => setCut(hi >= r.top ? null : hi, lo <= r.lo ? null : lo),
  }));
}

/** Whether a view point lies on ground cut away, where what stands is neither shown nor picked. */
export const cutOff = (at: { i: number; j: number }) => inside(world.map, Math.floor(at.i), Math.floor(at.j)) && world.aboveCut(Math.floor(at.j) * world.map.w + Math.floor(at.i));
