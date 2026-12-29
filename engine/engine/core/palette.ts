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

/** Reserved, never drawn: painted in a character's sprite it is a shadow, showing what lies under it a tone darker (docs/image-spec.md, Cast shadows). */
export const CAST = '#4b00ff';

/** The 20 triples, in the order the palette shows them. */
const TRIPLES = {
  neutral: { light: '#bfbfbf', base: '#808080', shade: '#5b5c61' },
  cool: { light: '#9ca5b8', base: '#6c7486', shade: '#464e5e' },
  warm: { light: '#c0ab94', base: '#9b8d81', shade: '#5f4f43' },
  cream: { light: '#f6ecd2', base: '#e9dcb9', shade: '#cdbc7e' },
  skin: { light: '#ffcaa6', base: '#dea46a', shade: '#ae7c51' },
  tan: { light: '#e4cb93', base: '#c59a6c', shade: '#8b6b36' },
  wood: { light: '#e4b38f', base: '#a16c50', shade: '#7d5139' },
  brown: { light: '#7e6453', base: '#6b3f28', shade: '#3c2f2c' },
  red: { light: '#e19584', base: '#d04b32', shade: '#9e3b38' },
  orange: { light: '#feba7f', base: '#ec8132', shade: '#945831' },
  yellow: { light: '#f6e4b4', base: '#eac057', shade: '#b99442' },
  grass: { light: '#d9db86', base: '#9fc452', shade: '#8a9648' },
  leaf: { light: '#a9d494', base: '#6cae4e', shade: '#4f823d' },
  sage: { light: '#b1cdb1', base: '#93a08b', shade: '#3c754e' },
  green: { light: '#8ebd95', base: '#2a9060', shade: '#2c5e40' },
  teal: { light: '#92d9d1', base: '#51b3aa', shade: '#5b857a' },
  blue: { light: '#9abbe1', base: '#4a93d5', shade: '#456ba3' },
  navy: { light: '#7f89a2', base: '#344172', shade: '#21243d' },
  pink: { light: '#f8bdcb', base: '#e383ae', shade: '#b3618a' },
  purple: { light: '#c3a6e0', base: '#8a5ec1', shade: '#6e4691' },
} as const;
/** The old names, each tone shown as the nearest palette colour, the face colours single. */
const ALIASES = {
  skinA: { light: '#f6ecd2', base: '#ffcaa6', shade: '#e4b38f' },
  skinB: { light: '#e9dcb9', base: '#e4b38f', shade: '#c59a6c' },
  skinC: { light: '#ffcaa6', base: '#dea46a', shade: '#ae7c51' },
  skinD: { light: '#c0ab94', base: '#a16c50', shade: '#7d5139' },
  skinE: { light: '#c59a6c', base: '#6b3f28', shade: '#3c2f2c' },
  skinOlive: { light: '#e4cb93', base: '#c59a6c', shade: '#8b6b36' },
  skinBronze: { light: '#dea46a', base: '#ae7c51', shade: '#7d5139' },
  skinUmber: { light: '#a16c50', base: '#7d5139', shade: '#6b3f28' },
  skinEbony: { light: '#7e6453', base: '#5f4f43', shade: '#3c2f2c' },
  hairBlack: { light: '#5b5c61', base: '#3c2f2c', shade: '#261c1c' },
  hairBrown: { light: '#a16c50', base: '#7d5139', shade: '#6b3f28' },
  hairBlond: { light: '#f6e4b4', base: '#eac057', shade: '#b99442' },
  hairRed: { light: '#ec8132', base: '#d04b32', shade: '#9e3b38' },
  hairGrey: { light: '#bfbfbf', base: '#808080', shade: '#5b5c61' },
  hairDarkBrown: { light: '#7e6453', base: '#6b3f28', shade: '#3c2f2c' },
  hairLightBrown: { light: '#e4b38f', base: '#a16c50', shade: '#7d5139' },
  hairDarkBlond: { light: '#e4cb93', base: '#c59a6c', shade: '#8b6b36' },
  hairPlatinum: { light: '#f6ecd2', base: '#e9dcb9', shade: '#cdbc7e' },
  hairGinger: { light: '#feba7f', base: '#ec8132', shade: '#945831' },
  hairAuburn: { light: '#d04b32', base: '#9e3b38', shade: '#6b3f28' },
  hairSilver: { light: '#ffffff', base: '#bfbfbf', shade: '#808080' },
  white: { light: '#ffffff', base: '#ffffff', shade: '#bfbfbf' },
  bone: { light: '#e9dcb9', base: '#e4cb93', shade: '#c59a6c' },
  straw: { light: '#f6e4b4', base: '#eac057', shade: '#c59a6c' },
  grey: { light: '#bfbfbf', base: '#7f89a2', shade: '#6c7486' },
  steel: { light: '#e9dcb9', base: '#bfbfbf', shade: '#7f89a2' },
  black: { light: '#9b8d81', base: '#261c1c', shade: '#261c1c' },
  jungle: { light: '#8ebd95', base: '#3c754e', shade: '#2c5e40' },
  lime: { light: '#d9db86', base: '#9fc452', shade: '#8a9648' },
  moss: { light: '#cdbc7e', base: '#8a9648', shade: '#8b6b36' },
  bark: { light: '#c0ab94', base: '#7e6453', shade: '#5f4f43' },
  stone: { light: '#e4cb93', base: '#93a08b', shade: '#808080' },
  basalt: { light: '#c0ab94', base: '#5b5c61', shade: '#464e5e' },
  sandstone: { light: '#e4cb93', base: '#dea46a', shade: '#ae7c51' },
  driftwood: { light: '#e4cb93', base: '#c0ab94', shade: '#9b8d81' },
  piglet: { light: '#ffcaa6', base: '#f8bdcb', shade: '#c59a6c' },
  fire: { light: '#f6ecd2', base: '#eac057', shade: '#ec8132' },
  flame: { light: '#eac057', base: '#ec8132', shade: '#ec8132' },
  flare: { light: '#eac057', base: '#eac057', shade: '#eac057' },
  blaze: { light: '#f6ecd2', base: '#f6ecd2', shade: '#eac057' },
  ink: { light: '#261c1c', base: '#261c1c', shade: '#261c1c' },
  mouth: { light: '#9e3b38', base: '#9e3b38', shade: '#9e3b38' },
  tooth: { light: '#ffffff', base: '#ffffff', shade: '#ffffff' },
  blush: { light: '#e19584', base: '#e19584', shade: '#e19584' },
  cave: { light: '#9abbe1', base: '#464e5e', shade: '#21243d' },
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

/** A colour with light of another on it, `amount` from 0 (none) to 1: the rim light (puppet.ts `rimOn`). */
export const litBy = (hex: string, light: number[], amount: number): string => hexFrom(mix(rgbOf(hex), light, amount));

// The triples first, so a colour shared with an alias reads back as the triple's (stamp.ts).
export const PALETTE = { ...TRIPLES, ...ALIASES } as Record<PaletteKey, Record<Tone, string>>;

export const PALETTE_KEYS = Object.keys(PALETTE) as PaletteKey[];
/** The face colours with one fixed meaning, and every other colour: the ones things can be painted in. */
export const FIXED_KEYS: PaletteKey[] = ['ink', 'mouth', 'tooth', 'blush'];
export const PAINT_KEYS = PALETTE_KEYS.filter((k) => !FIXED_KEYS.includes(k));
export const SKIN_KEYS: PaletteKey[] = ['skinA', 'skinB', 'skinC', 'skinOlive', 'skinBronze', 'skinD', 'skinUmber', 'skinE', 'skinEbony'];
export const HAIR_KEYS: PaletteKey[] = ['hairBlack', 'hairDarkBrown', 'hairBrown', 'hairLightBrown', 'hairDarkBlond', 'hairBlond', 'hairPlatinum', 'hairGinger', 'hairAuburn', 'hairGrey', 'hairSilver'];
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
  /** What a see-through cell lies over, where that is in the same stamp (an eye under a lens); else what is already drawn. */
  under?: Cell;
  /** A shadow falls on it: drawn a tone darker (`CAST`), in a face. */
  cast?: boolean;
  /** Warmed a little towards the blush colour: the nose. */
  flush?: boolean;
  /** Shown in this colour as it is, whatever the palette entry: a held thing's picture (items.ts heldItem). */
  hex?: string;
}

/** How far the nose is warmed towards the blush colour. */
const FLUSH = 0.3;

const flushed = new Map<string, string>();
export const hexOf = (cell: Cell): string => {
  if (cell.hex) return cell.hex;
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
