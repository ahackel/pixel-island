// The bare body built from 3D primitives (docs/painted-parts.md, the body workshop): round cones for the limbs, ellipsoids for
// the head, nose and ears, rounded boxes for the torso, hands and feet, a small cone for the thumb. Each is placed on the
// puppet's own joints, as the puppet projects them, and ray-marched into the 64x64 sprite. The picture holds only a tone
// (shade, base, light) and a part per pixel: greyscale, so any key colours it. Light comes from above and in front, never from a
// side, so a mirrored facing is lit as its twin is.
import { BODY_WINDOW, FACING_VIEWS, mirroredPose, project, SPRITE_H, SPRITE_W, type Facing, type Pose, type Vec3, type View } from '../core/puppet.ts';
import type { Tone } from '../core/palette.ts';

/** The proportions and light, in screen pixels. */
export interface BodyShape {
  /** Half width, height and depth, how far above the neck; `round` (mesh only): how much of the half height rounds its edges. */
  head: { rx: number; ry: number; rz: number; lift: number; round: number };
  nose: number;
  ears: number;
  /** `waist` (mesh only): how wide the waist is, of the torso's width. */
  torso: { width: number; depth: number; round: number; waist: number };
  arm: { top: number; bottom: number };
  leg: { top: number; bottom: number };
  hand: { size: number; thumb: number };
  foot: { length: number; width: number };
  /** The mesh body only: how far apart shoulders and hips are, of the puppet's spacing (see mesh-body.ts). */
  spread: number;
  /** The mesh body only: how far arms and legs move out sideways (in pose units, in if less than 0), as the puppet's builds move them. */
  shift?: { arm: number; leg: number };
  /** The mesh body only: how far from above it is seen, in degrees; 30 is the world's 2:1, less shows the face fuller. */
  tilt: number;
  /**
   * The mesh body only. Clothes tint the body by where a pixel lies on it standing, in pixels: a shirt from `top` below the
   * shoulders (0 up to the neck) down to `hem` above the hips, with sleeves `sleeve` long (0 none); shorts from `rise` above
   * the hips down `shorts` of the legs (0 none).
   */
  clothes: { shirt: boolean; top: number; hem: number; sleeve: number; rise: number; shorts: number };
  /** The mesh body only, a test of sorting by depth: hair hanging this far down the back (0 none). */
  hair: number;
  /** How softly parts join: 0 is a hard edge. */
  blend: number;
  light: { up: number; side: number; shade: number; lit: number };
}

export const DEFAULT_SHAPE: BodyShape = {
  head: { rx: 7, ry: 7.3, rz: 6.5, lift: 7.2, round: 0.4 },
  nose: 1.1,
  ears: 1.3,
  torso: { width: 9, depth: 6, round: 1.6, waist: 0.85 },
  arm: { top: 1.6, bottom: 1.3 },
  leg: { top: 2.2, bottom: 1.7 },
  hand: { size: 1.4, thumb: 0.55 },
  foot: { length: 4.2, width: 3.6 },
  spread: 0.9,
  tilt: 10,
  clothes: { shirt: true, top: 2, hem: 5.5, sleeve: 0, rise: 3, shorts: 1.5 },
  hair: 18,
  blend: 0.3,
  light: { up: 0.5, side: 0, shade: 0.2, lit: 0.75 },
};

export const BODY_PARTS = ['head', 'nose', 'ear', 'torso', 'upperArm', 'forearm', 'hand', 'thumb', 'thigh', 'shin', 'foot', 'shirt', 'shorts', 'hair'] as const;
export type BodyPart = (typeof BODY_PARTS)[number];
const TONES: (Tone | null)[] = [null, 'shade', 'base', 'light'];

/** A picture of the body: per sprite pixel its tone (0 nothing, then shade, base, light) and its part (index into BODY_PARTS). */
export interface BodyPicture { tone: Uint8Array; part: Uint8Array; /** A face's own colours (eyes, brows, mouth) where it has them. */ face?: (string | null)[] }
export const toneAt = (p: BodyPicture, x: number, y: number): Tone | null => TONES[p.tone[y * SPRITE_W + x]];
export const partAt = (p: BodyPicture, x: number, y: number): BodyPart | null => (p.tone[y * SPRITE_W + x] ? BODY_PARTS[p.part[y * SPRITE_W + x]] : null);

