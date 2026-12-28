// A bone rig for the sprite body: each limb in two pieces painted once per drawn view (`thigh-slim-0`), painted as the limb lies
// standing (its rest joints the baked rig's idle ones, where the image lies by its data `x` and `y` as every body sprite does),
// laid onto the baked rig's joints of any frame of any clip (body-rig.json `j`):
// turned and stretched along its bone with RotSprite (scaled up 8× by Scale2x three times, turned, read back at each pixel's
// middle), so one painting per piece and view moves through every clip. The far limb reuses the near one's piece. Hands and feet
// are pieces of their own on the wrist or ankle, turned by the caller's `EndTurn`: a hand with its forearm and a little behind
// it, a foot flat while planted and turning with its shin once lifted.
// Turns snap to steps and joints move by whole pixels, so a piece keeps its pixels between nearby frames; where a limb's pieces
// overlap, the one whose inside the pixel is wins, so the outline of one piece's end does not cross the other.
import { inShadow, picture, shadowed, unshadowed, type Img } from '../core/images.ts';
import { CAST } from '../core/palette.ts';
import { BODY_WINDOW } from '../core/puppet.ts';

/** The limb pieces, each a bone of a limb's three baked joints from joint `from` to the next; a hand or foot (`from` 2) at the last, never turned. */
export const RIG_PIECES = [
  { id: 'upperArm', kind: 'arm', from: 0 },
  { id: 'forearm', kind: 'arm', from: 1 },
  { id: 'hand', kind: 'arm', from: 2 },
  { id: 'thigh', kind: 'leg', from: 0 },
  { id: 'shin', kind: 'leg', from: 1 },
  { id: 'foot', kind: 'leg', from: 2 },
] as const;
export type RigPiece = (typeof RIG_PIECES)[number];
/** A rig piece's image: `thigh-slim-0`. */
export const rigPieceName = (id: string, build: string, view: number) => `${id}-${build}-${view}`;
/** The rig piece a body piece (`thighL`, puppet pieces of body-sprites.ts) is drawn with; a forearm or shin brings its hand or foot. */
export const rigPieceOf = (pieceId: string) => RIG_PIECES.find((r) => pieceId === `${r.id}L` || pieceId === `${r.id}R`);
/** How far a piece turns at most between steps: a 32nd of a turn. */
export const TURN_STEP = (2 * Math.PI) / 32;

type Grid = (string | null)[][];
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

const big = new WeakMap<Img, Grid>();
/** An image's first frame scaled up 8×. */
function bigOf(img: Img): Grid {
  let g = big.get(img);
  if (!g) {
    const p = picture(img, 0);
    const painted: Grid = Array.from({ length: p.h }, (_, y) => Array.from({ length: p.w }, (_, x) => p.get(x, y)));
    const enlarged = (at: (hex: string) => string | null) => {
      let up: Grid = painted.map((row) => row.map((hex) => hex && at(hex)));
      for (let k = 1; k < UP; k *= 2) up = scale2x(up);
      return up;
    };
    // Shadows are enlarged apart, so they change no edge of what they lie on.
    g = enlarged((hex) => (hex === CAST ? null : unshadowed(hex)));
    if (painted.some((row) => row.some((hex) => hex && inShadow(hex)))) {
      const shadows = enlarged((hex) => (inShadow(hex) ? CAST : null));
      g = g.map((row, y) => row.map((hex, x) => { const s = shadows[y][x]; return hex && s ? shadowed(hex) : hex ?? s; }));
    }
    big.set(img, g);
  }
  return g;
}

type V = [number, number];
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

/** An image's first frame laid with its rest bone `a0`→`b0` (image pixels) on `a`→`b` (as `laid`): the torso turned on its pelvis, an animal's leg. */
export const laidImage = (img: Img, a0: V, b0: V, a: V, b: V, flip = false): Px[] => laid(bigOf(img), a0, b0, a, b, flip);

