/**
 * The game's palette: 64 slots, the same for the game, its pictures and the editors. Slot 0 is transparent; then pure white,
 * the darkest black, and 20 triples, each one hue in a light, a base and a shade tone stepping evenly darker (62 colours);
 * the last slot is the UI's faint `track` (ui/theme.ts). No two of the 62 are easy to confuse (OKLab distance at least 0.05,
 * but for the UI's paper and panel). Painting picks from these.
 *
 * The names the game used before (skinA, driftwood, flame, …) stay as aliases, so every picture, recipe and colour swap
 * that names them still works: each of their tones shows the nearest of the 63. `white` and `black` are the palette's own.
 */
export const WHITE = '#ffffff';
export const BLACK = '#261c1c';

/** The 20 triples, in the order the palette shows them. */
const TRIPLES = {
  neutral: { light: '#bfbfbf', base: '#808080', shade: '#5b5c61' },
  cool: { light: '#9da6b9', base: '#6c7486', shade: '#434a5b' },
  warm: { light: '#bead99', base: '#9a8878', shade: '#5f4f43' },
  cream: { light: '#f6ecd2', base: '#e9dcb9', shade: '#c1b881' },
  skin: { light: '#f8c9ae', base: '#e19f6a', shade: '#b28058' },
  tan: { light: '#d8c7a6', base: '#c49a6e', shade: '#866b31' },
  wood: { light: '#e5b292', base: '#a66f4a', shade: '#795239' },
  brown: { light: '#8a624d', base: '#6a3e2c', shade: '#3a2823' },
  red: { light: '#e19587', base: '#d04b32', shade: '#993435' },
  orange: { light: '#feba84', base: '#e5891d', shade: '#964f28' },
  yellow: { light: '#fde49e', base: '#e2b86d', shade: '#bb9342' },
  fire: { light: '#fdfbc1', base: '#eecd64', shade: '#f46c29' },
  grass: { light: '#cee799', base: '#a7c347', shade: '#8b9441' },
  leaf: { light: '#a9d494', base: '#6cae4e', shade: '#4f823e' },
  sage: { light: '#b1cdb1', base: '#8ba389', shade: '#477356' },
  green: { light: '#90bd93', base: '#2a9060', shade: '#2c5e40' },
  teal: { light: '#92d9d1', base: '#51b3aa', shade: '#5b847c' },
  blue: { light: '#99badd', base: '#4b93d5', shade: '#4c69a4' },
  navy: { light: '#868c9e', base: '#354173', shade: '#21243b' },
  pink: { light: '#f9bdc8', base: '#e383ae', shade: '#b1638f' },
} as const;
/** The old names, each tone shown as the nearest palette colour. Fire's stay within the fire triple, the face colours single. */
const ALIASES = {
  skinA: { light: '#f6ecd2', base: '#f8c9ae', shade: '#bead99' },
  skinB: { light: '#e9dcb9', base: '#e5b292', shade: '#c49a6e' },
  skinC: { light: '#d8c7a6', base: '#c49a6e', shade: '#a66f4a' },
  skinD: { light: '#bead99', base: '#a66f4a', shade: '#795239' },
  skinE: { light: '#c49a6e', base: '#6a3e2c', shade: '#6a3e2c' },
  hairBlack: { light: '#5b5c61', base: '#3a2823', shade: '#3a2823' },
  hairBrown: { light: '#a66f4a', base: '#795239', shade: '#6a3e2c' },
  hairBlond: { light: '#eecd64', base: '#e2b86d', shade: '#bb9342' },
  hairRed: { light: '#b28058', base: '#d04b32', shade: '#964f28' },
  hairGrey: { light: '#bfbfbf', base: '#9da6b9', shade: '#868c9e' },
  white: { light: '#ffffff', base: '#ffffff', shade: '#bfbfbf' },
  bone: { light: '#e9dcb9', base: '#d8c7a6', shade: '#c49a6e' },
  purple: { light: '#9da6b9', base: '#b1638f', shade: '#4c69a4' },
  straw: { light: '#fde49e', base: '#eecd64', shade: '#c49a6e' },
  grey: { light: '#bfbfbf', base: '#868c9e', shade: '#6c7486' },
  steel: { light: '#e9dcb9', base: '#bfbfbf', shade: '#868c9e' },
  black: { light: '#9a8878', base: '#261c1c', shade: '#261c1c' },
  jungle: { light: '#90bd93', base: '#477356', shade: '#2c5e40' },
  lime: { light: '#cee799', base: '#a7c347', shade: '#8b9441' },
  moss: { light: '#c1b881', base: '#8b9441', shade: '#866b31' },
  bark: { light: '#bead99', base: '#8a624d', shade: '#5f4f43' },
  stone: { light: '#d8c7a6', base: '#8ba389', shade: '#808080' },
  basalt: { light: '#bead99', base: '#5b5c61', shade: '#434a5b' },
  sandstone: { light: '#d8c7a6', base: '#e19f6a', shade: '#b28058' },
  driftwood: { light: '#d8c7a6', base: '#bead99', shade: '#9a8878' },
  piglet: { light: '#f8c9ae', base: '#f9bdc8', shade: '#c49a6e' },
  flame: { light: '#eecd64', base: '#f46c29', shade: '#f46c29' },
  flare: { light: '#eecd64', base: '#eecd64', shade: '#eecd64' },
  blaze: { light: '#fdfbc1', base: '#fdfbc1', shade: '#eecd64' },
  ink: { light: '#261c1c', base: '#261c1c', shade: '#261c1c' },
  mouth: { light: '#993435', base: '#993435', shade: '#993435' },
  tooth: { light: '#ffffff', base: '#ffffff', shade: '#ffffff' },
  blush: { light: '#e19587', base: '#e19587', shade: '#e19587' },
  cave: { light: '#99badd', base: '#434a5b', shade: '#21243b' },
} as const;