// ------------------------------------------------------------------ vectors and distances

type V = Vec3;
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.sqrt(dot(a, a));
const unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** `a` without its part along `b` (unit), made unit: an axis at right angles to `b`. */
const across = (a: V, b: V): V => unit(plus(a, b, -dot(a, b)));

// Distances (Inigo Quilez's, iquilezles.org/articles/distfunctions).
function ellipsoid(p: V, r: V): number {
  const k0 = len([p[0] / r[0], p[1] / r[1], p[2] / r[2]]);
  const k1 = len([p[0] / (r[0] * r[0]), p[1] / (r[1] * r[1]), p[2] / (r[2] * r[2])]);
  return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(...r);
}
function roundCone(p: V, a: V, b: V, r1: number, r2: number): number {
  const ba = sub(b, a), l2 = dot(ba, ba);
  if (l2 < 1e-6) return len(sub(p, a)) - Math.max(r1, r2);
  const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pa = sub(p, a), y = dot(pa, ba), z = y - l2;
  const w = plus([pa[0] * l2, pa[1] * l2, pa[2] * l2], ba, -y);
  const x2 = dot(w, w), y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
/** A box with rounded edges, its half sizes along the unit axes u, v, w. */
function roundBox(p: V, c: V, u: V, v: V, w: V, half: V, r: number): number {
  const d = sub(p, c);
  const q = [Math.abs(dot(d, u)) - half[0] + r, Math.abs(dot(d, v)) - half[1] + r, Math.abs(dot(d, w)) - half[2] + r];
  return len([Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)]) + Math.min(Math.max(q[0], q[1], q[2]), 0) - r;
}
/** Polynomial smooth minimum: parts melt into each other over about `k` pixels. */
const smin = (a: number, b: number, k: number) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};

// ------------------------------------------------------------------ the body in screen space

/** A primitive: its part, its distance, and a box round it in screen space (x0, y0, z0, x1, y1, z1) so a ray only asks the ones it passes. */
interface Prim { part: number; d: (p: V) => number; box: number[] }
/** The box round points, each grown by `r`. */
const around = (r: number, ...ps: V[]) => [0, 1, 2].map((i) => Math.min(...ps.map((p) => p[i])) - r).concat([0, 1, 2].map((i) => Math.max(...ps.map((p) => p[i])) + r));

const viewOf = (facing: Facing): View => {
  const d = FACING_VIEWS[facing].drawn;
  return d === 4 ? 'S' : d === 6 ? 'N' : d === 7 ? 'E' : d;
};

/**
 * The body's primitives for a pose in a drawn view, in screen space: x right, y down, z towards the viewer, all in pixels.
 * Joints sit where the puppet projects them; shapes keep their size in pixels in every view, so a head is as wide face on as
 * from the side.
 */
