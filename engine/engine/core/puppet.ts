import { CAST, SHADOW, litBy, type Cell, type PaletteKey } from './palette.ts';

// ------------------------------------------------------------------ geometry

export type Vec3 = [number, number, number];
/**
 * The drawing canvas. The character itself fits the 32 x 48 body window in its middle; the
 * margin around it is room for tools that swing out and for wide hats.
 */
export const SPRITE_W = 64;
export const SPRITE_H = 64;
export const BODY_WINDOW = { x: 16, y: 8, w: 32, h: 48 };
/** The feet stand on row ORIGIN_Y, centred on the line between two pixel columns. */
const ORIGIN_X = BODY_WINDOW.x + 16.5;
const ORIGIN_Y = BODY_WINDOW.y + 44;
/** The pixel on the ground under the character, as the animals, objects and plants give theirs. */
export const CHARACTER_ORIGIN = { x: Math.floor(ORIGIN_X), y: ORIGIN_Y };

/**
 * Eight facings. The diagonals keep their old numbers: 0 front right, 1 front left, 2 back left,
 * 3 back right; then 4 front, 5 left, 6 back, 7 right. Drawn are 0, 3, 4, 6 and 7; 1, 2 and 5 are
 * mirror images of 0, 3 and 7.
 */
export type Facing = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const FACING_NAMES = ['front right', 'front left', 'back left', 'back right', 'front', 'left', 'back', 'right'] as const;
/** The facings in order round the clock, from front right towards front left. */
export const FACING_RING: Facing[] = [0, 4, 1, 5, 2, 6, 3, 7];
/** The facing `steps` eighths of a turn round from `facing`. */
export const turnFacing = (facing: Facing, steps: number): Facing => FACING_RING[(((FACING_RING.indexOf(facing) + steps) % 8) + 8) % 8];
/**
 * What each facing shows: the facing it is drawn as (1, 2 and 5 are the mirror images of 0, 3 and
 * 7), whether it is seen from behind, and which view of the face it shows, if any.
 */
export const FACING_VIEWS: Record<Facing, { drawn: 0 | 3 | 4 | 6 | 7; mirror: boolean; back: boolean; face: 'diagonal' | 'front' | 'side' | null }> = {
  0: { drawn: 0, mirror: false, back: false, face: 'diagonal' },
  1: { drawn: 0, mirror: true, back: false, face: 'diagonal' },
  2: { drawn: 3, mirror: true, back: true, face: null },
  3: { drawn: 3, mirror: false, back: true, face: null },
  4: { drawn: 4, mirror: false, back: false, face: 'front' },
  5: { drawn: 7, mirror: true, back: false, face: 'side' },
  6: { drawn: 6, mirror: false, back: true, face: null },
  7: { drawn: 7, mirror: false, back: false, face: 'side' },
};
/** The views that are drawn, not mirrored: the two diagonals and front, back and right. */
export type View = 0 | 3 | 'S' | 'N' | 'E';
/** Views drawn from their own stamps where an item has them; otherwise the nearest diagonal's are used. */
export type OwnView = 'S' | 'N' | 'E';
/** The view a drawn facing is seen in. */
export const viewOf = (drawn: Facing): View => (drawn === 4 ? 'S' : drawn === 6 ? 'N' : drawn === 7 ? 'E' : (drawn as 0 | 3));

/**
 * A pose: joint positions in the character's own space, in pixels.
 * x is the character's right, y is up, z is forward. Feet rest at y = 1.
 */
export interface Pose {
  hips: Vec3;
  chest: Vec3;
  neck: Vec3;
  shoulderL: Vec3; elbowL: Vec3; handL: Vec3;
  shoulderR: Vec3; elbowR: Vec3; handR: Vec3;
  hipL: Vec3; kneeL: Vec3; footL: Vec3;
  hipR: Vec3; kneeR: Vec3; footR: Vec3;
  /**
   * Lying on the back: the pose is drawn standing, in the three-quarter front view, then turned a
   * quarter onto the floor, its feet left or right on the screen as the character faces (see `lying`).
   */
  lie?: boolean;
  /** Lying face down (only with `lie`), unless `options.lying` says otherwise. */
  down?: boolean;
  /** The head turned this many eighths of a turn to the character's left (negative: right), at most one. */
  look?: number;
}

