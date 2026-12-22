// Ways between scenes on the desk: their lines, the labels of scenes not open, and linking two by dragging.
import { iconPicture, pixelButton } from '../../ui/components.ts';
import { label as pixelLabel } from '../../shared/pixel-ui.ts';
import { C } from '../../ui/theme.ts';
import { isLand, standingHeight, TILE_H, TILE_W, toScreen } from '../../engine/world/terrain.ts';
import { LINKING, nameLink, type PlacedItem } from '../../engine/world/props.ts';
import { digHole, readSceneFile, type Scene } from '../../engine/world/scene.ts';
import { World } from '../../engine/world/world.ts';
import { h } from '../../shared/shell.ts';
import { library, page, projectScenes, redraw, remember, sceneChanged, slug, world } from './store.ts';
import { awayUnder, dropLying, lyingOf, openAt, openScenes, sceneNamed } from './open.ts';
import { groundPixel, zoom } from './view.ts';
import { prefs } from './prefs.ts';
import { t } from './i18n.ts';
import { crowds, DESK_GAP, nearestFree, offsetOf, placeFor, seenCorner } from './desk.ts';
import type { Line, Pin } from './overlay.ts';

// Ways between scenes on the desk. A way (hole or ladder) whose scene is not on the desk gets a stub: a short line to a
// label naming that scene, which a click opens beside the way. Once that scene is open a line joins the two ways
// (dashed where the other end does not lead back). Each way of the edited scene has a handle to drag onto another way
// to link the two, or onto open ground to make the way there.

/** A way (hole or ladder) in an open scene: the scene, its world, the way itself, where it is seen and on the desk. */
interface Way { scene: Scene; w: World; item: PlacedItem; vi: number; vj: number; at: { x: number; y: number } }
export function waysOnDesk(): Way[] {
  const out: Way[] = [];
  for (const s of openScenes()) {
    const w = s.id === world.scene.id ? world : lyingOf(s).world;
    const o = offsetOf(w);
    // While editing nothing is carried, so the seen items are the scene's own, in the same order.
    w.viewItems().forEach((v, k) => {
      const item = w.scene.items[k];
      if (!item || !LINKING.includes(item.item)) return;
      const g = toScreen(v.vi, v.vj, standingHeight(w.map, v.vi, v.vj));
      out.push({ scene: s, w, item, vi: v.vi, vj: v.vj, at: { x: g.x + w.ground.origin.x + o.x, y: g.y + w.ground.origin.y + o.y } });
    });
  }
  return out;
}
const wayName = (s: Scene, id: string | undefined) => `${slug(s.name)}:${id}`;
const leadsTo = (a: Way, b: Way) => a.item.to?.scene === slug(b.scene.name) && a.item.to.id === b.item.id;

/** The lines between ways whose both ends are open: one per pair that leads both ways, dashed where only one end leads. */
export function linkLines(ways: Way[]): Line[] {
  const byName = new Map(ways.map((w) => [wayName(w.scene, w.item.id), w]));
  const out: Line[] = [];
  for (const a of ways) {
    const b = a.item.to && byName.get(`${a.item.to.scene}:${a.item.to.id}`);
    if (!b || b === a) continue;
    const back = leadsTo(b, a);
    if (back && wayName(a.scene, a.item.id) > wayName(b.scene, b.item.id)) continue;
    out.push({ from: a.at, to: b.at, color: STUB_LINE, dashed: !back });
  }
  return out;
}

/** A way leading off the desk: where it is and where its label goes (desk pixels), its scene's file name and name. */
interface Stub { key: string; way: { x: number; y: number }; out: { x: number; y: number }; to: string; name: string; seen: { i: number; j: number }; dir: { i: number; j: number } }
const STUB_LINE = '#f0b35a';
/** How far a label stands from its way, in screen pixels, at any zoom. */
const STUB_REACH = 72;

