// Small helpers for painting faces of ground and walls: colours as numbers, a fast hash, wood's tones. The faces'
// materials themselves (stone, brick, mine, pavers, planks) are textures (textures.ts).

export type Rgb = [number, number, number];

/** A hash of integers to 0..1, fast enough to call per pixel. */
export function h01(seed: number, a: number, b = 0, c = 0): number {
  let x = Math.imul(seed | 0, 0x27d4eb2d) ^ Math.imul(a | 0, 0x165667b1) ^ Math.imul(b | 0, 0x9e3779b1) ^ Math.imul(c | 0, 0x85ebca77);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
}

/** Wood's tones, for the pieces drawn by shape: posts, rails, rungs, a door's frame. */
export const WOOD = { wood: rgbOf('#6b4b2e'), dark: rgbOf('#47311e'), light: rgbOf('#8c6a43') };

// ------------------------------------------------------------------ colours

export function rgbOf(s: string): Rgb {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const scale = (c: number[], k: number): Rgb => c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))) as Rgb;
export const mix = (a: number[], b: number[], t: number): Rgb => a.map((v, k) => Math.round(v + (b[k] - v) * t)) as Rgb;