// Forward and right in ground coordinates, for each drawn view. Front, back and side views keep
// the diagonal views' sideways scale so the limbs keep their spacing.
const FORWARD: Record<View, [number, number]> = { 0: [1, 0], 3: [0, -1], S: [0.7071, 0.7071], N: [-0.7071, -0.7071], E: [0.7071, -0.7071] };
const RIGHT: Record<View, [number, number]> = { 0: [0, 1], 3: [1, 0], S: [-0.5, 0.5], N: [0.5, -0.5], E: [0.5, 0.5] };
/** How far a step forward moves a point down the screen: the 2:1 isometric ratio. */
const FORWARD_LIFT = 0.3536;
/**
 * Sideways offsets inside the body are flattened. True isometry would put one shoulder two
 * pixels above the other, which reads as a broken arm at this size; hand-drawn sprites keep the
 * body nearly level, with the nearer side one pixel lower.
 */
const SIDE_LIFT = 0.06;

export interface Point {
  x: number;
  y: number;
  depth: number;
}

export function project(p: Vec3, facing: View): Point {
  const f = FORWARD[facing];
  const r = RIGHT[facing];
  const forward = { x: (f[0] - f[1]) * 0.7071, down: f[0] + f[1] };
  const right = { x: (r[0] - r[1]) * 0.7071, down: r[0] + r[1] };
  return {
    x: ORIGIN_X + forward.x * p[2] + right.x * p[0],
    y: ORIGIN_Y - p[1] + forward.down * FORWARD_LIFT * p[2] + right.down * SIDE_LIFT * p[0],
    depth: forward.down * p[2] + right.down * p[0],
  };
}

/**
 * Where the two hands meet on the sprite, for something carried in them; `back` when the body hides
 * it, and `ahead` the way the character faces on screen when seen side on (1 right, -1 left), else 0.
 */
export function handsOn(pose: Pose, facing: Facing): { x: number; y: number; back: boolean; ahead: number } {
  const v = FACING_VIEWS[facing];
  const mid = [0, 1, 2].map((n) => (pose.handL[n] + pose.handR[n]) / 2) as Vec3;
  const p = project(v.mirror ? [-mid[0], mid[1], mid[2]] : mid, viewOf(v.drawn));
  // A mirrored view is flipped about the centre line, as `Sprite.mirrored` does.
  return { x: v.mirror ? SPRITE_W - p.x : p.x, y: p.y, back: v.back, ahead: v.face === 'side' ? (v.mirror ? -1 : 1) : 0 };
}

// ------------------------------------------------------------------ paint

/** A small pixel image. Rows of cells; null is transparent. */
export type Stamp = (Cell | null)[][];

/** Frames that rigid stamps are drawn in. The anchor is the pixel that sits on the joint. */
export const HEAD_FRAME = { w: 33, h: 36, ax: 16, ay: 24 };
export const TOOL_FRAME = { w: 33, h: 54, ax: 16, ay: 38 };
export interface StampPair {
  front: Stamp;
  back: Stamp;
}

/** An item in its final form, whatever produced it. All fields are optional layers. */
export interface Item {
  name: string;
  slot: Slot;
  /**
   * Made of a set of cloth parts (garments.ts `setParts`), each painted once on a body piece, drawn in `color` (its trim in
   * `accent`), down the limb to `length` (0 to 1); a top's arms those of `sleeves` (garments.ts SLEEVES), else its own.
   */
  parts?: { set: string; color: PaletteKey; accent?: PaletteKey; length?: number; sleeves?: string };
  /** Hair, beard, hat: rigid on the head. */
  head?: StampPair;
  /** Drawn behind the body when seen from the front, for long hair. */
  headBehind?: StampPair;
  /** A head item seen from the front, back or side, and what of it hangs behind the body there. */
  views?: Partial<Record<OwnView, { head: Stamp; behind?: Stamp }>>;
  /** A carried object. Its grip is pinned to the nearer hand in every frame. */
  tool?: StampPair;
  /** How a tool is held when it is not being swung (`HOLDS`). */
  hold?: Hold;
  /** Columns from the tool stamp's anchor to its shaft, front and back, so the fist closes on the shaft itself. */
  gripDx?: { front: number; back: number };
  /**
   * A particle system attached to a tool (world/particles.ts: a torch's sparks and halo, a lantern's light): its id,
   * and the point it sits at in the stamps, front and back. The drawn sprite says where that point lands (`Sprite.fx`).
   */
  fx?: { system: string; front: { x: number; y: number }; back: { x: number; y: number } };
}

