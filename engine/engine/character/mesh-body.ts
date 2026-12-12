// The bare body as a skinned low-poly mesh (the body workshop): generated in code from the same shape as the primitive body,
// bound to bones that follow the puppet's joints, and rasterised from any angle round the body, not only the puppet's eight
// facings. Like the primitive body it holds only a tone and a part per pixel, lit from above and in front.
import { SPRITE_H, SPRITE_W, type Pose, type Stamp, type Vec3 } from '../core/puppet.ts';
import { STAND } from '../core/poses.ts';
import { layFace } from './body-sprites.ts';
import { BODY_PARTS, DEFAULT_SHAPE, type BodyPart, type BodyPicture, type BodyShape } from './primitives.ts';

/** Where the puppet stands in its sprite: feet on row 52, centred between columns 32 and 33. */
const ORIGIN = { x: 32.5, y: 52 };

type V = Vec3;
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.sqrt(dot(a, a));
const unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: V, b: V, t: number): V => plus(a, sub(b, a), t);

// ------------------------------------------------------------------ bones

/** A bone's frame: its origin, its axes (x across, y along the bone, z its front) and its length. */
interface Frame { o: V; x: V; y: V; z: V; len: number }
const BONES = ['pelvis', 'chest', 'head', 'upperArmL', 'forearmL', 'upperArmR', 'forearmR', 'thighL', 'shinL', 'thighR', 'shinR', 'footL', 'footR'] as const;
export type Bone = (typeof BONES)[number];

/** A frame along `from` → `to`, its front as near `front` as the bone allows. */
function along(from: V, to: V, front: V): Frame {
  const y = unit(sub(to, from));
  let z = plus(front, y, -dot(front, y));
  // A bone pointing the way the body faces: its front is up instead.
  if (len(z) < 0.2) z = plus([0, 1, 0], y, -y[1]);
  z = unit(z);
  return { o: from, x: cross(y, z), y, z, len: len(sub(to, from)) };
}

/** Every bone's frame in a pose, in the mesh's space: pixels, x the body's right, y up, z its front, feet at y = 0.5 as the puppet's. */
// The puppet's poses are authored for its projection, which shows sideways offsets at 0.7071 in every view: shoulders 7 pixels
// out land 5 from the middle. A true camera shows them 7 out face on and 5 from front right, so `spread` narrows them a little.
// shortcut: one factor for x, fine while poses are the puppet's; poses authored for the mesh would drop it.
function frames(pose: Pose, spread = 1, shift?: BodyShape['shift']): Record<Bone, Frame> {
  const P = (v: V): V => [v[0] * spread, v[1], v[2]];
  // A limb's joints moved out (or in) sideways, as the puppet moves them for its builds.
  const out = (v: V, s: 'L' | 'R', by = 0): V => P([v[0] + (s === 'R' ? by : -by), v[1], v[2]]);
  const world: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], len: 1 };
  const chest = along(P(pose.hips), P(pose.chest), [0, 0, 1]);
  // The head turns up to an eighth either way (pose.look, towards the body's left) and stays upright.
  const a = ((pose.look ?? 0) * Math.PI) / 4;
  const face = unit(plus(plus([0, 0, 0], chest.z, Math.cos(a)), chest.x, -Math.sin(a)));
  const bones: Partial<Record<Bone, Frame>> = {
    pelvis: { ...world, o: P(pose.hips) },
    chest,
    head: { ...along(P(pose.neck), plus(P(pose.neck), [0, 1, 0]), face), len: 1 },
  };
  for (const s of ['L', 'R'] as const) {
    const arm = shift?.arm, l = shift?.leg;
    bones[`upperArm${s}`] = along(out(pose[`shoulder${s}`], s, arm), out(pose[`elbow${s}`], s, arm), chest.z);
    bones[`forearm${s}`] = along(out(pose[`elbow${s}`], s, arm), out(pose[`hand${s}`], s, arm), chest.z);
    bones[`thigh${s}`] = along(out(pose[`hip${s}`], s, l), out(pose[`knee${s}`], s, l), [0, 0, 1]);
    bones[`shin${s}`] = along(out(pose[`knee${s}`], s, l), out(pose[`foot${s}`], s, l), [0, 0, 1]);
    // Feet stay flat and point the way the body faces.
    bones[`foot${s}`] = { ...world, o: out(pose[`foot${s}`], s, l) };
  }
  return bones as Record<Bone, Frame>;
}

