// The keyboard and the pointer on the scene: which gesture a press starts, and what each does as it goes on and ends.
import { footOf } from '../../engine/world/island.ts';
import type { PlacedItem } from '../../engine/world/props.ts';
import type { Marker } from '../../engine/world/scene.ts';
import { pickedMarkers, pickMarkers, select, selected } from './selection.ts';
import { canStand, carryInto, duplicate, type Move, objectAt, removeObject, thingOf, turnItem, turnObject } from './things.ts';
import { planeAt, pointerTile, type Stroke, strokeAt } from './stroke.ts';
import { DOCK_KEYS, dockTools, pickTool, setBrush } from './dock.ts';
import { pickFrom, pullTo, startPull } from './ground.ts';
import { aimAt, aimNow, hover, pointAt, setAimed, setAway, setHover } from './aim.ts';
import { dragEdge, edgeAt, type EdgeDrag } from './borders.ts';
import { markerAt } from './markers.ts';
import { showCut, stepCut } from './cut.ts';
import { mayLose } from './story.ts';
import { page, redoStack, redraw, remember, sceneChanged, syncUndo, toolNow, undoStack, world } from './store.ts';
import { BRUSHED, cellWay, PICKING, prefs, readMods, savePrefs, SHAPING, withMods, type Work } from './prefs.ts';
import { cam, canvas, centerOn, glideTo, groundPixel, setZoom, tileUnder, zoom, zoomToward } from './view.ts';
import { actor, emote, halt, walkTo } from './play.ts';
import { awayUnder, lying, redo, step, switchTo, undo } from './open.ts';
import { personActor } from './people.ts';

/** Turns the view a quarter, keeping in the middle what was there (or the character). */
export function rotate(step: number): void {
  const middle = world.tileAt(cam.x, cam.y + 16);
  const focus = world.toData(actor ?? (middle ? { i: middle.i + 0.5, j: middle.j + 0.5 } : { i: world.map.w / 2, j: world.map.h / 2 }));
  const people = world.scene.people.map((p) => world.toData(personActor(p)));
  prefs.rot = (prefs.rot + step + 4) % 4;
  savePrefs();
  world.setRotation(prefs.rot);
  for (const l of lying.values()) l.world.setRotation(prefs.rot);
  world.scene.people.forEach((p, k) => Object.assign(personActor(p), world.toView(people[k])));
  const v = world.toView(focus);
  if (actor) {
    actor.i = v.i;
    actor.j = v.j;
    halt();
  }
  setHover(null);
  setAway(null);
  centerOn(v);
  redraw();
}