/** The scene a way leads to by file name, if there is one, without opening it: the editor's own of that name, else the project's file. */
function nameOfScene(file: string): string | null {
  const own = library.scenes.find((s) => slug(s.name) === file);
  if (own) return own.name;
  const p = projectScenes.find((p) => p.name === file);
  if (!p) return null;
  p.title ??= (() => { try { return readSceneFile(p.text).name; } catch { return p.name; } })();
  return p.title;
}

export function stubs(ways = waysOnDesk()): Stub[] {
  const open = new Set(openScenes().map((s) => slug(s.name)));
  const out: Stub[] = [];
  for (const { scene: s, w, item: it, vi, vj, at: way } of ways) {
    if (!it.to || open.has(it.to.scene)) continue;
    const name = nameOfScene(it.to.scene);
    if (!name) continue;
    const corner = seenCorner(s, w.rot);
    const [sw, sh] = w.rot % 2 ? [s.h, s.w] : [s.w, s.h];
    // Out from the scene's middle through the way, as seen; a way in the very middle points east on the screen.
    let di = vi - sw / 2, dj = vj - sh / 2;
    const len = Math.hypot(di, dj);
    [di, dj] = len > 0.5 ? [di / len, dj / len] : [Math.SQRT1_2, -Math.SQRT1_2];
    const sx = (di - dj) * (TILE_W / 2), sy = (di + dj) * (TILE_H / 2);
    const sl = Math.hypot(sx, sy) || 1;
    out.push({
      key: `${s.id}:${it.to.scene}:${it.to.id}:${Math.floor(vi)},${Math.floor(vj)}`, way,
      out: { x: (sx / sl) * STUB_REACH, y: (sy / sl) * STUB_REACH },
      to: it.to.scene, name, seen: { i: corner.i + vi, j: corner.j + vj }, dir: { i: di, j: dj },
    });
  }
  return out;
}

/** Opens the scene a stub leads to, without editing it: at its own place on the desk if that is free, else beside the way. */
function openStub(st: Stub): void {
  const target = sceneNamed(st.to);
  if (!target || library.open.includes(target.id)) return;
  const others = openScenes().filter((o) => o.id !== target.id);
  if (target.desk && !others.some((o) => crowds(target.desk!, target, o))) return openAt(target, target.desk);
  const out = Math.max(target.w, target.h) / 2 + DESK_GAP + 1;
  const want = placeFor(target, { i: st.seen.i + st.dir.i * out, j: st.seen.j + st.dir.j * out }, prefs.rot);
  openAt(target, nearestFree(target, want, others));
}

/** Screen pixels per pixel of a scene's label over the desk. */
export const TAB_S = 3;

/** A stub as a pin over the desk: a line from the way out to a label naming the scene, which opens it. */
export function stubPin(st: Stub): Pin {
  return {
    key: `stub:${st.key}:${st.name}`, at: st.way, out: st.out, line: STUB_LINE,
    make: () => {
      // The stub as it is when clicked (the view may have turned since the label was made).
      const b = h('button', { class: 'desk-label', title: t('desk.stub', { name: st.name }) }, iconPicture('right', TAB_S), pixelLabel(st.name, C.ink, TAB_S, true));
      b.addEventListener('click', () => {
        const now = stubs().find((x) => x.key === st.key);
        if (now) openStub(now);
      });
      return b;
    },
  };
}

/**
 * Linking by drag: from a way's handle to another way (any open scene, this one too), which links the two both ways;
 * or onto open ground of an open scene, which makes the other end there (a ladder for a hole, a hole for a ladder).
 */
let linkDrag: { pointer: number; from: Way; at: { x: number; y: number }; to: LinkEnd | null } | null = null;
type LinkEnd = { way: Way } | { scene: Scene; w: World; tile: { i: number; j: number } };

