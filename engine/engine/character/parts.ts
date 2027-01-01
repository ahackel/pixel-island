// The one table the wardrobe (wardrobe.ts) runs on: every part of a character, the things it can be given and the paints it
// takes. A new kind of thing is one entry in `partsOf`; a newly painted garment needs nothing here at all.
import { BROWS, EYE_COLORS, EYE_SHAPES, GLASSES_COLORS, GLASSES_STYLES, NOSES, type FaceOptions } from './base.ts';
import { CATALOG, CLOTH_KEYS, entryById } from './catalog.ts';
import { HAIR_COLORS, type State } from './character.ts';
import { ACCENT_KEY, ownSleeves, SLEEVE_SHORT, SLEEVES } from './garments.ts';
import { DRESSED, dye, forSale, hangingColor, pieceOn, trimFor, wearPiece, type Dressed, type Piece, type Slot } from './outfit.ts';
import { CROPS, say, type Playing } from './pictures.ts';
import { SKIN_KEYS, type PaletteKey } from '../core/palette.ts';
import type { Rect } from '../../shared/pixels.ts';

/** Something to give a character: a piece hangs there itself, anything else is a photo of them with it. `act`: not for them, only how they are shown. */
export interface Thing { id: string; name: string; piece?: Piece; set?(s: State): void; on(s: State): boolean; act?: Partial<Playing> }
/** Where a photo shows it, if not where its part does; `near`: twice as big. */
interface Shown { crop?: Rect; near?: true }
/** One choice: exactly one of its things is on. */
export interface Group extends Shown { name: string; things: Thing[] }
/** `bare`: only seen undressed. */
export interface Paint extends Shown { bare?: true; name: string; all: readonly PaletteKey[]; get(s: State): PaletteKey; set(s: State, k: PaletteKey): void }
export interface Part {
  id: string; name: string; crop: Rect; icon?: string; slot?: Slot;
  /** What there is to choose, one after the other, never two in one. */
  groups(s: State): Group[];
  paints(s: State): Paint[];
}
/** What an editor adds: parts of its own, and names for pieces the texts here have none for. */
export interface Extras { parts: Part[]; nameOf(id: string): string }

export const give = (s: State, t: Thing) => (t.piece ? wearPiece(s, t.piece) : t.set?.(s));

/** How each garment hangs when nobody wears it: as it was last worn, at first in a colour of its own (`hangingColor`). */
export const hanging = new Map<string, Piece>();
const hung = (slot: Slot, id: string): Piece => {
  let p = hanging.get(id);
  if (!p) {
    const s = { colors: {}, worn: { [slot]: id } } as unknown as State;
    // A job's clothes are its own.
    if ((DRESSED as readonly string[]).includes(slot) && !id.startsWith('job-') && !entryById(id)?.costume) dye(s, slot as Dressed, hangingColor(slot as Dressed, id));
    hanging.set(id, (p = pieceOn(slot === 'hair' ? { ...s, hair: id } : s, slot)!));
  }
  return p;
};

// ------------------------------------------------------------------ building blocks

