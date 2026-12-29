// The loop: each frame moves the camera and Play on, and draws the scene again when something in it changed.
import { frameDone, part } from '../../shared/stats.ts';
import { FRAMES } from '../../engine/flora/flora.ts';
import { blend, footOf, type Picture, type Pixels } from '../../engine/world/island.ts';
import { isRock, LEVEL_PX, MAX_LEVEL, MIN_LEVEL, standingHeight, TILE_H, TILE_W, toScreen } from '../../engine/world/terrain.ts';
import { settingsOf } from '../../engine/world/scene.ts';
import type { Rect, Thing } from '../../engine/world/world.ts';
import { CUT } from '../../engine/world/ground.ts';
import { highestFloor } from '../../engine/world/building/pieces/rock-wall.ts';
import { CAVE_DAY, caveLamps, caveThings, caveTint, flicker, rockWallAt } from '../../engine/world/cave.ts';
import { lightByTile } from '../../engine/world/daylight.ts';
import { aimRims } from '../../engine/world/rim.ts';
import { CLIPS } from '../../engine/animals/animal.ts';
import { h } from '../../shared/shell.ts';
import { pickedMarkers, selected } from './selection.ts';
import { belowNow, cutNow, cutOff } from './cut.ts';
import { gesture, hotEdge, keyDirection, keys, stroke } from './input.ts';
import { canStand, thingOf } from './things.ts';
import { ghost } from './scene-list.ts';
import { aimed, away, hover } from './aim.ts';
import { brushCells, dirtyGround, redrawGround } from './ground.ts';
import { markerPin, markersShown, markerThing } from './markers.ts';
import { storyThings } from './story.ts';
import { cannotEdit, repeatStroke } from './stroke.ts';
import { onGround, toolNow, version, world } from './store.ts';
import { mods, PICKING, prefs, toolIn } from './prefs.ts';
import { cam, canvas, ctx, easeCam, easeZoom, glideTo, vh, viewRect, vw, zoom } from './view.ts';
import { actor, herd, walkOn } from './play.ts';
import { flagOf, isDark, paintDesk } from './desk-view.ts';
import { type Lying, lyingOf } from './open.ts';
import { personThing } from './people.ts';

/**
 * The brush over another scene on the desk, where the pointer is: that scene's tiles it would work on, tinted over its
 * picture, as the edited scene shows its own. Made again only when the tile, the tool or the brush changes.
 */
const brushAway = h('canvas', {});
let brushAwayKey = '';
let brushAwayAt = { x: 0, y: 0 };
function paintBrushAway(l: Lying, tile: { i: number; j: number }, at: { x: number; y: number }): void {
  const w = l.world;
  const key = `${w.scene.id}|${tile.i},${tile.j}|${toolIn(w.scene)}|${prefs.brush}|${w.rot}|${version}`;
  if (key !== brushAwayKey) {
    brushAwayKey = key;
    const cells = new Set(brushCells(tile, toolIn(w.scene), w));
    const [r, g, b, a] = cannotEdit(tile, w) ? [224, 51, 46, 0x99] : [255, 255, 255, 0x66];
    // Only the ground round the brush is looked through: its tiles' tops, and their cliffs below them.
    const spots = [...cells].map((c) => w.screenOf((c % w.map.w) + 0.5, Math.floor(c / w.map.w) + 0.5));
    const x0 = Math.max(0, Math.floor(Math.min(...spots.map((p) => p.x)) - TILE_W));
    const x1 = Math.min(w.ground.w, Math.ceil(Math.max(...spots.map((p) => p.x)) + TILE_W));
    const y0 = Math.max(0, Math.floor(Math.min(...spots.map((p) => p.y)) - TILE_H));
    const y1 = Math.min(w.ground.h, Math.ceil(Math.max(...spots.map((p) => p.y)) + TILE_H + (MAX_LEVEL - MIN_LEVEL) * (TILE_H / 2)));
    brushAway.width = Math.max(1, x1 - x0);
    brushAway.height = Math.max(1, y1 - y0);
    const image = new ImageData(brushAway.width, brushAway.height);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (!cells.has(w.ground.cell[y * w.ground.w + x])) continue;
      const o = ((y - y0) * brushAway.width + (x - x0)) * 4;
      image.data[o] = r; image.data[o + 1] = g; image.data[o + 2] = b; image.data[o + 3] = a;
    }
    brushAway.getContext('2d')!.putImageData(image, 0, 0);
    brushAwayAt = { x: x0, y: y0 };
  }
  ctx.drawImage(brushAway, at.x + brushAwayAt.x, at.y + brushAwayAt.y);
}

