// The sheets: the engine's (read only) and the game's, read in, edited and saved; which image is open; and the page's settings,
// kept in this browser. The one place that changes `sheetName`, `imageName` and `filter`.
import type { Saver } from '../../shared/autosave.ts';
import { saveSheetToProject } from '../../shared/project.ts';
import { L } from '../../shared/lang.ts';
import { encodePngInBrowser } from '../../shared/png.ts';
import type { ToolId } from '../../shared/tools.ts';
import { RIG_PIECES } from '../../engine/character/bone-rig.ts';
import { CLOTHES, partOf, partSibling, setParts } from '../../engine/character/garments.ts';
import { type BodyType, middleOf, spriteAt, SPRITES } from '../../engine/character/body-sprites.ts';
import { alphaOf, cropped, footOf, framed, type Img, MAX_COLORS, pack, paintedBox, type PaletteId, type RawSheet, readSheet, sheet as sheet_, type SheetColor, withAlpha } from '../../engine/core/images.ts';
import { toast } from '../../ui/components.ts';
import type { PaletteKey } from '../../engine/core/palette.ts';
import { BODY_WINDOW } from '../../engine/core/puppet.ts';

/** What the page's parts are asked for from the modules below them; main.ts fills it in. */
export const page = {
  /** Draws the page again; `painted`: only pixels changed, so the library may follow a moment later. */
  render: (_painted?: boolean) => {},
  /** The open image played in its preview windows. */
  preview: (_img: Img) => {},
  selectTool: () => {},
  /** Paints with a colour from now on; null empties pixels. */
  pickInk: (_c: SheetColor | null) => {},
};

const ENGINE_RAW = Object.values({
  ...import.meta.glob<RawSheet>('../../ui/images/*.png', { query: '?sheet', eager: true, import: 'default' }),
  ...import.meta.glob<RawSheet>('../../engine/character/images/*.png', { query: '?sheet', eager: true, import: 'default' }),
  ...import.meta.glob<RawSheet>('../../engine/world/images/*.png', { query: '?sheet', eager: true, import: 'default' }),
});
const GAME_RAW = Object.values(import.meta.glob<RawSheet>('/src/content/images/*.png', { query: '?sheet', eager: true, import: 'default' }));

/** One sheet being edited: its palette and colours (one list for all its images), and the game's images by name. */
export interface Edit { name: string; palette: PaletteId; colors: SheetColor[]; images: Record<string, Img> }
/** Sheets laid on a fixed grid, and their cell size: the icons, 9 by 9. */
export const GRID: Record<string, number> = { icons: 9 };
/** Sheets a tool keeps its pixels in: it names their images and keeps their frames (a prop's views), so here they are only painted. */
const OWNER: Record<string, ToolId> = { parts: 'parts', props: 'props', walls: 'walls' };
const ORDER = ['icons', 'items', 'wear', 'hair', 'faces', 'textures', 'parts', 'props', 'walls'];
const SHEET_WORDS: Record<string, [string, string]> = {
  icons: ['Icons', 'Symbole'], items: ['Items', 'Dinge'], wear: ['Wear', 'Kleidung'], hair: ['Hair', 'Haare'], faces: ['Faces', 'Gesichter'],
  textures: ['Textures', 'Texturen'], parts: ['Parts', 'Teile'], props: ['Props', 'Requisiten'], walls: ['Walls', 'Wände'], clothes: ['Clothes', 'Kleider'],
};
export const sheetWords = (name: string) => (SHEET_WORDS[name] ? L(...SHEET_WORDS[name]) : name);

