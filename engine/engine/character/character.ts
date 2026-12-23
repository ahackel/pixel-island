// A character as the wardrobe builds it, shared by the wardrobe and the scene editor: the
// choices a player makes, how they are checked when read back, how they turn into a look the
// puppet draws, and the list of characters saved in the project (characters.json).
import {
  baseLook, BROWS, DEFAULT_FACE, EYE_COLORS, EYE_SHAPES, facesFor, GLASSES_COLORS, GLASSES_STYLES, viewsFor, HAIR_STYLES, headFor, MOODS, NOSES, UNDERSHORTS, UNDERTOP, wear,
  type FaceOptions, type Mood,
} from './base.ts';
import { CATALOG, entryById, OLD_BEARDS, recolor, type Entry } from './catalog.ts';
import { HAIR_KEYS, PALETTE, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';
import { BUILDS, LIMB_CELLS, type Item, type Look, type Slot } from '../core/puppet.ts';
import { newId } from '../../shared/files.ts';
import { readContent, writeContent } from '../core/content.ts';
import { BONE, boneHead, PELVIS, RIBS, skullFaces } from './skeleton.ts';
import { paintedBody } from './body.ts';
import { paintedHair } from './hair-sheet.ts';
import { ACCENT_KEY, SLEEVES } from './garments.ts';
import { OLD_BRIEFS, translated, type Cut } from './old-clothes.ts';
import { spriteTorso } from './body-sprites.ts';
import { WEAR_MAX, weathered, type Wear } from './wear.ts';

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
  /** How long on the island: 0 is neat, 3 is tattered, any value in between. It ages everything worn, and the hair. */
  wear: Wear;
  /** Decides the facial expression. The features under Face stay the same. */
  mood: Mood;
  face: FaceOptions;
  /** A built-in style id, a catalogue id, or null for bald. */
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
  /** A skeleton: bone for skin, a skull for a face (see skeleton.ts). The rest of the character is worn as ever. */
  skeleton?: boolean;
}

export const HAIR_COLORS: PaletteKey[] = [...HAIR_KEYS, 'pink', 'teal', 'purple', 'blue'];
/** Hair colours no longer offered, read back as their nearest: the old tomato red as ginger, white as silver. */
const OLD_HAIR: Partial<Record<string, PaletteKey>> = { hairRed: 'hairGinger', white: 'hairSilver' };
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
    // The default is a survivor: ordinary clothes, some weeks on the island.
    wear: 2,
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

/** A skeleton to start from: bald, bare, with nothing in its hands. */
export const skeletonState = (): State => ({ ...defaultState(), skeleton: true, wear: 0, hair: null, worn: { top: null, bottom: null, shoes: null, hat: null, beard: null, tool: null } });

const hairExists = (id: unknown) => HAIR_STYLES.some((s) => s.id === id) || entryById(id as string)?.slot === 'hair';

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
    if (typeof saved.wear === 'number' && saved.wear >= 0 && saved.wear <= WEAR_MAX) state.wear = saved.wear;
    if ((MOODS as readonly string[]).includes(saved.mood as string)) state.mood = saved.mood!;
    if (saved.hair === null || hairExists(saved.hair)) state.hair = saved.hair ?? null;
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
/** A worn piece in its chosen cut; the puppet's own limbs, where it draws them, clothed as far. */
function inCut(item: Item, cut: Cut | undefined): Item {
  if (!cut || !item.parts) return item;
  const { length } = cut, limb = item.slot === 'top' ? 'arm' : 'leg', strip = item[limb];
  const clothed = length !== undefined && (strip || limb === 'arm')
    ? { [limb]: Array.from({ length: LIMB_CELLS }, (_, i) => (i < Math.round(LIMB_CELLS * length) ? strip?.[i] ?? { key: item.parts!.color, shade: false } : null)) } : {};
  return { ...item, ...clothed, parts: { ...item.parts, ...cut } };
}
/** Hair and beards are drawn in one colour: the hair colour, or the beard's own when it has one. */
const inHairColor = (entry: Entry, color: PaletteKey): Item =>
  entry.colors.length ? recolor(entry.item, { [entry.colors[0]]: color }) : entry.item;

/** The hair on the character's head: painted (hair-sheet.ts), else drawn by rule or from the catalogue. */
function hairItem(source: State): Item | null {
  if (!source.hair) return null;
  const style = HAIR_STYLES.find((s) => s.id === source.hair), entry = entryById(source.hair);
  return paintedHair(source.hair, source.hairColor) ?? style?.make(source.hairColor) ?? (entry && inHairColor(entry, source.hairColor)) ?? null;
}

function wornItem(source: State, slot: WornSlot): Item | null {
  const entry = entryById(source.worn[slot]);
  if (!entry) return null;
  if (slot !== 'beard') {
    const item = inColors(entry, source.colors[slot] ?? {});
    return slot === 'top' || slot === 'bottom' ? inCut(item, source.cut?.[slot]) : item;
  }
  const color = source.beardColor ?? source.hairColor;
  const painted = paintedHair(entry.id, color, 'beard');
  // A painted beard kept short (stubble) stays short: wear does not grow it.
  return painted ? (entry.item.short ? { ...painted, short: true } : painted) : inHairColor(entry, color);
}

/** A character in a fixed outfit of catalogue items, for the pictures that show one for scale or for show. */
export function outfitLook(skin: PaletteKey, hair: PaletteKey, mood: Mood, condition: Wear, ids: string[]): Look {
  const items = ids.map((id) => entryById(translated(id)?.id ?? id)?.item).filter((i): i is Item => !!i).map((i) => weathered(i, condition));
  const look = wear(baseLook(skin, hair), ...items);
  return { ...look, faces: facesFor(skin, DEFAULT_FACE, hair, mood), items: look.items.map((i) => weathered(i, condition)) };
}

