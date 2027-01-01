// Fire on the island: dry wood to pick up, a palm burnt down to a stump by lightning, flames that
// flicker, a campfire. The campfire is the items sheet's, its logs and its glowing flame two images laid
// one over the other; the stump is cut from the palm's own picture, the engine's flame burning on it.
import { PALETTE, SHADOW } from '@pixel/engine/core/palette.ts';
import { rgb } from '@pixel/engine/world/ocean.ts';
import type { Picture } from '@pixel/engine/world/island.ts';
import type { Attach } from '@pixel/engine/world/island.ts';
import type { Thing } from '@pixel/engine/world/world.ts';
import { FLAME_COLORS, FLAME_GLOW, flameFrame, flameOn } from '@pixel/engine/world/flame.ts';
import { footOf } from '@pixel/engine/core/images.ts';
import { fxOf, item, itemPicture, thingOf } from './rows.ts';

// A campfire: crossed logs (the items sheet's `campfire`) with a flame on them (`campfire-flame`, which glows, a frame per frame of the flicker).
const CAMPFIRE = item('campfire');
const LOGS = itemPicture('campfire');
const CAMPFIRE_FX = fxOf(CAMPFIRE);
/** The flame called `name` in the items sheet, on a thing at `spot`: a frame of its flicker, glowing, its smoke with it; a hair in front, so it is drawn over the thing. */
export function flameThing(name: string, spot: Thing['spot'], ms: number): Thing {
  const frame = flameFrame([...Array(item(name).frames).keys()], ms, spot.i * 7);
  return { ...thingOf(name, frame)({ ...spot, i: spot.i + 0.001, j: spot.j + 0.001 }), shadow: [] };
}
export function campfireThings(spot: Thing['spot'], ms: number): Thing[] {
  const logs: Thing = { spot, picture: LOGS, w: CAMPFIRE.w, h: CAMPFIRE.h, foot: footOf(CAMPFIRE), ...(CAMPFIRE_FX ? { fx: CAMPFIRE_FX } : {}) };
  return [logs, flameThing('campfire-flame', spot, ms)];
}

/** Charcoal by how bright the burnt pixel was. */
const CHAR = ['#141110', '#241e1a', '#3a302a'];
/** How much of a palm is left standing, in pixels above its root: burnt, and cut with the axe. */
const STUMP_PX = { burnt: 14, cut: 5 };

/**
 * The cut face of a stump `w` pixels wide, at x, y from its left edge at the cut: an oval of pale wood in a darker rim, as
 * the craft stump's. Null beside it, undefined where the trunk goes on below.
 */
function cutFace(x: number, y: number, w: number): string | null | undefined {
  const row = y + 2, inset = [1, 0, 0, 1][row];
  if (inset === undefined) return undefined;
  const to = w - 1 - inset;
  if (x < inset || x > to) return row < 3 ? null : undefined;
  // The near rim darker, or it would be lost against a trunk as pale.
  if (row === 3) return PALETTE.wood.base;
  if (row === 0 || x === inset) return PALETTE.tan.base;
  if (x === to) return PALETTE.wood.shade;
  // The grain: a dot off the middle.
  return row === 2 && x === w >> 1 ? PALETTE.tan.base : PALETTE.tan.light;
}

/**
 * What is left of a palm, from its standing thing: struck by lightning charred black with embers at the break, cut down
 * with the pale wood showing. Made once per palm (a stump does not sway), its pixels kept, so its shadow is worked out once too.
 */
type Stump = Pick<Thing, 'picture' | 'w' | 'h' | 'foot'> & { top: { x: number; y: number } };
const stumps = new Map<string, Stump>();
function stumpOf(palm: Thing, left: keyof typeof STUMP_PX): Stump {
  const key = `${left} ${palm.spot.i},${palm.spot.j}`;
  let s = stumps.get(key);
  if (!s) {
    const cut = palm.foot.y - STUMP_PX[left];
    const xs: number[] = [];
    for (let x = 0; x < palm.w; x++) if (palm.picture.get(x, cut) && palm.picture.get(x, cut) !== SHADOW) xs.push(x);
    const top = { x: xs.length ? Math.round((xs[0] + xs[xs.length - 1]) / 2) : palm.foot.x, y: cut };
    const char = (hex: string) => {
      const [r, g, b] = rgb(hex);
      return CHAR[Math.min(2, Math.floor(((0.3 * r + 0.59 * g + 0.11 * b) / 255) * 4))];
    };
    const pixels = Array.from({ length: palm.w * palm.h }, (_, p) => {
      const x = p % palm.w, y = Math.floor(p / palm.w);
      const face = left === 'cut' && xs.length ? cutFace(x - xs[0], y - cut, xs[xs.length - 1] - xs[0] + 1) : undefined;
      if (face !== undefined) return face;
      const c = y < cut ? null : palm.picture.get(x, y);
      if (!c || c === SHADOW) return c;
      if (left === 'cut') return c;
      return y < cut + 2 ? (x % 2 === y % 2 ? FLAME_COLORS.r : FLAME_COLORS.o) : char(c);
    });
    // Size and foot are this wind frame's, as the pixels are: each frame has its own, and the stump would jump about with them.
    const { w, h, foot } = palm;
    const picture: Picture = { get: (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : pixels[y * w + x]) };
    stumps.set(key, (s = { picture, w, h, foot, top }));
  }
  return s;
}
/** Where a palm breaks, in ground pixels from its foot: where lightning strikes and the stump burns. */
export function breakOf(palm: Thing): { dx: number; dy: number } {
  const { top, foot } = stumpOf(palm, 'burnt');
  return { dx: top.x - foot.x, dy: top.y - foot.y };
}
const STUMP_FX: Attach = { ...FLAME_GLOW, system: 'stump-fire' };
export function stumpThings(palm: Thing, ms: number): Thing[] {
  const { top, ...still } = stumpOf(palm, 'burnt'), stump: Thing = { ...palm, ...still };
  // The flame's bottom row on the break.
  const flame = flameOn(stump, { x: top.x, y: top.y - 1 }, ms);
  // The flame has its sparks, so the smoke above it hangs on the stump.
  return [{ ...stump, fx: { x: top.x, y: top.y - 7, system: 'smoke' } }, { ...flame, fx: STUMP_FX }];
}

