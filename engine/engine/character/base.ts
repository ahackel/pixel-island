// The face: the choices a character has, and their eyes, mouths, brows, glasses, lashes and freckles as stamps laid on the head
// sprite (body-sprites.ts layFace), all painted in the `faces` sheet (images/faces.png). The nose is a body sprite of its own.
import { PALETTE, type Cell, type PaletteKey } from '../core/palette.ts';
import facesSheet from './images/faces.png?sheet';
import { alphaOf, cellOfName, indexAt, names, sheet, splitName, swapped, type Img } from '../core/images.ts';
import { HEAD_FRAME, type Faces, type Stamp } from '../core/puppet.ts';

/** The grid faces are laid out on, inside the head frame: columns, rows and the anchor on the neck. */
export const HEAD_STAMP = { w: 21, h: 30, ax: 10, ay: 21 };

// Faces are composed from options, pixel by pixel, on the 21-wide head grid. The near eye is at
// columns 9 and 10, the far eye at 14 and 15, rows 12 to 14; the face looks towards the right.

export const EYE_SHAPES = ['round', 'small', 'sleepy'] as const;
/**
 * Mood is a value of the character, like its condition. It decides the mouth, the slant of the
 * brows and how open the eyes are; the features above and below stay the character's own.
 */
export const MOODS = ['neutral', 'smile', 'happy', 'laughing', 'sad', 'angry', 'surprised', 'smirk', 'grin', 'gritted', 'shifty', 'closed'] as const;
export type Mood = (typeof MOODS)[number];
export const BROWS = ['none', 'thin', 'thick'] as const;
export const NOSES = ['small', 'long', 'thick'] as const;
/** null keeps the eyes plain dark. */
export const EYE_COLORS: (PaletteKey | null)[] = [null, 'blue', 'green', 'teal', 'grey', 'wood', 'purple'];

export interface FaceOptions {
  eyes: (typeof EYE_SHAPES)[number];
  eyeColor: PaletteKey | null;
  brows: (typeof BROWS)[number];
  freckles: boolean;
  /** A tooth missing, where a mouth shows its teeth. */
  gap?: boolean;
  glasses: boolean;
  /** Which glasses: a style painted in the faces sheet (`GLASSES_STYLES`). Missing in older saves, which means the first. */
  glassesStyle?: string;
  /** Frame colour. Defaults to black. */
  glassesColor?: PaletteKey;
  lashes: boolean;
  /** Missing in older saves, which means small. */
  nose?: (typeof NOSES)[number];
}

export const GLASSES_COLORS: PaletteKey[] = ['black', 'brown', 'steel', 'straw', 'red', 'blue', 'green', 'pink', 'white'];

export const DEFAULT_FACE: FaceOptions = {
  eyes: 'round', eyeColor: null, brows: 'none', freckles: false, glasses: false, lashes: false,
};
// ------------------------------------------------------------------ eye and mouth shapes

/**
 * The eyes and mouths every character uses, drawn by hand in the image editor and kept in the
 * `faces` sheet (images/faces.png): an image per view and shape, a frame per state. Eyes come in pairs (one eye side on), per view, eye shape and state;
 * mouths per view and mood, brows per view, brow style and mood, glasses per view and style (`glasses-<style>-<view>`, one
 * frame; a style painted in all three views is one to pick). The view is the name's last part, a drawn view's number as every
 * sheet names it (`faceImage`). Letters: I ink, C eye colour, T white, M mouth, % shaded skin,
 * e brow (the hair colour's shade), G glasses (`glassesCell`); in the sheet the roles face.ink, face.eye, face.white,
 * face.mouth, face.skin-, face.brow and face.glasses.
 */