/** A point given in the bind pose's frame of a bone, carried into the same place on the posed bone (stretched along it). */
function carry(p: V, bind: Frame, posed: Frame): V {
  const d = sub(p, bind.o);
  const k = posed.len / (bind.len || 1);
  return plus(plus(plus(posed.o, posed.x, dot(d, bind.x)), posed.y, dot(d, bind.y) * k), posed.z, dot(d, bind.z));
}

/** A value from 0 to 1 that stays the same for points in the same whole-pixel cell (scaled by `scale`), one stream per `k`. */
function noise(p: V, k: number, scale = 1): number {
  // Nudged before rounding, so mirrored points a rounding error apart still fall in the same cell.
  const c = (v: number) => Math.round(v * scale + 1e-6);
  const n = Math.sin(c(p[0]) * 12.9898 + c(p[1]) * 78.233 + c(p[2]) * 37.719 + k * 4.581) * 43758.5453;
  return n - Math.floor(n);
}

// ------------------------------------------------------------------ the mesh

/** A vertex in the bind pose with up to two bones and the second one's weight. */
interface Vert { p: V; a: Bone; b: Bone; w: number }
interface Mesh { verts: Vert[]; tris: [number, number, number, number][] /* three vertices and a part */ }

/**
 * The body's mesh in the bind pose (standing): tubes of `sides` sides through the joints for torso, arms and legs, an
 * ellipsoid of rings for the head, boxes for nose, ears, hands, thumbs and feet. Built once per shape.
 */
