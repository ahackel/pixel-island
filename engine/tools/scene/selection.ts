// What is selected, and changing it. The one place that changes `selected`.
import type { Marker } from '../../engine/world/scene.ts';
import { redraw, remember, sceneChanged, world } from './store.ts';

/** Markers picked along with the selected one (Cmd/Ctrl-click), which counts only while the selected thing is a marker. */
let morePicked: Marker[] = [];
/** Every marker picked, the selected one last. */
export function pickedMarkers(): Marker[] {
  if (selected?.kind !== 'marker') return [];
  const one = selected.obj as Marker;
  const all = world.scene.markers ?? [];
  return [...morePicked.filter((m) => m !== one && all.includes(m)), one];
}
/** Picks these markers, the last of them the selected one (which is dragged, framed and copied). */
export function pickMarkers(list: Marker[]): void {
  const last = list[list.length - 1];
  select(last ? { kind: 'marker', obj: last } : null, list.slice(0, -1));
  redraw();
}

/** A placed thing the Move tool holds: the object in the scene (data coordinates) and what it is. */
export type Selected = { kind: 'plant' | 'decor' | 'animal' | 'person' | 'item' | 'prop' | 'spawn' | 'marker'; obj: { i: number; j: number } };
export let selected: Selected | null = null;
/** Selects a thing, or nothing; `more` are the markers picked along with a marker. */
export function select(sel: Selected | null, more: Marker[] = []): void {
  selected = sel;
  morePicked = more;
}

/** Edits made in a quick run (dragging a number) are one undo step: a new step is remembered after a pause. */
let lastEdit = 0;
export function edit(change: () => void): void {
  const now = performance.now();
  if (now - lastEdit > 700) remember();
  lastEdit = now;
  change();
  sceneChanged();
}