const named = (key: string, id: string, or = id) => { const k = `${key}.${id}`, text = say(k); return text === k ? or : text; };
/** The piece worn, cut in every way there is. */
const cuts = (slot: 'top' | 'bottom', s: State): Group[] => {
  const p = pieceOn(s, slot), own = entryById(p?.id)?.item.parts;
  if (!p || own?.length === undefined) return [];
  const length = p.cut?.length ?? own.length, sleeves = p.cut?.sleeves ?? ownSleeves(own.set);
  const cut = (id: string, name: string, c: Piece['cut'], on: boolean): Thing => ({ id, name, piece: { ...p, cut: { ...p.cut, ...c } }, on: () => on });
  const lengths = (slot === 'top' ? [0, SLEEVE_SHORT, 1] : [0.3, 0.5, 0.7, 1]).map((l) => cut(`length-${l}`, named(slot === 'top' ? 'char.sleeves' : 'char.length', String(l)), { length: l }, l === length));
  return [
    { name: slot === 'top' ? say('char.sleeves') : say('char.length'), things: lengths },
    ...(slot === 'top' && length ? [{ name: say('char.sleeveStyle'), things: SLEEVES.map((v) => cut(`sleeves-${v}`, named('char.sleeveStyle', v), { sleeves: v }, v === sleeves)) }] : []),
  ];
};
/** A garment's colours: the trim follows by itself until it is given one of its own; what is all one colour stays so. */
const cloth = (slot: Dressed | 'tool') => (s: State): Paint[] => {
  const entry = entryById(s.worn[slot]), own = entry?.colors[0], trim = entry?.colors[1] ?? (entry?.item.parts ? ACCENT_KEY : undefined);
  if (!own) return [];
  const dress = slot === 'tool' ? null : slot, now = (x: State) => x.colors[slot]?.[own] ?? own, trimNow = (x: State) => (trim && x.colors[slot]?.[trim]) ?? entry?.colors[1] ?? now(x);
  return [
    { name: say('char.color'), all: CLOTH_KEYS, get: now, set: (x, k) => { if (dress && trimNow(x) === trimFor(now(x))) dye(x, dress, k); else { const old = x.colors[slot], plain = trim && old?.[trim] === now(x); x.colors[slot] = { ...old, [own]: k, ...(plain && { [trim]: k }) }; } } },
    ...(trim ? [{ name: say('char.trim'), all: CLOTH_KEYS, get: trimNow, set: (x: State, k: PaletteKey) => { x.colors[slot] = { ...x.colors[slot], [trim]: k }; } }] : []),
  ];
};
const photos = (name: string, things: [string, string, (s: State) => void, (s: State) => boolean][]): Group => ({ name, things: things.map(([id, label, set, on]) => ({ id: `${name}-${id}`, name: label, set, on })) });
const near = (g: Group): Group => ({ ...g, crop: CROPS.eyes, near: true });
/** One field of the face, a photo of the eyes for each value. */
const feature = <K extends keyof FaceOptions>(key: K, title: string, values: readonly FaceOptions[K][], or?: FaceOptions[K]): Group =>
  near(photos(say(title), values.map((v) => [String(v), named(title, String(v)), (s) => { s.face[key] = v; }, (s) => (s.face[key] ?? or) === v])));
/** Something there or not. */
const either = (id: string, crop: string, has: (s: State) => boolean, put: (s: State, on: boolean) => void): Group =>
  photos(crop, [['off', say('char.none'), (s) => put(s, false), (s) => !has(s)], [id, crop, (s) => put(s, true), has]]);

// ------------------------------------------------------------------ the table

