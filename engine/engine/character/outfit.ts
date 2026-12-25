// The shop's rules for good-looking clothes (shop.ts), so nothing has to be put together by hand: nine colours that go
// together, at most one bright piece in an outfit, and a trim that follows from the colour.
import { BROWS, EYE_COLORS, EYE_SHAPES, GLASSES_COLORS, GLASSES_STYLES, HAIR_STYLES, NOSES } from './base.ts';
import { CATALOG, entryById } from './catalog.ts';
import { ACCENT_KEY, SLEEVE_SHORT } from './garments.ts';
import type { Cut } from './old-clothes.ts';
import { HAIR_COLORS, setCut, type State } from './character.ts';
import { readContent, writeContent } from '../core/content.ts';
import { HAIR_KEYS, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';

export const DRESSED = ['hat', 'top', 'bottom', 'shoes'] as const;
export type Dressed = (typeof DRESSED)[number];

/** The last is a very dark grey rather than black, so black is left for its shade. */
export const QUIET: PaletteKey[] = ['white', 'cream', 'navy', 'cool', 'hairBlack'];
export const BRIGHT: PaletteKey[] = ['red', 'green', 'teal', 'yellow'];
export const SHOP_COLORS: PaletteKey[] = [...QUIET, ...BRIGHT];
/** The colours a rack hangs in, one piece after the other: quiet and bright in turn. */
const MIXED = QUIET.flatMap((q, n) => (BRIGHT[n] ? [q, BRIGHT[n]] : [q]));

/** Every piece for a slot but the jobs' clothes, which are never for sale. */
export const allPieces = (slot: string): string[] => CATALOG.filter((e) => e.slot === slot && !e.id.startsWith('job-')).map((e) => e.id);
/** The project's file of what the shop does not sell (`{ "out": [ids] }`), starred away in the wardrobe tool: a new garment is for sale by itself. No file: everything is. */
export const SHOP_FILE = 'shop.json';
const unsold = (): string[] => {
  const out = readContent<{ out?: unknown } | null>(SHOP_FILE, null)?.out;
  return Array.isArray(out) ? out.filter((id) => typeof id === 'string') : [];
};
/** Whether the shop sells a garment. */
export const forSale = (id: string): boolean => !unsold().includes(id);
/** Puts a garment in the shop or takes it out (in memory; its page saves it). */
export function sell(id: string, on: boolean): void {
  const out = unsold().filter((x) => x !== id && entryById(x));
  if (!on) out.push(id);
  writeContent(SHOP_FILE, out.length ? { out: out.sort() } : null);
}
/** The pieces the shop has for a slot. */
export const piecesFor = (slot: string): string[] => { const out = unsold(); return allPieces(slot).filter((id) => !out.includes(id)); };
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
/** The colour a piece hangs in on its rack: one that suits what else is worn, the same while that stays the same; a costume's is its own. */
export function hangingColor(s: State, slot: Dressed, id: string): PaletteKey {
  const entry = entryById(id);
  if (entry?.costume) return entry.colors[0];
  const n = allPieces(slot).indexOf(id), colors = brightBeside(s, slot) ? QUIET : MIXED;
  return colors[Math.max(0, n) % colors.length];
}

const LENGTHS = { top: [0, SLEEVE_SHORT, 1], bottom: [0.3, 0.5, 0.7, 1] };
/** How long the sleeves or legs worn are, 0 to 1; undefined where there is nothing to shorten. */
export const lengthOf = (s: State, slot: 'top' | 'bottom'): number | undefined => s.cut?.[slot]?.length ?? entryById(s.worn[slot])?.item.parts?.length;
/** The next length: longer by a step, then the shortest again. */
export function nextLength(s: State, slot: 'top' | 'bottom'): void {
  const now = lengthOf(s, slot);
  if (now !== undefined) setLength(s, slot, LENGTHS[slot].find((l) => l > now + 0.01) ?? LENGTHS[slot][0]);
}
/** The length there is nearest to `wish`. */
export function setLength(s: State, slot: 'top' | 'bottom', wish: number): void {
  if (lengthOf(s, slot) === undefined) return;
  const length = LENGTHS[slot].reduce((a, b) => (Math.abs(b - wish) < Math.abs(a - wish) ? b : a));
  const { length: _, ...rest } = s.cut?.[slot] ?? {};
  setCut(s, slot, length === entryById(s.worn[slot])?.item.parts?.length ? rest : { ...rest, length });
}

/** A garment by itself, as it is worn: its colours and cut. */
export interface Piece { slot: Dressed; id: string; colors?: State['colors'][Dressed]; cut?: Cut }
export function pieceOn(s: State, slot: Dressed): Piece | null {
  const id = s.worn[slot], cut = slot === 'top' || slot === 'bottom' ? s.cut?.[slot] : undefined;
  return id ? structuredClone({ slot, id, ...(s.colors[slot] && { colors: s.colors[slot] }), ...(cut && { cut }) }) : null;
}
/** Puts a garment on just as it is. */
export function wearPiece(s: State, p: Piece): void {
  putOn(s, p.slot, p.id);
  if (p.colors) s.colors[p.slot] = { ...p.colors };
  if (p.slot === 'top' || p.slot === 'bottom') setCut(s, p.slot, p.cut);
}

/** What hangs on one of the shop's hooks. `kept`: hung there by hand, so nothing that merely comes off takes its place. `turn`: the higher, the later it was hung. */
export interface Hung { piece: Piece; kept: boolean; turn: number }
export type Hooks = (Hung | null)[];
const samePiece = (a: Piece, b: Piece) => JSON.stringify(a) === JSON.stringify(b);
/** Hangs a garment on hook `at` by hand; or, without one, one that came off: on a free hook, else in place of the one that came off first. */
export function hang(hooks: Hooks, piece: Piece, at?: number): void {
  const turn = 1 + Math.max(0, ...hooks.map((h) => h?.turn ?? 0));
  if (at !== undefined) { hooks[at] = { piece, kept: true, turn }; return; }
  if (hooks.some((h) => h && samePiece(h.piece, piece))) return;
  let to = hooks.indexOf(null);
  if (to < 0) hooks.forEach((h, n) => { if (!h!.kept && (to < 0 || h!.turn < hooks[to]!.turn)) to = n; });
  if (to >= 0) hooks[to] = { piece, kept: false, turn };
}
/** Changes what is worn in a slot (null: nothing); what comes off goes on a hook, and what is put on hangs there no more, unless hung by hand. */
export function change(s: State, hooks: Hooks, slot: Dressed, piece: Piece | null): void {
  const off = pieceOn(s, slot);
  if (off && piece && samePiece(off, piece)) return;
  if (piece) {
    const from = hooks.findIndex((h) => h && !h.kept && samePiece(h.piece, piece));
    if (from >= 0) hooks[from] = null;
    wearPiece(s, piece);
  } else putOn(s, slot, null);
  if (off) hang(hooks, off);
}
/** Puts on what hangs on a hook, and what was worn on the hook instead. */
export function swapHook(s: State, hooks: Hooks, at: number): void {
  const hung = hooks[at];
  if (!hung) return;
  const off = pieceOn(s, hung.piece.slot);
  wearPiece(s, hung.piece);
  hooks[at] = off && { ...hung, piece: off };
}

/**
 * Makes `s` someone new: any body and face, dressed by the rules above, with nothing in hand. Rolled, a woman has no beard
 * and a man wears no skirt while the shop has trousers; chosen by hand, anyone may have either.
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
    const sold = piecesFor(slot).filter((id) => !entryById(id)?.costume), trousers = sold.filter((id) => id === 'bottom-trousers');
    const pieces = slot === 'bottom' && s.frame === 'm' && trousers.length ? trousers : sold;
    putOn(s, slot, bare ? null : pick(pieces) ?? null, pick(slot === bright ? BRIGHT : QUIET));
  }
}
