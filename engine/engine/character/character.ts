// A character as the wardrobe builds it, shared by the wardrobe and the scene editor: the
// choices a player makes, how they are checked when read back, how they turn into a look the
// puppet draws, and the list of characters saved in the project (characters.json).
import {
  BROWS, DEFAULT_FACE, EYE_COLORS, EYE_SHAPES, facesFor, GLASSES_COLORS, GLASSES_STYLES, MOODS, NOSES,
  type FaceOptions, type Mood,
} from './base.ts';
import { CATALOG, entryById, OLD_BEARDS, recolor, type Entry } from './catalog.ts';
import { HAIR_KEYS, PALETTE, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';
import { BUILDS, type Item, type Look, type Slot } from '../core/puppet.ts';
import { newId } from '../../shared/files.ts';
import { readContent, writeContent } from '../core/content.ts';
import { paintedHair } from './hair-sheet.ts';
import { ACCENT_KEY, SLEEVES } from './garments.ts';
import { OLD_BRIEFS, translated, type Cut } from './old-clothes.ts';
import { BONE, OFFERED_BUILDS } from './body-sprites.ts';

export { download, newId, pickFile } from '../../shared/files.ts';


export type WornSlot = Exclude<Slot, 'hair'>;
export const WORN_SLOTS: WornSlot[] = ['top', 'bottom', 'shoes', 'hat', 'beard', 'tool'];

/** The slots whose cut can be chosen. */
export const CUT_SLOTS = ['top', 'bottom'] as const;
export type CutSlot = (typeof CUT_SLOTS)[number];

export interface State {
  skin: PaletteKey;
  build: string;
  frame: 'm' | 'f';
  /** Decides the facial expression. The features under Face stay the same. */
  mood: Mood;
  face: FaceOptions;
  /** A hairstyle's catalogue id, or null for bald. */
  hair: string | null;
  hairColor: PaletteKey;
  /** The beard's own colour, or null to match the hair. */
  beardColor: PaletteKey | null;
  worn: Record<WornSlot, string | null>;
  /** Per slot: which of the item's own colours is replaced by which palette colour. */
  colors: Partial<Record<WornSlot, Partial<Record<PaletteKey, PaletteKey>>>>;
  /** How the top and the bottom are cut, where not as they come: sleeves of another length or another top's, longer or shorter legs. */
  cut?: Partial<Record<CutSlot, Cut>>;
  ground: string;
  /** The underwear's colour, shown where no top or no bottom is worn; missing keeps it as painted. */
  underwear?: PaletteKey;
  /** A skeleton: its own body sprites, a skull for a head. The rest of the character is worn as ever. */
  skeleton?: boolean;
}

export const HAIR_COLORS: PaletteKey[] = [...HAIR_KEYS, 'white', 'pink', 'teal', 'purple', 'blue'];
/** Hair colours no longer offered, read back as their nearest: the old tomato red as ginger. */
const OLD_HAIR: Partial<Record<string, PaletteKey>> = { hairRed: 'hairGinger' };
export const GROUNDS = [
  { id: 'sand', color: '#e9d9a0' },
  { id: 'grass', color: '#8fcf78' },
  { id: 'deck', color: '#c39a6b' },
  { id: 'shallows', color: '#7fd6d0' },
] as const;

const firstOf = (slot: Slot, match: RegExp) => CATALOG.find((e) => e.slot === slot && match.test(e.id))?.id ?? null;

export function defaultState(): State {
  return {
    skin: 'skinB',
    build: 'slim',
    frame: 'm',
    mood: 'happy',
    face: { ...DEFAULT_FACE },
    hair: 'short',
    hairColor: 'hairBrown',
    beardColor: null,
    worn: {
      top: firstOf('top', /top-plain/) ?? firstOf('top', /./),
      bottom: firstOf('bottom', /bottom-trousers/) ?? firstOf('bottom', /./),
      shoes: null,
      hat: firstOf('hat', /hat-floppy/),
      beard: null,
      tool: firstOf('tool', /sprite-spear-0/),
    },
    colors: {},
    ground: 'sand',
  };
}

/** What of `v` differs from `d`, field by field one level down (the face, what is worn), so a code keeps only what was chosen. */
function differing(v: Record<string, unknown>, d: Record<string, unknown>): Record<string, unknown> {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const nested = (a: unknown, b: unknown) => a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a);
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => !same(x, d[k]))
    .map(([k, x]) => [k, nested(x, d[k]) && k !== 'colors' ? differing(x as Record<string, unknown>, d[k] as Record<string, unknown>) : x]));
}
const piped = async (bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** A character as a code to copy and paste (`stateFromCode`): what differs from the default, as JSON deflated, in base64url. */
export async function characterCode(s: State): Promise<string> {
  const json = JSON.stringify(differing(s as unknown as Record<string, unknown>, defaultState() as unknown as Record<string, unknown>));
  const bytes = await piped(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** The character a code (`characterCode`) stands for, checked as a saved one is; null if it is no code at all. */
export async function stateFromCode(code: string): Promise<State | null> {
  try {
    const bytes = Uint8Array.from(atob(code.trim().replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const saved: unknown = JSON.parse(new TextDecoder().decode(await piped(bytes, new DecompressionStream('deflate-raw'))));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? cleanState(saved) : null;
  } catch {
    return null;
  }
}

/** A colour swap read back: palette colours only. */
const cleanSwap = (swap: unknown): Partial<Record<PaletteKey, PaletteKey>> =>
  Object.fromEntries(Object.entries(swap ?? {}).filter(([from, to]) => from in PALETTE && typeof to === 'string' && to in PALETTE));
/** A cut read back; undefined for none. */
function cleanCut(input: unknown): Cut | undefined {
  const { length, sleeves } = (input ?? {}) as Cut;
  const cut: Cut = { ...(typeof length === 'number' && length >= 0 && length <= 1 && { length }), ...(SLEEVES.includes(sleeves ?? '') && { sleeves }) };
  return Object.keys(cut).length ? cut : undefined;
}
/** Gives a slot's piece a cut, or its own for none. */
export function setCut(s: State, slot: CutSlot, cut: Cut | undefined): void {
  const next = { ...s.cut };
  if (cut && Object.keys(cut).length) next[slot] = { ...cut };
  else delete next[slot];
  if (Object.keys(next).length) s.cut = next;
  else delete s.cut;
}

/** A character from storage or a file, checked field by field; anything unknown keeps the default. */
export function cleanState(input: unknown): State {
  const state = defaultState();
  try {
    const saved = input as Partial<State> | null;
    if (!saved || typeof saved !== 'object') return state;
    if (saved.skin && SKIN_KEYS.includes(saved.skin)) state.skin = saved.skin;
    if (BUILDS.some((b) => b.id === saved.build)) state.build = saved.build!;
    if (saved.frame === 'm' || saved.frame === 'f') state.frame = saved.frame;
    if ((MOODS as readonly string[]).includes(saved.mood as string)) state.mood = saved.mood!;
    if (saved.hair === null || entryById(saved.hair)?.slot === 'hair') state.hair = saved.hair ?? null;
    if (saved.hairColor && saved.hairColor in PALETTE) state.hairColor = OLD_HAIR[saved.hairColor] ?? saved.hairColor;
    if (saved.beardColor && saved.beardColor in PALETTE) state.beardColor = OLD_HAIR[saved.beardColor] ?? saved.beardColor;
    // Older saves kept it as the bottom's colour while no bottom was worn.
    const under = saved.underwear ?? (saved.worn?.bottom ? undefined : saved.colors?.bottom?.white);
    if (under && under in PALETTE) state.underwear = under;
    const face = saved.face;
    if (face) {
      if ((EYE_SHAPES as readonly string[]).includes(face.eyes)) state.face.eyes = face.eyes;
      if (EYE_COLORS.includes(face.eyeColor)) state.face.eyeColor = face.eyeColor;
      if ((BROWS as readonly string[]).includes(face.brows)) state.face.brows = face.brows;
      if ((NOSES as readonly string[]).includes(face.nose ?? '')) state.face.nose = face.nose;
      for (const key of ['freckles', 'glasses', 'lashes'] as const) if (key in face) state.face[key] = !!face[key];
      if (face.glassesColor && GLASSES_COLORS.includes(face.glassesColor)) state.face.glassesColor = face.glassesColor;
      if (GLASSES_STYLES.includes(face.glassesStyle ?? '')) state.face.glassesStyle = face.glassesStyle;
    }
    for (const slot of CUT_SLOTS) setCut(state, slot, cleanCut(saved.cut?.[slot]));
    let dress: ReturnType<typeof translated>;
    for (const slot of WORN_SLOTS) {
      // A piece from before the clothes were made of parts, as what it is now.
      const old = translated(saved.worn?.[slot], cleanSwap(saved.colors?.[slot]));
      if (old && entryById(old.id)?.slot === slot) {
        state.worn[slot] = old.id;
        if (Object.keys(old.colors).length) state.colors[slot] = old.colors;
        if (slot === 'top' || slot === 'bottom') setCut(state, slot, old.cut);
        dress = old.skirt ? old : dress;
        continue;
      }
      if (slot === 'bottom' && saved.worn?.bottom === OLD_BRIEFS) {
        state.worn.bottom = null;
        state.underwear ??= cleanSwap(saved.colors?.bottom).cream ?? 'cream';
        continue;
      }
      const id = saved.worn?.[slot] && (OLD_BEARDS[saved.worn[slot]!] ?? saved.worn[slot]);
      if (id === null || entryById(id)?.slot === slot) state.worn[slot] = id ?? null;
      const swap = cleanSwap(saved.colors?.[slot]);
      if (Object.keys(swap).length) state.colors[slot] = swap;
    }
    // An old dress is a top and a skirt, which takes the place of what was worn under it.
    if (dress?.skirt) {
      state.worn.bottom = dress.skirt.id;
      state.colors.bottom = dress.skirt.colors;
      setCut(state, 'bottom', dress.skirt.cut);
    }
    if (GROUNDS.some((g) => g.id === saved.ground)) state.ground = saved.ground!;
    if (saved.skeleton === true) state.skeleton = true;
  } catch {
    // A malformed field leaves the rest at the default.
  }
  return state;
}

// ------------------------------------------------------------------ look

/** A worn piece in its chosen colours; its second colour, unless one is chosen, the first's (editor.ts colorRow's none). */
function inColors(entry: Entry, swap: Partial<Record<PaletteKey, PaletteKey>>): Item {
  const first = entry.colors[0] ?? entry.item.parts?.color, second = entry.colors[1] ?? (entry.item.parts ? ACCENT_KEY : undefined);
  const main = first && (swap[first] ?? first);
  return recolor(entry.item, second && main && !swap[second] ? { ...swap, [second]: main } : swap);
}
function wornItem(source: State, slot: WornSlot): Item | undefined {
  const entry = entryById(source.worn[slot]);
  if (!entry) return undefined;
  if (slot === 'beard') return paintedHair(entry.id, source.beardColor ?? source.hairColor, 'beard');
  const item = inColors(entry, source.colors[slot] ?? {}), cut = slot === 'top' || slot === 'bottom' ? source.cut?.[slot] : undefined;
  return cut && item.parts ? { ...item, parts: { ...item.parts, ...cut } } : item;
}

/** A character in a fixed outfit of catalogue items, for the pictures that show one for scale or for show. */
export function outfitLook(skin: PaletteKey, hairColor: PaletteKey, mood: Mood, ids: string[]): Look {
  const s: State = { ...defaultState(), skin, hairColor, mood, worn: { top: null, bottom: null, shoes: null, hat: null, beard: null, tool: null } };
  for (const id of ids) {
    const slot = entryById(id)!.slot;
    if (slot === 'hair') s.hair = id;
    else s.worn[slot] = id;
  }
  return lookOf(s);
}

export function lookOf(source: State): Look {
  const skin = source.skeleton ? BONE : source.skin;
  const hair = source.hair ? paintedHair(source.hair, source.hairColor) : undefined;
  return {
    skeleton: !!source.skeleton,
    kind: { nose: source.face.nose },
    skin,
    // A build with no body painted for it yet is drawn as the slim one.
    build: OFFERED_BUILDS.includes(source.build) ? source.build : 'slim',
    frame: source.frame,
    faces: facesFor(skin, source.face, source.hairColor, source.mood),
    ...(source.underwear && { underwear: source.underwear }),
    items: [hair, ...WORN_SLOTS.map((slot) => wornItem(source, slot))].filter((i) => !!i),
  };
}

// ------------------------------------------------------------------ saved characters

export interface Saved { id: string; name: string; state: State }

/** The saved characters: the project's characters.json. */
export const ROSTER_KEY = 'characters.json';
const FILE_TYPE = 'castaway-character';


const CURRENT_KEY = 'castaway-characters-current';
/** The id of the character picked in My things. Kept as plain text, not as JSON like the other tools' ids. */
export function pickedCharacter(): string | null {
  try {
    return localStorage.getItem(CURRENT_KEY);
  } catch {
    // Without storage nothing is picked.
    return null;
  }
}
export function pickCharacter(id: string | null): void {
  try {
    if (id) localStorage.setItem(CURRENT_KEY, id);
    else localStorage.removeItem(CURRENT_KEY);
  } catch {
    // The pick then lasts for this visit only.
  }
}

/** The characters saved in the project (characters.json; the changes of this visit, saved or not). */
export const loadRoster = (): Saved[] => cleanRoster(readContent<unknown>(ROSTER_KEY, []));

/** Characters read back (a file, a device's storage), checked one by one; anything else is dropped. */
export function cleanRoster(list: unknown): Saved[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((c) => c && typeof c.name === 'string' && typeof c.id === 'string')
    .map((c) => ({ id: c.id, name: c.name.slice(0, 40), state: cleanState(c.state) }));
}

/** Changes the saved characters (in memory; its page saves them). */
export function saveRoster(list: Saved[]): void {
  writeContent(ROSTER_KEY, list);
}

export const characterFile = (c: Saved) => JSON.stringify({ type: FILE_TYPE, version: 1, name: c.name, state: c.state }, null, 2);

/** Reads a character file; throws with a short reason when it is not one. */
export function readCharacterFile(text: string): Saved {
  const data = JSON.parse(text);
  if (data?.type !== FILE_TYPE || typeof data.name !== 'string') throw new Error('not a character file');
  return { id: newId(), name: data.name.slice(0, 40), state: cleanState(data.state) };
}