/** How `laid` moves a point: `to` from rest to screen, `from` back. */
function placing(a0: V, b0: V, a: V, b: V, flip: boolean): { to: (x: number, y: number) => V; from: (x: number, y: number) => V } {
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

/** Whether a pixel is painted and no cast shadow: only those say where a piece lies. */
const solid = (hex: string | null) => !!hex && hex !== CAST;

/**
 * A piece's own bone at rest (image pixels), from its rest bone `a0`→`b0`: through the middle of its painted pixels across the
 * bone; a hand's (`end`) from the wrist on the same way to as far as it reaches past it, a foot's from the ankle through the
 * middle of what lies past it (towards the toes, seen from the side) to as far as it reaches that way.
 */
export function pieceBone(img: Img, a0: V, b0: V, end?: 'hand' | 'foot'): [V, V] {
  const l = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1, u: V = [(b0[0] - a0[0]) / l, (b0[1] - a0[1]) / l], p = picture(img, 0);
  let across = 0, count = 0, reach = 0;
  const past: V[] = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (solid(p.get(x, y))) {
    const dx = x + 0.5 - a0[0], dy = y + 0.5 - a0[1], along = dx * u[0] + dy * u[1];
    across += -dx * u[1] + dy * u[0]; count++;
    reach = Math.max(reach, along);
    if (along >= 0) past.push([dx, dy]);
  }
  const o = count ? across / count : 0, n: V = [-u[1] * o, u[0] * o], a: V = [a0[0] + n[0], a0[1] + n[1]];
  if (end === 'foot') {
    const m: V = [0, 1].map((i) => past.reduce((sum, q) => sum + q[i], 0) / (past.length || 1)) as V, l = Math.hypot(...m) || 1;
    const far = Math.max(0, ...past.map((q) => (q[0] * m[0] + q[1] * m[1]) / l));
    return [a0, [a0[0] + (m[0] / l) * far, a0[1] + (m[1] / l) * far]];
  }
  return [a, end === 'hand' ? [a[0] + u[0] * reach, a[1] + u[1] * reach] : [b0[0] + n[0], b0[1] + n[1]]];
}

/** Views seen straight from the front or back, where left and right limbs are mirror images. */
export const facingOn = (view: number) => view === 4 || view === 6;
/** The limb a piece is painted for (its data `side`), right by default. */
export const paintedSide = (img: Img): 'L' | 'R' => (img.data.side === 'L' ? 'L' : 'R');
/** A piece's rest bone `rest` (rig pixels) in its image's pixels. */
export function restIn(img: Img, rest: [V, V]): [V, V] {
  const ox = BODY_WINDOW.x + (Number(img.data.x) || 0), oy = BODY_WINDOW.y + (Number(img.data.y) || 0);
  return [[rest[0][0] - ox, rest[0][1] - oy], [rest[1][0] - ox, rest[1][1] - oy]];
}
/**
 * A rig piece's pixels on its bone `a`→`b` (rig pixels) for a limb's `side`, from its rest bone (rig pixels, its painted side's);
 * seen straight on, the other side's limb is the piece mirrored.
 */
export function laidPiece(img: Img, rest: [V, V], a: V, b: V, side: 'L' | 'R', view: number, shift = true, bone?: { end?: 'hand' | 'foot'; out: [V, V][] }, like = img): Px[] {
  let [a0, b0] = restIn(img, rest);
  const other = paintedSide(img) !== side;
  if (shift && other && !facingOn(view)) {
    // The other side's limb, seen at an angle: the piece as painted, but lying as far the other way of its bone as it lies off it
    // (a bone along an arm's outer edge stays along the outer edge, not out past it); by `like`'s pixels, which a garment's piece
    // passes as the body piece under it, so the two go the same way.
    const l = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1, n: V = [-(b0[1] - a0[1]) / l, (b0[0] - a0[0]) / l], p = picture(like, 0);
    const [l0] = restIn(like, rest);
    let sum = 0, count = 0;
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (solid(p.get(x, y))) { sum += (x + 0.5 - l0[0]) * n[0] + (y + 0.5 - l0[1]) * n[1]; count++; }
    const d = count ? (2 * sum) / count : 0;
    a0 = [a0[0] + d * n[0], a0[1] + d * n[1]]; b0 = [b0[0] + d * n[0], b0[1] + d * n[1]];
  }
  // Seen straight on, a limb turned past a quarter swings towards or away from the viewer, not round in the picture: flipped end
  // over end rather than turned, its paint stays on its side of the bone (a raised forearm's outside stays outside).
  const over = facingOn(view) && (b[0] - a[0]) * (b0[0] - a0[0]) + (b[1] - a[1]) * (b0[1] - a0[1]) < 0;
  const flip = (other && facingOn(view)) !== over;
  // Its own bone, carried as its pixels are.
  if (bone) { const { to } = placing(a0, b0, a, b, flip); bone.out.push(pieceBone(img, a0, b0, bone.end).map(([x, y]) => to(x, y)) as [V, V]); }
  return laid(bigOf(img), a0, b0, a, b, flip);
}

const angleOf = (a: V, b: V) => Math.atan2(b[1] - a[1], b[0] - a[0]);
/** An angle between -π and π. */
export const wrapAngle = (t: number) => Math.atan2(Math.sin(t), Math.cos(t));
/** How a hand or foot turns: `follow` of its forearm's or shin's turn from rest (0 to 1), and `extra` radians on top. */
export type EndTurn = { follow: number; extra: number };
const turn = ([x, y]: V, t: number): V => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
/**
 * A bone `r0`→`r1` at rest moved to `c0`→`c1`, snapped: its start by whole pixels from where it rests, its turn to a step, its
 * stretch to an eighth (no less than a third), so the piece on it keeps its pixels between nearby frames, and is as painted at rest.
 */
export function snapped(r0: V, r1: V, c0: V, c1: V, move?: { exact: V; whole: V }, base: V = r0): [V, V] {
  // Moved by whole pixels from where the joint rests (`base`: the limb's own, which the far limb's piece, painted for the other
  // side at `r0`, does not share), with the body (`move`: its move from rest, and that in whole pixels as the torso is drawn).
  const [e, w] = move ? [move.exact, move.whole] : [[0, 0], [0, 0]];
  const a: V = [base[0] + w[0] + Math.round(c0[0] - base[0] - e[0]), base[1] + w[1] + Math.round(c0[1] - base[1] - e[1])];
  const rd: V = [r1[0] - r0[0], r1[1] - r0[1]], cd: V = [c1[0] - c0[0], c1[1] - c0[1]];
  const lr = Math.hypot(...rd) || 1, lc = Math.hypot(...cd);
  const t = lc > 0.5 ? Math.round((Math.atan2(cd[1], cd[0]) - Math.atan2(rd[1], rd[0])) / TURN_STEP) * TURN_STEP : 0;
  const k = Math.max(1 / 3, Math.round((lc / lr) * 8) / 8), d = turn(rd, t);
  return [a, [a[0] + d[0] * k, a[1] + d[1] * k]];
}

/** How a limb is laid besides its joints: see `laidLimb`. */
export interface LimbOptions {
  /** How its hand or foot turns. */
  end?: EndTurn;
  /** Filled with its pieces' bones (`pieceBone`), as laid. */
  bones?: [V, V][];
  /** The body's move from rest (the torso's, exact and in whole pixels as the torso is drawn), which the shoulder or hip goes with. */
  root?: { exact: V; whole: V };
  /** Whether a far limb's pieces are shifted across their bones (see laidPiece); true by default. */
  shift?: boolean;
  /** The piece a far limb is shifted by (see laidPiece), where it is not the one laid: a garment's goes by the body's. */
  like?: (id: string) => Img | undefined;
  /** Colours that win where pieces overlap (cloth pasted on a piece, so a trouser leg covers the foot), the higher ranked first. */
  over?: Map<string, number>;
}
/**
 * A limb's pieces on a frame's joints `cur` (shoulder, elbow, wrist or hip, knee, ankle; rig pixels), each from its painted rest
 * (`rest`: the idle joints of the side it is painted for): by piece id, the pixels of each, where two overlap the colour of the one
 * whose inside the pixel is (the later one where both or neither are), so no piece's end outline shows across another; a shadow
 * is cast on all the limb's pieces, above it or below (a trouser leg's hem on the foot). Each piece
 * starts where the one above it ends, the upper one moving with the body, so none parts from the other by rounding.
 */
export function laidLimb(find: (id: string) => Img | undefined, kind: 'arm' | 'leg', side: 'L' | 'R', view: number, rest: (side: 'L' | 'R') => V[] | undefined, cur: V[], o: LimbOptions = {}): Map<string, Px[]> {
  const out = new Map<string, Px[]>(), end = o.end ?? { follow: 1, extra: 0 };
  let joint: V | undefined;
  for (const r of RIG_PIECES.filter((q) => q.kind === kind)) {
    const img = find(r.id), js = img && rest(paintedSide(img)), own = rest(side) ?? js;
    if (!img || !js || !own) { joint = undefined; continue; }
    const bone = o.bones && { end: r.from === 2 ? (kind === 'arm' ? 'hand' as const : 'foot' as const) : undefined, out: o.bones };
    const start = joint ?? cur[r.from];
    if (r.from < 2) {
      const [a, b] = snapped(js[r.from], js[r.from + 1], start, cur[r.from + 1], r.from === 0 ? o.root : undefined, own[r.from]);
      out.set(r.id, laidPiece(img, [js[r.from], js[r.from + 1]], a, b, side, view, o.shift ?? true, bone, o.like?.(r.id) ?? img));
      joint = b;
    } else {
      // A hand or foot: on its wrist or ankle by whole pixels, its rest bone the lower piece's way, turned by `end` in steps.
      const [a] = snapped(js[2], js[2], start, start, undefined, own[2]), d: V = [js[2][0] - js[1][0], js[2][1] - js[1][1]];
      const lower = Math.hypot(cur[2][0] - cur[1][0], cur[2][1] - cur[1][1]) > 0.5 ? wrapAngle(angleOf(cur[1], cur[2]) - angleOf(js[1], js[2])) : 0;
      const e = turn(d, Math.round((end.follow * lower + end.extra) / TURN_STEP) * TURN_STEP);
      out.set(r.id, laidPiece(img, [js[2], [js[2][0] + d[0], js[2][1] + d[1]]], a, [a[0] + e[0], a[1] + e[1]], side, view, false, bone));
    }
  }
  // The bones joined: each starts where the one above it ends (the hand's or foot's at the end of the forearm's or shin's).
  o.bones?.forEach((b, k, all) => { if (k) b[0] = all[k - 1][1]; });
  // Where pieces overlap: the colour of the last whose inside the pixel is.
  const sets = [...out.values()].map((px) => new Map(px.filter((p) => solid(p.hex)).map((p) => [`${p.x},${p.y}`, p]))), over = o.over;
  const casts = [...out.values()].flatMap((px) => px.filter((p) => inShadow(p.hex)).map((p) => `${p.x},${p.y}`));
  const inside = (m: Map<string, Px>, x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => m.has(`${x + dx},${y + dy}`));
  for (const [i, m] of sets.entries()) for (const [key, p] of m) {
    const all = sets.filter((o) => o.has(key));
    if (all.length < 2) continue;
    const rank = (m: Map<string, Px>) => over?.get(unshadowed(m.get(key)!.hex)) ?? -1, top = all.reduce((a, b) => (rank(b) > rank(a) ? b : a));
    const win = rank(top) >= 0 ? top : [...all].reverse().find((m) => inside(m, p.x, p.y));
    if (win && win !== m) sets[i].get(key)!.hex = win.get(key)!.hex;
  }
  for (const key of casts) for (const m of sets) {
    const under = m.get(key);
    if (under) under.hex = shadowed(under.hex);
  }
  return out;
}