export const FACE_VIEWS = ['diagonal', 'front', 'side'] as const;
export type FaceView = (typeof FACE_VIEWS)[number];
/** The drawn view each face view is painted for (puppet.ts FACING_VIEWS). */
export const FACE_VIEW_DRAWN: Record<FaceView, 0 | 4 | 7> = { diagonal: 0, front: 4, side: 7 };
/** A face image's name: its kind, its shape or style if it has one, then the view's number (`glasses-classic-0`). */
export const faceImage = (kind: string, view: FaceView, style?: string) => `${kind}-${style ? `${style}-` : ''}${FACE_VIEW_DRAWN[view]}`;
export const EYE_STATES = ['open', 'aside', 'blink', 'laughing', 'surprised', 'surprised-aside', 'angry', 'angry-aside', 'sad', 'sad-aside'] as const;
export type EyeState = (typeof EYE_STATES)[number];
export const LASH_STATES = ['plain', 'surprised'] as const;
export type LashState = (typeof LASH_STATES)[number];
export const TALKS = ['half', 'open'] as const;
export type Talk = (typeof TALKS)[number];
export interface FaceShapes {
  eyes: Record<FaceView, Record<(typeof EYE_SHAPES)[number], Record<EyeState, string[]>>>;
  mouths: Record<FaceView, Record<Mood, string[]>>;
  brows: Record<FaceView, Record<(typeof BROWS)[number], Record<BrowState, string[]>>>;
  /** The lashes over open eyes, and over eyes opened wide. */
  lashes: Record<FaceView, Record<LashState, string[]>>;
  freckles: Record<FaceView, string[]>;
  /** Mouths talking: a talking character flips between these and its mood's own mouth. The mood stays in the eyes and brows. */
  talk: Record<FaceView, Record<Talk, string[]>>;
  glasses: Record<FaceView, Record<string, string[]>>;
  /** Each glasses pixel's alpha, 0 to 1, as painted: a see-through lens. */
  glassesAlpha: Record<FaceView, Record<string, number[][]>>;
  /** Each glasses pixel's colour name as painted (`glassesCell` tints it). */
  glassesNames: Record<FaceView, Record<string, (string | null)[][]>>;
}
/** Whose eyes and brows a mood borrows, with a mouth of its own: an evil grin scowls, gritted teeth stare. */
const LIKE: Partial<Record<Mood, Mood>> = { grin: 'angry', gritted: 'surprised' };
/** Brows change with three moods and those like them; every other mood shows them plain. A face with no brows still frowns, grieves and lifts them in surprise. */
export const BROW_STATES = ['plain', 'surprised', 'angry', 'sad'] as const;
export type BrowState = (typeof BROW_STATES)[number];
export const browState = (as: Mood, mood = LIKE[as] ?? as): BrowState => (mood === 'surprised' || mood === 'angry' || mood === 'sad' ? mood : 'plain');
/** The face roles' letters by their names in the `faces` sheet. */
const ROLE_LETTER: Record<string, string> = { 'face.ink': 'I', 'face.eye': 'C', 'face.white': 'T', 'face.mouth': 'M', 'face.skin-': '%', 'face.brow': 'e', 'face.glasses': 'G' };
/**
 * A pixel's role letter: by its role's name, else by its colour's value, so any black, white or blue of the palette paints a
 * face: black the ink (a glasses image's frame), white the highlight, any blue the eye colour a character tints. Brows are
 * all brow, in the hair colour, whatever they are painted in. Brows and glasses cast shadows, painted in the shadow colour (`S`).
 */