export const engineImages: Record<string, Record<string, Img>> = {};
for (const raw of ENGINE_RAW) engineImages[raw.name] = readSheet(raw, 'engine').images;
export const edits: Record<string, Edit> = {};
for (const raw of GAME_RAW) {
  const s = readSheet(raw, 'game');
  const colors = Object.values(s.images)[0]?.colors ?? [{ hex: '#000000' }];
  edits[raw.name] = { name: raw.name, palette: s.palette, colors, images: s.images };
}
for (const raw of ENGINE_RAW) if (!edits[raw.name]) edits[raw.name] = { name: raw.name, palette: raw.atlas.meta.palette, colors: [{ hex: '#000000' }], images: {} };
/** Sheets whose images their code reads at the size they have: never cropped. */
export const FIXED = new Set(['icons', 'textures', 'faces']);
const PREFS = 'pixel-images-ui';
export let prefs: { sheet?: string; image?: string; zoom?: number; filter?: string; grid?: boolean; under?: boolean; mirror?: boolean; tiled?: boolean; guides?: Record<string, Guides>; side?: 'assets' | 'layers' | 'figure'; figureWin?: boolean; figure?: { type?: Partial<BodyType>; skin?: PaletteKey; hair?: PaletteKey; clip?: string; cloth?: PaletteKey; accent?: PaletteKey; length?: number; eyes?: PaletteKey }; beside?: Beside | 'none' | null; size?: number; compare?: { at: number; value: string } | null; tint?: string; onion?: boolean; window?: { x: number; y: number; open: boolean }; room?: number; ghost?: boolean; bones?: boolean; hidden?: string[] } = {};
try { prefs = JSON.parse(localStorage.getItem(PREFS) ?? '{}'); } catch { /* none */ }
export const keepPrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* not kept */ } };
/** Empty pixels kept round a sprite while it is painted, to paint into (the room the painter sets, 0 to 8); saving crops them off. */
export const roomOf = () => Math.max(0, Math.min(8, prefs.room ?? 2));
/** An image's pivot, where it is placed by: a rig piece's or cloth's the body window's corner (where they lie standing), any other body sprite's its middle (body-sprites.ts), any other's its foot. */
export const pivotOf = (sheet: string, img: Img) => (rigged(sheet, img.name) ? { x: -spriteAt(img).x, y: -spriteAt(img).y } : sheet === SPRITES ? middleOf(img) : footOf(img));
/** A sprite as it is painted: cropped round its pixels, with the margin, reaching its pivot; a fixed sheet's image as it is. */
export const roomy = (sheet: string, img: Img) => (FIXED.has(sheet) ? img : inBody(sheet, img) ?? cropped(img, roomOf(), pivotOf(sheet, img), true));
/** Whether an image moves with the rig in any clip: a rig piece (`thigh-slim-0`) or a garment (`recipe-tops-0-f-4`, garments.ts). */
export const rigged = (sheet: string, name: string) => (sheet === SPRITES && RIG_PIECES.some((r) => name.startsWith(`${r.id}-`))) || sheet === CLOTHES;
/** A rig piece or garment painted in the whole body window where it lies standing, the body under it (underlay.ts); null for others or paint outside the window. */
function inBody(sheet: string, img: Img): Img | null {
  if (!rigged(sheet, img.name)) return null;
  const { x, y } = spriteAt(img), b = paintedBox(img), foot = footOf(img);
  if (b && (x + b.x0 < 0 || y + b.y0 < 0 || x + b.x1 >= BODY_WINDOW.w || y + b.y1 >= BODY_WINDOW.h)) return null;
  // A rig piece round its paint; a cloth part (`trousers-thigh-slim-4`) round its whole garment in its view, every part of it and
  // the body pieces they lie on, so all are painted in one frame; with the room. A garment in the whole window.
  const part = sheet === CLOTHES ? partOf(img.name) : null;
  const boxOf = (i: Img | undefined) => { const q = i && paintedBox(i), o = i && spriteAt(i); return q && o ? [{ x0: o.x + q.x0, y0: o.y + q.y0, x1: o.x + q.x1, y1: o.y + q.y1 }] : []; };
  const boxes = b && (sheet === SPRITES || part) ? [{ x0: x + b.x0, y0: y + b.y0, x1: x + b.x1, y1: y + b.y1 }] : [];
  if (part) for (const sib of setParts(part.set)) for (const f of ['m', 'f'] as const) {
    const name = partSibling(img.name, sib, f)!, other = partOf(name)!;
    boxes.push(...boxOf(sheet_(CLOTHES).images[name]), ...boxOf(sheet_(SPRITES).images[other.body]));
  }
  if (boxes.length) {
    const r = roomOf();
    const x0 = Math.max(0, Math.min(...boxes.map((q) => q.x0)) - r), y0 = Math.max(0, Math.min(...boxes.map((q) => q.y0)) - r);
    const x1 = Math.min(BODY_WINDOW.w - 1, Math.max(...boxes.map((q) => q.x1)) + r), y1 = Math.min(BODY_WINDOW.h - 1, Math.max(...boxes.map((q) => q.y1)) + r);
    return framed(img, x1 - x0 + 1, y1 - y0 + 1, { x: foot.x + x - x0, y: foot.y + y - y0 });
  }
  return framed(img, BODY_WINDOW.w, BODY_WINDOW.h, { x: foot.x + x, y: foot.y + y });
}
/** Gives every image the room round it the painter set. */
export function makeRoom(): void {
  for (const [name, images] of [...Object.entries(engineImages), ...Object.values(edits).map((e) => [e.name, e.images] as const)])
    for (const [n, img] of Object.entries(images)) images[n] = roomy(name, img);
}
makeRoom();
export const sheetNames = () => Object.keys(edits).sort((a, b) => ((ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99)) || (a < b ? -1 : 1));

