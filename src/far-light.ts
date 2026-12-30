// A light far out at sea in the first night on the first island: somebody swings a lantern to and fro, for a while, then it is gone.
// Nobody says a word about it (DESIGN.md, a mystery happens once). Who it may have been, the smuggler hints at on the next island.
import { rgb } from '@pixel/engine/world/ocean.ts';
import { DARK_AT } from './clock.ts';

/** When it shows, in game seconds of the first day, and how long it takes to come and go. */
const FROM = DARK_AT + 30, TO = FROM + 50, FADE = 4;
/** One swing to and fro, in seconds, and how far aside it goes, in pixels. */
const SWING_S = 3.2, SWING_PX = 3;

/** How bright it is now, 0 to 1. */
export function farLight(day: number, time: number): number {
  return day !== 1 ? 0 : Math.max(0, Math.min(1, (time - FROM) / FADE, (TO - time) / FADE));
}

const CORE = rgb('#fff6c8'), GLOW = rgb('#ec8132');
/** Draws it on the finished picture (`view`: its corner) at a ground pixel: a warm point, its glow, and a streak of it on the water. */
export function drawFarLight(image: { data: Uint8ClampedArray; width: number; height: number }, view: { x: number; y: number }, at: { x: number; y: number }, k: number, ms: number): void {
  const turn = Math.sin((ms / 1000 / SWING_S) * Math.PI * 2);
  const x0 = Math.round(at.x + turn * SWING_PX - view.x), y0 = Math.round(at.y - Math.abs(turn) - view.y);
  const dot = (x: number, y: number, c: number[], a: number) => {
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
    const o = (y * image.width + x) * 4;
    for (let n = 0; n < 3; n++) image.data[o + n] += (c[n] - image.data[o + n]) * a * k;
  };
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
    const d = Math.hypot(x, y);
    if (d > 0 && d <= 3) dot(x0 + x, y0 + y, GLOW, 0.5 / d);
  }
  dot(x0, y0, CORE, 1);
  dot(x0, y0 - 1, CORE, 0.7);
  // On the water below, broken by the waves.
  for (let n = 0; n < 5; n++) if ((n + Math.floor(ms / 400)) % 3) dot(x0 + ((n + Math.floor(ms / 700)) % 2), y0 + 6 + n * 2, GLOW, 0.4 - n * 0.07);
}