export const SLOTS = ['bottom', 'shoes', 'top', 'beard', 'hair', 'hat', 'tool'] as const;
export type Slot = (typeof SLOTS)[number];

/** The body builds: each its own sprites (character/body-sprites.ts). */
export const BUILDS: { id: string; label: string }[] = [
  { id: 'thin', label: 'Very slim' },
  { id: 'slim', label: 'Slim' },
  { id: 'sturdy', label: 'Sturdy' },
];

/** A character's faces by the drawn view they are seen in, each by its name ('neutral', 'blink'). */
export type Faces = Record<0 | 4 | 7, Record<string, Stamp>>;

export interface Look {
  skin: PaletteKey;
  /** A build's id (`BUILDS`), slim by default. */
  build?: string;
  /** Which of a build's two torsos. */
  frame?: 'm' | 'f';
  /** Face expressions, laid on the head sprite. 'neutral' is the default. */
  faces: Faces;
  /** Those of the views drawn mirrored, where they are not the same ones (an eye patch). */
  mirroredFaces?: Faces;
  items: Item[];
  /** A skeleton: drawn from its own sprites, without a face. */
  skeleton?: boolean;
  /** The head's shape and nose by name, which pick its body sprites (engine/character/body-sprites.ts). */
  kind?: { nose?: string };
  /** The underwear's colour, for the underwear painted on a body sprite; none keeps it as painted. */
  underwear?: PaletteKey;
}

export interface DrawOptions {
  /** Which face to show. */
  face?: string;
  /**
   * True while the tool is being swung: the holding arm follows the pose instead of the carry
   * position, and the tool turns with the forearm.
   */
  swing?: boolean;
  /** The head moved this many pixels aside and down on the body (a nod, a shake). */
  head?: [number, number];
  /** How a lying pose lies; by default on the back, in the three-quarter front view. */
  lying?: Lying;
}

/**
 * How a lying figure is drawn: from the three-quarter front view or (`back`) the three-quarter back
 * view, and face up or (`down`) face down, its front side turned to the floor.
 */
export interface Lying {
  back?: boolean;
  down?: boolean;
}

// ------------------------------------------------------------------ drawing

/**
 * The ways a tool is held while it is not swung. `hang`: the arm hangs and swings as usual, the tool in its hand. `raised`: held up
 * before the body in one hand, the forearm raised (a torch, an axe). `staff`: a long one, the arm held out to the side so the shaft
 * clears the head (a spear).
 */
export const HOLDS = ['hang', 'raised', 'staff'] as const;
export type Hold = (typeof HOLDS)[number];

export class Sprite {
  readonly pixels: (string | null)[] = new Array(SPRITE_W * SPRITE_H).fill(null);
  /** 1 where an arm on the camera's side of the body (with its hand) shows in the finished picture, for drawing it over something carried. */
  readonly nearArm = new Uint8Array(SPRITE_W * SPRITE_H);
  /** The point between the two hands as drawn, where a body draws its own arms (body-sprites.ts), for something carried in them. */
  hands: { x: number; y: number } | null = null;
  /** Where the held tool's particle system landed (its `fx`), if it has one. */
  fx: { x: number; y: number; system: string } | null = null;
  set(x: number, y: number, color: string): void {
    if (x < 0 || y < 0 || x >= SPRITE_W || y >= SPRITE_H) return;
    this.pixels[y * SPRITE_W + x] = color;
  }
  get(x: number, y: number): string | null {
    return this.pixels[y * SPRITE_W + x] ?? null;
  }
  /** The same image facing the other way. */
  mirrored(): Sprite {
    const out = new Sprite();
    for (let y = 0; y < SPRITE_H; y++) {
      // Mirror about the character's centre line, which lies between two columns.
      for (let x = 1; x < SPRITE_W; x++) {
        out.pixels[y * SPRITE_W + (SPRITE_W - x)] = this.pixels[y * SPRITE_W + x];
        out.nearArm[y * SPRITE_W + (SPRITE_W - x)] = this.nearArm[y * SPRITE_W + x];
      }
    }
    if (this.fx) out.fx = { ...this.fx, x: SPRITE_W - this.fx.x };
    if (this.hands) out.hands = { ...this.hands, x: SPRITE_W - this.hands.x };
    return out;
  }
}