function letterOf(name: string, kind: string): string {
  if (name === 'role.shadow') return kind === 'brows' || kind === 'glasses' ? 'S' : '.';
  if (kind === 'brows') return 'e';
  if (kind === 'glasses') return 'G';
  if (ROLE_LETTER[name]) return ROLE_LETTER[name];
  const glasses = kind === 'glasses';
  const { key, tone } = splitName(name), hex = PALETTE[key as PaletteKey]?.[tone];
  return key === 'blue' ? 'C' : hex === PALETTE.white.base ? 'T' : hex === PALETTE.ink.base ? (glasses ? 'G' : 'I') : '.';
}
/** The faces sheet's images (or `images`, as the image editor paints them) as stamps of role letters: a frame per state (EYE_STATES, MOODS, BROW_STATES, LASH_STATES, TALKS). */
function shapesOf(images: Record<string, Img> = sheet('faces', facesSheet).images): FaceShapes {
  const frames = (name: string) => {
    const img = images[name];
    if (!img) throw new Error(`the faces sheet has no image ${name}`);
    return (f: number) => names(img, f).map((row) => row.map((n) => (n ? letterOf(n, name.split('-')[0]) : '.')).join(''));
  };
  const out = { eyes: {}, mouths: {}, brows: {}, lashes: {}, freckles: {}, talk: {}, glasses: {}, glassesAlpha: {}, glassesNames: {} } as FaceShapes;
  const alphas = (img: Img) => Array.from({ length: img.h }, (_, y) => Array.from({ length: img.w }, (_, x) => alphaOf(img.colors[indexAt(img, 0, x, y)] ?? { hex: '' }) / 255));
  const styles = Object.keys(images).flatMap((n) => n.match(/^glasses-(.+)-0$/)?.slice(1) ?? [])
    .filter((st) => FACE_VIEWS.every((v) => images[faceImage('glasses', v, st)])).sort();
  for (const view of FACE_VIEWS) {
    out.eyes[view] = Object.fromEntries(EYE_SHAPES.map((shape) => { const f = frames(faceImage('eyes', view, shape)); return [shape, Object.fromEntries(EYE_STATES.map((st, i) => [st, f(i)]))]; })) as FaceShapes['eyes'][FaceView];
    const m = frames(faceImage('mouths', view));
    out.mouths[view] = Object.fromEntries(MOODS.map((mood, i) => [mood, m(i)])) as FaceShapes['mouths'][FaceView];
    const l = frames(faceImage('lashes', view)), t = frames(faceImage('talk', view));
    out.lashes[view] = Object.fromEntries(LASH_STATES.map((st, i) => [st, l(i)])) as FaceShapes['lashes'][FaceView];
    out.talk[view] = Object.fromEntries(TALKS.map((st, i) => [st, t(i)])) as FaceShapes['talk'][FaceView];
    out.freckles[view] = frames(faceImage('freckles', view))(0);
    out.glasses[view] = Object.fromEntries(styles.map((st) => [st, frames(faceImage('glasses', view, st))(0)]));
    out.glassesAlpha[view] = Object.fromEntries(styles.map((st) => [st, alphas(images[faceImage('glasses', view, st)])]));
    out.glassesNames[view] = Object.fromEntries(styles.map((st) => [st, names(images[faceImage('glasses', view, st)])]));
    out.brows[view] = Object.fromEntries(BROWS.map((style) => { const f = frames(faceImage('brows', view, style)); return [style, Object.fromEntries(BROW_STATES.map((st, i) => [st, f(i)]))]; })) as FaceShapes['brows'][FaceView];
  }
  return out;
}
/** The eyes, mouths and brows, from the `faces` sheet (images/faces.png, painted in the image editor; a game's own laid over by image name). */
export const FACE_SHAPES: FaceShapes = shapesOf();
/** Draws faces from these images from now on, as the image editor paints them; looks made after it show them. Throws where one is missing, keeping the faces as they were. */
export const setFaceImages = (images: Record<string, Img>): void => void Object.assign(FACE_SHAPES, shapesOf(images));
/** The glasses to pick from: every style the faces sheet has in all three views, 'classic' first. */
export const GLASSES_STYLES = Object.keys(FACE_SHAPES.glasses.diagonal).sort((a, b) => +(b === 'classic') - +(a === 'classic'));
/** The kinds of images in the faces sheet, by their name's first part. */
export const FACE_KINDS = ['eyes', 'lashes', 'brows', 'mouths', 'talk', 'freckles', 'glasses'] as const;
export type FaceKind = (typeof FACE_KINDS)[number];
/** Where each stamp sits on the 21-wide head grid: column, row, width, height. */
export const FACE_REGIONS: Record<FaceKind, Record<FaceView, [number, number, number, number]>> = {
  eyes: { diagonal: [8, 11, 9, 4], front: [6, 11, 9, 4], side: [13, 11, 4, 4] },
  mouths: { diagonal: [10, 16, 6, 3], front: [7, 16, 7, 3], side: [15, 16, 3, 3] },
  brows: { diagonal: [8, 10, 9, 4], front: [5, 10, 11, 4], side: [13, 10, 4, 4] },
  lashes: { diagonal: [8, 11, 9, 4], front: [6, 11, 9, 4], side: [13, 11, 4, 4] },
  talk: { diagonal: [10, 16, 6, 3], front: [7, 16, 7, 3], side: [15, 16, 3, 3] },
  freckles: { diagonal: [6, 14, 12, 3], front: [4, 14, 12, 3], side: [12, 14, 4, 3] },
  // The whole head's width, temples and all, from above the brows to the mouth.
  glasses: { diagonal: [0, 8, 21, 9], front: [0, 8, 21, 9], side: [0, 8, 21, 9] },
};

