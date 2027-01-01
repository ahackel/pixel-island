// The look of the sea: colours and motion.
// The world reads `ocean` every frame.

export interface Ocean {
  /** Water from the shore out to deep sea; the shallow end mixes with the sand floor. */
  shore: string;
  shallow: string;
  middle: string;
  open: string;
  deep: string;
  /** Wave lines on the coast. */
  wave: string;
  waveReach: number; // levels deep where crests rise
  wavePeriod: number; // seconds from rising to breaking
  waves: number; // crests on the way in at once
  /** Wavelets on the open sea, in the wave colour: they fade in and out. */
  rippleOpacity: number; // how much a wavelet covers the water under it
  ripples: number; // share of places with a wavelet
  rippleLength: number; // longest wavelet crest, pixels
  drift: number; // pixels a second down the screen
  glints: number; // share of places that blink
}

/** The sea as tuned in the scene editor; it is fixed now, so it is no longer kept per device. */
export const ocean: Ocean = {
  shore: '#a6f7e4',
  shallow: '#3fe3e0',
  middle: '#1fbfe6',
  open: '#2f6599',
  deep: '#316392',
  wave: '#ffffff',
  waveReach: 1.4,
  wavePeriod: 4.8,
  waves: 2,
  rippleOpacity: 0.5,
  ripples: 0.3,
  rippleLength: 4.5,
  drift: 2.5,
  glints: 0.05,
};

/**
 * How many wave periods have gone by and how far the wavelets have drifted, at `ms`: added up as time passes, so that waves changing speed with the weather go on from where they are.
 * And the depth crests rise at, which follows `ocean.waveReach` no faster than half the speed they come in at, or they would be seen to run back out.
 */
const sea = { ms: 0, periods: 0, drifted: 0, reach: ocean.waveReach };
export function seaAt(ms: number): typeof sea {
  if (ms !== sea.ms) {
    const s = (ms - sea.ms) / 1000;
    sea.ms = ms;
    sea.periods += s / ocean.wavePeriod;
    sea.drifted += s * ocean.drift;
    const most = (0.5 * Math.abs(s) * sea.reach) / ocean.wavePeriod;
    sea.reach += Math.min(most, Math.max(-most, ocean.waveReach - sea.reach));
  }
  return sea;
}

export type OceanColor = { [K in keyof Ocean]: Ocean[K] extends string ? K : never }[keyof Ocean];
/** The colours that are baked into the ground picture; changing one means redrawing it. */
export const WATER_COLORS: OceanColor[] = ['shore', 'shallow', 'middle', 'open', 'deep'];

export const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));

/** A number 0 to 1 for a spot and a seed. */
export const mix = (a: number, b: number, k: number) => ((Math.imul(a * 7 + k, 73856093) ^ Math.imul(b * 13 + k, 19349663)) >>> 0) % 1000 / 1000;

/**
 * Smooth noise 0 to 1 over a grid one unit across, a different field for each seed; it repeats every
 * `wx` + 1 and `wy` + 1 units, where those are given (each a power of two less one).
 */
export function noiseAt(x: number, y: number, seed: number, wx = -1, wy = -1): number {
  // Written out rather than with small helpers: it runs for every shore pixel of every water frame.
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = ix & wx, x1 = (ix + 1) & wx, y0 = iy & wy, y1 = (iy + 1) & wy;
  const a = mix(x0, y0, seed), b = mix(x1, y0, seed), c = mix(x0, y1, seed), e = mix(x1, y1, seed);
  const top = a + (b - a) * u;
  const bottom = c + (e - c) * u;
  return top + (bottom - top) * v;
}