/** Light on a figure's edge: the way it comes from on screen (across and down, of length 1), its colour and its strength, 0 to 1. */
export interface Rim { x: number; y: number; rgb: number[]; amount: number }
/** The sky's: blue, from up and to the left, where the sun is. */
export const SKY_RIM: Rim = { x: -Math.SQRT1_2, y: -Math.SQRT1_2, rgb: [150, 205, 255], amount: 0.7 };

/** The way a picture's edge faces at a pixel, of length 1; null inside it, outside it, and where it is open to both sides alike. */
export function edgeAt(open: (x: number, y: number) => boolean, x: number, y: number): { x: number; y: number } | null {
  if (open(x, y) || !(open(x - 1, y) || open(x + 1, y) || open(x, y - 1) || open(x, y + 1))) return null;
  let nx = 0, ny = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(x + dx, y + dy)) nx += dx, ny += dy;
  const n = Math.hypot(nx, ny);
  return n ? { x: nx / n, y: ny / n } : null;
}
/** The light on an edge facing `n`: each light's the stronger the more the edge faces it, whole from an eighth of a turn off; null for none. */
export function rimOn(n: { x: number; y: number }, rims: readonly Rim[]): { rgb: number[]; amount: number } | null {
  let dark = 1, sum = 0;
  const rgb = [0, 0, 0];
  for (const r of rims) {
    const k = r.amount * Math.max(0, Math.min(1, (n.x * r.x + n.y * r.y) * Math.SQRT2));
    dark *= 1 - k;
    sum += k;
    for (let c = 0; c < 3; c++) rgb[c] += r.rgb[c] * k;
  }
  return sum ? { rgb: rgb.map((v) => v / sum), amount: 1 - dark } : null;
}

/** Lights a character's edge by the sky, in place, after any mirroring, so the light stays on its side whichever way they face. */
export function rimLit(s: Sprite): Sprite {
  const plain = [...s.pixels];
  const open = (x: number, y: number) => { const c = x < 0 || y < 0 || x >= SPRITE_W ? null : plain[y * SPRITE_W + x]; return !c || c === SHADOW; };
  plain.forEach((hex, i) => {
    const n = edgeAt(open, i % SPRITE_W, Math.floor(i / SPRITE_W)), light = n && rimOn(n, [SKY_RIM]);
    if (light) s.pixels[i] = litBy(hex!, light.rgb, light.amount);
  });
  return s;
}