function primitives(pose: Pose, view: View, s: BodyShape, only?: Set<BodyPart>): Prim[] {
  const o = project([0, 0, 0], view);
  const ax = (v: V) => { const q = project(v, view); return [q.x - o.x, q.y - o.y, q.depth - o.depth] as V; };
  // Depth is scaled so a step forward or sideways is as long in screen space as it is on screen.
  const ex = ax([1, 0, 0]), ez = ax([0, 0, 1]);
  const k = 1 / Math.hypot(ex[2], ez[2]) || 1;
  const at = (p: V): V => { const q = project(p, view); return [q.x, q.y, q.depth * k]; };
  const dir = (v: V): V => { const a = ax(v); return unit([a[0], a[1], a[2] * k]); };
  const forward = dir([0, 0, 1]);
  const prims: Prim[] = [];
  const add = (part: BodyPart, box: number[], d: (p: V) => number) => { if (!only || only.has(part)) prims.push({ part: BODY_PARTS.indexOf(part), d, box }); };

  // Head, nose and ears: the head does not tilt, its front is the way the body faces.
  const neck = at(pose.neck);
  const hc: V = [neck[0], neck[1] - s.head.lift, neck[2]];
  const hr: V = [s.head.rx, s.head.ry, s.head.rz];
  add('head', around(Math.max(...hr), hc), (p) => ellipsoid(sub(p, hc), hr));
  const face = across(forward, [0, 1, 0]);
  const side = unit(cross([0, 1, 0], face));
  // The head's half width along a direction in its own horizontal plane, so nose and ears sit on its surface in every view.
  const reach = (d: V) => 1 / Math.hypot(d[0] / hr[0], d[2] / hr[2]);
  if (s.nose > 0) {
    const nc = plus(plus(hc, face, reach(face) + s.nose * 0.1), [0, 1, 0], 1.6);
    add('nose', around(s.nose, nc), (p) => len(sub(p, nc)) - s.nose);
  }
  if (s.ears > 0) for (const e of [1, -1]) {
    const ec = plus(plus(hc, side, e * (reach(side) - s.ears * 0.4)), [0, 1, 0], 0.6);
    add('ear', around(s.ears * 1.3, ec), (p) => ellipsoid(sub(p, ec), [s.ears * 0.7, s.ears * 1.3, s.ears]));
  }

  // Torso: a rounded box from the hips to just above the chest, leaning with them.
  const chest = at(pose.chest), hips = at(pose.hips);
  const up = unit(sub(chest, hips));
  const fwd = across(forward, up);
  const right = unit(cross(up, fwd));
  const top = plus(chest, up, 0.6), bottom = plus(hips, up, -1.2);
  const tc: V = [(top[0] + bottom[0]) / 2, (top[1] + bottom[1]) / 2, (top[2] + bottom[2]) / 2];
  const th: V = [s.torso.width / 2, len(sub(top, bottom)) / 2, s.torso.depth / 2];
  add('torso', around(len(th), tc), (p) => roundBox(p, tc, right, up, fwd, th, Math.min(s.torso.round, th[0], th[2])));

  for (const side of ['L', 'R'] as const) {
    // Arm: two round cones, the hand a small box along the forearm, the thumb on its front.
    const sh = at(pose[`shoulder${side}`]), el = at(pose[`elbow${side}`]), ha = at(pose[`hand${side}`]);
    const mid = (s.arm.top + s.arm.bottom) / 2;
    add('upperArm', around(s.arm.top, sh, el), (p) => roundCone(p, sh, el, s.arm.top, mid));
    add('forearm', around(mid, el, ha), (p) => roundCone(p, el, ha, mid, s.arm.bottom));
    const along = unit(sub(ha, el));
    const front = across(forward, along);
    const flat = unit(cross(along, front));
    const hs = s.hand.size;
    const hcen = plus(ha, along, hs * 0.6);
    add('hand', around(hs * 1.6, hcen), (p) => roundBox(p, hcen, along, flat, front, [hs, hs * 0.9, hs * 0.75], hs * 0.6));
    if (s.hand.thumb > 0) {
      const t0 = plus(plus(hcen, along, -hs * 0.5), front, hs * 0.6), t1 = plus(plus(hcen, along, hs * 0.5), front, hs * 1.1);
      add('thumb', around(s.hand.thumb, t0, t1), (p) => roundCone(p, t0, t1, s.hand.thumb, s.hand.thumb * 0.85));
    }
    // Leg: two round cones, the foot a rounded box pointing forward, flat on the ground.
    const hip = at(pose[`hip${side}`]), knee = at(pose[`knee${side}`]), foot = at(pose[`foot${side}`]);
    const lmid = (s.leg.top + s.leg.bottom) / 2;
    add('thigh', around(s.leg.top, hip, knee), (p) => roundCone(p, hip, knee, s.leg.top, lmid));
    add('shin', around(lmid, knee, foot), (p) => roundCone(p, knee, foot, lmid, s.leg.bottom));
    const flatFwd = across(forward, [0, 1, 0]);
    const fside = unit(cross([0, 1, 0], flatFwd));
    const fc = plus(plus(foot, flatFwd, s.foot.length * 0.25), [0, 1, 0], 0.4);
    add('foot', around(Math.hypot(s.foot.length / 2, 1, s.foot.width / 2), fc), (p) => roundBox(p, fc, flatFwd, [0, 1, 0], fside, [s.foot.length / 2, 1, s.foot.width / 2], 0.7));
  }
  return prims;
}