/** Tints the walls of the cells of rock among `cells` in a composed window, where they are drawn in front. */
function tintWalls(image: Pixels, view: Rect, cells: number[], color: string): void {
  const m = world.map, g = world.ground;
  const high = ((settingsOf(world.scene).headroom || 6) + highestFloor(m) - world.flatLevel) * LEVEL_PX + 4;
  for (const c of cells) {
    if (!isRock(m.levels[c])) continue;
    const i = c % m.w, j = Math.floor(c / m.w);
    const left = toScreen(i, j + 1, world.flatLevel), right = toScreen(i + 1, j, world.flatLevel), back = toScreen(i, j, world.flatLevel), front = toScreen(i + 1, j + 1, world.flatLevel);
    const x0 = Math.max(0, Math.floor(g.origin.x + left.x - view.x)), x1 = Math.min(view.w, Math.ceil(g.origin.x + right.x - view.x));
    const y0 = Math.max(0, Math.floor(g.origin.y + back.y - high - view.y)), y1 = Math.min(view.h, Math.ceil(g.origin.y + front.y - view.y + 1));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (rockWallAt(world, x + view.x, y + view.y) === c) blend(image, x, y, color);
  }
}

/** A way out, shown while editing: a little patch of daylight. */
const EXIT_MARK: Picture = {
  get: (x, y) => (Math.abs(x - 3) + Math.abs(y - 3) > 3 ? null : Math.abs(x - 3) + Math.abs(y - 3) === 3 ? '#5a6a86' : CAVE_DAY),
};