/** What is shown of a sheet: the engine's images, the game's laid over. */
export const shownOf = (sheet: string): Record<string, Img> => ({ ...engineImages[sheet], ...edits[sheet]?.images });

export let sheetName = prefs.sheet && edits[prefs.sheet] ? prefs.sheet : sheetNames()[0];
export let imageName = prefs.image && shownOf(sheetName)[prefs.image] ? prefs.image : Object.keys(shownOf(sheetName)).sort()[0] ?? '';
/** Opens an image of a sheet; `openImage` one of the open sheet, kept for the next visit, `setImage` not kept. */
export function openSheet(sheet: string, image: string): void {
  sheetName = sheet;
  imageName = image;
}
export const setImage = (name: string) => { imageName = name; };
export const openImage = (name: string) => { imageName = prefs.image = name; };
/** A pixel's slot painted with slot `v` in colour: the new colour at the pixel's own alpha (an empty pixel takes it solid). */
export const inked = (t: Img, was: number, v: number) => (!v || !was || alphaOf(t.colors[was]) === 255 ? v : slotOf(edit(), withAlpha(t.colors[v], alphaOf(t.colors[was]))) || v);
/** The sheet the library shows, or `all`. */
export let filter = prefs.filter ?? 'all';
export const setFilter = (id: string) => { filter = id; };
// A link to a sheet or an image (`#faces`, `#props/<image>`, from the wardrobe and the tools) opens on it.
const [askedSheet, askedImage] = decodeURIComponent(location.hash.slice(1)).split('/');
if (askedSheet && edits[askedSheet]) {
  filter = sheetName = askedSheet;
  imageName = askedImage && shownOf(askedSheet)[askedImage] ? askedImage : Object.keys(shownOf(askedSheet)).sort()[0] ?? '';
}
export const owner = () => OWNER[sheetName];

/** An image as undo keeps it: never changed once made, and shared by all the steps in which the image is the same. */
type ImgSnap = Pick<Img, 'w' | 'h' | 'frames' | 'fps' | 'points' | 'data' | 'px'>;
/** A sheet as undo keeps it. */
export interface Snap { colors: SheetColor[]; images: Record<string, ImgSnap> }
const samePixels = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
const sizesOf = (i: ImgSnap) => JSON.stringify([i.w, i.h, i.frames, i.fps, i.points, i.data]);
/**
 * What was last worked out of each image (by sheet and name): its snapshot for undo and its text for unsaved changes. Painting
 * changes pixels in place, so an image is known by its content, compared each time: far quicker than cropping them all again.
 */
interface Known { sizes: string; px: Uint8Array; room: number; snap?: ImgSnap; kept?: string }
const known = new Map<string, Known>();
function knownOf(e: Edit, name: string, img: Img): Known {
  const key = `${e.name}/${name}`, had = known.get(key), sizes = sizesOf(img), room = roomOf();
  if (had && had.room === room && had.sizes === sizes && samePixels(had.px, img.px)) return had;
  // The last snapshot is kept to compare with: an image only grown beside its variants (lineUp) is still the same.
  const now: Known = { sizes, px: img.px.slice(), room };
  if (had?.snap) {
    const next = snapOf(e, img);
    now.snap = sizesOf(next) === sizesOf(had.snap) && samePixels(next.px, had.snap.px) ? had.snap : next;
  }
  known.set(key, now);
  return now;
}
/** As painted (roomy), not as lined up beside variants (lineUp). */
function snapOf(e: Edit, img: Img): ImgSnap {
  const i = roomy(e.name, img);
  return { w: i.w, h: i.h, frames: i.frames, fps: i.fps, points: structuredClone(i.points), data: structuredClone(i.data), px: i.px.slice() };
}
const snapped = (e: Edit, name: string, img: Img): ImgSnap => { const k = knownOf(e, name, img); return (k.snap ??= snapOf(e, img)); };
export const snap = (e: Edit): Snap => ({ colors: [...e.colors], images: Object.fromEntries(Object.entries(e.images).map(([k, img]) => [k, snapped(e, k, img)])) });
export const sameSnap = (a: Snap, b: Snap): boolean => {
  const names = Object.keys(a.images);
  return a.colors.length === b.colors.length && a.colors.every((c, i) => c === b.colors[i])
    && names.length === Object.keys(b.images).length && names.every((n) => a.images[n] === b.images[n]);
};
/** Puts a sheet back; images that are the same stay the same objects, so nothing drawn from them is worked out again. */
export const unsnap = (e: Edit, v: Snap) => {
  const now = e.images;
  const stays = new Set(Object.keys(v.images).filter((k) => now[k] && snapped(e, k, now[k]) === v.images[k]));
  e.colors.splice(0, e.colors.length, ...v.colors);
  e.images = Object.fromEntries(Object.entries(v.images).map(([k, i]) => {
    if (stays.has(k)) return [k, now[k]];
    known.set(`${e.name}/${k}`, { sizes: sizesOf(i), px: i.px, room: roomOf(), snap: i });
    return [k, { name: k, ...i, points: structuredClone(i.points), data: structuredClone(i.data), px: i.px.slice(), colors: e.colors, palette: e.palette, from: 'game' as const }];
  }));
};
/** A hash of pixels (FNV-1a). */
export function pixelHash(px: Uint8Array): number {
  let h = 2166136261;
  for (let i = 0; i < px.length; i++) h = Math.imul(h ^ px[i], 16777619);
  return h >>> 0;
}
/**
 * A sheet as compared for unsaved changes, its images without the room to paint into and their pixels hashed (polled, so
 * it must be quick): an image with no pixels has no size worth keeping (lineUp grows empty ones).
 * shortcut: a 32-bit hash per image, so one change in billions could read as unchanged; compare the pixels if that ever matters.
 */