/** The rows a figure's body spans, and the middle row it is laid down about (its hips, near enough). */
function bodyRows(standing: Sprite): { top: number; bottom: number; middle: number } {
  let top = SPRITE_H;
  let bottom = 0;
  for (let y = 0; y < SPRITE_H; y++) {
    for (let x = 0; x < SPRITE_W; x++) {
      const c = standing.get(x, y);
      if (c && c !== SHADOW) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  return { top, bottom, middle: Math.round((top + bottom) / 2) };
}

/** Facings whose feet point left on the screen, lying; the rest point right. */
const FEET_LEFT = new Set<Facing>([1, 2, 5, 6]);
/** Facings that turn away from the camera. */
const BACK_FACINGS = new Set<Facing>([2, 3, 6]);

/**
 * A figure lying, whatever its facing: drawn in a three-quarter view (front unless `options.lying`
 * says back), which reads best lying, and turned a quarter (`laidDown`), a whole quarter turn keeping
 * every pixel, face up or face down; mirrored so its feet point left or right on the screen, the way it looked.
 * `stand` draws the figure standing (body-sprites.ts drawBody passes its own, so a sprite body lies down as it stands).
 */
export function lying(look: Look, pose: Pose, facing: Facing, options: DrawOptions,
  stand: (look: Look, pose: Pose, facing: Facing) => Sprite): Sprite {
  // The hat comes off: lying, its brim would stand up off the floor like a board.
  const bare = { ...look, items: look.items.filter((it) => it.slot !== 'hat') };
  // Facing away from the camera it is seen from behind, so turning a lying figure shows its back on that side.
  const back = options.lying?.back ?? BACK_FACINGS.has(facing);
  const out = laidDown(stand(bare, { ...pose, lie: false }, back ? 3 : 0), options.lying?.down ?? !!pose.down);
  return FEET_LEFT.has(facing) ? out.mirrored() : out;
}

/**
 * A standing figure laid on the floor: turned a quarter so the head points left and the front
 * faces up (or, `down`, the other way round, the front to the floor), centred on the character's
 * spot. Its shadow is cast from the sun where it lies, as for everything else.
 */
function laidDown(standing: Sprite, down: boolean): Sprite {
  const out = new Sprite();
  const { top, bottom, middle } = bodyRows(standing);
  if (top > bottom) return out;
  const cx = SPRITE_W / 2;
  // The far side of the body (the back, seen from the front) rests on the floor.
  const placed: [number, number, string][] = [];
  for (let y = top; y <= bottom; y++) {
    for (let x = 0; x < SPRITE_W; x++) {
      const c = standing.get(x, y);
      if (c && c !== SHADOW) placed.push([cx + (y - middle), ORIGIN_Y - 3 - (down ? cx - x : x - cx), c]);
    }
  }
  for (const [x, y, c] of placed) out.set(x, y, c);
  const g = standing.fx;
  if (g) out.fx = { system: g.system, x: cx + (g.y - middle), y: ORIGIN_Y - 3 - (down ? cx - g.x : g.x - cx) };
  return out;
}

/** `over` laid on `under` at strength `k`, as #rrggbb. */
export function mixed(under: string, over: string, k: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(channel(under, i) * (1 - k) + channel(over, i) * k).toString(16).padStart(2, '0')).join('');
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** A stamp turned about a pivot, as loose pixels. */
type Turned = { dx: number; dy: number; cell: Cell }[];
const turnedCache = new WeakMap<Stamp, Map<string, Turned>>();

/**
 * Turns a tool stamp about its grip in steps of 45 degrees, clockwise. Each target pixel looks
 * up its source, so shafts stay unbroken lines and nothing is blended.
 */
function turned(stamp: Stamp, pivotX: number, pivotY: number, steps: number): Turned {
  const key = `${pivotX},${pivotY},${steps}`;
  let cache = turnedCache.get(stamp);
  if (!cache) turnedCache.set(stamp, (cache = new Map()));
  const hit = cache.get(key);
  if (hit) return hit;
  const angle = (steps * Math.PI) / 4;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const out: Turned = [];
  const reach = Math.max(stamp.length, stamp[0]?.length ?? 0);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const cell = stamp[Math.round(pivotY - dx * sin + dy * cos)]?.[Math.round(pivotX + dx * cos + dy * sin)];
      if (cell) out.push({ dx, dy, cell });
    }
  }
  cache.set(key, out);
  return out;
}

/**
 * A tool with its grip at the origin, turned by `steps` eighths about it, seen from the front or `back`: its pixels, and where its
 * particle system sits. Whoever draws the hand lays it there, so the grip is always in the hand.
 */
export function gripped(tool: Item, back: boolean, steps: number): { cells: Turned; fx: { system: string; x: number; y: number } | null } {
  const side = back ? 'back' : 'front', pivotX = TOOL_FRAME.ax + (tool.gripDx?.[side] ?? 0);
  const a = (steps * Math.PI) / 4, u = (tool.fx?.[side].x ?? 0) - pivotX, v = (tool.fx?.[side].y ?? 0) - TOOL_FRAME.ay;
  return {
    cells: turned(tool.tool![side], pivotX, TOOL_FRAME.ay, steps),
    fx: tool.fx ? { system: tool.fx.system, x: u * Math.cos(a) - v * Math.sin(a), y: u * Math.sin(a) + v * Math.cos(a) } : null,
  };
}