/** Which eye stamp a mood shows. A laugh squeezes the eyes shut even mid-blink; dark moods keep their lids looking aside. */
export function eyeState(as: Mood, blink: boolean, aside: boolean): EyeState {
  const mood = LIKE[as] ?? as;
  if (mood === 'laughing') return 'laughing';
  if (blink || mood === 'closed') return 'blink';
  if (mood === 'surprised' || mood === 'angry' || mood === 'sad') return aside ? `${mood}-aside` : mood;
  return aside || mood === 'shifty' ? 'aside' : 'open';
}

/** The face features of one view as rows on the head grid: eye, lash, freckle, brow, glasses and mouth stamps. */
export function faceRows(o: FaceOptions, mood: Mood, blink: boolean, aside: boolean, view: FaceView, talk?: Talk): string[] {
  const grid = Array.from({ length: HEAD_STAMP.h }, () => Array<string>(HEAD_STAMP.w).fill('.'));
  const place = (rows: string[] | undefined, [x0, y0]: [number, number, number, number]) =>
    rows?.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.' && ch !== 'S' && grid[y0 + j]?.[x0 + i] !== undefined) grid[y0 + j][x0 + i] = ch; }));
  const state = eyeState(mood, blink, aside);
  const { eyes, lashes, freckles, brows, glasses, mouths, talk: talking } = FACE_SHAPES;
  place(eyes[view][o.eyes][state], FACE_REGIONS.eyes[view]);
  if (o.lashes && o.eyes !== 'small' && state !== 'laughing' && state !== 'blink') place(lashes[view][mood === 'surprised' ? 'surprised' : 'plain'], FACE_REGIONS.lashes[view]);
  if (o.freckles) place(freckles[view], FACE_REGIONS.freckles[view]);
  place(brows[view][o.brows][browState(mood)], FACE_REGIONS.brows[view]);
  if (o.glasses) place(glasses[view][glassesStyle(o, view)], FACE_REGIONS.glasses[view]);
  // The second tooth of the upper row is out.
  const mouth = talk ? talking[view][talk] : mouths[view][mood], teeth = o.gap ? mouth.findIndex((row) => row.includes('TT')) : -1;
  place(mouth.map((row, n) => (n === teeth ? row.replace('TT', 'TI') : row)), FACE_REGIONS.mouths[view]);
  return grid.map((row) => row.join(''));
}

/**
 * A glasses pixel's cell: painted in the neutral greys it takes the glasses colour at the same tone, as a garment does; the
 * `face.glasses` role takes it plain; every other colour stays as painted.
 */
export const glassesCell = (name: string, color: PaletteKey): Cell => cellOfName(swapped(name, { 'face.glasses': color, neutral: color })) ?? { key: color, shade: false };
/** The glasses style a face wears in a view: its own where painted, else the first. */
const glassesStyle = (o: FaceOptions, view: FaceView): string => (FACE_SHAPES.glasses[view][o.glassesStyle ?? ''] ? o.glassesStyle! : GLASSES_STYLES[0]);

/** The face for the views drawn mirrored: glasses painted for one side only (`eyepatch-left`) change over to the other side's, so they stay on the same eye. */
export function forMirror(o: FaceOptions): FaceOptions {
  const other = o.glassesStyle?.replace(/-(left|right)$/, (_, side) => (side === 'left' ? '-right' : '-left'));
  return o.glasses && GLASSES_STYLES.includes(other ?? '') && other !== o.glassesStyle ? { ...o, glassesStyle: other } : o;
}

/** Places rows written on the face grid into the larger head frame. */
const pad = (rows: string[]): string[] => {
  const dx = HEAD_FRAME.ax - HEAD_STAMP.ax, dy = HEAD_FRAME.ay - HEAD_STAMP.ay, blank = '.'.repeat(HEAD_FRAME.w);
  const wide = rows.map((row) => '.'.repeat(dx) + row + '.'.repeat(HEAD_FRAME.w - dx - row.length));
  return [...Array(dy).fill(blank), ...wide, ...Array(Math.max(0, HEAD_FRAME.h - dy - rows.length)).fill(blank)];
};

/** Role letters as cells: a capital a colour's base, a small letter its shade, '%' the shaded skin. */
const cellsOf = (rows: string[], legend: Record<string, PaletteKey>, skin: PaletteKey): Stamp => rows.map((row) => [...row].map((ch) =>
  (ch === '.' ? null : ch === '%' ? { key: skin, shade: true } : { key: legend[ch.toUpperCase()], shade: ch !== ch.toUpperCase() })));