/** The colours lit for the dark: rocks in them are drawn back-lit (see flora's `growRock`). */
export const LIT_KEYS: ReadonlySet<string> = new Set(['cave']);

export type PaletteKey = keyof typeof TRIPLES | keyof typeof ALIASES;
/** The triples' names: what the palette shows and painting picks from. */
export const TRIPLE_KEYS = Object.keys(TRIPLES) as PaletteKey[];

/** The ground shadow colour of everything drawn, laid over the ground once wherever any shadow falls. */
export const SHADOW = '#2a1c3a38';
export type Tone = 'base' | 'shade' | 'light';

const rgbOf = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexFrom = (rgb: number[]): string => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: number[], b: number[], t: number): number[] => a.map((v, i) => v + (b[i] - v) * t);

// Shadows are the base darkened and pulled a little towards plum; highlights are the base
// lightened and pulled towards a warm cream. For colours a game adds of its own (src/content/palette.json).
const SHADOW_TINT = rgbOf('#74405f');
const LIGHT_TINT = rgbOf('#fff2c2');

/** A base colour's three tones by the ramp rule: for a game's own colours, which have no hand-set tones. */
export function ramp(hex: string): Record<Tone, string> {
  const base = rgbOf(hex);
  return {
    base: hex,
    shade: hexFrom(mix(base.map((v) => v * 0.84), SHADOW_TINT, 0.13)),
    light: hexFrom(mix(base.map((v) => v + (255 - v) * 0.3), LIGHT_TINT, 0.25)),
  };
}

// The triples first, so a colour shared with an alias reads back as the triple's (stamp.ts).
export const PALETTE = { ...TRIPLES, ...ALIASES } as Record<PaletteKey, Record<Tone, string>>;

export const PALETTE_KEYS = Object.keys(PALETTE) as PaletteKey[];
/** The face colours with one fixed meaning, and every other colour: the ones things can be painted in. */
export const FIXED_KEYS: PaletteKey[] = ['ink', 'mouth', 'tooth', 'blush'];
export const PAINT_KEYS = PALETTE_KEYS.filter((k) => !FIXED_KEYS.includes(k));
export const SKIN_KEYS: PaletteKey[] = ['skinA', 'skinB', 'skinC', 'skinD', 'skinE'];
export const HAIR_KEYS: PaletteKey[] = ['hairBlack', 'hairBrown', 'hairBlond', 'hairRed', 'hairGrey'];
/** Colours meant for animals only. They are left out of the clothing colour choices. */
export const ANIMAL_KEYS: PaletteKey[] = ['piglet'];
/** Colours meant for plants, rocks and driftwood. They are left out of the clothing colour choices too. */
export const PLANT_KEYS: PaletteKey[] = ['jungle', 'lime', 'moss', 'sage', 'bark', 'stone', 'basalt', 'sandstone', 'driftwood'];
/** Colours of fire. Left out of the clothing colour choices as well. */
export const FIRE_KEYS: PaletteKey[] = ['fire', 'flame', 'flare', 'blaze'];

/** One pixel of paint: a palette entry in one of its tones. */
export interface Cell {
  key: PaletteKey;
  shade: boolean;
  light?: boolean;
  /** Drawn see-through over what is already there, at this strength from 0 to 1: stubble. */
  mix?: number;
  /** Warmed a little towards the blush colour: ears and nose. */
  flush?: boolean;
}

/** How far ears and the nose are warmed towards the blush colour. */
const FLUSH = 0.3;

const flushed = new Map<string, string>();
export const hexOf = (cell: Cell): string => {
  const hex = PALETTE[cell.key][cell.shade ? 'shade' : cell.light ? 'light' : 'base'];
  if (!cell.flush) return hex;
  let out = flushed.get(hex);
  if (!out) flushed.set(hex, (out = hexFrom(mix(rgbOf(hex), rgbOf(PALETTE.blush.base), FLUSH))));
  return out;
};

const lighter = new Map<string, string>(Object.values(PALETTE).flatMap((r) => (r.light !== r.base ? [[r.light, r.base] as const] : [])));
const darkerCache = new Map<string, string>();
/** The next tone down a colour's ramp: a highlight becomes its base, a base its shade, a shade darker still. */
export function darker(hex: string): string {
  let out = darkerCache.get(hex);
  if (!out) darkerCache.set(hex, (out = lighter.get(hex) ?? ramp(hex).shade));
  return out;
}