function build(s: BodyShape, around: number): Mesh {
  const m: Mesh = { verts: [], tris: [] };
  const f = frames(STAND, s.spread, s.shift);
  const vert = (p: V, a: Bone, b: Bone = a, w = 0) => m.verts.push({ p, a, b, w }) - 1;
  /** A triangle wound so its normal points away from `inside`, a point within its shape: faces turned away can then be culled. */
  const tri = (part: BodyPart, inside: V, i: number, j: number, k: number) => {
    const [a, b, c] = [m.verts[i].p, m.verts[j].p, m.verts[k].p];
    const out = dot(cross(sub(b, a), sub(c, a)), sub([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], inside)) >= 0;
    m.tris.push(out ? [i, j, k, BODY_PARTS.indexOf(part)] : [i, k, j, BODY_PARTS.indexOf(part)]);
  };
  const quad = (part: BodyPart, inside: V, p: number, q: number, r: number, t: number) => { tri(part, inside, p, q, r); tri(part, inside, p, r, t); };

  /** Rings joined into a tube, capped at both ends; each ring: its centre, two half axes, its bones and weight. */
  function tube(part: BodyPart, rings: { c: V; u: V; v: V; a: Bone; b: Bone; w: number }[], partOf?: (r: number) => BodyPart, sides = around) {
    // A vertex straight in front (t = 90°), so the front edge is where the nose and the shin's front are.
    const ids = rings.map((r) => Array.from({ length: sides }, (_, i) => {
      const t = (i / sides) * Math.PI * 2 + Math.PI / 2;
      return vert(plus(plus(r.c, r.u, Math.cos(t)), r.v, Math.sin(t)), r.a, r.b, r.w);
    }));
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      // Quads on the two halves split along mirrored diagonals, so smooth normals come out alike on both sides.
      const [p, q, k, t] = i + 0.5 < sides / 2 ? [ids[r][i], ids[r][j], ids[r + 1][j], ids[r + 1][i]] : [ids[r][j], ids[r + 1][j], ids[r + 1][i], ids[r][i]];
      quad(partOf?.(r) ?? part, mix(rings[r].c, rings[r + 1].c, 0.5), p, q, k, t);
    }
    for (const [r, end] of [[0, ids[0]], [rings.length - 1, ids[ids.length - 1]]] as const) {
      const c = vert(rings[r].c, rings[r].a, rings[r].b, rings[r].w);
      const inside = rings[r === 0 ? 1 : rings.length - 2].c;
      for (let i = 0; i < sides; i++) tri(partOf?.(Math.min(r, rings.length - 2)) ?? part, inside, c, end[i], end[(i + 1) % sides]);
    }
  }
  /** A box on a bone: centre and half sizes along the bone's axes. */
  function box(part: BodyPart, bone: Bone, c: V, half: V) {
    const fr = f[bone];
    // A box left of the middle is built as the mirror image of its twin on the right, corner for corner, so its faces split
    // along mirrored diagonals too.
    const mx = c[0] < 0 ? -1 : 1;
    const at = (sx: number, sy: number, sz: number) => vert(plus(plus(plus(c, fr.x, mx * sx * half[0]), fr.y, sy * half[1]), fr.z, sz * half[2]), bone);
    const v = [at(-1, -1, -1), at(1, -1, -1), at(1, 1, -1), at(-1, 1, -1), at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1)];
    for (const [a, b, c2, d] of [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [3, 2, 6, 7], [0, 3, 7, 4], [1, 5, 6, 2]]) quad(part, c, v[a], v[b], v[c2], v[d]);
  }

  // Torso: rings from below the hips to the shoulders, the lower ones on the pelvis, the upper on the chest.
  const ch = f.chest;
  const hw = s.torso.width / 2, hd = s.torso.depth / 2;
  // Pixels along the spine from the hips: a little below them, up to a little above the chest.
  const torsoRings = [-1.2, 0, 0.35 * ch.len, 0.7 * ch.len, ch.len, ch.len + 0.6].map((at, i, all) => {
    const c = plus(ch.o, ch.y, at);
    const t = at / ch.len;
    // Rounded at the bottom and at the shoulders, narrower at the waist.
    const k = i === 0 || i === all.length - 1 ? 1 - s.torso.round / 6 : i === 2 ? s.torso.waist : 1;
    return { c, u: [hw * k, 0, 0] as V, v: [0, 0, hd * k] as V, a: 'pelvis' as Bone, b: 'chest' as Bone, w: Math.max(0, Math.min(1, (t - 0.1) / 0.6)) };
  });
  tube('torso', torsoRings);

  // Head: a rounded cylinder of rings round its upright axis, all on the head bone: straight sides, top and bottom edges rounded
  // by `round` of its half height, flat caps.
  const hc = plus(f.head.o, [0, 1, 0], s.head.lift);
  const c = Math.min(1, Math.max(0.05, s.head.round)), steps = 3;
  // The tube's own fan caps close the ends, which split alike on both sides (quads to a tiny ring would not).
  const profile: [number, number][] = [];
  for (const [y0, from] of [[-1 + c, -Math.PI / 2], [1 - c, 0]] as const)
    for (let i = 0; i <= steps; i++) {
      const a = from + (i / steps) * (Math.PI / 2);
      profile.push([1 - c + c * Math.cos(a), y0 + c * Math.sin(a)]);
    }
  const headRings = profile.map(([r, y]) => ({ c: plus(hc, [0, 1, 0], y * s.head.ry), u: [s.head.rx * r, 0, 0] as V, v: [0, 0, s.head.rz * r] as V, a: 'head' as Bone, b: 'head' as Bone, w: 0 }));
  tube('head', headRings, undefined, Math.max(8, around));
  if (s.nose > 0) box('nose', 'head', plus(hc, [0, -1.6, s.head.rz * 0.97]), [s.nose * 0.7, s.nose * 0.8, s.nose * 0.8]);
  if (s.ears > 0) for (const e of [1, -1]) box('ear', 'head', plus(hc, [e * s.head.rx, -0.6, -0.4]), [s.ears * 0.4, s.ears, s.ears * 0.6]);

  for (const side of ['L', 'R'] as const) {
    // Arm: one tube through shoulder, elbow and wrist, the rings round the elbow shared between the two bones.
    const up = f[`upperArm${side}`], lo = f[`forearm${side}`];
    const arm = (r: number, w: number, at: V) => ({ c: at, u: plus([0, 0, 0], up.x, r), v: plus([0, 0, 0], up.z, r), a: `upperArm${side}` as Bone, b: `forearm${side}` as Bone, w });
    const mid = (s.arm.top + s.arm.bottom) / 2;
    const shoulder = up.o, elbow = lo.o, wrist = plus(lo.o, lo.y, lo.len);
    tube('upperArm', [
      arm(s.arm.top, 0, plus(shoulder, up.y, -0.6)),
      arm(s.arm.top, 0, mix(shoulder, elbow, 0.5)),
      arm(mid, 0.25, mix(shoulder, elbow, 0.85)),
      arm(mid, 0.75, mix(elbow, wrist, 0.15)),
      arm(s.arm.bottom, 1, wrist),
    ], (r) => (r < 2 ? 'upperArm' : 'forearm'));
    // Hand and thumb on the forearm's end, the thumb at its front.
    const hs = s.hand.size;
    const hand = plus(wrist, lo.y, hs * 0.7);
    box('hand', `forearm${side}`, hand, [hs * 0.8, hs * 0.9, hs * 0.7]);
    if (s.hand.thumb > 0) box('thumb', `forearm${side}`, plus(plus(hand, lo.z, hs * 0.8), lo.y, -hs * 0.2), [s.hand.thumb, s.hand.thumb * 1.4, s.hand.thumb]);
    // Leg: one tube through hip, knee and ankle, its top half on the pelvis so the hip bends softly.
    const th = f[`thigh${side}`], sh = f[`shin${side}`];
    const lmid = (s.leg.top + s.leg.bottom) / 2;
    const hip = th.o, knee = sh.o, ankle = plus(sh.o, sh.y, sh.len);
    const leg = (r: number, a: Bone, b: Bone, w: number, at: V) => ({ c: at, u: plus([0, 0, 0], th.x, r), v: plus([0, 0, 0], th.z, r), a, b, w });
    const T = `thigh${side}` as Bone, S = `shin${side}` as Bone;
    tube('thigh', [
      leg(s.leg.top, 'pelvis', T, 0.5, plus(hip, th.y, -0.8)),
      leg(s.leg.top, T, T, 0, mix(hip, knee, 0.4)),
      leg(lmid, T, S, 0.25, mix(hip, knee, 0.85)),
      leg(lmid, T, S, 0.75, mix(knee, ankle, 0.15)),
      leg(s.leg.bottom, S, S, 0, ankle),
    ], (r) => (r < 2 ? 'thigh' : 'shin'));
    // Foot: a box from the heel forward, flat on the ground.
    const fo = f[`foot${side}`];
    box('foot', `foot${side}`, plus(fo.o, [0, -0.1, s.foot.length * 0.25]), [s.foot.width / 2, 1, s.foot.length / 2]);
  }

  /** A copy of the triangles of `from` that `keep` (by their middle, standing), each vertex pushed `out` (by where it is, standing) along its normal: a layer worn over them. */
  function shell(part: BodyPart, from: BodyPart[], out: (p: V) => number, keep: (mid: V) => boolean) {
    const ids = from.map((p) => BODY_PARTS.indexOf(p));
    const tris = m.tris.filter(([i, j, k, p]) => ids.includes(p) && keep(mix(mix(m.verts[i].p, m.verts[j].p, 0.5), m.verts[k].p, 1 / 3)));
    const normal = new Map<number, V>();
    for (const [i, j, k] of tris) {
      const [a, b, c] = [m.verts[i].p, m.verts[j].p, m.verts[k].p];
      const n = unit(cross(sub(b, a), sub(c, a)));
      // By the angle at each corner, so how a quad was split into triangles does not matter.
      for (const [v, p, q, r] of [[i, a, b, c], [j, b, c, a], [k, c, a, b]] as const) normal.set(v, plus(normal.get(v) ?? [0, 0, 0], n, Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(q, p)), unit(sub(r, p))))))));
    }
    const copy = new Map([...normal].map(([v, n]) => { const o = m.verts[v]; return [v, vert(plus(o.p, unit(n), out(o.p)), o.a, o.b, o.w)]; }));
    for (const [i, j, k] of tris) m.tris.push([copy.get(i)!, copy.get(j)!, copy.get(k)!, BODY_PARTS.indexOf(part)]);
  }
  if (s.hair > 0) {
    // Long hair, as in the reference: a thick cap over the head with a fringe low on the forehead and the ears covered, a mass
    // down the back wider than the head at the shoulders, and a lock each side framing the face down to the chest.
    const first = m.verts.length;
    // Thicker towards the top of the head, so the hair domes over the flat-topped head.
    shell('hair', ['head', 'ear'], ([x, y]) => 1.4 + 0.8 * Math.max(0, (y - hc[1]) / s.head.ry) * (1 - Math.min(1, Math.abs(x - hc[0]) / s.head.rx)), ([, y, z]) => {
      const dy = (y - hc[1]) / s.head.ry, dz = (z - hc[2]) / s.head.rz;
      return dy > 0.5 || dz < -0.05;
    });
    const back = ch.o[2] - hd - 1.2;
    const ring = (t: number, c: V, u: number, v: number) => ({ c, u: [u, 0, 0] as V, v: [0, 0, v] as V, a: 'head' as Bone, b: 'chest' as Bone, w: Math.min(1, t * 1.5) });
    // A core down the back, so nothing shows through between the locks.
    tube('hair', [0, 0.3, 0.6, 0.85].map((t, i) => ring(t,
      [hc[0], hc[1] - s.head.ry * 0.1 - t * s.hair, hc[2] - s.head.rz * 0.4 + t * (back - hc[2] + s.head.rz * 0.4)],
      s.head.rx * [0.9, 0.8, 0.6, 0.3][i], [s.head.rz * 0.5, 2, 1.6, 1][i])));
    // Over it, locks side by side, each curling its own way: the gaps and shading between them are the strands. The middle
    // ones hang longest, so the hair ends in a V; mirrored locks curl mirrored, so the figure stays symmetric.
    const LOCKS = 7;
    for (let l = 0; l < LOCKS; l++) {
      const xn = (l / (LOCKS - 1)) * 2 - 1, len = s.hair * (1 - 0.4 * Math.abs(xn) ** 1.5), phase = Math.abs(xn) * 2.3;
      const top: V = [hc[0] + xn * s.head.rx * 0.8, hc[1] + s.head.ry * 0.2 * (1 - Math.abs(xn)), hc[2] - s.head.rz * 0.6];
      tube('hair', [0, 0.25, 0.5, 0.75, 1].map((t) => ring(t * (len / s.hair),
        [top[0] + xn * 1.5 * Math.sin(t * Math.PI) + Math.sign(xn) * 0.7 * Math.sin(t * 7 + phase), top[1] - t * (len + s.head.ry * 0.2), top[2] + t * (back - top[2])],
        1.7 - 0.9 * t, 1.5 - 0.6 * t)), undefined, 6);
    }
    for (const e of [1, -1]) {
      // Starting behind the cheek, so the face stays clear from three-quarter views.
      const top: V = [hc[0] + e * s.head.rx * 1.05, hc[1] - s.head.ry * 0.1, hc[2] - s.head.rz * 0.5];
      // Down over the shoulder, in front of the arm.
      const end: V = [e * (hw + 1.5), top[1] - s.hair * 0.55, ch.o[2] + 1];
      tube('hair', [0, 0.5, 1].map((t, i) => ring(t * 0.8, mix(top, end, t), [2.4, 2.2, 1.3][i], [1.6, 1.6, 1][i])));
    }
    // Curls: every hair vertex pushed a little at random, the same on both sides of the body so the figure stays symmetric.
    for (let v = first; v < m.verts.length; v++) {
      // A vertex on the middle line stays on it.
      const p = m.verts[v].p, side = Math.abs(p[0]) < 1e-6 ? 0 : Math.sign(p[0]);
      const r = (k: number) => noise([Math.abs(p[0]), p[1], p[2]], k) - 0.5;
      m.verts[v].p = [p[0] + side * r(1), p[1] + r(2), p[2] + r(3)];
    }
  }
  return m;
}

