// A character picked up by the back of the neck (as Lop Hop's title holds its animals): it hangs from the hand, the hand moving
// tips it (a short pendulum swinging back under the hand), it kicks now and then, its hands and feet dangle (each a weight on a
// spring, knees bent forward and elbows back between), its head sways on the neck on its own, upright, a pixel either way at most. Let go, it falls, rights itself
// on the way down and lands with a little crouch. All in the drawn view's sprite pixels, y down, from the baked rig's standing frame; no drawing here.
import type { Baked, Limb } from './body-sprites.ts';
import { TURN_STEP } from '../core/rotsprite.ts';
import { project, type Facing } from '../core/puppet.ts';

type V = [number, number];
const LIMBS: Limb[] = ['armL', 'armR', 'legL', 'legR'];
/** Its weight, how far under the hand it seems to hang (longer: slower swings), how little the hand speeding up tips it, how fast the hand goes for it to trail 45°, how fast it settles, the most it tips. */
const G = 900, HANG = 16, TIP = 40, TRAIL = 120, SETTLE = 3.5, MOST = 0.9;
/** Falling: its weight, how hard it rights itself and how that is damped; landed: how long it crouches. */
/** The head: how little the hand speeding up tips it, how stiffly the neck holds it, how fast that settles, the most it bends from the body. */
const HEAD_TIP = 60, HEAD_K = 120, HEAD_DAMP = 10, HEAD_MOST = 0.8;
const FALL = 600, RIGHTING = 600, RIGHT_DAMP = 45, CROUCH = 0.18;

export interface Held {
  /** The neck's move from where it stands, on screen (the hand while held). */
  pos: V;
  ang: number; angV: number; t: number;
  /** The head's own sway on the neck (as an angle, drawn as a pixel aside at most), and how fast it sways. */
  head: number; headV: number;
  /** The hand's last place and speed. */
  at: V | null; v: V | null;
  falling: boolean; vy: number;
  /** Seconds since it landed, or -1. */
  landed: number;
  /** Each limb's hand or foot, from the neck, in the drawn view. */
  ends: Partial<Record<Limb, { p: V; v: V }>>;
}
export const holdUp = (pos: V): Held => ({ pos, ang: 0, angV: 0, head: 0, headV: 0, t: 0, at: null, v: null, falling: false, vy: 0, landed: -1, ends: {} });
/** Lets it go: it falls from where it is. */
export const letGo = (h: Held) => { h.falling = true; h.vy = h.v ? h.v[1] * 0.5 : 0; };
/** Whether it has landed and stood up again (done: drawn as before). */
export const stood = (h: Held) => h.landed >= CROUCH;

const turn = ([x, y]: V, a: number): V => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]];
const len = (a: V) => Math.hypot(a[0], a[1]);

/** Where a limb's root, middle and end lie standing, from the neck. */
const restOf = (rest: Baked, l: Limb): V[] => rest.j![l]!.map((q) => sub(q, rest.h));

/**
 * One step: the hand at `hand` (the neck's move from standing, on screen) while held, or falling; `mirror` where the facing is drawn
 * mirrored (the drawn view's x runs the other way).
 */