/** Where a link let go at the pointer would end: a way near it, else open ground (above the water) of an open scene. */
function linkEnd(e: { clientX: number; clientY: number }, from: Way): LinkEnd | null {
  const p = groundPixel(e);
  const here = offsetOf(world);
  const at = { x: p.x + here.x, y: p.y + here.y };
  let best: Way | null = null;
  let near = 14 / zoom + 6;
  for (const w of waysOnDesk()) {
    const d = Math.hypot(w.at.x - at.x, w.at.y - at.y);
    if (w.item !== from.item && d < near) [best, near] = [w, d];
  }
  if (best) return { way: best };
  const tile = world.tileAt(p.x, p.y);
  const ground = tile ? { scene: world.scene, w: world, tile } : (() => {
    const away = awayUnder(e);
    return away && { scene: away.scene, w: lyingOf(away.scene).world, tile: away.tile };
  })();
  return ground && isLand(ground.w.map, ground.tile.i, ground.tile.j) ? ground : null;
}

/** The line of a link being dragged: to where it would end, or loose and dashed to the pointer. */
export function linkDragLine(): Line[] {
  const d = linkDrag;
  if (!d) return [];
  return [{ from: d.from.at, to: d.to && 'way' in d.to ? d.to.way.at : d.at, color: d.to ? STUB_LINE : '#ffffff', dashed: !d.to }];
}

/** A way's handle as a pin, just below the way: dragged, it links the way. */
export function handlePin(way: Way): Pin {
  return {
    key: `handle:${way.scene.id}:${way.item.id ?? `${Math.floor(way.vi)},${Math.floor(way.vj)}`}`, at: way.at, out: { x: 0, y: 10 }, align: { x: 0.5, y: 0 },
    make: () => {
      const b = pixelButton(t('desk.link'), { icon: 'link' }, () => {});
      b.classList.add('desk-handle');
      b.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || linkDrag) return;
        // The way as it is now (the pin is kept while its key stays, and the way may have moved since).
        const from = waysOnDesk().find((w) => w.item === way.item || (w.scene.id === way.scene.id && !!w.item.id && w.item.id === way.item.id));
        if (!from) return;
        e.stopPropagation();
        b.setPointerCapture(e.pointerId);
        document.body.classList.add('desk-dragging');
        linkDrag = { pointer: e.pointerId, from, at: from.at, to: null };
      });
      b.addEventListener('pointermove', (e) => {
        const d = linkDrag;
        if (!d || e.pointerId !== d.pointer) return;
        const p = groundPixel(e);
        const here = offsetOf(world);
        d.at = { x: p.x + here.x, y: p.y + here.y };
        d.to = linkEnd(e, d.from);
        redraw();
      });
      const drop = (e: PointerEvent) => {
        const d = linkDrag;
        if (!d || e.pointerId !== d.pointer) return;
        linkDrag = null;
        document.body.classList.remove('desk-dragging');
        redraw();
        if (e.type === 'pointerup' && d.to) linkWays(d.from, d.to);
      };
      b.addEventListener('pointerup', drop);
      b.addEventListener('pointercancel', drop);
      return b;
    },
  };
}

/** Links a way to the end it was dragged to, both ways, making the way there first if it was dropped on open ground. */
function linkWays(from: Way, to: LinkEnd): void {
  remember(from.scene);
  let there: { scene: Scene; item: PlacedItem };
  if ('way' in to) {
    remember(to.way.scene, true);
    there = { scene: to.way.scene, item: to.way.item };
  } else {
    remember(to.scene, true);
    const item: PlacedItem = { item: from.item.item === 'hole' ? 'ladder' : 'hole', ...to.w.toData({ i: to.tile.i + 0.5, j: to.tile.j + 0.5 }) };
    nameLink(to.scene.items, item);
    to.scene.items.push(item);
    if (item.item === 'hole') {
      digHole(to.scene, item);
      if (to.scene.id === world.scene.id) world.setRotation(world.rot);
    }
    there = { scene: to.scene, item };
  }
  nameLink(from.scene.items, from.item);
  nameLink(there.scene.items, there.item);
  from.item.to = { scene: slug(there.scene.name), id: there.item.id! };
  there.item.to = { scene: slug(from.scene.name), id: from.item.id! };
  // A scene lying on the desk is drawn again with its new way.
  if (there.scene.id !== world.scene.id) dropLying(there.scene.id);
  sceneChanged();
  page.showOptions();
}