// ------------------------------------------------------------------ drawing

const meshes = new Map<string, Mesh>();

/**
 * The body seen from `angle` degrees round it: 0 straight from the front, 45 the puppet's front right (facing 0), 90 its right
 * side, and so on clockwise as seen from above. Lit from above and in front of the viewer, so every angle is lit alike.
 */
/** The mesh posed and seen from `angle`: its vertices on the sprite (x, y and depth towards the viewer), its normals in view space. */
function posedMesh(pose: Pose, angle: number, shape: BodyShape, sides: number) {
  const key = `${JSON.stringify(shape)} ${sides}`;
  let mesh = meshes.get(key);
  if (!mesh) {
    if (meshes.size > 8) meshes.clear();
    meshes.set(key, (mesh = build(shape, sides)));
  }
  const posed = frames(pose, shape.spread, shape.shift);
  const bind = frames(STAND, shape.spread, shape.shift);
  const a = (angle * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
  // Into view space: x across the screen, y up, d towards the viewer.
  const view = (p: V): V => [p[2] * sin - p[0] * cos, p[1], p[2] * cos + p[0] * sin];
  const verts = mesh.verts.map((v) => {
    const pa = carry(v.p, bind[v.a], posed[v.a]);
    return view(v.w ? mix(pa, carry(v.p, bind[v.b], posed[v.b]), v.w) : pa);
  });
  // Seen from `tilt` above, obliquely so heights stay whole: a step towards the viewer is sin(tilt) pixels down (half at 30°, the world's 2:1).
  const down = Math.sin((shape.tilt * Math.PI) / 180);
  const screen = verts.map((p) => [ORIGIN.x + p[0], ORIGIN.y - p[1] + down * p[2], p[2]] as V);
  const normals: V[] = verts.map(() => [0, 0, 0]);
  const faceNormal = mesh.tris.map(([i, j, k]) => {
    // View space mirrors the body's own (its x runs the other way), so the cross product is taken the other way round.
    const n = unit(cross(sub(verts[k], verts[i]), sub(verts[j], verts[i])));
    // Each corner adds the face's normal by its angle there, so how a quad is split into triangles does not matter.
    for (const [v, a, b] of [[i, j, k], [j, k, i], [k, i, j]]) {
      const c = dot(unit(sub(verts[a], verts[v])), unit(sub(verts[b], verts[v])));
      normals[v] = plus(normals[v], n, Math.acos(Math.max(-1, Math.min(1, c))));
    }
    return n;
  });
  // Towards the viewer, along the line of sight: points along it land on the same pixel.
  const toViewer = unit([0, down, 1]);
  // The arm and the leg behind the body, as the puppet tells them: a shoulder further than the chest, a hip further than the hips.
  // A hair's difference is rounding (seen straight from behind, both shoulders are as far as the chest), not behind.
  const depth = (p: V) => view([p[0] * shape.spread, p[1], p[2]])[2];
  const behind = (p: V, of: V) => depth(p) < depth(of) - 0.01;
  const far = new Set<Bone>((['L', 'R'] as const).flatMap((s): Bone[] => [
    ...(behind(pose[`shoulder${s}`], pose.chest) ? [`upperArm${s}`, `forearm${s}`] as const : []),
    ...(behind(pose[`hip${s}`], pose.hips) ? [`thigh${s}`, `shin${s}`, `foot${s}`] as const : []),
  ]));
  return { mesh, screen, normals, faceNormal, front: faceNormal.map((n) => dot(n, toViewer) > 0), toViewer, far };
}

/**
 * One piece of the bare body alone, seen from `angle`: each pixel it covers with its depth (larger is nearer). `side` keeps a
 * limb's left or right only (its bone's own side), so the far arm shows where the near one hides it.
 */
export function meshPiece(pose: Pose, angle: number, shape: BodyShape, parts: BodyPart[], side: 'L' | 'R' | undefined, put: (at: number, depth: number) => void): void {
  const bare = { ...shape, hair: 0, clothes: { ...shape.clothes, shirt: false, shorts: 0, sleeve: 0 } };
  rasterise(pose, angle, bare, 8, false, new Set(parts), 1, { x: 0, y: 0, w: SPRITE_W, h: SPRITE_H }, (at, _l, _p, d) => put(at, d), side);
}

/** Where a bone's origin is drawn on the sprite (x, y), posed and seen from `angle`: the neck for 'head', the hips for 'pelvis'; its far end with `end`. */
export function anchorOnScreen(pose: Pose, angle: number, shape: BodyShape, bone: Bone, end = false): [number, number] {
  const f = frames(pose, shape.spread, shape.shift)[bone], [x, y, z] = end ? plus(f.o, f.y, f.len) : f.o;
  const a = (angle * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a), down = Math.sin((shape.tilt * Math.PI) / 180);
  return [ORIGIN.x + z * sin - x * cos, ORIGIN.y - y + down * (z * cos + x * sin)];
}

/** Where the light comes from, in view space: above and in front of the viewer, `side` across. */
const lightOf = (shape: BodyShape) => unit([shape.light.side, shape.light.up, 1 - Math.abs(shape.light.up) * 0.3]);

/**
 * The posed mesh's faces seen from `angle`, back to front, each its corners on the sprite (x, y, in sprite pixels) and how much
 * it faces the light (-1 to 1): the 3D template, to draw smooth at screen resolution over the pixel picture.
 */
export function meshFaces(pose: Pose, angle: number, shape: BodyShape = DEFAULT_SHAPE, sides = 8): { corners: [number, number][]; lit: number; part: BodyPart }[] {
  const { mesh, screen, faceNormal, front } = posedMesh(pose, angle, shape, sides);
  const light = lightOf(shape);
  return mesh.tris
    .map(([i, j, k, part], t) => {
      const n = faceNormal[t];
      return { depth: (screen[i][2] + screen[j][2] + screen[k][2]) / 3, front: front[t], corners: [i, j, k].map((v) => [screen[v][0], screen[v][1]] as [number, number]), lit: dot(n, light), part: BODY_PARTS[part] };
    })
    // Faces turned away are hidden behind the ones that face the viewer, on a closed mesh.
    .filter((f) => f.front)
    .sort((a, b) => a.depth - b.depth)
    .map(({ corners, lit, part }) => ({ corners, lit, part }));
}

/**
 * What a point of the body wears, by its part and its height standing (bind position): clothes are cut by height, so hems run
 * pixel by pixel round the body rather than along triangle edges.
 */
function wearOf(shape: BodyShape): (part: number, y: number) => number {
  const stand = frames(STAND, shape.spread, shape.shift), cl = shape.clothes;
  const hips = stand.chest.o[1], shoulder = stand.upperArmL.o[1], hip = stand.thighL.o[1];
  const shirt = (y: number) => cl.shirt && y > hips + cl.hem && (cl.top <= 0 || y < shoulder - cl.top);
  const [TORSO, ARMS, LEGS, SHIRT, SHORTS] = [['torso'], ['upperArm', 'forearm'], ['thigh', 'shin'], ['shirt'], ['shorts']].map((ps) => ps.map((p) => BODY_PARTS.indexOf(p as BodyPart)));
  return (part, y) =>
    TORSO.includes(part) ? (shirt(y) ? SHIRT[0] : cl.shorts > 0 && y <= hips + cl.rise ? SHORTS[0] : part)
    : ARMS.includes(part) ? (cl.shirt && y > shoulder - cl.sleeve ? SHIRT[0] : part)
    : LEGS.includes(part) ? (cl.shorts > 0 && y > hip - cl.shorts ? SHORTS[0] : part)
    : part;
}

/**
 * The posed mesh rasterised at `scale` pixels per sprite pixel over `area` of the sprite: for every pixel in front, how much it
 * faces the light (-1 to 1) and its part. Normals are blended across faces (`smooth`) or one per face.
 */
function rasterise(pose: Pose, angle: number, shape: BodyShape, sides: number, smooth: boolean, only: Set<BodyPart> | undefined, scale: number,
  area: { x: number; y: number; w: number; h: number }, put: (at: number, lit: number, part: number, depth: number, far: boolean, tri: number, w0: number, w1: number, w2: number) => void,
  side?: 'L' | 'R'): void {
  const { mesh, screen, normals, faceNormal, front, toViewer, far } = posedMesh(pose, angle, shape, sides);
  const HAIR = BODY_PARTS.indexOf('hair');
  const wear = wearOf(shape);
  const light = lightOf(shape);
  const W = Math.round(area.w * scale), H = Math.round(area.h * scale);
  const depth = new Float32Array(W * H).fill(-Infinity);
  // Corners in the output's own pixels.
  const s = screen.map((p) => [(p[0] - area.x) * scale, (p[1] - area.y) * scale, p[2]] as V);
  mesh.tris.forEach(([i, j, k, part], t) => {
    // Faces turned away are hidden on a closed mesh; drawing them would tie with the front at shared edges.
    if ((only && !only.has(BODY_PARTS[part])) || !front[t] || (side && !mesh.verts[i].a.endsWith(side) && !mesh.verts[i].b.endsWith(side))) return;
    const [A, B, C] = [s[i], s[j], s[k]];
    const tri = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(tri) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
    const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      // The pixel's middle inside the triangle, by its barycentric weights.
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / tri;
      const w1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / tri;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const d = w0 * A[2] + w1 * B[2] + w2 * C[2];
      const at = y * W + x;
      if (d <= depth[at]) continue;
      depth[at] = d;
      let n = smooth ? unit(plus(plus(plus([0, 0, 0], normals[i], w0), normals[j], w1), normals[k], w2)) : faceNormal[t];
      // Seen from behind, a face's normal is turned to the viewer: what shows is always a front.
      if (dot(n, toViewer) < 0) n = [-n[0], -n[1], -n[2]];
      const bind = plus(plus(plus([0, 0, 0], mesh.verts[i].p, w0), mesh.verts[j].p, w1), mesh.verts[k].p, w2);
      // Hair shades in clumps, the curls' own light and shade, fixed to where they are on the hair so they move with it.
      // Dark hair: mostly in its two darker tones, the light only on the curls that catch it most.
      const lit = dot(n, light) + (part === HAIR ? (noise([Math.abs(bind[0]), bind[1], bind[2]], 7, 0.9) - 0.5) * 0.7 - 0.32 : 0);
      // A leg's top ring hangs half on the pelvis: either bone being far makes it far.
      put(at, lit, wear(part, bind[1]), d, far.has(mesh.verts[i].a) || far.has(mesh.verts[i].b), t, w0, w1, w2);
    }
  });
}