export function swing(h: Held, hand: V | null, dt: number, rest: Baked, mirror = false): void {
  if (dt <= 0) return;
  h.t += dt;
  const at = h.falling || !hand ? h.pos : hand;
  const v: V = h.at ? [(at[0] - h.at[0]) / dt, (at[1] - h.at[1]) / dt] : [0, 0], dv: V = h.v ? sub(v, h.v) : [0, 0];
  if (mirror) { dv[0] = -dv[0]; v[0] = -v[0]; }
  h.at = at; h.v = mirror ? [-v[0], v[1]] : v;
  const t = h.t, kick = h.falling ? 0 : 0.55 + 0.45 * Math.sin(t * 1.9);
  if (h.landed >= 0) h.landed += dt;
  else if (h.falling) {
    h.vy += FALL * dt;
    h.pos = [h.pos[0], h.pos[1] + h.vy * dt];
    if (h.pos[1] >= 0) { h.pos = [h.pos[0], 0]; h.landed = 0; h.ang = 0; h.angV = 0; h.head = 0; h.headV = 0; }
    h.angV += (-h.ang * RIGHTING - h.angV * RIGHT_DAMP) * dt;
  } else {
    h.pos = hand ?? h.pos;
    // Tipped by the hand speeding up (its weight left behind), trailing behind it as it goes, swinging back under it; kicking in fits.
    h.angV += (dv[0] * Math.cos(h.ang) + dv[1] * Math.sin(h.ang)) / TIP;
    h.angV += ((-G * Math.sin(h.ang - Math.atan(v[0] / TRAIL))) / HANG + kick * (3 * Math.sin(t * 3.7) + 2 * Math.sin(t * 5.9 + 2))) * dt;
    h.angV *= Math.exp(-SETTLE * dt);
  }
  h.ang += h.angV * dt;
  // The head on its neck: above the hand, so left behind the other way as the hand speeds up; springing back towards a little of
  // the body's tilt (the neck holds it up), nodding as it kicks; upright again as it falls.
  if (h.landed < 0) {
    const want = h.falling ? 0 : 0.35 * h.ang + kick * 0.15 * Math.sin(t * 6.1);
    h.headV += -dv[0] / HEAD_TIP + ((want - h.head) * HEAD_K - h.headV * HEAD_DAMP) * dt;
    h.head += h.headV * dt;
    if (Math.abs(h.head - h.ang) > HEAD_MOST) { h.head = h.ang + Math.sign(h.head - h.ang) * HEAD_MOST; h.headV *= -0.3; }
  }
  if (Math.abs(h.ang) > MOST) { h.ang = Math.sign(h.ang) * MOST; if (h.angV * h.ang > 0) h.angV *= -0.3; }
  // Hands and feet: each a weight on a spring, hanging under its shoulder or hip while held, where it stands once falling.
  LIMBS.forEach((l, i) => {
    if (!rest.j?.[l]) return;
    const [r, , e] = restOf(rest, l), root = turn(r, h.ang), reach = len(sub(restOf(rest, l)[1], r)) + len(sub(e, restOf(rest, l)[1]));
    const leg = l.startsWith('leg'), wave = kick * (leg ? 1.3 : 0.6);
    const want: V = h.falling ? turn(e, h.ang) : add(root, [wave * Math.sin(t * 11 + i * 1.7), reach * 0.95 + wave * 0.6 * Math.cos(t * 11 + i * 1.7)]);
    const q = h.ends[l] ?? (h.ends[l] = { p: turn(e, h.ang), v: [0, 0] });
    q.v = sub(q.v, dv);
    q.v = add(q.v, [((want[0] - q.p[0]) * 500 - q.v[0] * 28) * dt, ((want[1] - q.p[1]) * 500 - q.v[1] * 28) * dt]);
    q.p = add(q.p, [q.v[0] * dt, q.v[1] * dt]);
    const d = sub(q.p, root), m = len(d);
    if (m > reach) { q.p = add(root, [(d[0] * reach) / m, (d[1] * reach) / m]); q.v = [q.v[0] * 0.5, q.v[1] * 0.5]; }
  });
}

/** A two-bone limb from `root` to `end`, its middle bent to one side (`bend` 1: to the left of the way from root to end, as the screen shows it). */
export function bent(root: V, end: V, l1: number, l2: number, bend: number): V {
  const d = sub(end, root), dist = Math.min(l1 + l2 - 1e-6, Math.max(Math.abs(l1 - l2) + 1e-6, len(d))), u: V = len(d) ? [d[0] / len(d), d[1] / len(d)] : [0, 1];
  const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
  return add(root, turn([u[0] * l1, u[1] * l1], -bend * a));
}

/**
 * The frame it is drawn in (the drawn view's, the neck where it stands: the caller moves the picture by `pos`), how far the torso
 * is turned, and whether its feet are planted (turning with the shin otherwise).
 */
export function heldFrame(h: Held, rest: Baked, view: Facing): { frame: Baked; lean: number; planted: boolean } {
  // How far a step forward goes across the screen in this view (1 from the side, none from the front or back).
  const v = view === 4 ? 'S' : view === 6 ? 'N' : view === 7 ? 'E' : (view as 0 | 3), forward = project([0, 0, 1], v).x - project([0, 0, 0], v).x;
  // Turned by whole steps, as the torso sprite is (bone-rig.ts), so the shoulders and hips stay on it.
  const a = Math.round(h.ang / TURN_STEP) * TURN_STEP, crouch = h.landed >= 0 && h.landed < CROUCH ? 1 : 0, at = (q: V): V => add(rest.h, turn(sub(q, rest.h), a));
  const j: Partial<Record<Limb, V[]>> = {};
  for (const l of LIMBS) {
    const js = rest.j?.[l];
    if (!js) continue;
    // Landed, the feet stay where they stand and the hands sink with the body.
    const root = add(at(js[0]), [0, crouch]), end = h.ends[l] && h.landed < 0 ? add(rest.h, h.ends[l]!.p) : add(js[2], [0, l.startsWith('arm') ? crouch : 0]);
    // Knees bend forward, elbows back, as far as the view shows it: seen straight on, the limb is only shorter (along its line).
    const l1 = len(sub(js[1], js[0])), l2 = len(sub(js[2], js[1])), knee = l.startsWith('leg') ? 1 : -1;
    const side = bent(root, end, l1, l2, knee * Math.sign(forward || 1)), k = l1 / (l1 + l2), line: V = add(root, [(end[0] - root[0]) * k, (end[1] - root[1]) * k]), f = Math.min(1, Math.abs(forward));
    j[l] = [root, [line[0] + (side[0] - line[0]) * f, line[1] + (side[1] - line[1]) * f], end];
  }
  // The head stays upright on its neck, swaying a pixel to either side at most.
  const aside = Math.max(-1, Math.min(1, Math.round(h.head * 3)));
  return { frame: { ...rest, h: add(rest.h, [aside, crouch]), p: add(at(rest.p), [0, crouch]), j: j as Baked['j'] }, lean: a, planted: h.landed >= 0 || h.falling };
}