/** The colour of the line round the selected object. */
const OUTLINE = [255, 216, 74];
/** Draws a one-pixel line round a thing's picture into an image of the view. */
function outline(image: { data: Uint8ClampedArray; width: number; height: number }, view: Rect, thing: Thing, [r, g, b]: number[]): void {
  const at = footOf(world.ground, thing.spot);
  const x0 = at.x - thing.foot.x - view.x, y0 = at.y - thing.foot.y - view.y;
  const solid = (x: number, y: number) => {
    const c = x >= 0 && y >= 0 && x < thing.w && y < thing.h ? thing.picture.get(x, y) : null;
    return !!c;
  };
  for (let y = -1; y <= thing.h; y++) for (let x = -1; x <= thing.w; x++) {
    if (solid(x, y) || !(solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) continue;
    const px = x0 + x, py = y0 + y;
    if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue;
    const p = (py * image.width + px) * 4;
    image.data[p] = r; image.data[p + 1] = g; image.data[p + 2] = b; image.data[p + 3] = 255;
  }
}

export let last = performance.now();
let shown = '';
let shownThings: Thing[] = [];
/** The water's time, in tenths of a second: held while zoomed out. */
let waveTime = 0;
export const fpsLine = h('p', { class: 'fps', 'aria-hidden': 'true' });
let fpsCount = 0;
let fpsSince = performance.now();
export function frame(ms: number): void {
  fpsCount++;
  if (ms - fpsSince >= 500) {
    if (prefs.fps) fpsLine.textContent = `${Math.round((fpsCount * 1000) / (ms - fpsSince))} fps`;
    fpsCount = 0;
    fpsSince = ms;
  }
  const dt = Math.min(0.1, (ms - last) / 1000);
  last = ms;
  const held = stroke();
  if (held) repeatStroke(ms, held);
  easeZoom(dt);
  easeCam(dt);
  const cut = cutNow();
  const floor = belowNow();
  // Water hidden only while editing; Play shows the scene as in the game.
  const water = prefs.mode !== 'edit' || prefs.water;
  if (world.cutaway !== cut || world.cutBelow !== floor || world.waterShown !== water) {
    world.cutaway = cut;
    world.cutBelow = floor;
    world.waterShown = water;
    dirtyGround();
  }
  redrawGround();
  const [kx, ky] = keyDirection();
  if (prefs.mode === 'play') walkOn(dt, ms, kx + ky, ky - kx, keys.has('ShiftLeft') || keys.has('ShiftRight'));
  else if (kx || ky) {
    glideTo(null);
    cam.x += (kx * 360 * dt) / zoom;
    cam.y += (ky * 360 * dt) / zoom;
  }

  const view = viewRect();
  const wind = Math.floor((ms / 1000) * 6) % FRAMES;
  // Zoomed out (a screen pixel to less than a ground pixel) the waves hold still: they hardly show, and drawing them
  // again every tenth of a second is most of a frame's work over that many pixels.
  if (zoom >= 1) waveTime = Math.floor(ms / 100);
  const waves = waveTime;
  const idle = Math.floor((ms / 1000) * CLIPS.idle.rate);
  const key = `${version}|${view.x},${view.y},${vw},${vh}|${wind}|${waves}|${idle}|${hover?.i},${hover?.j}|${prefs.mode}|${prefs.bright}|${prefs.colliders}|${hotEdge}|${away?.scene.id},${away?.tile.i},${away?.tile.j}|${mods.alt},${mods.shift},${mods.pick}|${aimed}|${cut},${floor}`;
  if (prefs.mode === 'play' || key !== shown) {
    const begun = performance.now();
    const cave = world.scene.cave;
    const all: Thing[] = [
      ...world.plantThings(wind), ...world.decorThings(ms), ...world.animalThings(ms, herd ?? undefined), ...world.itemThings(), ...world.propThings(wind), ...world.scene.people.map((p) => personThing(p, ms)),
      // In Play the rock in front of the character dissolves as they walk; while editing, all rock that hides floor is down to its stub.
      ...(cave ? (prefs.mode === 'play' && actor ? caveThings(world, actor, ms) : caveThings(world)) : []),
      // The scene's walls: in Play those in front of the character dissolve as they walk.
      ...(prefs.mode === 'play' && actor ? world.wallThings(actor, ms) : world.wallThings()),
    ];
    if (prefs.mode === 'play' && actor) all.push({ ...actor.thing(world, ms), silhouette: true }, ...actor.dropThings());
    else {
      all.push(...storyThings(ms).map((s) => s.thing));
      if (markersShown()) all.push(flagOf(world), ...(world.scene.markers ?? []).map(markerThing));
      for (const e of cave?.exits ?? []) {
        const v = world.toView(e);
        all.push({ spot: { i: v.i, j: v.j, level: standingHeight(world.map, v.i, v.j) }, picture: EXIT_MARK, w: 7, h: 7, foot: { x: 3, y: 3 }, shadow: [] });
      }
    }
    // What stands on ground cut away goes with it.
    const things = cut === null ? all : all.filter((x) => !cutOff(x.spot));
    // In Play the key alone does not say whether anyone moved: the picture is the same while every thing shows the same frame in the same place.
    const still = key === shown && things.length === shownThings.length
      && things.every((t, k) => t.picture === shownThings[k].picture && t.spot.i === shownThings[k].spot.i && t.spot.j === shownThings[k].spot.j && t.spot.level === shownThings[k].spot.level);
    if (still) return void requestAnimationFrame(frame);
    shown = key;
    shownThings = things;
    const blocked = prefs.mode === 'edit' && (hover ? cannotEdit(hover) : !!away && toolIn(away.scene) !== 'move' && cannotEdit(away.tile, lyingOf(away.scene).world));
    let highlight = prefs.mode === 'edit' && hover && toolNow() !== 'settings' ? {
      cells: new Set(brushCells(hover)), color: blocked ? '#e0332e99' : '#ffffff66',
      // The Material tool tints only what it paints: the tops, or the faces and rock.
      ...(toolNow() === 'paint' && !mods.shift && { part: aimed }),
    } : undefined;
    if (prefs.mode === 'edit' && (toolNow() === 'move' || toolNow() === 'marker')) {
      // Objects are not tied to a tile, so the Move tool marks one only where what it holds may not stay.
      const v = selected && world.toView(selected.obj);
      highlight = v && !canStand(selected!, v) ? { cells: new Set([Math.floor(v.j) * world.map.w + Math.floor(v.i)]), color: '#e0332e99' } : undefined;
    }
    world.hotEdge = prefs.mode === 'edit' ? hotEdge : null;
    // With Ctrl (Cmd) held, the tools that pick something up from a tile show it by the cursor.
    const picking = prefs.mode === 'edit' && !hotEdge && !gesture && mods.pick && PICKING.includes(toolNow());
    canvas.style.cursor = picking ? 'copy' : gesture?.kind === 'stroke' && gesture.pull ? 'ns-resize' : hotEdge && prefs.mode === 'edit' ? (gesture?.kind === 'edge' ? 'grabbing' : 'grab') : prefs.mode === 'edit' && ['move', 'marker'].includes(away ? toolIn(away.scene) : toolNow()) ? (gesture?.kind === 'move' ? 'grabbing' : 'default') : blocked ? 'not-allowed' : prefs.mode === 'edit' ? 'crosshair' : 'pointer';
    let t0 = part('things', begun);
    // The Edges mode shows which cells are cut: on flat ground they look as smooth ones do.
    const cutCells = prefs.mode === 'edit' && toolNow() === 'edges' ? { cells: new Set([...world.map.shape.keys()].filter((c) => world.map.shape[c] === CUT && !isRock(world.map.levels[c]))), color: '#3a7bd566', part: 'floor' as const } : undefined;
    // A cave is as dark as in the game, but where its lights and the character's lantern reach; while editing it can be seen into.
    const lantern = prefs.mode === 'play' && actor ? [{ i: actor.i, j: actor.j, r: 4.2 * flicker(ms), amount: 1 }] : [];
    const field = isDark(world.scene) && !(prefs.mode === 'edit' && prefs.bright) ? world.lightField([...caveLamps(world, ms), ...lantern]) : null;
    if (field) aimRims(things, field, null);
    const image = world.compose(view, things, [cutCells, highlight], prefs.mode === 'edit', waves * 100, prefs.mode === 'edit' && prefs.grid);
    t0 = performance.now();
    if (field) lightByTile(image, caveTint(world.scene), 0, world.spots!, field);
    // The selected object, outlined over everything (lights included), so it shows even behind rock or in the dark.
    const chosen = prefs.mode !== 'edit' ? [] : selected?.kind === 'marker' ? pickedMarkers().map(markerThing) : selected?.kind === 'spawn' ? [flagOf(world)] : [thingOf(selected, wind)];
    for (const c of chosen) if (c) outline(image, view, c, OUTLINE);
    // The ground tools outline the top of the tile under the pointer the same way, so it shows which tile on uneven ground, behind rock and in the dark.
    if (prefs.mode === 'edit' && hover && onGround()) world.outlineTile(image, view, hover.j * world.map.w + hover.i, blocked ? '#e0332e' : '#ffffffcc');
    // A cave's walls stand over the rock the brush lies on: they are tinted with it, but by Material on tops alone.
    if (prefs.mode === 'edit' && hover && highlight && world.scene.cave && !(toolNow() === 'paint' && highlight.part === 'floor')) tintWalls(image, view, [...highlight.cells], highlight.color);
    if (prefs.colliders) world.drawColliders(image, view);
    t0 = part('light', t0);
    paintDesk(image, view, {
      ghost,
      lying: (l, at) => { if (away?.scene === l.world.scene && toolIn(away.scene) !== 'move') paintBrushAway(l, away.tile, at); },
      pins: (markersShown() ? world.scene.markers ?? [] : []).map(markerPin),
    });
    part('show', t0);
    part('whole frame', begun);
    frameDone();
  }
  requestAnimationFrame(frame);
}