/** `underwear` is off for the mannequin that item pictures are cut from. */
export function lookOf(source: State, underwear = true): Look {
  const bones = !!source.skeleton;
  if (bones) source = { ...source, skin: BONE };
  const items: Item[] = [];
  // Everything is drawn neat and aged here, by the one value the character carries.
  const hair = hairItem(source);
  if (hair) items.push(weathered(hair, source.wear));
  for (const slot of WORN_SLOTS) {
    const item = wornItem(source, slot);
    if (item) items.push(weathered(item, source.wear));
  }
  // The body is never bare.
  if (bones) {
    // Bare bones: ribs and a pelvis where nothing is worn.
    if (!source.worn.top) items.push(RIBS);
    if (!source.worn.bottom) items.push(PELVIS);
  }
  const views = viewsFor(source.skin, source.face, source.hairColor, source.mood);
  const look: Look = {
    skeleton: bones,
    kind: { nose: source.face.nose },
    skin: source.skin,
    build: BUILDS.find((b) => b.id === source.build),
    frame: source.frame,
    head: bones ? { front: boneHead(headFor(source.skin).front), back: boneHead(headFor(source.skin).back) } : headFor(source.skin),
    faces: bones ? skullFaces(facesFor(source.skin, source.face, source.hairColor, source.mood), headFor(source.skin).front) : facesFor(source.skin, source.face, source.hairColor, source.mood),
    ...(source.face.glasses ? { glasses: source.face.glassesColor ?? 'black' } : {}),
    views: bones ? Object.fromEntries(Object.entries(views).map(([k, v]) => [k, { head: boneHead(v.head), faces: skullFaces(v.faces, boneHead(v.head)) }])) : views,
    items,
  };
  const under = source.underwear;
  // A torso sprite has its underwear painted on, and stands in for a painted body.
  if (spriteTorso(look)) return under ? { ...look, underwear: under } : look;
  const dye = (item: Item) => recolor(item, under ? { white: under } : {});
  if (!bones && underwear && !source.worn.bottom) items.push(dye(UNDERSHORTS));
  if (!bones && underwear && !source.worn.top && source.frame === 'f') items.push(dye(UNDERTOP));
  return paintedBody(look);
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

// ------------------------------------------------------------------ presets

/** The slots worn as presets outside the wardrobe. */
export const PRESET_SLOTS = ['top', 'bottom', 'shoes', 'hat'] as const;
export type PresetSlot = (typeof PRESET_SLOTS)[number];
/** A garment kept by name in the wardrobe: a catalogue piece in chosen colours and cut. Outside the wardrobe clothes are picked only from these. */
export interface Preset { id: string; name: string; slot: PresetSlot; item: string; colors: Partial<Record<PaletteKey, PaletteKey>>; cut?: Cut }

/** The presets: the project's presets.json. */
export const PRESETS_KEY = 'presets.json';

/** The presets saved in the project, checked one by one (a piece no longer in the catalogue drops its preset). */
export function loadPresets(): Preset[] {
  const list = readContent<unknown>(PRESETS_KEY, []);
  if (!Array.isArray(list)) return [];
  return list.flatMap((p): Preset[] => {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !PRESET_SLOTS.includes(p.slot)) return [];
    // A piece from before the clothes were made of parts, as what it is now.
    const colors = cleanSwap(p.colors), old = translated(p.item, colors), item = old?.id ?? p.item, cut = old ? old.cut : cleanCut(p.cut);
    return entryById(item)?.slot === p.slot ? [{ id: p.id, name: p.name.slice(0, 40), slot: p.slot, item, colors: old?.colors ?? colors, ...(cut && { cut }) }] : [];
  });
}
/** Changes the presets (in memory; its page saves them). */
export const savePresets = (list: Preset[]): void => writeContent(PRESETS_KEY, list);

const cutOf = (s: State, slot: PresetSlot): Cut | undefined => (slot === 'top' || slot === 'bottom' ? s.cut?.[slot] : undefined);
/** A preset of what `s` wears in its slot. */
export const presetOf = (s: State, slot: PresetSlot, name: string): Preset => ({ id: newId(), name, slot, item: s.worn[slot]!, colors: { ...s.colors[slot] }, ...(cutOf(s, slot) && { cut: { ...cutOf(s, slot) } }) });
/** Puts a preset on, in its colours and cut. */
export function wearPreset(s: State, p: Preset): void {
  s.worn[p.slot] = p.item;
  if (Object.keys(p.colors).length) s.colors[p.slot] = { ...p.colors };
  else delete s.colors[p.slot];
  if (p.slot === 'top' || p.slot === 'bottom') setCut(s, p.slot, p.cut);
}
/** The preset `s` wears in a slot: its piece in just its colours and cut. */
export function presetWorn(s: State, slot: PresetSlot, list: Preset[]): Preset | undefined {
  const mine = s.colors[slot] ?? {}, n = Object.keys(mine).length, cut = cutOf(s, slot);
  return list.find((p) => p.slot === slot && p.item === s.worn[slot] && Object.keys(p.colors).length === n
    && Object.entries(p.colors).every(([from, to]) => mine[from as PaletteKey] === to)
    && p.cut?.length === cut?.length && p.cut?.sleeves === cut?.sleeves);
}
