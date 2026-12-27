// Clothes put on, taken off and coloured, which of them players get, and the rules by which strangers (wardrobe.ts) are always
// well dressed: nine colours that go together, at most one bright piece in an outfit, and a trim that follows from the colour.
import { BROWS, EYE_COLORS, EYE_SHAPES, GLASSES_COLORS, GLASSES_STYLES, NOSES } from './base.ts';
import { OFFERED_BUILDS } from './body-sprites.ts';
import { CATALOG, entryById } from './catalog.ts';
import { ACCENT_KEY } from './garments.ts';
import type { Cut } from './old-clothes.ts';
import { HAIR_COLORS, setCut, type State, type WornSlot } from './character.ts';
import { readContent, writeContent } from '../core/content.ts';
import { HAIR_KEYS, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';

export const DRESSED = ['hat', 'top', 'bottom', 'shoes'] as const;
export type Dressed = (typeof DRESSED)[number];

/** The last is a very dark grey rather than black, so black is left for its shade. */
export const QUIET: PaletteKey[] = ['white', 'cream', 'navy', 'cool', 'hairBlack'];
export const BRIGHT: PaletteKey[] = ['red', 'green', 'teal', 'yellow'];
export const SHOP_COLORS: PaletteKey[] = [...QUIET, ...BRIGHT];
/** The colours clothes hang in, one piece after the other: quiet and bright in turn. */
const MIXED = QUIET.flatMap((q, n) => (BRIGHT[n] ? [q, BRIGHT[n]] : [q]));

/** Every piece for a slot but the jobs' clothes, which are never for sale. */
export const allPieces = (slot: string): string[] => CATALOG.filter((e) => e.slot === slot && !e.id.startsWith('job-')).map((e) => e.id);
/** The project's file of what players do not get (`{ "out": [ids] }`), starred away in the wardrobe tool: a new garment is for players by itself. No file: everything is. */
export const SHOP_FILE = 'shop.json';
const unsold = (): string[] => {
  const out = readContent<{ out?: unknown } | null>(SHOP_FILE, null)?.out;
  return Array.isArray(out) ? out.filter((id) => typeof id === 'string') : [];
};
/** Whether players get a garment. */
export const forSale = (id: string): boolean => !unsold().includes(id);
/** Gives players a garment or takes it away (in memory; its page saves it). */
export function sell(id: string, on: boolean): void {
  const out = unsold().filter((x) => x !== id && entryById(x));
  if (!on) out.push(id);
  writeContent(SHOP_FILE, out.length ? { out: out.sort() } : null);
}
/** The pieces players get for a slot. */
export const piecesFor = (slot: string): string[] => { const out = unsold(); return allPieces(slot).filter((id) => !out.includes(id)); };
/** Every hair there is, null for bald. */
export const HAIRS: (string | null)[] = [...piecesFor('hair'), null];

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
  takeOff(s, slot);
  s.worn[slot] = id;
  if (id && color) dye(s, slot, color);
}
/** The colour a piece hangs in until someone wears it; a costume's is its own. */
export function hangingColor(slot: Dressed, id: string): PaletteKey {
  const entry = entryById(id);
  return entry?.costume ? entry.colors[0] : MIXED[Math.max(0, allPieces(slot).indexOf(id)) % MIXED.length];
}

export type Slot = WornSlot | 'hair';
/** Something worn, by itself and just as it is worn: its colours and cut. */
export interface Piece { slot: Slot; id: string; colors?: State['colors'][WornSlot]; cut?: Cut }
export function pieceOn(s: State, slot: Slot): Piece | null {
  if (slot === 'hair') return s.hair ? { slot, id: s.hair } : null;
  const id = s.worn[slot], colors = s.colors[slot], cut = slot === 'top' || slot === 'bottom' ? s.cut?.[slot] : undefined;
  return id ? structuredClone({ slot, id, ...(colors && { colors }), ...(cut && { cut }) }) : null;
}
export function takeOff(s: State, slot: Slot): void {
  if (slot === 'hair') { s.hair = null; return; }
  s.worn[slot] = null;
  delete s.colors[slot];
  if (slot === 'top' || slot === 'bottom') setCut(s, slot, undefined);
}
/** Puts a piece on just as it is. */
export function wearPiece(s: State, p: Piece): void {
  takeOff(s, p.slot);
  if (p.slot === 'hair') { s.hair = p.id; return; }
  s.worn[p.slot] = p.id;
  if (p.colors) s.colors[p.slot] = { ...p.colors };
  if (p.slot === 'top' || p.slot === 'bottom') setCut(s, p.slot, p.cut);
}

/**
 * Makes `s` someone new: any body and face, dressed by the rules above, with nothing in hand. Rolled, a woman has no beard
 * and a man wears no skirt while there are trousers; chosen by hand, anyone may have either.
 */
export function rollOutfit(s: State, random: () => number = Math.random): void {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  s.skin = pick(SKIN_KEYS);
  s.build = pick(OFFERED_BUILDS);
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
    const sold = piecesFor(slot).filter((id) => !entryById(id)?.costume), trousers = sold.filter((id) => id === 'bottom-trousers');
    const pieces = slot === 'bottom' && s.frame === 'm' && trousers.length ? trousers : sold;
    putOn(s, slot, bare ? null : pick(pieces) ?? null, pick(slot === bright ? BRIGHT : QUIET));
  }
}
