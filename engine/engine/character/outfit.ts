// The shop's rules for good-looking clothes (shop.ts), so nothing has to be put together by hand: eight colours that go
// together, at most one bright piece in an outfit, and a trim that follows from the colour.
import { BROWS, EYE_COLORS, EYE_SHAPES, GLASSES_COLORS, GLASSES_STYLES, HAIR_STYLES, NOSES } from './base.ts';
import { CATALOG, entryById } from './catalog.ts';
import { ACCENT_KEY, SLEEVE_SHORT } from './garments.ts';
import { HAIR_COLORS, setCut, type State } from './character.ts';
import { HAIR_KEYS, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';

export const DRESSED = ['hat', 'top', 'bottom', 'shoes'] as const;
export type Dressed = (typeof DRESSED)[number];

export const QUIET: PaletteKey[] = ['white', 'cream', 'navy', 'cool'];
export const BRIGHT: PaletteKey[] = ['red', 'green', 'teal', 'yellow'];
export const SHOP_COLORS: PaletteKey[] = [...QUIET, ...BRIGHT];
/** The colours a rack hangs in, one piece after the other: quiet and bright in turn. */
const MIXED = QUIET.flatMap((q, n) => [q, BRIGHT[n]]);

/** The pieces the shop has for a slot; the jobs' clothes are not for sale. */
export const piecesFor = (slot: string): string[] => CATALOG.filter((e) => e.slot === slot && !e.id.startsWith('job-')).map((e) => e.id);
/** Every hair there is: painted by rule or from the catalogue, null for bald. */
export const HAIRS: (string | null)[] = [...HAIR_STYLES.map((h) => h.id), ...piecesFor('hair'), null];
/** The builds the clothes are fitted to; the very slim one has no arm and leg pieces to fit them to yet. */
export const FITTED_BUILDS = ['slim', 'sturdy'];

/** The trim that goes with a colour: dark on light pieces, light on dark ones. */
export const trimFor = (color: PaletteKey): PaletteKey => (['white', 'cream', 'yellow'].includes(color) ? 'navy' : 'cream');

/** The colour of the piece worn in a slot, or null for none. */
export function colorOf(s: State, slot: Dressed): PaletteKey | null {
  const own = entryById(s.worn[slot])?.colors[0];
  return own ? s.colors[slot]?.[own] ?? own : null;
}
/** Colours the piece worn in a slot, with the trim that goes with it. */
export function dye(s: State, slot: Dressed, color: PaletteKey): void {
  const entry = entryById(s.worn[slot]);
  if (entry?.colors[0]) s.colors[slot] = { [entry.colors[0]]: color, [entry.colors[1] ?? ACCENT_KEY]: trimFor(color) };
}
/** Puts a piece on in a colour, in its own cut; null takes off what is worn there. */
export function putOn(s: State, slot: Dressed, id: string | null, color?: PaletteKey): void {
  s.worn[slot] = id;
  delete s.colors[slot];
  if (slot === 'top' || slot === 'bottom') setCut(s, slot, undefined);
  if (id && color) dye(s, slot, color);
}
/** Whether anything worn but in `slot` is bright. */
const brightBeside = (s: State, slot: Dressed) => DRESSED.some((d) => d !== slot && BRIGHT.includes(colorOf(s, d)!));
/** The colour a piece hangs in on its rack: one that suits what else is worn, the same while that stays the same. */
export function hangingColor(s: State, slot: Dressed, id: string): PaletteKey {
  const n = piecesFor(slot).indexOf(id), colors = brightBeside(s, slot) ? QUIET : MIXED;
  return colors[Math.max(0, n) % colors.length];
}

const LENGTHS = { top: [0, SLEEVE_SHORT, 1], bottom: [0.3, 0.5, 0.7, 1] };
/** How long the sleeves or legs worn are, 0 to 1; undefined where there is nothing to shorten. */
export const lengthOf = (s: State, slot: 'top' | 'bottom'): number | undefined => s.cut?.[slot]?.length ?? entryById(s.worn[slot])?.item.parts?.length;
/** The next length: longer by a step, then the shortest again. */
export function nextLength(s: State, slot: 'top' | 'bottom'): void {
  const now = lengthOf(s, slot);
  if (now === undefined) return;
  const length = LENGTHS[slot].find((l) => l > now + 0.01) ?? LENGTHS[slot][0];
  const { length: _, ...rest } = s.cut?.[slot] ?? {};
  setCut(s, slot, length === entryById(s.worn[slot])?.item.parts?.length ? rest : { ...rest, length });
}

/**
 * Makes `s` someone new: any body and face, dressed by the rules above, with nothing in hand. Rolled, a woman has no beard
 * and a man wears no skirt; chosen by hand, anyone may have either.
 */
export function rollOutfit(s: State, random: () => number = Math.random): void {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  s.skin = pick(SKIN_KEYS);
  s.build = pick(FITTED_BUILDS);
  s.frame = pick(['m', 'f'] as const);
  s.face = {
    ...s.face, eyes: pick(EYE_SHAPES), eyeColor: pick(EYE_COLORS), brows: pick(BROWS), nose: pick(NOSES),
    freckles: random() < 0.25, glasses: random() < 0.15, glassesStyle: pick(GLASSES_STYLES), glassesColor: pick(GLASSES_COLORS),
  };
  s.hair = random() < 0.08 ? null : pick(HAIRS);
  // Mostly a hair colour, now and then a dyed one.
  s.hairColor = pick(random() < 0.85 ? HAIR_COLORS.filter((c) => (HAIR_KEYS as readonly string[]).includes(c)) : HAIR_COLORS);
  s.beardColor = null;
  s.worn.beard = s.frame === 'm' && random() < 0.4 ? pick(piecesFor('beard')) : null;
  s.worn.tool = null;
  delete s.colors.tool;
  delete s.underwear;
  delete s.skeleton;
  const bright = pick(DRESSED);
  for (const slot of DRESSED) {
    const bare = random() < (slot === 'hat' ? 0.4 : slot === 'shoes' ? 0.3 : 0);
    const pieces = piecesFor(slot).filter((id) => slot !== 'bottom' || s.frame === 'f' || id === 'bottom-trousers');
    putOn(s, slot, bare ? null : pick(pieces), pick(slot === bright ? BRIGHT : QUIET));
  }
}
