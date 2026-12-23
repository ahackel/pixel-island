import type { Pose, Vec3 } from './puppet.ts';

/** Bone lengths of the puppet, in pixels. */
// Shoulder and hip offsets are chosen so the limbs land on whole pixel columns: arms just outside
// the nine-pixel torso, legs four wide with a one-pixel gap between them.
export const BONES = { thigh: 5, shin: 5, upperArm: 4.5, forearm: 4.5, spine: 10, shoulder: 7.07, hip: 3.54 };

/** Joint angles in degrees. swing: forward is positive. bend: elbow or knee flex. out: away from the body. */
export interface LimbAngles {
  swing: number;
  bend?: number;
  out?: number;
}

export interface PoseSpec {
  /** Whole body up or down, in pixels. */
  bob?: number;
  /** Chest lowered towards the hips, for breathing and crouching. */
  sink?: number;
  /** Whole body forward or, negative, back, in pixels. */
  ahead?: number;
  /** Torso tilted forward, in degrees. */
  lean?: number;
  armL?: LimbAngles;
  armR?: LimbAngles;
  legL?: LimbAngles;
  legR?: LimbAngles;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

/** Direction of a hanging limb segment after swinging forward and out. */
function direction(swing: number, out: number, side: number): Vec3 {
  const s = rad(swing);
  const o = rad(out);
  return [Math.sin(o) * side, -Math.cos(s) * Math.cos(o), Math.sin(s) * Math.cos(o)];
}

/** Builds joint positions from joint angles, the way an animator would pose a puppet. */
export function buildPose(spec: PoseSpec = {}): Pose {
  const bob = spec.bob ?? 0;
  const lean = rad(spec.lean ?? 0);
  const hips: Vec3 = [0, 1 + BONES.thigh + BONES.shin + bob, spec.ahead ?? 0];
  const spine = BONES.spine - (spec.sink ?? 0);
  const chest: Vec3 = [0, hips[1] + Math.cos(lean) * spine, hips[2] + Math.sin(lean) * spine];
  const pose = { hips, chest, neck: add(chest, [0, 1, 0]) } as Pose;
  for (const [s, side] of [['L', -1], ['R', 1]] as const) {
    const arm = spec[`arm${s}`] ?? { swing: 0 };
    const shoulder = add(chest, [side * BONES.shoulder, -0.5, 0]);
    const elbow = add(shoulder, direction(arm.swing, arm.out ?? 0, side), BONES.upperArm);
    const hand = add(elbow, direction(arm.swing + (arm.bend ?? 0), arm.out ?? 0, side), BONES.forearm);
    pose[`shoulder${s}`] = shoulder;
    pose[`elbow${s}`] = elbow;
    pose[`hand${s}`] = hand;

    const leg = spec[`leg${s}`] ?? { swing: 0 };
    const hip = add(hips, [side * BONES.hip, -0.5, 0]);
    const knee = add(hip, direction(leg.swing, leg.out ?? 0, side), BONES.thigh);
    const foot = add(knee, direction(leg.swing - (leg.bend ?? 0), leg.out ?? 0, side), BONES.shin);
    pose[`hip${s}`] = hip;
    pose[`knee${s}`] = knee;
    pose[`foot${s}`] = foot;
  }
  return pose;
}

const mirrored = (spec: PoseSpec): PoseSpec => ({
  ...spec, armL: spec.armR, armR: spec.armL, legL: spec.legR, legR: spec.legL,
});

// Walk: contact, down, passing, then the same on the other foot. Authored as key poses.
// The body drops on the step and rises as the legs pass, leaning a little into the walk. Arms swing
// against the legs, the one in front bent at the elbow and the one behind nearly straight, and
// trail the legs: they are still on their way back when the legs pass. Knees give on the step and
// fold as the free leg passes. Strides are kept short, as in hand-drawn walks this size: wider
// swings turn the shins into long slanted runs, and a foot kicked up behind reads as a broken leg.
// The arm swinging forward swings a little out too, the further forward the more.
const walkHalf: PoseSpec[] = [
  { legR: { swing: 24, bend: 8 }, legL: { swing: -20, bend: 16 }, armL: { swing: 32, bend: 40, out: 10 }, armR: { swing: -26, bend: 12 }, lean: 6 },
  { bob: -1, legR: { swing: 12, bend: 22 }, legL: { swing: -20, bend: 20 }, armL: { swing: 22, bend: 34, out: 7 }, armR: { swing: -20, bend: 12 }, lean: 7 },
  { legR: { swing: -4, bend: 6 }, legL: { swing: 16, bend: 50 }, armL: { swing: 4, bend: 22, out: 1 }, armR: { swing: -2, bend: 16 }, lean: 6 },
];

// Carry: both forearms held out in front, hands together at the waist, as under a box. The legs
// walk as in the walk; the arms stay put and only bob with the body.
const carryArms = { armL: { swing: 30, bend: 60, out: -14 }, armR: { swing: 30, bend: 60, out: -14 } };
const carryHalf: PoseSpec[] = walkHalf.map((spec) => ({ ...spec, ...carryArms, lean: -1 }));
export const HOLD = buildPose(carryArms);

export interface Clip {
  name: string;
  /** Frames shown per second. */
  rate: number;
  frames: Pose[];
  /** Face to show on each frame. Missing entries mean the neutral face. */
  faces?: (string | undefined)[];
  /** True for actions that swing the held tool, such as a chop. */
  swing?: boolean;
  /** Played through once, from its first frame to its last: nothing is drawn between the last and the first. */
  once?: boolean;
}

export const STAND = buildPose();

// Run: contact, passing, flight, then the same on the other foot. A small forward lean, elbows
// held at a right angle and swinging against the legs, the knee of the free leg carried high.
const runHalf: PoseSpec[] = [
  { bob: -1, lean: 7, legR: { swing: 34, bend: 12 }, legL: { swing: -30, bend: 40 }, armL: { swing: 36, bend: 80 }, armR: { swing: -42, bend: 75 } },
  { bob: 0, lean: 8, legR: { swing: 4, bend: 14 }, legL: { swing: 18, bend: 95 }, armL: { swing: 8, bend: 80 }, armR: { swing: -8, bend: 80 } },
  { bob: 1, lean: 7, legR: { swing: -38, bend: 18 }, legL: { swing: 52, bend: 72 }, armL: { swing: -36, bend: 75 }, armR: { swing: 34, bend: 80 } },
];

// Use: one generic action for whatever is in the hand, or for bare hands. One bow forward from the
// hips, both arms reaching down to 45 degrees in front (swing is from hanging, so in the world, not
// along the leaning back) and a little out so they read from the front; held a beat, then back up.
const useArms = (swing: number, bend = 6) => ({ armL: { swing, bend, out: 8 }, armR: { swing, bend, out: 8 } });
const useFrames: PoseSpec[] = [
  { lean: 14, ...useArms(18) },
  { lean: 30, bob: -1, ...useArms(36) },
  { lean: 40, bob: -1, ...useArms(45) },
  { lean: 40, bob: -1, ...useArms(45, 10) },
  { lean: 22, ...useArms(26) },
  { lean: 8, ...useArms(8, 8) },
];

// Wave: the elbow is lifted out to the side at shoulder height and the forearm stands up from
// it, the hand swinging from side to side. Elbow and hand stay outside the head in every view, so
// the arm reads as one piece joined at the shoulder, from the front, the back and in 3/4. Built
// from joint positions, since the elbow and the hand go out by different amounts.
const waveFrames: Pose[] = [-0.6, 0.6, 1.8, 0.6].map((sway) => {
  const pose = buildPose();
  const elbow = add(pose.shoulderL, [-4.6, 2, 0.6]);
  return { ...pose, elbowL: elbow, handL: add(elbow, [-sway, 4.4, 0.6]) };
});

// Sit: on the floor, legs straight out in front, arms straight and spread a little, the hands on the ground beside the hips
// (a wider spread lifts them off it: the arms are short). Lie: on the back,
// arms at the sides; the renderer lays the figure down. Both only blink.
const SIT_ARMS = { armL: { swing: -10, out: 20 }, armR: { swing: -10, out: 20 } };
const SIT = buildPose({ bob: -9, legL: { swing: 90, out: 4 }, legR: { swing: 90, out: 4 }, ...SIT_ARMS });
const LIE: Pose = { ...buildPose({ armL: { swing: 0, out: 8 }, armR: { swing: 0, out: 8 }, legL: { swing: 0, out: 3 }, legR: { swing: 0, out: 3 } }), lie: true };
const LIE_DOWN: Pose = { ...LIE, down: true };
/** Both legs alike, the feet on the ground: the thigh swung `thigh` forward, the knee bent `bend`, the body as low as that puts it. */
const grounded = (thigh: number, bend: number, out = 0): Pick<PoseSpec, 'bob' | 'legL' | 'legR'> => ({
  bob: (Math.cos(rad(thigh)) * BONES.thigh + Math.cos(rad(thigh - bend)) * BONES.shin) * Math.cos(rad(out)) - BONES.thigh - BONES.shin,
  legL: { swing: thigh, bend, out }, legR: { swing: thigh, bend, out },
});
const bothArms = (swing: number, bend = 0, out = 0): Pick<PoseSpec, 'armL' | 'armR'> => ({ armL: { swing, bend, out }, armR: { swing, bend, out } });
// Sitting down: the knees bend and the body leans over them, the arms ahead for balance; the hands go back for the ground, the
// seat comes down with the knees up, and the legs stretch out. From standing to sitting, both ends included, so nothing jumps.
// Standing up is the same played backwards.
const SIT_DOWN = [
  STAND,
  ...[
    { ...grounded(30, 55), lean: 12, ...bothArms(14, 12) },
    { ...grounded(62, 108), lean: 24, ...bothArms(30, 20) },
    { ...grounded(92, 134, 2), lean: 20, ...bothArms(-12, 10, 12) },
    { ...grounded(122, 84, 4), lean: -6, ...bothArms(-22, 6, 20) },
    { bob: -9, lean: -5, legL: { swing: 104, bend: 28, out: 4 }, legR: { swing: 104, bend: 28, out: 4 }, ...bothArms(-16, 0, 20) },
  ].map(buildPose),
  SIT,
];
// Lying down from sitting: the body goes back onto the hands, then the elbows, then flat, the arms along the sides (the game then
// lays the upright figure down, `lie`, centred on the spot, so the seat slides forward on the way and the last frames sink a little). Sitting up is the same backwards.
const legsOut = { bob: -9, legL: { swing: 90, out: 4 }, legR: { swing: 90, out: 4 } };
const LIE_BACK = [
  SIT,
  ...[
    { ...legsOut, ahead: 1, lean: -18, ...bothArms(-24, 0, 14) },
    { ...legsOut, ahead: 3, lean: -38, ...bothArms(-16, 6, 10) },
    { ...legsOut, ahead: 5, lean: -58, ...bothArms(-6, 62, 8) },
    { ...legsOut, bob: -10, ahead: 7, lean: -76, ...bothArms(42, 44, 8) },
    { ...legsOut, bob: -11.5, ahead: 8, lean: -88, ...bothArms(86, 0, 8) },
  ].map(buildPose),
];
// Lying down on the front, from standing: into a crouch, the hands on the ground, the legs out behind, let down onto the belly.
// Getting up is the same backwards.
const LIE_FORWARD = [
  STAND,
  ...[
    { ...grounded(42, 76), lean: 22, ...bothArms(26, 10) },
    { ...grounded(80, 124), ahead: -1, lean: 48, ...bothArms(30, 10) },
    { bob: -5, ahead: -3, lean: 72, legL: { swing: 4, bend: 88 }, legR: { swing: 40, bend: 95 }, ...bothArms(8, 0, 6) },
    { bob: -7, ahead: -6, lean: 78, legL: { swing: -48, bend: 24 }, legR: { swing: -44, bend: 30 }, ...bothArms(-36, 70, 10) },
    { bob: -11.5, ahead: -8, lean: 88, legL: { swing: -84, bend: 4 }, legR: { swing: -84, bend: 4 }, ...bothArms(-86, 0, 8) },
  ].map(buildPose),
];

// Jump on the spot: down into a crouch with the arms back, pushed up with the arms swinging forward, the knees drawn up at
// the top, down again into the crouch. Each bob on the ground keeps the feet on it.
const JUMP = [
  { bob: -2.3, lean: 10, legL: { swing: 40, bend: 80 }, legR: { swing: 40, bend: 80 }, armL: { swing: -40, bend: 20 }, armR: { swing: -40, bend: 20 } },
  { legL: { swing: 5, bend: 10 }, legR: { swing: 5, bend: 10 }, armL: { swing: 70, bend: 20 }, armR: { swing: 70, bend: 20 } },
  { bob: 4, legL: { swing: 10, bend: 30 }, legR: { swing: 10, bend: 30 }, armL: { swing: 120, bend: 20 }, armR: { swing: 120, bend: 20 } },
  { bob: 5, legL: { swing: 25, bend: 55 }, legR: { swing: 25, bend: 55 }, armL: { swing: 110, bend: 30 }, armR: { swing: 110, bend: 30 } },
  { bob: 3, legL: { swing: 10, bend: 20 }, legR: { swing: 10, bend: 20 }, armL: { swing: 60, bend: 20 }, armR: { swing: 60, bend: 20 } },
  { bob: -2.3, lean: 10, legL: { swing: 40, bend: 80 }, legR: { swing: 40, bend: 80 }, armL: { swing: 10, bend: 20 }, armR: { swing: 10, bend: 20 } },
].map(buildPose);

const resting = (pose: Pose): Pick<Clip, 'rate' | 'frames' | 'faces'> => ({
  rate: 5,
  frames: Array<Pose>(15).fill(pose),
  faces: Array.from({ length: 15 }, (_, i) => (i === 13 ? 'blink' : undefined)),
});

// Look around: the eyes glance aside, then the head turns an eighth to the right, back and an
// eighth to the left. A game can turn the head on any pose with `look` and move the eyes with
// the 'aside' face.
const toward = (look: number): Pose => ({ ...STAND, look });
const LOOK_STEPS: [Pose, string | undefined][] = [
  [STAND, undefined], [STAND, undefined], [STAND, 'aside'], [toward(-1), undefined],
  [toward(-1), 'blink'], [toward(-1), 'aside'], [STAND, undefined], [toward(1), undefined],
  [toward(1), 'smile'], [toward(1), undefined], [STAND, undefined], [STAND, 'smile'], [STAND, undefined],
];

// Climb: up a ladder, seen mostly from behind. One hand reaches high while the other holds at the shoulders, the knee
// on the same side lifted to the next rung, then the other side; the body hangs a pixel lower between the reaches.
const climbHalf: PoseSpec[] = [
  { lean: 4, armL: { swing: 168, bend: 12, out: 6 }, armR: { swing: 115, bend: 45, out: 6 }, legL: { swing: 48, bend: 85 }, legR: { swing: 4, bend: 6 } },
  { bob: -1, lean: 4, armL: { swing: 145, bend: 30, out: 6 }, armR: { swing: 135, bend: 30, out: 6 }, legL: { swing: 28, bend: 50 }, legR: { swing: 22, bend: 45 } },
];

export const AUTHORED: Record<string, Clip> = {
  // Standing still. The only movement is a blink every three seconds.
  idle: { name: 'Idle', ...resting(STAND) },
  walk: { name: 'Walk', rate: 8, frames: [...walkHalf, ...walkHalf.map(mirrored)].map(buildPose) },
  run: { name: 'Run', rate: 11, frames: [...runHalf, ...runHalf.map(mirrored)].map(buildPose) },
  // Only the arm moves; the body stays where it is.
  wave: { name: 'Wave', rate: 7, frames: waveFrames, faces: waveFrames.map(() => 'happy') },
  use: { name: 'Use', rate: 8, frames: useFrames.map(buildPose), swing: true },
  carry: { name: 'Carry', rate: 7, frames: [...carryHalf, ...carryHalf.map(mirrored)].map(buildPose) },
  hold: { name: 'Hold', ...resting(HOLD) },
  sitDown: { name: 'Sit down', rate: 10, once: true, frames: SIT_DOWN },
  sit: { name: 'Sit', ...resting(SIT) },
  standUp: { name: 'Stand up', rate: 10, once: true, frames: [...SIT_DOWN].reverse() },
  lie: { name: 'Lie', ...resting(LIE) },
  lieFace: { name: 'Lie face-down', ...resting(LIE_DOWN) },
  lieDown: { name: 'Lie down', rate: 9, once: true, frames: LIE_BACK },
  sitUp: { name: 'Sit up', rate: 9, once: true, frames: [...LIE_BACK].reverse() },
  lieForward: { name: 'Lie down on the front', rate: 9, once: true, frames: LIE_FORWARD },
  pushUp: { name: 'Get up from the front', rate: 9, once: true, frames: [...LIE_FORWARD].reverse() },
  jump: { name: 'Jump', rate: 10, frames: JUMP },
  climb: { name: 'Climb', rate: 6, frames: [...climbHalf, ...climbHalf.map(mirrored)].map(buildPose) },
  look: { name: 'Look around', rate: 3, frames: LOOK_STEPS.map(([pose]) => pose), faces: LOOK_STEPS.map(([, face]) => face) },
};

/** A clip's pose at frame `n`, between two frames where `n` has a fraction: every joint blended towards the next, looping (but for a clip played `once`). */
export function poseAt(clip: Clip, n: number): Pose {
  const fs = clip.frames;
  if (clip.once) n = Math.max(0, Math.min(n, fs.length - 1));
  const i = Math.floor(n), k = n - i, a = fs[i % fs.length];
  if (!k) return a;
  const b = fs[(i + 1) % fs.length], out: Record<string, unknown> = { ...(k < 0.5 ? a : b) };
  for (const [key, v] of Object.entries(a)) if (Array.isArray(v)) out[key] = v.map((x: number, c: number) => x + (((b as unknown as Record<string, number[]>)[key][c]) - x) * k);
  return out as unknown as Pose;
}