/** Every part there is, named in the current language; for players, or with an editor's extras. */
export function partsOf(extras?: Extras): Part[] {
  /** Every piece for a slot; players get those with a star, and what they wear already. */
  const rack = (slot: Slot, now: State): Group => {
    const key = slot === 'hair' ? 'char.hairStyle' : `char.${slot}`;
    return { name: say(key), things: CATALOG.filter((e) => e.slot === slot && (extras || (!e.id.startsWith('job-') && forSale(e.id)) || pieceOn(now, slot)?.id === e.id)).map((e) => ({
      id: e.id, name: named(key, e.id, extras?.nameOf(e.id) ?? e.label), piece: hung(slot, e.id), on: (s) => pieceOn(s, slot)?.id === e.id,
    })) };
  };
  const garment = (slot: Dressed): Part => ({
    id: slot, slot, name: say(`char.${slot}`), crop: CROPS[slot], paints: cloth(slot),
    groups: (s) => [rack(slot, s), ...(slot === 'top' || slot === 'bottom' ? cuts(slot, s) : [])],
  });
  return [
    garment('hat'),
    {
      id: 'hair', slot: 'hair', name: say('char.hair'), crop: CROPS.hair, groups: (s) => [rack('hair', s)],
      paints: () => [{ name: say('char.color'), all: HAIR_COLORS, get: (s) => s.hairColor, set: (s, k) => { s.hairColor = k; } }],
    },
    {
      id: 'face', name: say('char.face'), crop: CROPS.face,
      groups: () => [
        feature('eyes', 'char.eyes', EYE_SHAPES), feature('brows', 'char.brows', BROWS), feature('nose', 'char.nose', NOSES, 'small'),
        either('freckles', say('char.freckles'), (s) => s.face.freckles, (s, on) => { s.face.freckles = on; }),
        either('gap', say('char.gap'), (s) => !!s.face.gap, (s, on) => { if (on) s.face.gap = true; else delete s.face.gap; }),
        near(either('lashes', say('char.lashes'), (s) => s.face.lashes, (s, on) => { s.face.lashes = on; })),
      ],
      paints: (s) => {
        // Small eyes are a pixel of ink, with no room for a colour.
        if (s.face.eyes === 'small') return [];
        const eyes = ['ink' as PaletteKey, ...EYE_COLORS.filter((c) => c !== null)];
        return [{ name: say('char.eyeColor'), crop: CROPS.eyes, near: true, all: eyes, get: (x) => x.face.eyeColor ?? ('ink' as PaletteKey), set: (x, k) => { x.face.eyeColor = k === 'ink' ? null : k; } }];
      },
    },
    {
      id: 'glasses', name: say('char.glasses'), crop: CROPS.face,
      groups: () => [photos(say('char.glasses'), [
        ['none', say('char.none'), (s) => { s.face.glasses = false; }, (s) => !s.face.glasses],
        ...GLASSES_STYLES.map((v, n): [string, string, (s: State) => void, (s: State) => boolean] => [v, v.startsWith('eyepatch-') ? say(`char.${v}`) : `${say('char.glasses')} ${n + 1}`,
          (s) => { s.face.glasses = true; s.face.glassesStyle = v; }, (s) => s.face.glasses && (s.face.glassesStyle ?? GLASSES_STYLES[0]) === v]),
      ])],
      paints: (s) => (s.face.glasses ? [{ name: say('char.color'), all: GLASSES_COLORS, get: (x) => x.face.glassesColor ?? ('black' as PaletteKey), set: (x, k) => { x.face.glassesColor = k; } }] : []),
    },
    {
      id: 'beard', slot: 'beard', name: say('char.beard'), crop: CROPS.beard, groups: (s) => [rack('beard', s)],
      paints: (s) => (s.worn.beard ? [{ name: say('char.color'), all: HAIR_COLORS, get: (x) => x.beardColor ?? x.hairColor, set: (x, k) => { x.beardColor = k === x.hairColor ? null : k; } }] : []),
    },
    garment('top'),
    garment('bottom'),
    garment('shoes'),
    {
      id: 'body', icon: 'body', name: say('char.body'), crop: CROPS.whole,
      groups: () => [
        photos(say('char.figure'), (['m', 'f'] as const).map((v) => [v, say(`char.figure.${v}`), (s) => { s.frame = v; }, (s) => s.frame === v])),
        ...(extras ? [either('skeleton', say('char.skeleton'), (s) => !!s.skeleton, (s, on) => { if (on) s.skeleton = true; else delete s.skeleton; })] : []),
      ],
      paints: () => [
        { name: say('char.skin'), crop: CROPS.face, all: SKIN_KEYS, get: (s) => s.skin, set: (s, k) => { s.skin = k; } },
        { name: say('char.underwear'), crop: CROPS.hips, bare: true, all: CLOTH_KEYS, get: (s) => s.underwear ?? 'cream', set: (s, k) => { s.underwear = k; } },
      ],
    },
    ...(extras ? [{ id: 'tool', slot: 'tool', icon: 'tool', name: say('char.tool'), crop: CROPS.whole, groups: (s) => [rack('tool', s)], paints: cloth('tool') } satisfies Part, ...extras.parts] : []),
  ];
}