/** The stump of a palm cut down. */
export function cutStump(palm: Thing): Thing {
  const { top: _, ...still } = stumpOf(palm, 'cut');
  return { ...palm, ...still };
}

/** A cut palm's fall, in ms from the cut: it starts to tip, hits the ground and is gone. */
const FALL = { tips: 150, lands: 1050 };
/** The top of a palm cut down, tipping over to one side of the screen (`side` 1 right, -1 left) until it hits the ground. */
export class Fall {
  private palm: Thing;
  private side: number;
  private start: number;
  private shown: { angle: number; thing: Thing } | null = null;
  private burst = 0;
  constructor(palm: Thing, side: number, start: number) {
    this.palm = palm;
    this.side = side;
    this.start = start;
  }

  done(ms: number): boolean { return ms - this.start >= FALL.lands; }

  /** The falling top; its picture changes some 16 times a second, as the other drawn motions do. */
  thing(ms: number): Thing {
    const { palm, side } = this, { top, foot } = stumpOf(palm, 'cut');
    const k = Math.min(1, Math.max(0, Math.floor((ms - this.start - FALL.tips) / 60) * 60 / (FALL.lands - FALL.tips)));
    // Slowly at first, then faster and faster; a leaning trunk has less far to go to one side, farther to the other.
    const lean = Math.atan2(palm.w / 2 - top.x, top.y - palm.h / 4) * side, angle = side * (Math.PI / 2 - lean) * k ** 2.5;
    if (this.shown?.angle === angle) return this.shown.thing;
    const r = Math.ceil(Math.hypot(palm.w, palm.h)), size = 2 * r + 1, cos = Math.cos(angle), sin = Math.sin(angle);
    const pixels = Array.from({ length: size * size }, (_, p) => {
      const x = (p % size) - r, y = Math.floor(p / size) - r;
      const px = Math.round(top.x + x * cos + y * sin), py = Math.round(top.y - x * sin + y * cos);
      const c = px >= 0 && px < palm.w && py >= 0 && py < top.y ? palm.picture.get(px, py) : null;
      return c === SHADOW ? null : c;
    });
    const picture: Picture = { get: (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? null : pixels[y * size + x]) };
    // Its cut end comes down from the stump to the ground.
    const thing: Thing = { spot: palm.spot, picture, w: size, h: size, foot: { x: r + foot.x - top.x, y: r + Math.round((foot.y - top.y) * (1 - k * 0.7)) } };
    this.shown = { angle, thing };
    return thing;
  }

  /** The bits thrown since last asked, `at` the palm's foot on the ground image: splinters at the cut, and with leaves as it breaks up on the ground. */
  bursts(at: { x: number; y: number }, ms: number): Burst[] {
    const { top, foot } = stumpOf(this.palm, 'cut'), t = ms - this.start, out: Burst[] = [];
    const length = top.y * this.side, wood = [PALETTE.wood.light, PALETTE.wood.base, PALETTE.wood.shade, PALETTE.bark.shade], leaves = [PALETTE.leaf.base, PALETTE.leaf.shade];
    const along = (k: number, colors: string[], n: number) => out.push(new Burst({ x: at.x + length * k, y: at.y - 4 }, at.y, ms, colors, n, 4));
    if (this.burst < 1) this.burst = 1, out.push(new Burst({ x: at.x + top.x - foot.x, y: at.y + top.y - foot.y }, at.y, ms, wood, 24, 4));
    if (this.burst < 2 && t >= FALL.lands) this.burst = 2, along(0.2, wood, 10), along(0.5, wood, 10), along(0.8, leaves, 30);
    return out;
  }
}

// ------------------------------------------------------------------ the strike