/** How many eighths a swung tool is turned: with the forearm (`elbow` to `hand` on screen), a long one tilted `ahead`, the way the character faces. */
export function swungSteps(hold: Hold | undefined, elbow: { x: number; y: number }, hand: { x: number; y: number }, ahead: number): number {
  // A long tool does not turn with the arm: it is thrust with the hand, which also keeps it on the canvas.
  if (hold === 'staff') return ahead;
  // As if held like a hammer: upright when the forearm points forward.
  const fromDown = (Math.atan2(hand.x - elbow.x, hand.y - elbow.y) * 180) / Math.PI;
  return Math.max(-3, Math.min(3, Math.round((90 - fromDown) / 45)));
}

/**
 * An arm holding a tool up (`raised`, `staff`), from its shoulder: where its elbow and hand go, in the character's own space.
 * `sideOn`: seen from the side, where out to the side does not show: what is raised is held out ahead, clear of the face, a staff
 * straight at the side.
 */
export function holdArm(hold: Hold, side: 'L' | 'R', sideOn = false): { elbow: Vec3; hand: Vec3 } {
  const out = side === 'R' ? 1 : -1;
  const elbow: Vec3 = hold === 'raised' ? (sideOn ? [out, -3, 3.2] : [out * 2.4, -3.4, 0.4]) : [out * 3.4, -2.9, sideOn ? 0 : 0.4];
  const fore: Vec3 = hold === 'raised' ? (sideOn ? [0, 1, 5] : [out * 4.2, 1.6, 0.8]) : [out * 3.6, -0.6, sideOn ? 0.6 : 2.6];
  return { elbow, hand: add(elbow, fore) };
}

/**
 * True if a hat covers the top of the skull, as opposed to a band around the forehead.
 * Measured where the top of the hair sits: a headband paints nothing there, so the hair above
 * it is kept.
 */
export function coversCrown(hat: Stamp): boolean {
  let painted = 0;
  let total = 0;
  for (let row = HEAD_FRAME.ay - 18; row <= HEAD_FRAME.ay - 15; row++) {
    for (let col = HEAD_FRAME.ax - 4; col <= HEAD_FRAME.ax + 4; col++) {
      total++;
      const cell = hat[row]?.[col];
      if (cell && cell.hex !== CAST) painted++;
    }
  }
  return painted / total >= 0.4;
}

const tuckedCache = new WeakMap<Stamp, WeakMap<Stamp, Stamp>>();

/**
 * Hair as worn under a hat: everything above the hat's lower edge is removed, so no tuft pokes
 * through the crown or bulges beside it. Hair below the brim stays. Worked out from the two
 * stamps, so no hairstyle needs a second drawing.
 */
export function tucked(hair: Stamp, hat: Stamp): Stamp {
  let byHat = tuckedCache.get(hair);
  if (!byHat) tuckedCache.set(hair, (byHat = new WeakMap()));
  const hit = byHat.get(hat);
  if (hit) return hit;
  const width = hat[0]?.length ?? 0;
  const edge: number[] = Array(width).fill(-1);
  hat.forEach((row, y) => row.forEach((cell, x) => {
    // A shadow the hat casts hides no hair.
    if (cell && cell.hex !== CAST) edge[x] = Math.max(edge[x], y);
  }));
  // Columns the hat does not reach take the edge of the nearest column it does.
  const first = edge.findIndex((v) => v >= 0);
  const last = edge.length - 1 - [...edge].reverse().findIndex((v) => v >= 0);
  const edgeAt = (x: number) => (first < 0 ? -1 : edge[Math.min(last, Math.max(first, x))]);
  const out = hair.map((row, y) => row.map((cell, x) => (cell && y <= edgeAt(x) ? null : cell)));
  byHat.set(hat, out);
  return out;
}

/**
 * The same pose done the other way round: left and right swapped and the head turned the other
 * way. Drawn and then mirrored, it gives back the pose itself.
 */
export function mirroredPose(pose: Pose): Pose {
  const flip = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
  const out = { ...pose, hips: flip(pose.hips), chest: flip(pose.chest), neck: flip(pose.neck), look: pose.look ? -pose.look : pose.look };
  for (const joint of ['shoulder', 'elbow', 'hand', 'hip', 'knee', 'foot'] as const) {
    out[`${joint}L`] = flip(pose[`${joint}R`]);
    out[`${joint}R`] = flip(pose[`${joint}L`]);
  }
  return out;
}