/**
 * A part drawn from a painted sprite instead of the mesh (the workshop's sprite mode): `parts` are the mesh parts it stands for,
 * `get` its pixel at a sprite pixel (already placed and turned for this picture): a tone (1-3), a part, and a colour of its own or null.
 * A `front` sprite is laid over everything else (a nose on the face, which the depth it borrows would put level with the head's edge).
 */
export interface SpritePart { parts: BodyPart[]; side?: 'L' | 'R'; front?: boolean; get(x: number, y: number): { tone: number; part: number; colour: string | null } | null }

/**
 * The mesh's picture. `face` is a puppet face stamp (in the head frame, already in the view and mirrored as the puppet would),
 * laid on afterwards in 2D as the puppet lays it: its anchor at the neck on screen, a row under it, and only on the head's pixels.
 * `sprites` stand in for their parts: each sprite pixel is as near as the mesh part it replaces is there (or at its nearest
 * pixel, where the sprite was painted past it), so a sprite arm still passes in front of the body and behind it.
 */
export function drawMeshBody(pose: Pose, angle: number, shape: BodyShape = DEFAULT_SHAPE, sides = 8, smooth = true, only?: Set<BodyPart>, face?: Stamp, sprites: SpritePart[] = [], faceAt: [number, number] = [0, 0]): BodyPicture {
  const N = SPRITE_W * SPRITE_H, all = { x: 0, y: 0, w: SPRITE_W, h: SPRITE_H };
  const out: BodyPicture = { tone: new Uint8Array(N), part: new Uint8Array(N), face: new Array(N).fill(null) };
  const depth = new Float32Array(N).fill(-Infinity);
  const shown = (p: BodyPart) => !only || only.has(p);
  const replaced = new Set(sprites.flatMap((s) => s.parts));
  rasterise(pose, angle, shape, sides, smooth, new Set(BODY_PARTS.filter((p) => shown(p) && !replaced.has(p))), 1, all, (at, lit, part, d, far) => {
    // The arm or leg behind is all in shade, as the puppet draws it.
    out.tone[at] = far ? 1 : lit > shape.light.lit ? 3 : lit > shape.light.shade ? 2 : 1;
    out.part[at] = part;
    depth[at] = d;
  });
  for (const s of sprites) {
    if (!s.parts.some(shown)) continue;
    // How near the mesh part is at each pixel; a painted pixel past it takes its nearest pixel's, within a few.
    const near = new Float32Array(N).fill(-Infinity);
    rasterise(pose, angle, shape, sides, smooth, new Set(s.parts), 1, all, (at, _l, _p, d) => { near[at] = d; }, s.side);
    for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) {
      const px = s.get(x, y), at = y * SPRITE_W + x;
      if (!px) continue;
      let d = s.front ? Infinity : near[at];
      for (let r = 1; r <= 4 && d === -Infinity; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const xx = x + i, yy = y + j;
        if (xx >= 0 && yy >= 0 && xx < SPRITE_W && yy < SPRITE_H) d = Math.max(d, near[yy * SPRITE_W + xx]);
      }
      if (d === -Infinity || d <= depth[at]) continue;
      depth[at] = d;
      out.tone[at] = px.tone;
      out.part[at] = px.part;
      out.face![at] = px.colour;
    }
  }
  const [hx, hy] = anchorOnScreen(pose, angle, shape, 'head');
  layFace(out, face, [hx + faceAt[0], hy + faceAt[1]]);
  return out;
}