/**
 * Builds the faces a character can show, for each view a face is seen in: 'neutral' is the mood itself, 'blink' the same with the
 * eyes shut, 'happy' what a cheerful action such as waving puts on, which is a laugh unless
 * the mood is a dark one, 'up' looks up in surprise, and 'talkHalf' and 'talkOpen' the mood with its mouth open. Brows take the hair colour.
 */
export function facesFor(skin: PaletteKey, options: FaceOptions = DEFAULT_FACE, hair: PaletteKey = 'hairBrown', mood: Mood = 'happy'): Faces {
  return { 0: faceSet('diagonal', skin, options, hair, mood), 4: faceSet('front', skin, options, hair, mood), 7: faceSet('side', skin, options, hair, mood) };
}

/** The faces of one view of the head, see `facesFor`. */
function faceSet(view: FaceView, skin: PaletteKey, options: FaceOptions, hair: PaletteKey, mood: Mood): Record<string, Stamp> {
  const legend = { I: 'ink', M: 'mouth', T: 'tooth', C: options.eyeColor ?? 'ink', E: hair, G: options.glassesColor ?? 'black' } as const;
  const make = (as: Mood, blink: boolean, aside = false, talk?: Talk) => {
    const rows = pad(faceRows(options, as, blink, aside, view, talk));
    // A glasses pixel painted see-through blends with the face under it (its alpha laid as the glasses stamp is, through pad).
    const style = options.glasses ? glassesStyle(options, view) : '', lens = style ? FACE_SHAPES.glassesAlpha[view][style] : undefined;
    const painted = style ? FACE_SHAPES.glassesNames[view][style] : undefined;
    // The face without glasses: what a see-through lens lies over (an eye, a brow), blended with it rather than the skin.
    const bare = style ? cellsOf(pad(faceRows({ ...options, glasses: false }, as, blink, aside, view, talk)), legend, skin) : undefined;
    const [gx, gy] = FACE_REGIONS.glasses[view], dx = HEAD_FRAME.ax - HEAD_STAMP.ax + gx, dy = HEAD_FRAME.ay - HEAD_STAMP.ay + gy;
    const brows = FACE_SHAPES.brows[view][options.brows][browState(as)], [bx, by] = FACE_REGIONS.brows[view];
    /** Whether a shadow falls at (x, y) of the head frame: the glasses', or the brows' where no solid glasses lie over it. */
    const castAt = (x: number, y: number) => {
      const g = style ? FACE_SHAPES.glasses[view][style][y - dy]?.[x - dx] : undefined;
      return g === 'S' || (brows[y - dy + gy - by]?.[x - dx + gx - bx] === 'S' && !(g === 'G' && (lens?.[y - dy]?.[x - dx] ?? 1) === 1));
    };
    return cellsOf(rows, legend, skin).map((row, y) => row.map((drawn, x) => {
      const cell = castAt(x, y) ? { ...(drawn ?? { key: skin, shade: false }), cast: true } : drawn;
      if (rows[y][x] !== 'G') return cell;
      const name = painted?.[y - dy]?.[x - dx], own = name ? { ...glassesCell(name, options.glassesColor ?? 'black'), ...(cell!.cast && { cast: true }) } : cell!, a = lens?.[y - dy]?.[x - dx] ?? 1;
      const under = bare?.[y]?.[x];
      return a < 1 ? { ...own, mix: a, ...(under && !under.key.startsWith('skin') && { under }) } : own;
    }));
  };
  const cheerful = mood === 'neutral' || mood === 'smile' || mood === 'happy' || mood === 'laughing';
  /** The head tipped back: the whole face a pixel higher on it. */
  const tipped = (face: Stamp): Stamp => [...face.slice(1), face[0].map(() => null)];
  // 'aside' looks away from where the face points: left on screen when the face points right.
  // 'smile' and 'surprised' are passing expressions; a dark mood keeps its own mouth for a smile.
  return {
    neutral: make(mood, false), blink: make(mood, true), happy: make(cheerful ? 'laughing' : mood, false), aside: make(mood, false, true),
    smile: make(cheerful ? 'smile' : mood, false), surprised: make('surprised', false), up: tipped(make('surprised', false)),
    talkHalf: make(mood, false, false, 'half'), talkOpen: make(mood, false, false, 'open'),
  };
}