const kept = (e: Edit) => JSON.stringify(e.colors) + Object.keys(e.images).sort().map((k) => k + (knownOf(e, k, e.images[k]).kept ??= keptText(e, e.images[k]))).join('|');
function keptText(e: Edit, img: Img): string {
  const i = FIXED.has(e.name) ? img : cropped(img, 0, pivotOf(e.name, img), true);
  return i.px.some(Boolean) ? JSON.stringify([i.w, i.h, i.frames, i.fps, i.points, i.data, pixelHash(i.px)]) : JSON.stringify([i.frames, i.fps, { ...i.data, x: 0, y: 0 }]);
}
const saved = new Map(Object.values(edits).map((e) => [e.name, kept(e)]));
const changedSheets = () => Object.values(edits).filter((e) => kept(e) !== saved.get(e.name));

export const edit = () => edits[sheetName];
export const current = (): Img | undefined => shownOf(sheetName)[imageName];
/** The image to paint: the game's own copy, made from the engine's when it has none yet (it then overrides it). */
export function own(img = current()): Img | undefined {
  const e = edit();
  if (!img) return;
  if (img.from === 'game') return img;
  const copy = adopt(e, img, img.name);
  e.images[img.name] = copy;
  return copy;
}
/** An image copied into a sheet's own colours under a name. */
export function adopt(e: Edit, img: Img, name: string): Img {
  const remap = img.colors.map((c, i) => (i ? slotOf(e, c) : 0));
  return { ...img, name, points: structuredClone(img.points), data: structuredClone(img.data), px: img.px.map((v) => remap[v]), colors: e.colors, from: 'game' };
}
export const sameColor = (a: SheetColor, b: SheetColor) => (b.name ? a.name === b.name && alphaOf(a) === alphaOf(b) : !a.name && a.hex.toLowerCase() === b.hex.toLowerCase());
/** The slot of a colour in a sheet's colours, added when new. */
export function slotOf(e: Edit, c: SheetColor): number {
  const at = e.colors.findIndex((s, i) => i && sameColor(s, c));
  if (at > 0) return at;
  if (e.colors.length >= MAX_COLORS) { toast(L(`A sheet holds at most ${MAX_COLORS - 1} colours`, `Ein Blatt fasst höchstens ${MAX_COLORS - 1} Farben`)); return 0; }
  e.colors.push({ ...c });
  return e.colors.length - 1;
}

/** How the sheets are saved: each changed one whole, its PNG and atlas in src/content/images/. */
export const saver: Saver = {
  unsaved: () => changedSheets().length > 0,
  save: async (overwrite) => {
    for (const e of changedSheets()) {
      const as = kept(e); // what is painted while this is written stays unsaved
      // Saved cropped to their pixels: the margin is only for painting.
      const packed = pack(e.name, e.palette, Object.values(e.images).map((i) => (FIXED.has(e.name) ? i : cropped(i, 0, pivotOf(e.name, i)))), { grid: GRID[e.name] });
      await saveSheetToProject(e.name, await encodePngInBrowser(packed), packed.atlas, overwrite);
      saved.set(e.name, as);
    }
  },
  owns: (name) => name.startsWith('images/'),
  files: () => [`images/${sheetName}`],
};
/** What can lie beside an image: its variants by weight or direction. */
export type Beside = 'weight' | 'direction';

/** Guide lines of a sheet, in pixels from each image's pivot: rows (a horizontal line at a row's top edge) and columns. */
export type Guides = { rows: number[]; cols: number[] };