/** The mesh shaded smoothly at `scale` over `area` of the sprite: how much each pixel faces the light, NaN where there is no body. */
export function meshShading(pose: Pose, angle: number, shape: BodyShape, sides: number, scale: number, area: { x: number; y: number; w: number; h: number }): Float32Array {
  const lit = new Float32Array(Math.round(area.w * scale) * Math.round(area.h * scale)).fill(NaN);
  rasterise(pose, angle, shape, sides, true, undefined, scale, area, (at, l) => { lit[at] = l; });
  return lit;
}

/**
 * Where each sprite pixel of `only` drawn in shape `to` lies on the same body drawn in shape `from`, same pose and angle: the
 * same point of the same triangle, as sprite x and y (pairs, NaN where `to` draws nothing). Shapes differ in sizes only, so
 * their meshes share triangles, and a sprite painted on one body can be carried onto another (the workshop's derive).
 */
export function meshWarp(pose: Pose, angle: number, from: BodyShape, to: BodyShape, only: Set<BodyPart>, sides = 8): Float32Array {
  const src = posedMesh(pose, angle, from, sides), dst = posedMesh(pose, angle, to, sides).mesh;
  const out = new Float32Array(SPRITE_W * SPRITE_H * 2).fill(NaN);
  rasterise(pose, angle, to, sides, true, only, 1, { x: 0, y: 0, w: SPRITE_W, h: SPRITE_H }, (at, _l, _p, _d, _f, t, w0, w1, w2) => {
    const [i, j, k, part] = dst.tris[t];
    // A part left out of one shape (a nose of 0) moves the triangles after it: those are not the same triangle.
    if (src.mesh.tris[t]?.[3] !== part) return;
    const S = src.screen;
    out[at * 2] = w0 * S[i][0] + w1 * S[j][0] + w2 * S[k][0];
    out[at * 2 + 1] = w0 * S[i][1] + w1 * S[j][1] + w2 * S[k][1];
  });
  return out;
}

/** The angle the puppet's facing is seen from, for `drawMeshBody`. */
export const FACING_ANGLE = [45, 315, 225, 135, 0, 270, 180, 90] as const;

