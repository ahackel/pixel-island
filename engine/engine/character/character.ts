// A character as the wardrobe builds it, shared by the wardrobe and the scene editor: the
// choices a player makes, how they are checked when read back, how they turn into a look the
// puppet draws, and the list of characters saved in the project (characters.json).
import {
  baseLook, beardFor, BROWS, DEFAULT_FACE, EYE_COLORS, EYE_SHAPES, facesFor, GLASSES_COLORS, GLASSES_STYLES, viewsFor, HAIR_STYLES, HEAD_SHAPES, headFor, headItemFor, MOODS, NOSES, UNDERSHORTS, UNDERTOP, wear,
  type FaceOptions, type Mood,
} from './base.ts';
import { CATALOG, entryById, OLD_BEARDS, recolor, type Entry } from './catalog.ts';
import { HAIR_KEYS, PALETTE, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';
import { BUILDS, type Item, type Look, type Slot } from '../core/puppet.ts';
import { newId } from '../../shared/files.ts';
import { readContent, writeContent } from '../core/content.ts';
import { BONE, boneHead, PELVIS, RIBS, skullFaces } from './skeleton.ts';
import { paintedBody } from './body.ts';
import { paintedHair } from './hair-sheet.ts';
import { ACCENT_KEY } from './garments.ts';
import { spriteTorso } from './body-sprites.ts';
import { WEAR_MAX, weathered, type Wear } from './wear.ts';

export { download, newId, pickFile } from '../../shared/files.ts';


export type WornSlot = Exclude<Slot, 'hair'>;
export const WORN_SLOTS: WornSlot[] = ['top', 'bottom', 'shoes', 'hat', 'beard', 'tool'];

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
      top: firstOf('top', /recipe-everyday-0/) ?? firstOf('top', /./),
      bottom: firstOf('bottom', /sprite-everyday-bottoms-0/) ?? firstOf('bottom', /./),
      shoes: null,
      hat: firstOf('hat', /sprite-hat-2/),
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
      if ((HEAD_SHAPES as readonly string[]).includes(face.shape ?? '')) state.face.shape = face.shape;
      if ((EYE_SHAPES as readonly string[]).includes(face.eyes)) state.face.eyes = face.eyes;
      if (EYE_COLORS.includes(face.eyeColor)) state.face.eyeColor = face.eyeColor;
      if ((BROWS as readonly string[]).includes(face.brows)) state.face.brows = face.brows;
      if ((NOSES as readonly string[]).includes(face.nose ?? '')) state.face.nose = face.nose;
      for (const key of ['freckles', 'glasses', 'lashes'] as const) if (key in face) state.face[key] = !!face[key];
      if (face.glassesColor && GLASSES_COLORS.includes(face.glassesColor)) state.face.glassesColor = face.glassesColor;
      if (GLASSES_STYLES.includes(face.glassesStyle ?? '')) state.face.glassesStyle = face.glassesStyle;
    }
    for (const slot of WORN_SLOTS) {
      const id = saved.worn?.[slot] && (OLD_BEARDS[saved.worn[slot]!] ?? saved.worn[slot]);
      if (id === null || entryById(id)?.slot === slot) state.worn[slot] = id ?? null;
      const swap = saved.colors?.[slot];
      const clean = Object.entries(swap ?? {}).filter(([from, to]) => from in PALETTE && to && to in PALETTE);
      if (clean.length) state.colors[slot] = Object.fromEntries(clean);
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
/** Hair and beards are drawn in one colour: the hair colour, or the beard's own when it has one. */
const inHairColor = (entry: Entry, color: PaletteKey): Item =>
  entry.colors.length ? recolor(entry.item, { [entry.colors[0]]: color }) : entry.item;

/** The hair on the character's head shape: painted (hair-sheet.ts) for that shape, else the round head's fitted to it. */
function hairItem(source: State): Item | null {
  if (!source.hair) return null;
  const style = HAIR_STYLES.find((s) => s.id === source.hair), entry = entryById(source.hair);
  const round = paintedHair(source.hair, source.hairColor) ?? style?.make(source.hairColor) ?? (entry && inHairColor(entry, source.hairColor));
  return round ? headItemFor(round, source.skin, source.face.shape ?? 'round') : null;
}

function wornItem(source: State, slot: WornSlot): Item | null {
  const entry = entryById(source.worn[slot]);
  if (!entry) return null;
  if (slot !== 'beard') return inColors(entry, source.colors[slot] ?? {});
  const color = source.beardColor ?? source.hairColor;
  const painted = paintedHair(entry.id, color, 'beard');
  // A painted beard kept short (stubble) stays short: wear does not grow it.
  return painted ? (entry.item.short ? { ...painted, short: true } : painted) : inHairColor(entry, color);
}

/** A character in a fixed outfit of catalogue items, for the pictures that show one for scale or for show. */
export function outfitLook(skin: PaletteKey, hair: PaletteKey, mood: Mood, condition: Wear, ids: string[]): Look {
  const items = ids.map((id) => entryById(id)?.item).filter((i): i is Item => !!i).map((i) => weathered(i, condition));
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
    if (item) items.push(weathered(headItemFor(beardFor(item, source.skin, source.face.shape), source.skin, source.face.shape), source.wear));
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
    kind: { head: source.face.shape, nose: source.face.nose },
    skin: source.skin,
    build: BUILDS.find((b) => b.id === source.build),
    frame: source.frame,
    head: bones ? { front: boneHead(headFor(source.skin, source.face.shape).front), back: boneHead(headFor(source.skin, source.face.shape).back) } : headFor(source.skin, source.face.shape),
    faces: bones ? skullFaces(facesFor(source.skin, source.face, source.hairColor, source.mood), headFor(source.skin, source.face.shape).front) : facesFor(source.skin, source.face, source.hairColor, source.mood),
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

/** Changes the saved characters (in memory until saved to the project). */
export function saveRoster(list: Saved[]): boolean {
  return writeContent(ROSTER_KEY, list);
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
/** A garment kept by name in the wardrobe: a catalogue piece in chosen colours. Outside the wardrobe clothes are picked only from these. */
export interface Preset { id: string; name: string; slot: PresetSlot; item: string; colors: Partial<Record<PaletteKey, PaletteKey>> }

/** The presets: the project's presets.json. */
export const PRESETS_KEY = 'presets.json';

/** The presets saved in the project, checked one by one (a piece no longer in the catalogue drops its preset). */
export function loadPresets(): Preset[] {
  const list = readContent<unknown>(PRESETS_KEY, []);
  if (!Array.isArray(list)) return [];
  return list.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && PRESET_SLOTS.includes(p.slot) && entryById(p.item)?.slot === p.slot)
    .map((p) => ({ id: p.id, name: p.name.slice(0, 40), slot: p.slot, item: p.item,
      colors: Object.fromEntries(Object.entries(p.colors ?? {}).filter(([from, to]) => from in PALETTE && typeof to === 'string' && to in PALETTE)) }));
}
/** Changes the presets (in memory until saved to the project). */
export const savePresets = (list: Preset[]): boolean => writeContent(PRESETS_KEY, list);

/** A preset of what `s` wears in its slot. */
export const presetOf = (s: State, slot: PresetSlot, name: string): Preset => ({ id: newId(), name, slot, item: s.worn[slot]!, colors: { ...s.colors[slot] } });
/** Puts a preset on, in its colours. */
export function wearPreset(s: State, p: Preset): void {
  s.worn[p.slot] = p.item;
  if (Object.keys(p.colors).length) s.colors[p.slot] = { ...p.colors };
  else delete s.colors[p.slot];
}
/** The preset `s` wears in a slot: its piece in just its colours. */
export function presetWorn(s: State, slot: PresetSlot, list: Preset[]): Preset | undefined {
  const mine = s.colors[slot] ?? {}, n = Object.keys(mine).length;
  return list.find((p) => p.slot === slot && p.item === s.worn[slot] && Object.keys(p.colors).length === n
    && Object.entries(p.colors).every(([from, to]) => mine[from as PaletteKey] === to));
}