type Image = { data: Uint8ClampedArray; width: number; height: number };
type Rect = { x: number; y: number };
/** Moves a pixel of the view toward a colour, given in ground pixels; drawn over everything, glowing or not. */
function dot(image: Image, view: Rect, gx: number, gy: number, c: number[], k = 1): void {
  const x = Math.round(gx - view.x), y = Math.round(gy - view.y);
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const o = (y * image.width + x) * 4;
  for (let n = 0; n < 3; n++) image.data[o + n] += (c[n] - image.data[o + n]) * k;
}

const WHITE = rgb('#ffffff');
const HALO = rgb('#bcd4ff');
const SOOT = rgb('#000000');
/** How long the bolt shows, in ms: on, a flicker off, on again, as the flash does. */
const BOLT = [[0, 100], [150, 320]];

interface Bit { x: number; y: number; vx: number; vy: number; floor: number; life: number }

/**
 * Lightning striking a palm: a jagged white bolt from the sky down to where it breaks, and the
 * crown bursting into black bits that fly out fast and are gone in a moment. All in ground pixels,
 * worked out from the time since the strike, so nothing needs stepping.
 */
export class Strike {
  private bolt: { x: number; y: number }[][] = [];
  private bits: Bit[] = [];
  private start: number;
  // Plain fields, not parameter properties, so the tests can load this file.
  constructor(hit: { x: number; y: number }, ground: number, start: number) {
    this.start = start;
    // The main stroke from far above, zigzagging, and two short forks off it.
    const main = [{ ...hit }];
    let { x, y } = hit;
    const drift = (Math.random() - 0.5) * 0.8;
    while (y > hit.y - 700) {
      y -= 4 + Math.random() * 6;
      x += (Math.random() - 0.5) * 9 + drift * 6;
      main.push({ x, y });
    }
    this.bolt.push(main);
    for (let f = 0; f < 2; f++) {
      const from = main[3 + Math.floor(Math.random() * 10)];
      const fork = [{ ...from }];
      const side = Math.random() < 0.5 ? -1 : 1;
      for (let n = 0, fx = from.x, fy = from.y; n < 4; n++) fork.push({ x: (fx += side * (3 + Math.random() * 5)), y: (fy += 3 + Math.random() * 5) });
      this.bolt.push(fork);
    }
    for (let n = 0; n < 40; n++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 90;
      this.bits.push({ x: hit.x, y: hit.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, floor: ground + (Math.random() - 0.5) * 8, life: 0.25 + Math.random() * 0.35 });
    }
  }

  done(ms: number): boolean { return ms - this.start > 700; }

  /** Draws the bits and the bolt over the finished, lit picture. */
  draw(image: Image, view: Rect, ms: number): void {
    const e = ms - this.start;
    const t = e / 1000;
    for (const b of this.bits) {
      if (t > b.life) continue;
      const y = Math.min(b.floor, b.y + b.vy * t + 200 * t * t);
      dot(image, view, b.x + b.vx * t, y, SOOT, 1 - t / b.life);
    }
    if (!BOLT.some(([a, z]) => e >= a && e < z)) return;
    for (const stroke of this.bolt) {
      for (let n = 1; n < stroke.length; n++) {
        const p = stroke[n - 1], q = stroke[n];
        const steps = Math.ceil(Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)));
        for (let k = 0; k <= steps; k++) {
          const x = p.x + ((q.x - p.x) * k) / steps, y = p.y + ((q.y - p.y) * k) / steps;
          dot(image, view, x - 1, y, HALO, 0.5);
          dot(image, view, x + 1, y, HALO, 0.5);
          dot(image, view, x, y, WHITE);
        }
      }
    }
  }
}

/**
 * Bits bursting from a point, flying out and up, falling back to the ground and fading: splinters of the crate
 * smashed, each a line `long` pixels long, tumbling as it flies. In ground pixels, worked out from the time since the start.
 */
export class Burst {
  private bits: (Bit & { c: number[] })[] = [];
  private start: number;
  private long: number;
  constructor(at: { x: number; y: number }, ground: number, start: number, colors: string[], n = 24, long = 1) {
    this.long = long;
    this.start = start;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = 20 + Math.random() * 45;
      this.bits.push({
        x: at.x + (Math.random() - 0.5) * 6, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 45 - Math.random() * 30,
        floor: ground + (Math.random() - 0.5) * 6, life: 0.5 + Math.random() * 0.5, c: rgb(colors[k % colors.length]),
      });
    }
  }

  done(ms: number): boolean { return ms - this.start > 1000; }

  draw(image: Image, view: Rect, ms: number): void {
    const t = (ms - this.start) / 1000;
    for (const b of this.bits) {
      if (t > b.life) continue;
      const y = Math.min(b.floor, b.y + b.vy * t + 160 * t * t);
      const k = Math.min(1, 3 * (1 - t / b.life));
      // Lying still once down; each starts at an angle of its own.
      const turn = b.vx + (y < b.floor ? t * 9 : 0);
      for (let p = 0; p < this.long; p++) dot(image, view, b.x + b.vx * t + p * Math.cos(turn), y + p * Math.sin(turn), b.c, k);
    }
  }
}
