// RotSprite, the one way pixels are turned here: a picture scaled up 8× by Scale2x three times, turned, and read back at each
// pixel's middle, so lines and edges stay whole and no colour is blended. Limbs, torso and head (character/bone-rig.ts,
// body-sprites.ts) and what is held (puppet.ts `gripped`) all turn with it.

/** The steps things turn in: a 32nd of a turn. */
export const TURN_STEP = (2 * Math.PI) / 32;

export type Grid = (string | null)[][];
const UP = 8;

/** Scale2x (EPX): each pixel into four, corners taking a neighbour's colour where two neighbours agree, so edges stay sharp. */
export function scale2x(g: Grid): Grid {
  const h = g.length, w = g[0]?.length ?? 0, at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? null : g[y][x]);
  const out: Grid = Array.from({ length: h * 2 }, () => new Array(w * 2).fill(null));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = g[y][x], a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), d = at(x, y + 1);
    out[2 * y][2 * x] = c === a && c !== d && a !== b ? a : p;
    out[2 * y][2 * x + 1] = a === b && a !== c && b !== d ? b : p;
    out[2 * y + 1][2 * x] = d === c && d !== b && c !== a ? c : p;
    out[2 * y + 1][2 * x + 1] = b === d && b !== a && d !== c ? d : p;
  }
  return out;
}

/** A grid scaled up 8×, as `laid` takes it. */
export function up8(g: Grid): Grid {
  for (let k = 1; k < UP; k *= 2) g = scale2x(g);
  return g;
}

export type V = [number, number];
/**
 * The pixels of a grid scaled up 8× (`g`, its rest bone `a0`→`b0` in 1× pixels) laid with that bone on `a`→`b`: turned to it and
 * stretched along it to its length (no shorter than a third, where a bone is seen end on), each pixel read where its middle lands.
 */
export type Px = { x: number; y: number; hex: string };
export function laid(g: Grid, a0: V, b0: V, a: V, b: V, flip = false): Px[] {
  const h = g.length / UP, w = (g[0]?.length ?? 0) / UP, { to, from } = placing(a0, b0, a, b, flip);
  const corners = [to(0, 0), to(w, 0), to(0, h), to(w, h)];
  const x0 = Math.floor(Math.min(...corners.map((c) => c[0]))), x1 = Math.ceil(Math.max(...corners.map((c) => c[0])));
  const y0 = Math.floor(Math.min(...corners.map((c) => c[1]))), y1 = Math.ceil(Math.max(...corners.map((c) => c[1])));
  const out: Px[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const [sx, sy] = from(x + 0.5, y + 0.5), hex = g[Math.floor(sy * UP)]?.[Math.floor(sx * UP)];
    if (hex) out.push({ x, y, hex });
  }
  return out;
}

/** How `laid` moves a point: `to` from rest to screen, `from` back. */
export function placing(a0: V, b0: V, a: V, b: V, flip: boolean): { to: (x: number, y: number) => V; from: (x: number, y: number) => V } {
  const l0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u0: V = [(b0[0] - a0[0]) / l0, (b0[1] - a0[1]) / l0];
  // A bone too short to show its way keeps the rest's.
  const u: V = l > 0.5 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : u0;
  // Flipped: mirrored across the bone.
  const k = Math.max(1 / 3, l / l0), m = flip ? -1 : 1;
  // Rest to screen: along the bone stretched by k, across it as it is.
  const to = (x: number, y: number): V => {
    const dx = x - a0[0], dy = y - a0[1], al = (dx * u0[0] + dy * u0[1]) * k, ac = (-dx * u0[1] + dy * u0[0]) * m;
    return [a[0] + al * u[0] - ac * u[1], a[1] + al * u[1] + ac * u[0]];
  };
  // Screen to rest, the inverse of `to`.
  const from = (x: number, y: number): V => {
    const dx = x - a[0], dy = y - a[1], al = (dx * u[0] + dy * u[1]) / k, ac = (-dx * u[1] + dy * u[0]) * m;
    return [a0[0] + al * u0[0] - ac * u0[1], a0[1] + al * u0[1] + ac * u0[0]];
  };
  return { to, from };
}
