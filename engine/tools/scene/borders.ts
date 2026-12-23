// Resizing a scene by dragging its borders.
import { TILE_H, TILE_W } from '../../engine/world/terrain.ts';
import { MAX_SIZE, MIN_SIZE, resized, type Scene } from '../../engine/world/scene.ts';
import { World } from '../../engine/world/world.ts';
import { world } from './store.ts';
import { cam, groundPixel, zoom } from './view.ts';
import { openScenes, show } from './open.ts';
import { crowds, deskOf } from './desk.ts';

/** The side of the red level edge under a pointer, if it is within a few pixels of one: its view corners are (0, 0) to (w, h). */
export function edgeAt(e: { clientX: number; clientY: number }): 'n' | 'e' | 's' | 'w' | null {
  const p = groundPixel(e);
  const { w, h } = world.map;
  const at = (i: number, j: number) => world.edgeScreen(i, j);
  const sides = { n: [at(0, 0), at(w, 0)], e: [at(w, 0), at(w, h)], s: [at(0, h), at(w, h)], w: [at(0, 0), at(0, h)] } as const;
  const reach = Math.max(2, 6 / zoom);
  let best: 'n' | 'e' | 's' | 'w' | null = null;
  let far = reach;
  for (const side of ['n', 'e', 's', 'w'] as const) {
    const [a, b] = sides[side];
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2));
    const d = Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
    if (d < far) { far = d; best = side; }
  }
  return best;
}

/** A border of the scene being dragged: the world and scene it started from, and the rectangle now, in that world's view. */
export interface EdgeDrag { kind: 'edge'; base: World; orig: Scene; a0: number; a1: number; b0: number; b1: number; changed: boolean }
/** Drags one edge to the tile line under the pointer: the scene becomes that much bigger or smaller at that border. */
export function dragEdge(g: EdgeDrag, side: 'n' | 'e' | 's' | 'w', e: { clientX: number; clientY: number }): void {
  const p = groundPixel(e);
  const o = world.edgeScreen(0, 0);
  const u = ((p.x - o.x) * 2) / TILE_W, v = ((p.y - o.y) * 2) / TILE_H;
  // The pointer on the ground, in the view frame the drag started in.
  const i = Math.round((u + v) / 2) + g.a0, j = Math.round((v - u) / 2) + g.b0;
  const lim = (n: number, from: number, dir: 1 | -1) => Math.max(Math.min(from + dir * MIN_SIZE, from + dir * MAX_SIZE), Math.min(Math.max(from + dir * MIN_SIZE, from + dir * MAX_SIZE), n));
  let { a0, a1, b0, b1 } = g;
  if (side === 'e') a1 = lim(i, a0, 1);
  else if (side === 'w') a0 = lim(i, a1, -1);
  else if (side === 's') b1 = lim(j, b0, 1);
  else b0 = lim(j, b1, -1);
  if (a0 === g.a0 && a1 === g.a1 && b0 === g.b0 && b1 === g.b1) return;
  // The new rectangle as the scene's own tiles: its corners through the turn of the view.
  const p0 = g.base.toData({ i: a0, j: b0 }), p1 = g.base.toData({ i: a1, j: b1 });
  const i0 = Math.min(p0.i, p1.i), j0 = Math.min(p0.j, p1.j);
  const next = resized(g.orig, Math.abs(p1.i - p0.i), Math.abs(p1.j - p0.j), -i0, -j0);
  // It grows no nearer to another scene on the desk than the gap between scenes.
  if (openScenes().some((o) => o.id !== next.id && crowds(deskOf(next), next, o))) return;
  // The middle of the old ground stays where it is on the screen.
  const mid = { i: Math.floor(g.base.map.w / 2), j: Math.floor(g.base.map.h / 2) };
  const here = (ox: number, oy: number) => world.screenOf(mid.i - ox, mid.j - oy);
  const before = here(g.a0, g.b0);
  Object.assign(g, { a0, a1, b0, b1, changed: true });
  show(next);
  const after = here(a0, b0);
  cam.x += after.x - before.x;
  cam.y += after.y - before.y;
}