export const keys = new Set<string>();
const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || !!document.querySelector('dialog[open], .umodal');
window.addEventListener('keydown', (e) => {
  readMods(e);
  if (typing(e)) return;
  // Alt alone would open the browser's menu bar in some browsers; here it changes what a ground tool does.
  if ((e.code === 'AltLeft' || e.code === 'AltRight') && prefs.mode === 'edit') e.preventDefault();
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ' && !e.shiftKey && prefs.mode === 'edit') {
    e.preventDefault();
    undo();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && ((e.code === 'KeyZ' && e.shiftKey) || e.code === 'KeyY') && prefs.mode === 'edit') {
    e.preventDefault();
    redo();
    return;
  }
  if (e.metaKey || e.ctrlKey) return;
  if (prefs.mode === 'edit' && /^Digit\d$/.test(e.code) && !e.shiftKey && !e.altKey) {
    const tool = dockTools()[DOCK_KEYS.indexOf(e.code.slice(5))];
    if (tool) return pickTool(tool);
  }
  // [ and ] size the brush a step.
  if (prefs.mode === 'edit' && (e.code === 'BracketLeft' || e.code === 'BracketRight') && BRUSHED.includes(toolNow())) setBrush(prefs.brush + (e.code === 'BracketRight' ? 1 : -1));
  if (prefs.mode === 'edit' && (e.code === 'PageUp' || e.code === 'PageDown')) {
    e.preventDefault();
    stepCut(e.code === 'PageUp' ? 1 : -1);
  }
  if (prefs.mode === 'play' && e.code === 'KeyE') emote('wave');
  if (prefs.mode === 'play' && e.code === 'KeyF') emote('use');
  // F puts the selected thing in the middle of the screen: its picture's middle, or its spot where it has none.
  if (prefs.mode === 'edit' && e.code === 'KeyF' && selected) {
    const thing = thingOf(selected, 0);
    const v = world.toView(selected.obj);
    const foot = thing ? footOf(world.ground, thing.spot) : world.screenOf(v.i, v.j);
    glideTo(thing ? { x: foot.x - thing.foot.x + thing.w / 2, y: foot.y - thing.foot.y + thing.h / 2 } : { x: foot.x, y: foot.y - 16 });
  }
  if (prefs.mode === 'edit' && selected && selected.kind !== 'spawn' && (e.code === 'Delete' || e.code === 'Backspace')) {
    const scene = world.scene, going = selected.kind === 'marker' ? pickedMarkers() : [selected.obj];
    const remove = () => {
      // Asked first, the scene may be another one by now.
      if (world.scene !== scene) return;
      remember();
      for (const gone of going) removeObject(gone);
      select(null);
      sceneChanged();
      page.showOptions();
    };
    if (selected.kind !== 'marker') remove();
    else void mayLose((going as Marker[]).map((m) => m.name), 'marker.deleteUsed').then((yes) => yes && remove());
  }
  // T turns the selected prop or plant an eighth; the next one set down is turned the same way.
  if (prefs.mode === 'edit' && selected && (selected.kind === 'prop' || selected.kind === 'plant') && e.code === 'KeyT') {
    turnObject(selected.obj as unknown as { turn: number }, e.shiftKey ? -1 : 1);
  }
  // With an object selected, Q and R turn it; otherwise the view.
  const turning = prefs.mode === 'edit' && selected?.kind === 'item' ? (step: number) => turnItem(selected!.obj as PlacedItem, step) : rotate;
  if (e.code === 'KeyQ') turning(-1);
  if (e.code === 'KeyR') turning(1);
  if (/^(Arrow|Key[WASD]$|Shift|Space)/.test(e.code)) {
    keys.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => { readMods(e); keys.delete(e.code); });
window.addEventListener('blur', () => { keys.clear(); readMods({ altKey: false, shiftKey: false, ctrlKey: false, metaKey: false }); });

/** The direction held on the keyboard, on screen: x to the right, y down. */
export function keyDirection(): [number, number] {
  const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  return [x, y];
}

type Gesture =
  | Stroke
  | { kind: 'walk' }
  | EdgeDrag
  | Move
  | { kind: 'pan'; x: number; y: number; cam: { x: number; y: number } }
  | { kind: 'pinch'; dist: number; zoom: number; mid: { x: number; y: number }; cam: { x: number; y: number } };
export let gesture: Gesture | null = null;
export const stroke = () => (gesture?.kind === 'stroke' ? gesture : null);
const pointers = new Map<number, { x: number; y: number }>();
const pair = () => {
  const [a, b] = [...pointers.values()];
  return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
};

canvas.addEventListener('pointerdown', (e) => {
  readMods(e);
  glideTo(null);
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const { dist, mid } = pair();
    gesture = { kind: 'pinch', dist, zoom, mid, cam: { ...cam } };
  } else if (pointers.size === 1) {
    // The Settings tool works in the inspector: on the scene a drag pans.
    const panning = e.button === 1 || e.button === 2 || keys.has('Space') || (prefs.mode === 'edit' && toolNow() === 'settings');
    // The tools work in whichever scene is under the pointer: a press on another scene on the desk edits that one, and
    // goes on as a press on it (a stroke there, an object picked up). The stroke then stays in that scene.
    if (!panning && prefs.mode === 'edit' && !edgeAt(e)) {
      const other = awayUnder(e);
      if (other) switchTo(other.scene, true);
      setAway(null);
    }
    if (panning) gesture = { kind: 'pan', x: e.clientX, y: e.clientY, cam: { ...cam } };
    else if (prefs.mode === 'edit' && (gesture = edgeGesture(e))) { /* dragging an edge of the level */ }
    else if (prefs.mode === 'edit' && toolNow() === 'marker' && (e.metaKey || e.ctrlKey)) {
      // Cmd/Ctrl-click adds a marker to those picked, or takes it away.
      const p = groundPixel(e);
      const under = markerAt(p.x, p.y);
      const hit = under?.kind === 'marker' ? (under.obj as Marker) : undefined;
      const now = pickedMarkers();
      if (hit) pickMarkers(now.includes(hit) ? now.filter((m) => m !== hit) : [...now, hit]);
      page.showOptions();
      gesture = null;
    } else if (prefs.mode === 'edit' && (toolNow() === 'move' || toolNow() === 'marker')) {
      const p = groundPixel(e);
      select(toolNow() === 'marker' ? markerAt(p.x, p.y) : objectAt(p.x, p.y));
      // Shift-drag drags a copy and leaves the original where it is.
      const copy = e.shiftKey && selected ? duplicate(selected) : null;
      if (copy) select(copy);
      redraw();
      page.showOptions();
      if (selected) {
        const v = world.toView(selected.obj);
        const foot = world.screenOf(v.i, v.j);
        remember();
        gesture = { kind: 'move', sel: selected, grab: { x: p.x - foot.x, y: p.y - foot.y }, from: { ...selected.obj }, ...(copy && { copy: true }) };
      } else gesture = { kind: 'pan', x: e.clientX, y: e.clientY, cam: { ...cam } };
    } else if (prefs.mode === 'edit' && (e.ctrlKey || e.metaKey) && PICKING.includes(toolNow())) {
      // Ctrl-click (Cmd-click) picks up what the tool lays from the tile, and changes nothing.
      const tile = tileUnder(e);
      if (tile) pickFrom(tile);
      gesture = null;
    } else if (prefs.mode === 'edit') {
      remember();
      const now = toolNow();
      // The Ways tool lays ramps and holes a cell at a time.
      const shape = now === 'ways' && cellWay(prefs.way) ? prefs.way : undefined;
      const tool: Work = shape ? 'shape' : withMods(now, { alt: e.altKey, shift: e.shiftKey });
      const pressed = tool === 'ground' ? tileUnder(e) : null;
      // The Material tool paints what was pressed, the top or the faces, all the stroke long.
      if (now === 'paint') setAimed(aimAt(e));
      const plane = SHAPING.includes(tool) && !pressed ? planeAt(e) : null;
      gesture = {
        kind: 'stroke', touched: new Set(), last: '', at: 0, tool, ...(plane && { plane }), ...(e.altKey && { alt: true as const }),
        ...(shape && { shape }), ...(now === 'paint' && { target: aimNow() }), ...(pressed && { pull: startPull(e, pressed) }),
      };
      strokeAt(e, gesture);
    } else {
      gesture = { kind: 'walk' };
      halt();
      walkTo(e, true);
    }
  }
});
/** The side of the level being dragged, or pressed last. */
let edgeSide: 'n' | 'e' | 's' | 'w' | null = null;
/** The red edge to light up: the one under the pointer, or the one being dragged. */
export let hotEdge: 'n' | 'e' | 's' | 'w' | null = null;
/** The start of dragging a red level edge, if the pointer is on one. */
function edgeGesture(e: { clientX: number; clientY: number }): Gesture | null {
  edgeSide = edgeAt(e);
  if (!edgeSide) return null;
  remember();
  return { kind: 'edge', base: world, orig: structuredClone(world.scene), a0: 0, a1: world.map.w, b0: 0, b1: world.map.h, changed: false };
}
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture?.kind === 'pinch' && pointers.size === 2) {
    const { dist, mid } = pair();
    setZoom(gesture.zoom * (dist / gesture.dist));
    cam.x = gesture.cam.x - (mid.x - gesture.mid.x) / zoom;
    cam.y = gesture.cam.y - (mid.y - gesture.mid.y) / zoom;
  } else if (gesture?.kind === 'pan') {
    cam.x = gesture.cam.x - (e.clientX - gesture.x) / zoom;
    cam.y = gesture.cam.y - (e.clientY - gesture.y) / zoom;
  } else if (gesture?.kind === 'move') {
    const g = gesture;
    const p = groundPixel(e);
    let at = pointAt(p.x - g.grab.x, p.y - g.grab.y);
    // Off this scene and over another, the thing goes along into that one, which is then the one edited.
    const other = !at && g.sel.kind !== 'spawn' && g.sel.kind !== 'marker' ? awayUnder(e) : null;
    if (other) {
      carryInto(g, other.scene);
      const q = groundPixel(e);
      at = pointAt(q.x - g.grab.x, q.y - g.grab.y) ?? { i: other.tile.i + 0.5, j: other.tile.j + 0.5 };
    }
    if (at) {
      Object.assign(g.sel.obj, world.toData(at));
      sceneChanged();
    }
  } else if (gesture?.kind === 'edge' && edgeSide) dragEdge(gesture, edgeSide, e);
  else if (gesture?.kind === 'stroke') strokeAt(e, gesture);
  else if (gesture?.kind === 'walk') walkTo(e);
  readMods(e);
  if (prefs.mode === 'edit' && e.pointerType === 'mouse') setHover(pointerTile(e, stroke()));
  if (prefs.mode === 'edit' && e.pointerType === 'mouse' && !gesture) setAimed(aimAt(e));
  // Over another scene the brush shows there, until a press there edits it; a stroke stays in the scene it began in.
  setAway(prefs.mode === 'edit' && e.pointerType === 'mouse' && !gesture && !hover ? awayUnder(e) : null);
  hotEdge = prefs.mode === 'edit' && e.pointerType === 'mouse' ? (gesture?.kind === 'edge' ? edgeSide : gesture ? null : edgeAt(e)) : null;
});
const release = (e: PointerEvent) => {
  pointers.delete(e.pointerId);
  if (gesture?.kind === 'move' && gesture.crossed && !canStand(gesture.sel, world.toView(gesture.sel.obj))) {
    // Carried into another scene and let go where it cannot stand: the whole move is taken back, in both scenes.
    step(undoStack, redoStack);
    redoStack.pop();
    syncUndo();
  } else if (gesture?.kind === 'move' && gesture.copy && !gesture.crossed && (gesture.sel.obj.i === gesture.from.i && gesture.sel.obj.j === gesture.from.j || !canStand(gesture.sel, world.toView(gesture.sel.obj)))) {
    // A copy that was not dragged anywhere, or dropped where it cannot stand, is not made.
    removeObject(gesture.sel.obj);
    select(null);
    sceneChanged();
  } else if (gesture?.kind === 'move' && !canStand(gesture.sel, world.toView(gesture.sel.obj))) {
    Object.assign(gesture.sel.obj, gesture.from);
    sceneChanged();
  }
  if (gesture?.kind === 'move') page.showOptions();
  // An edge dragged nowhere leaves nothing to undo, nor does a Ground pull that came back to where it started.
  if (gesture?.kind === 'edge' && !gesture.changed) { undoStack.pop(); syncUndo(); }
  if (gesture?.kind === 'stroke' && gesture.pull && !gesture.pull.d) { undoStack.pop(); syncUndo(); }
  // The ground's highest and lowest may have changed, and with them the levels to cut away at.
  if (gesture?.kind === 'stroke') showCut();
  // Lifting one finger of a pinch does not start painting with the other.
  if (!pointers.size || gesture?.kind === 'pinch') gesture = pointers.size ? { kind: 'pan', x: [...pointers.values()][0].x, y: [...pointers.values()][0].y, cam: { ...cam } } : null;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
// Should the canvas lose the pointer mid-gesture, a pull still follows it and ends where it is let go.
window.addEventListener('pointermove', (e) => { if (e.target !== canvas && gesture?.kind === 'stroke' && gesture.pull && pointers.has(e.pointerId)) pullTo(gesture.pull, e.clientY); });
window.addEventListener('pointerup', (e) => { if (pointers.has(e.pointerId)) release(e); });
window.addEventListener('pointercancel', (e) => { if (pointers.has(e.pointerId)) release(e); });
canvas.addEventListener('pointerleave', () => { setHover(null); setAway(null); if (gesture?.kind !== 'edge') hotEdge = null; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// A trackpad sends a two-finger move as scrolling, which pans, and a pinch as scrolling with Ctrl
// held, which zooms, smoothly and around the pointer.
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  glideTo(null);
  const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  if (e.ctrlKey) {
    zoomToward(Math.exp(-e.deltaY * scale * 0.01), { x: e.clientX, y: e.clientY });
    return;
  }
  cam.x += (e.deltaX * scale) / zoom;
  cam.y += (e.deltaY * scale) / zoom;
}, { passive: false });