// ------------------------------------------------------------------ drawing

function scene(prims: Prim[], blend: number) {
  return (p: V): [number, number] => {
    let d = Infinity, best = Infinity, part = 0;
    for (const q of prims) {
      const e = q.d(p);
      if (e < best) { best = e; part = q.part; }
      d = d === Infinity ? e : smin(d, e, blend);
    }
    return [d, part];
  };
}

/** The body in one drawn view, standing as the pose has it; `only` draws just those parts (the parts sheet). */
function drawView(pose: Pose, view: View, s: BodyShape, only?: Set<BodyPart>): BodyPicture {
  const out: BodyPicture = { tone: new Uint8Array(SPRITE_W * SPRITE_H), part: new Uint8Array(SPRITE_W * SPRITE_H) };
  const prims = primitives(pose, view, s, only);
  if (!prims.length) return out;
  const light = unit([s.light.side, -s.light.up, 1 - Math.abs(s.light.up) * 0.3]);
  // Only the body window can hold the figure.
  for (let y = BODY_WINDOW.y; y < BODY_WINDOW.y + BODY_WINDOW.h; y++) for (let x = BODY_WINDOW.x; x < BODY_WINDOW.x + BODY_WINDOW.w; x++) {
    // From the viewer into the screen, stepping by the distance to the nearest surface, asking only the primitives on this ray.
    const px = x + 0.5, py = y + 0.5;
    const here = prims.filter((q) => px >= q.box[0] && px <= q.box[3] && py >= q.box[1] && py <= q.box[4]);
    if (!here.length) continue;
    const f = scene(here, s.blend);
    let z = Math.max(...here.map((q) => q.box[5])) + 0.5;
    const end = Math.min(...here.map((q) => q.box[2])) - 0.5;
    for (let i = 0; i < 80 && z > end; i++) {
      const [d, part] = f([x + 0.5, y + 0.5, z]);
      if (d < 0.02) {
        const p: V = [x + 0.5, y + 0.5, z], e = 0.05;
        const n = unit([f(plus(p, [e, 0, 0]))[0] - f(plus(p, [-e, 0, 0]))[0], f(plus(p, [0, e, 0]))[0] - f(plus(p, [0, -e, 0]))[0], f(plus(p, [0, 0, e]))[0] - f(plus(p, [0, 0, -e]))[0]]);
        const lit = dot(n, light);
        out.tone[y * SPRITE_W + x] = lit > s.light.lit ? 3 : lit > s.light.shade ? 2 : 1;
        out.part[y * SPRITE_W + x] = part;
        break;
      }
      z -= Math.max(d, 0.02);
    }
  }
  return out;
}

/** The body in any of the eight facings: a mirrored facing is its twin drawn with the pose done the other way round, then flipped, as the puppet does. */
export function drawBody(pose: Pose, facing: Facing, shape: BodyShape = DEFAULT_SHAPE, only?: Set<BodyPart>): BodyPicture {
  const v = FACING_VIEWS[facing];
  if (!v.mirror) return drawView(pose, viewOf(facing), shape, only);
  const twin = drawView(mirroredPose(pose), viewOf(v.drawn), shape, only);
  const out: BodyPicture = { tone: new Uint8Array(twin.tone.length), part: new Uint8Array(twin.part.length) };
  // About the character's centre line, between two columns, as `Sprite.mirrored` does.
  for (let y = 0; y < SPRITE_H; y++) for (let x = 1; x < SPRITE_W; x++) {
    out.tone[y * SPRITE_W + (SPRITE_W - x)] = twin.tone[y * SPRITE_W + x];
    out.part[y * SPRITE_W + (SPRITE_W - x)] = twin.part[y * SPRITE_W + x];
  }
  return out;
}
