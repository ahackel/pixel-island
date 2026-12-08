// The body workshop: tries ways of generating the bare body (docs/painted-parts.md). Two so far: a skinned low-poly mesh seen
// from any angle (engine/character/mesh-body.ts), and 3D primitives ray-marched in the puppet's views (primitives.ts); both in three grey tones, posed by the puppet's own clips in all eight facings,
// beside the puppet's rule body; below it each part alone in the five drawn views, as templates to paint over. Nothing is saved.
import '../props/style.css';
import './style.css';
import { readLocal, writeLocal } from '../../shared/files.ts';
import { currentLang } from '../../shared/lang.ts';
import { h, savePicture, snapButton, topBar, word } from '../../shared/shell.ts';
import { box, choice, confirmDialog, field, fields, library, numberField, pixelButton, section, slider, toast, toggle, turnView, viewTools, workspace, type Library } from '../../ui/components.ts';
import { PALETTE, PALETTE_KEYS, SKIN_KEYS, type PaletteKey, type Tone } from '../../engine/core/palette.ts';
import { BODY_WINDOW as B, BUILDS, drawCharacter, PART_COLORS, FACING_NAMES, FACING_VIEWS, SPRITE_W, type Facing, type Pose, type Stamp } from '../../engine/core/puppet.ts';
import { AUTHORED, STAND } from '../../engine/core/poses.ts';
import { HEAD_SHAPES, NOSES } from '../../engine/character/base.ts';
import { DEFAULT_TYPE, referenceFrame, typeKey, typeLook, type BodyType } from '../images/underlay.ts';
import { anchorOnScreen, drawMeshBody, FACING_ANGLE, meshFaces, meshShading, meshWarp, type SpritePart } from '../../engine/character/mesh-body.ts';
import { blankImg, gameRawSheet, pack, picture, sheet as imageSheet, type Img, type SheetColor } from '../../engine/core/images.ts';
import { encodePngInBrowser } from '../../shared/png.ts';
import { saveSheetToProject } from '../../shared/project.ts';
import { toolHref } from '../../shared/tools.ts';
import { BODY_PARTS, DEFAULT_SHAPE, drawBody, partAt, toneAt, type BodyPart, type BodyPicture, type BodyShape } from '../../engine/character/primitives.ts';

const L = (en: string, de: string) => (currentLang() === 'de' ? de : en);

// ------------------------------------------------------------------ state

type Colour = 'grey' | 'skin' | 'parts';
type Generator = 'primitives' | 'mesh';
/** `angle`: where the viewer stands round the body, in degrees (mesh-body.ts); the primitives and the puppet take the nearest facing. */
/** `template`: how strongly the mesh itself shows over its pixels, 0 not at all. */
/** `face`: the mood whose face the mesh and the puppet wear, '' for none. `sprites`: the part groups drawn from their painted sprites. */
interface Prefs { clip: string; generator: Generator; angle: number; template: number; reference: number; puppet: number; type: BodyType; face: string; spin: boolean; smooth: boolean; shape: BodyShape; colour: Colour; skin: PaletteKey; compare: boolean; play: boolean; zoom: number; sprites: string[] }
const PREFS_KEY = 'pixel-body-tool';
const prefs: Prefs = { clip: 'walk', generator: 'mesh', angle: 45, template: 0.5, reference: 0, puppet: 0, type: { ...DEFAULT_TYPE }, face: 'neutral', spin: false, smooth: true, shape: structuredClone(DEFAULT_SHAPE), colour: 'grey', skin: 'skinB', compare: true, play: true, zoom: 6, sprites: [], ...readLocal<Partial<Prefs>>(PREFS_KEY, {}) };
// Saved shapes from before a field was added take it from the default, one level down too.
prefs.shape = Object.fromEntries(Object.entries(structuredClone(DEFAULT_SHAPE)).map(([k, v]) => [k, typeof v === 'object' ? { ...v, ...(prefs.shape as any)[k] } : (prefs.shape as any)[k] ?? v])) as BodyShape;
if (prefs.face === 'reference') prefs.face = 'neutral';
const savePrefs = () => writeLocal(PREFS_KEY, prefs);
// Lying is the upright figure turned a quarter; the workshop shows bodies upright, so those clips are left out.
const CLIPS = Object.entries(AUTHORED).filter(([, c]) => !c.frames[0].lie);
if (!AUTHORED[prefs.clip] || AUTHORED[prefs.clip].frames[0].lie) prefs.clip = 'walk';
/** Where the clip is: its frame, the same for every generator and the puppet. */
let frame = 0;
/**
 * The puppet's face for the drawn facing nearest `angle` (0 to 180: the left-hand ones are drawn mirrored), laid on the mesh
 * after it is drawn as the puppet lays it on its head: the view's own (front, side) or the 3/4 one; none from behind.
 */
const faceStamp = (angle: number): Stamp | undefined => {
  const { drawn, back } = FACING_VIEWS[nearestFacing(angle)];
  if (!prefs.face || back) return undefined;
  const own = drawn === 4 ? 'S' : drawn === 7 ? 'E' : null;
  const faces = (own && rule().views?.[own]?.faces) || rule().faces;
  return faces[prefs.face] ?? faces.neutral;
};

// The rule body to compare with: the body type, no items, the chosen face (none for ''). Made again when type or skin change.
let ruleOf = { key: '', look: typeLook(DEFAULT_TYPE) };
const rule = () => {
  const key = JSON.stringify([prefs.type, prefs.skin]);
  if (key !== ruleOf.key) ruleOf = { key, look: typeLook(prefs.type, prefs.skin) };
  return ruleOf.look;
};
const NO_FACE = { neutral: [] };
const ruleLook = () => prefs.face ? rule()
  : { ...rule(), faces: NO_FACE, views: Object.fromEntries(Object.entries(rule().views ?? {}).map(([v, o]) => [v, { ...o, faces: NO_FACE }])) };

// Pictures cost a few milliseconds each: kept until the shape changes.
let cache = new Map<string, BodyPicture>();
const body = (clip: string, n: number, facing: Facing, only?: BodyPart[], angle?: number): BodyPicture => {
  const mesh = prefs.generator === 'mesh';
  const a = (((Math.round(angle ?? FACING_ANGLE[facing])) % 360) + 360) % 360;
  const key = `${prefs.generator} ${clip} ${n} ${mesh ? a : facing} ${only?.join() ?? ''} ${prefs.face} ${prefs.sprites.join()} ${spritesMade}`;
  let p = cache.get(key);
  if (!p) {
    // Turning round makes a picture per degree and frame: a few thousand at most are kept.
    if (cache.size > 3000) cache = new Map();
    const pose = clip ? AUTHORED[clip].frames[n] : STAND, set = only && new Set(only);
    if (!mesh) p = drawBody(pose, facing, prefs.shape, set);
    else {
      // The left-hand side is the right-hand side mirrored, as the puppet draws it, so painted sprites serve both.
      const flip = a > 180, at = flip ? 360 - a : a;
      p = drawMeshBody(pose, at, prefs.shape, 8, prefs.smooth, set, faceStamp(at), spritesFor(clip, n, pose, at));
      if (flip) p = mirrored(p);
    }
    cache.set(key, p);
  }
  return p;
};
/** A picture mirrored about the puppet's middle line, between columns 32 and 33. */
function mirrored(p: BodyPicture): BodyPicture {
  const out: BodyPicture = { tone: new Uint8Array(p.tone.length), part: new Uint8Array(p.part.length), face: new Array(p.tone.length).fill(null) };
  for (let y = 0; y < SPRITE_W; y++) for (let x = 1; x < SPRITE_W; x++) {
    const from = y * SPRITE_W + SPRITE_W - x, to = y * SPRITE_W + x;
    out.tone[to] = p.tone[from]; out.part[to] = p.part[from]; out.face![to] = p.face?.[from] ?? null;
  }
  return out;
}
/** The puppet's facing nearest an angle, or the current one. */
const nearestFacing = (angle: number): Facing => (FACING_ANGLE as readonly number[]).indexOf((((Math.round(angle / 45) * 45) % 360) + 360) % 360) as Facing;
const facing = (): Facing => nearestFacing(prefs.angle);
function change(edit: (s: BodyShape) => void): void {
  edit(prefs.shape);
  savePrefs();
  cache = new Map();
  dirty = sheetDirty = true;
}

// ------------------------------------------------------------------ colours

const GREY: Record<Tone, string> = { shade: '#4d4d4d', base: '#8c8c8c', light: '#cfcfcf' };
// A colour of its own per part, in the same three tones, to see where one part ends and the next begins.
const PART_KEYS = BODY_PARTS.map((_, i) => PALETTE_KEYS[(i * 5 + 4) % PALETTE_KEYS.length]);
// Hair in the reference's near-black brown: no palette triple has it, so it is built from three palette colours.
const WORN: Partial<Record<BodyPart, Record<Tone, string>>> = { shirt: PALETTE.white, shorts: PALETTE.blue, hair: { shade: PALETTE.black.base, base: PALETTE.hairBlack.base, light: PALETTE.brown.base } };
function colourOf(p: BodyPicture, x: number, y: number): string | null {
  const tone = toneAt(p, x, y);
  if (!tone) return null;
  const own = p.face?.[y * SPRITE_W + x];
  if (own) return own;
  // Clothes and hair in their own colours over grey or skin.
  const part = partAt(p, x, y), worn = part && WORN[part];
  if (prefs.colour !== 'parts' && worn) return worn[tone];
  if (prefs.colour === 'grey') return GREY[tone];
  if (prefs.colour === 'skin') return PALETTE[prefs.skin][tone];
  return PALETTE[PART_KEYS[BODY_PARTS.indexOf(part!)]][tone];
}

/** The body window of a picture into a canvas at `x`, `y`; or of a puppet sprite. */
function paint(ctx: CanvasRenderingContext2D, get: (x: number, y: number) => string | null, x0: number, y0: number, area = B): void {
  const img = ctx.createImageData(area.w, area.h);
  for (let y = 0; y < area.h; y++) for (let x = 0; x < area.w; x++) {
    const hex = get(area.x + x, area.y + y);
    if (!hex) continue;
    const o = (y * area.w + x) * 4;
    for (let c = 0; c < 3; c++) img.data[o + c] = parseInt(hex.slice(1 + 2 * c, 3 + 2 * c), 16);
    img.data[o + 3] = 255;
  }
  const tmp = new OffscreenCanvas(area.w, area.h);
  tmp.getContext('2d')!.putImageData(img, 0, 0);
  ctx.drawImage(tmp, x0, y0);
}

// ------------------------------------------------------------------ pictures

const big = h('canvas', { class: 'stage__sprite body__big', width: String(B.w * 2 + 4), height: String(B.h) });
// The mesh at the screen's own resolution, over the generated figure (the left one).
const overlay = h('canvas', { class: 'body__overlay' });
const figure = h('div', { class: 'body__figure' }, big, overlay);

/** The posed mesh drawn smooth over the pixels: each face filled by how much it faces the light, its edges drawn thin. */
function drawOverlay(pose: Pose): void {
  const show = prefs.generator === 'mesh' && prefs.template > 0;
  overlay.hidden = !show;
  if (!show) return;
  const k = prefs.zoom * (devicePixelRatio || 1);
  overlay.width = B.w * k;
  overlay.height = B.h * k;
  overlay.style.width = `${B.w * prefs.zoom}px`;
  overlay.style.height = `${B.h * prefs.zoom}px`;
  overlay.style.opacity = String(prefs.template);
  // Mirrored as the pixels are: about the middle line, half a pixel right of the window's middle.
  const flip = prefs.angle % 360 > 180, at = flip ? 360 - (prefs.angle % 360) : prefs.angle % 360;
  overlay.style.transform = flip ? `translateX(${prefs.zoom}px) scaleX(-1)` : '';
  const ctx = overlay.getContext('2d')!;
  // Shaded smoothly, normals blended across faces, at the canvas's own pixels.
  const lit = meshShading(pose, at, prefs.shape, 8, k, B);
  const img = ctx.createImageData(overlay.width, overlay.height);
  lit.forEach((l, i) => {
    if (Number.isNaN(l)) return;
    const v = Math.round(50 + 190 * Math.max(0, Math.min(1, (l + 0.3) / 1.3)));
    img.data.set([v, v, v, 255], i * 4);
  });
  ctx.putImageData(img, 0, 0);
  // The faces' edges, faint, so the mesh still shows.
  ctx.setTransform(k, 0, 0, k, -B.x * k, -B.y * k);
  ctx.lineWidth = 1 / k;
  ctx.strokeStyle = 'rgb(0 0 0 / 0.18)';
  for (const f of meshFaces(pose, at, prefs.shape)) {
    ctx.beginPath();
    f.corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
  }
}
/** The whole frame the strip shows; -1 to draw it again. */
let stripAt = -1;
const strip = h('canvas', { class: 'body__strip', width: String(B.w * 8), height: String(B.h * 2) });
const sheet = h('div', { class: 'body__sheet' });

function drawFigures(): void {
  const ctx = big.getContext('2d')!;
  const both = prefs.compare;
  big.width = both ? B.w * 2 + 4 : B.w;
  ctx.clearRect(0, 0, big.width, big.height);
  const whole = Math.floor(frame);
  const pose = AUTHORED[prefs.clip].frames[whole];
  const p = body(prefs.clip, whole, facing(), undefined, prefs.angle);
  paint(ctx, (x, y) => colourOf(p, x, y), 0, 0);
  // The reference turnaround over the figure, in the facing nearest the angle, to compare against.
  const ref = prefs.reference > 0 ? referenceFrame(facing()) : null;
  if (ref) {
    ctx.globalAlpha = prefs.reference;
    paint(ctx, (x, y) => ref(x - B.x, y - B.y), 0, 0);
    ctx.globalAlpha = 1;
  }
  const s = drawCharacter(ruleLook(), pose, facing(), { face: prefs.face || undefined });
  // The puppet over the figure too, to see where they differ.
  if (prefs.puppet > 0) {
    ctx.globalAlpha = prefs.puppet;
    paint(ctx, (x, y) => s.get(x, y), 0, 0);
    ctx.globalAlpha = 1;
  }
  if (both) paint(ctx, (x, y) => s.get(x, y), B.w + 4, 0);
  big.style.width = `${big.width * prefs.zoom}px`;
  big.style.height = `${big.height * prefs.zoom}px`;
  drawOverlay(pose);
  stageTag.textContent = `${AUTHORED[prefs.clip].name} ${whole + 1}/${AUTHORED[prefs.clip].frames.length} · ${prefs.generator === 'mesh' ? `${Math.round(prefs.angle) % 360}° · ` : ''}${facing()} ${FACING_NAMES[facing()]}`;
  // Every facing, at whole frames only: eight pictures a time are too many to draw every frame.
  if (whole === stripAt) return;
  stripAt = whole;
  const sctx = strip.getContext('2d')!;
  sctx.clearRect(0, 0, strip.width, strip.height);
  for (let f = 0; f < 8; f++) {
    const q = body(prefs.clip, whole, f as Facing);
    paint(sctx, (x, y) => colourOf(q, x, y), f * B.w, 0);
    const s = drawCharacter(ruleLook(), pose, f as Facing, { face: prefs.face || undefined });
    paint(sctx, (x, y) => s.get(x, y), f * B.w, B.h);
  }
}

/** Each part alone, standing, in the five drawn views, cut to its size: the templates. */
/** The part groups: each a template row, and each can be drawn from painted sprites, moved with `anchor` or painted per clip frame. */
const GROUPS: { id: string; words: [string, string]; parts: BodyPart[]; anchor?: 'head' | 'pelvis' }[] = [
  { id: 'head', words: ['Head', 'Kopf'], parts: ['head', 'ear'], anchor: 'head' },
  { id: 'nose', words: ['Nose', 'Nase'], parts: ['nose'], anchor: 'head' },
  { id: 'torso', words: ['Torso', 'Rumpf'], parts: ['torso'], anchor: 'pelvis' },
  { id: 'arm', words: ['Arm', 'Arm'], parts: ['upperArm', 'forearm', 'hand', 'thumb'] },
  { id: 'leg', words: ['Leg', 'Bein'], parts: ['thigh', 'shin', 'foot'] },
];
// Hands and feet were groups of their own once: they are the arm's and the leg's now.
prefs.sprites = prefs.sprites.filter((id) => GROUPS.some((g) => g.id === id));

// ------------------------------------------------------------------ sprites

// A group in sprite mode is drawn from images of the game's `body-parts` sheet, painted in the image editor: one per drawn view
// (`head-4`), and for the limbs one per view and clip with a frame per clip frame (`arm-0-walk`). They hold the parts' tones in a
// fixed ramp per material, so they read back as part and tone and still take the workshop's colours; any other colour is kept.
const SPRITES = 'body-parts';
const RAMPS: Record<'skin' | 'shirt' | 'shorts' | 'hair', PaletteKey> = { skin: 'skinB', shirt: 'white', shorts: 'blue', hair: 'hairBrown' };
const TONES = ['shade', 'base', 'light'] as const;
/** A stored colour: its material and tone. */
const READ = new Map(Object.entries(RAMPS).flatMap(([m, k]) => TONES.map((t, i) => [PALETTE[k][t].toLowerCase(), { m, tone: i + 1 }] as const)));
const spriteImgs = new Map<string, Img>(Object.entries(gameRawSheet(SPRITES) ? imageSheet(SPRITES).images : {}));
/** Bumped when sprites are made, so pictures drawn before are drawn again. */
let spritesMade = 0;
// Kept per body type: `head-round-4`, `torso-slim-f-4`, `arm-slim-0-walk`.
const spriteName = (g: (typeof GROUPS)[number], view: Facing, clip: string) => `${g.id}-${typeKey(g.id, prefs.type)}-${view}${g.anchor ? '' : `-${clip.toLowerCase()}`}`;
/** The groups in sprite mode as the mesh takes them, seen from `angle` (0 to 180) at frame `n` of `clip`; a group without its image is left to the mesh. */
function spritesFor(clip: string, n: number, pose: Pose, angle: number): SpritePart[] {
  const view = nearestFacing(angle);
  return GROUPS.flatMap((g) => {
    const img = prefs.sprites.includes(g.id) && (g.anchor || clip) ? spriteImgs.get(spriteName(g, view, clip)) : undefined;
    if (!img) return [];
    const pic = picture(img, g.anchor ? 0 : n), skin = BODY_PARTS.indexOf(g.parts[0]), at = spriteAt(img);
    // The parts it was made from: an arm made before arms held their hands leaves the hand to the mesh.
    const parts = typeof img.data.parts === 'string' ? (img.data.parts.split(',') as BodyPart[]) : g.parts;
    // A rigid part moves with its bone, from where it stood when its sprite was made.
    let dx = 0, dy = 0;
    if (g.anchor) {
      const [x0, y0] = anchorOnScreen(STAND, FACING_ANGLE[view], prefs.shape, g.anchor), [x1, y1] = anchorOnScreen(pose, angle, prefs.shape, g.anchor);
      dx = Math.round(x1 - x0); dy = Math.round(y1 - y0);
    }
    return [{ parts, get: (x: number, y: number) => {
      const hex = pic.get(x - B.x - at.x - dx, y - B.y - at.y - dy)?.toLowerCase();
      if (!hex) return null;
      const r = READ.get(hex);
      return r ? { tone: r.tone, part: r.m === 'skin' ? skin : BODY_PARTS.indexOf(r.m as BodyPart), colour: null } : { tone: 2, part: skin, colour: hex };
    } }];
  });
}
/** Where a sprite's top left lies in the body window (its data `x`, `y`): sprites are cut to what is painted. */
const spriteAt = (img: Img) => ({ x: typeof img.data.x === 'number' ? img.data.x : 0, y: typeof img.data.y === 'number' ? img.data.y : 0 });
/** A sprite cut to what any of its frames draws, a pixel round it to paint into, its place kept in its data. */
function cropSprite(img: Img): Img {
  const stride = img.w * img.frames;
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let i = 0; i < stride; i++) if (img.px[y * stride + i]) {
    const x = i % img.w;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return img;
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(img.w - 1, x1 + 1); y1 = Math.min(img.h - 1, y1 + 1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, at = spriteAt(img), px = new Uint8Array(w * img.frames * h);
  for (let f = 0; f < img.frames; f++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w * img.frames + f * w + x] = img.px[(y0 + y) * stride + f * img.w + x0 + x];
  return { ...img, w, h, px, data: { ...img.data, x: at.x + x0, y: at.y + y0 } };
}
/** A group's sprite for a view: the mesh part rendered in its ramps, standing or in every frame of `clip`. */
function renderSprite(g: (typeof GROUPS)[number], view: Facing, clip: string): Img {
  const poses = g.anchor ? [STAND] : AUTHORED[clip].frames;
  const colors: SheetColor[] = [{ hex: '#000000' }], slot = new Map<string, number>();
  const img = blankImg(spriteName(g, view, clip), B.w, B.h, poses.length, 'game', colors);
  img.data.parts = g.parts.join(',');
  poses.forEach((pose, f) => {
    const p = drawMeshBody(pose, FACING_ANGLE[view], prefs.shape, 8, prefs.smooth, new Set(g.parts));
    for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) {
      const tone = toneAt(p, B.x + x, B.y + y), part = partAt(p, B.x + x, B.y + y);
      if (!tone) continue;
      const name = RAMPS[part === 'shirt' || part === 'shorts' || part === 'hair' ? part : 'skin'] + ({ shade: '-', base: '', light: '+' } as const)[tone];
      if (!slot.has(name)) { slot.set(name, colors.length); colors.push({ hex: PALETTE[name.replace(/[-+]$/, '') as PaletteKey][tone], name }); }
      img.px[y * B.w * poses.length + f * B.w + x] = slot.get(name)!;
    }
  });
  return cropSprite(img);
}
/** Opens a group's sprite for a drawn view (and, for the limbs, the current clip) in the image editor, making it first if need be. */
async function editSprite(g: (typeof GROUPS)[number], view: Facing): Promise<void> {
  const name = spriteName(g, view, prefs.clip);
  if (spriteImgs.has(name) || (await setSprite(g, true))) location.href = `${toolHref('images')}#${SPRITES}/${name}`;
}
/** Saves the sprites to the project's sheet; on failure says so, and the sprites go back to `before`. */
async function saveSprites(before: Map<string, Img>): Promise<boolean> {
  const packed = pack(SPRITES, 'game', [...spriteImgs.values()]);
  if (await saveSheetToProject(SPRITES, await encodePngInBrowser(packed), packed.atlas)) return true;
  spriteImgs.clear();
  before.forEach((img, name) => spriteImgs.set(name, img));
  toast(L('Could not save the sprites: run the local dev server.', 'Konnte die Sprites nicht speichern: starte den lokalen Dev-Server.'));
  return false;
}
/** A group's images of the current body type: every view and clip. */
const spritesOf = (g: (typeof GROUPS)[number]) => [...spriteImgs.keys()].filter((name) => name.startsWith(`${g.id}-${typeKey(g.id, prefs.type)}-`));
/** Deletes a group's images of the current body type and saves the sheet; on failure they are kept. */
async function deleteSprites(g: (typeof GROUPS)[number]): Promise<boolean> {
  const before = new Map(spriteImgs);
  spritesOf(g).forEach((name) => spriteImgs.delete(name));
  return saveSprites(before);
}
/** The other body types with sprites of their own for a group: each the current type with only what the group is kept by changed. */
function otherTypes(g: (typeof GROUPS)[number]): BodyType[] {
  const p = prefs.type;
  const all = ({
    head: HEAD_SHAPES.map((head) => ({ ...p, head })),
    nose: NOSES.map((nose) => ({ ...p, nose })),
    torso: BUILDS.flatMap((b) => (['m', 'f'] as const).map((frame) => ({ ...p, build: b.id, frame }))),
  } as Record<string, BodyType[]>)[g.id] ?? BUILDS.map((b) => ({ ...p, build: b.id }));
  return all.filter((t) => typeKey(g.id, t) !== typeKey(g.id, p));
}
/**
 * A sprite carried onto another body shape: each pixel of the part drawn in shape `to` takes the source's pixel at the same
 * point of the mesh drawn in the current shape, so the paint, the cleanups and erased edges move with the surface.
 */
function deriveSprite(src: Img, name: string, view: Facing, poses: Pose[], parts: BodyPart[], to: BodyShape): Img {
  const img = blankImg(name, B.w, B.h, poses.length, 'game', src.colors.map((c) => ({ ...c })));
  img.data = { ...src.data, x: 0, y: 0 };
  const at = spriteAt(src), stride = src.w * src.frames;
  poses.forEach((pose, f) => {
    const warp = meshWarp(pose, FACING_ANGLE[view], prefs.shape, to, new Set(parts)), sf = Math.min(f, src.frames - 1);
    for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) {
      const i = ((B.y + y) * SPRITE_W + B.x + x) * 2;
      if (Number.isNaN(warp[i])) continue;
      const u = Math.floor(warp[i]) - B.x - at.x, v = Math.floor(warp[i + 1]) - B.y - at.y;
      if (u >= 0 && v >= 0 && u < src.w && v < src.h) img.px[y * B.w * poses.length + f * B.w + x] = src.px[v * stride + sf * src.w + u];
    }
  });
  return cropSprite(img);
}
/**
 * Makes a group's sprites for every other body type from this type's, keeping any the other types already have, and saves the sheet.
 * shortcut: the source is taken as drawn in the current shape; sliders moved since it was made shift the carried paint, fine while types keep their shapes.
 */
async function deriveSprites(g: (typeof GROUPS)[number]): Promise<void> {
  const before = new Map(spriteImgs), prefix = `${g.id}-${typeKey(g.id, prefs.type)}-`;
  let made = 0;
  for (const t of otherTypes(g)) {
    const to = structuredClone(prefs.shape);
    typeShape(t, to);
    for (const src of spritesOf(g).map((n) => spriteImgs.get(n)!)) {
      // `4` or `4-walk`: the view and, for a limb, the clip.
      const [view, clipName] = src.name.slice(prefix.length).split('-');
      const clip = Object.keys(AUTHORED).find((k) => k.toLowerCase() === clipName);
      const name = `${g.id}-${typeKey(g.id, t)}-${src.name.slice(prefix.length)}`;
      if (spriteImgs.has(name) || (!g.anchor && !clip)) continue;
      const parts = typeof src.data.parts === 'string' ? (src.data.parts.split(',') as BodyPart[]) : g.parts;
      spriteImgs.set(name, deriveSprite(src, name, Number(view) as Facing, g.anchor ? [STAND] : AUTHORED[clip!].frames, parts, to));
      made++;
    }
  }
  if (made && !(await saveSprites(before))) return;
  spritesMade++;
  toast(L(`Derived ${made} sprites`, `${made} Sprites abgeleitet`));
}
/**
 * Turns a group's sprite mode on or off. On, it first makes what images it lacks (for the current clip) and saves the sheet;
 * off, it asks whether to delete the group's images of this body type too, every view and clip.
 */
async function setSprite(g: (typeof GROUPS)[number], on: boolean): Promise<boolean> {
  const before = new Map(spriteImgs);
  if (on) {
    const missing = VIEWS.map((v) => spriteName(g, v, prefs.clip)).filter((name) => !spriteImgs.has(name));
    if (missing.length) {
      for (const v of VIEWS) if (!spriteImgs.has(spriteName(g, v, prefs.clip))) spriteImgs.set(spriteName(g, v, prefs.clip), renderSprite(g, v, prefs.clip));
      if (!(await saveSprites(before))) return false;
    }
  } else {
    const n = spritesOf(g).length;
    // Kept on when the sheet cannot be saved, so nothing looks gone that is not.
    if (n && await confirmDialog(L(`Delete the ${g.words[0].toLowerCase()}'s sprites of this body type too? ${n} images, painted ones included.`,
      `Die Sprites von ${g.words[1]} dieses Körpertyps auch löschen? ${n} Bilder, gemalte eingeschlossen.`)) && !(await deleteSprites(g))) return false;
  }
  prefs.sprites = on ? [...new Set([...prefs.sprites, g.id])] : prefs.sprites.filter((id) => id !== g.id);
  savePrefs();
  spritesMade++;
  stripAt = -1;
  dirty = sheetDirty = true;
  mount();
  render();
  return true;
}
const VIEWS: Facing[] = [0, 3, 4, 6, 7];
function drawSheet(): void {
  // A group in sprite mode is marked; a click on one of its views opens that view's sprite in the image editor.
  sheet.replaceChildren(...GROUPS.map((g) => h('div', { class: `body__group${prefs.sprites.includes(g.id) && prefs.generator === 'mesh' ? ' body__group--sprite' : ''}` },
    h('span', { class: 'body__label' }, L(...g.words)),
    ...VIEWS.map((f) => {
      const p = body('', 0, f, g.parts);
      // Cut to what is drawn, a pixel round it.
      let x0 = SPRITE_W, y0 = SPRITE_W, x1 = -1, y1 = -1;
      for (let y = 0; y < SPRITE_W; y++) for (let x = 0; x < SPRITE_W; x++) if (toneAt(p, x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const area = x1 < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: x0 - 1, y: y0 - 1, w: x1 - x0 + 3, h: y1 - y0 + 3 };
      const c = h('canvas', { width: String(area.w), height: String(area.h), title: `${L(...g.words)} · ${FACING_NAMES[f]}` });
      paint(c.getContext('2d')!, (x, y) => colourOf(p, x, y), 0, 0, area);
      c.style.width = `${area.w * 4}px`;
      c.style.height = `${area.h * 4}px`;
      if (prefs.sprites.includes(g.id) && prefs.generator === 'mesh') {
        c.title = `${L(...g.words)} · ${FACING_NAMES[f]} · ${L('sprite: click to paint it in the image editor', 'Sprite: klicken, um es im Bildeditor zu malen')}`;
        c.addEventListener('click', () => void editSprite(g, f));
      }
      return c;
    }))));
}

// ------------------------------------------------------------------ panel

const num = (words: string, tip: string, value: number, min: number, max: number, set: (s: BodyShape, v: number) => void, step = 0.1) =>
  field({ words }, numberField({ words: '', tip }, value, (v) => change((s) => set(s, v)), { min, max, step, width: 44 }));

/**
 * What a body type sets on the shape, as a start the sliders still change: the puppet's builds as torso width and limb
 * thickness, the frame as the waist (none for the sturdy build, as the puppet), the head shape as width and rounding, the nose's size.
 * shortcut: the mesh head is a rounded ellipsoid, so a heart head is only rounder and the nose only a size; shape them in the head sprite.
 */
function typeShape(t: BodyType, s: BodyShape): void {
  const [width, armTop, armBottom, legTop, legBottom] = ({ thin: [7, 1.2, 1, 1.8, 1.4], slim: [9, 1.6, 1.3, 2.2, 1.7], sturdy: [11, 2, 1.7, 2.7, 2.2] } as Record<string, number[]>)[t.build];
  s.torso.width = width;
  s.arm = { top: armTop, bottom: armBottom };
  s.leg = { top: legTop, bottom: legBottom };
  s.torso.waist = t.build === 'sturdy' ? 1 : t.frame === 'f' ? 0.72 : 0.85;
  Object.assign(s.head, { round: { rx: 7, round: 0.4 }, thin: { rx: 6, round: 0.4 }, square: { rx: 7, round: 0.15 }, heart: { rx: 7.3, round: 0.6 } }[t.head]);
  s.nose = { small: 1.1, long: 1.6, thick: 1.5 }[t.nose];
}
// The mesh matched to the puppet: the shape values moved one at a time, by coarse steps and then finer ones (a pixel count
// changes in jumps, so small steps alone stall), while fewer pixels differ
// between the puppet's parts and the mesh's, standing in the five drawn views. Head, torso, arms and legs are told apart, so a
// thick arm cannot pass for a wide torso.
const PUPPET_GROUP: Record<string, number> = {
  [PART_COLORS.head]: 1, [PART_COLORS.face]: 1, [PART_COLORS.ear]: 1, [PART_COLORS.torso]: 2,
  [PART_COLORS.workArm]: 3, [PART_COLORS.freeArm]: 3, [PART_COLORS.behind]: 3, [PART_COLORS.legs]: 4,
};
const MESH_GROUP: Partial<Record<BodyPart, number>> = { head: 1, nose: 1, ear: 1, torso: 2, upperArm: 3, forearm: 3, hand: 3, thumb: 3, thigh: 4, shin: 4, foot: 4 };
/** The values matching moves: path, the slider's range, the first step (twice the slider's, so the half step is the slider's). */
const FIT: [string, number, number, number][] = [
  ['spread', 0.5, 1.2, 0.1], ['torso.width', 4, 14, 1], ['torso.depth', 2, 10, 1], ['torso.waist', 0.5, 1.2, 0.1],
  ['arm.top', 0.5, 3, 0.2], ['arm.bottom', 0.5, 3, 0.2], ['leg.top', 0.5, 4, 0.2], ['leg.bottom', 0.5, 4, 0.2],
  ['hand.size', 0.5, 3, 0.2], ['foot.length', 1, 8, 0.4], ['foot.width', 1, 6, 0.4],
  ['head.rx', 3, 10, 0.2], ['head.ry', 3, 10, 0.2], ['head.rz', 3, 10, 0.2], ['head.lift', 3, 12, 0.2], ['head.round', 0.05, 1, 0.1],
  ['nose', 0, 3, 0.2], ['ears', 0, 3, 0.2],
];
type Obj = Record<string, unknown>;
/** The object holding a shape value, and its key. */
const slot = (s: BodyShape, path: string): [Obj, string] => {
  const keys = path.split('.');
  return [keys.slice(0, -1).reduce((o, k) => o[k] as Obj, s as unknown as Obj), keys[keys.length - 1]];
};
/** How many pixels differ in part between the puppet (`parts`, its pictures in the five views) and the mesh of a shape. */
function mismatch(shape: BodyShape, parts: ReturnType<typeof drawCharacter>[]): number {
  // Bare: clothes and hair only tint or add to the mesh, and the puppet wears nothing.
  const bare = { ...shape, hair: 0, clothes: { ...shape.clothes, shirt: false, shorts: 0, sleeve: 0 } };
  let n = 0;
  VIEWS.forEach((v, i) => {
    const mesh = drawMeshBody(STAND, FACING_ANGLE[v], bare, 8, prefs.smooth);
    for (let y = B.y; y < B.y + B.h; y++) for (let x = B.x; x < B.x + B.w; x++) {
      const part = partAt(mesh, x, y);
      if ((part ? MESH_GROUP[part] ?? 0 : 0) !== (PUPPET_GROUP[parts[i].get(x, y) ?? ''] ?? 0)) n++;
    }
  });
  return n;
}
let matching = false;
async function matchPuppet(): Promise<void> {
  if (matching) return;
  matching = true;
  toast(L('Matching the puppet…', 'Passe an die Puppe an…'));
  const parts = VIEWS.map((v) => drawCharacter(rule(), STAND, v, { parts: true }));
  const s = structuredClone(prefs.shape);
  const start = mismatch(s, parts);
  let best = start;
  for (const scale of [2, 1, 0.5]) for (let better = true; better;) {
    better = false;
    for (const [path, min, max, step] of FIT) {
      const [o, k] = slot(s, path);
      for (const dir of [1, -1]) for (;;) {
        const was = o[k] as number, v = Number(Math.min(max, Math.max(min, was + dir * step * scale)).toFixed(3));
        if (v === was) break;
        o[k] = v;
        const m = mismatch(s, parts);
        if (m >= best) { o[k] = was; break; }
        best = m;
        better = true;
      }
      // A breath between values, so the page stays alive.
      await new Promise(requestAnimationFrame);
    }
  }
  change((n) => Object.assign(n, s));
  render();
  matching = false;
  toast(L(`Matched: ${start} → ${best} pixels differ`, `Angepasst: ${start} → ${best} Pixel verschieden`));
}

/** Picks one choice of the body type: the shape takes it, and the sprites are this type's. */
function setType<K extends keyof BodyType>(k: K, v: BodyType[K]): void {
  prefs.type = { ...prefs.type, [k]: v };
  change((s) => typeShape(prefs.type, s));
  spritesMade++;
  stripAt = -1;
  mount();
  render();
}

function panel(): Node[] {
  const s = prefs.shape, t = prefs.type;
  const pick = <K extends keyof BodyType>(k: K, words: string, tip: string, options: { id: string; words: string }[]) =>
    field({ words }, choice(tip, options, () => t[k], (id) => setType(k, id as BodyType[K]), 'list'));
  return [
    section({ words: L('Body type', 'Körpertyp') }, [
      h('p', { class: 'note' }, L('The puppet\'s body types. Each sets the shape below as a start, and has its own sprites: a head per head shape, a nose per nose, the torso per build and frame, arms and legs per build.',
        'Die Körpertypen der Puppe. Jeder setzt die Form unten als Anfang und hat eigene Sprites: ein Kopf je Kopfform, eine Nase je Nase, der Rumpf je Statur und Körperbau, Arme und Beine je Statur.')),
      fields(
        pick('build', L('Build', 'Statur'), L('How wide the torso and how thick the limbs are', 'Wie breit der Rumpf und wie dick die Glieder sind'),
          BUILDS.map((b) => ({ id: b.id, words: ({ thin: L('Very slim', 'Sehr schlank'), slim: L('Slim', 'Schlank'), sturdy: L('Sturdy', 'Kräftig') } as Record<string, string>)[b.id] ?? b.label }))),
        pick('frame', L('Frame', 'Körperbau'), L('A woman\'s frame has a narrower waist and a bust', 'Ein weiblicher Körperbau hat eine schmalere Taille und Brust'),
          [{ id: 'm', words: L('Man', 'Mann') }, { id: 'f', words: L('Woman', 'Frau') }]),
        pick('head', L('Head', 'Kopf'), L('The outline of the head', 'Der Umriss des Kopfes'),
          HEAD_SHAPES.map((id) => ({ id, words: { round: L('Round', 'Rund'), heart: L('Heart', 'Herz'), thin: L('Thin', 'Schmal'), square: L('Square', 'Eckig') }[id] }))),
        pick('nose', L('Nose', 'Nase'), L('The nose, which shapes the head side on', 'Die Nase, die den Kopf von der Seite formt'),
          NOSES.map((id) => ({ id, words: { small: L('Small', 'Klein'), long: L('Long', 'Lang'), thick: L('Thick', 'Dick') }[id] }))),
      ),
      pixelButton(L('Move the shape\'s values until the mesh matches the puppet of this body type as closely as it can, standing in the five drawn views',
        'Die Werte der Form verschieben, bis das Netz der Puppe dieses Körpertyps so nah wie möglich kommt, stehend in den fünf gezeichneten Ansichten'),
        { icon: 'person', words: L('Match puppet', 'An Puppe anpassen') }, () => void matchPuppet()),
    ]),
    section({ words: L('Generator', 'Erzeugung') }, [
      choice(L('Made from', 'Gemacht aus'), [
        { id: 'mesh', words: L('Mesh', 'Netz') }, { id: 'primitives', words: L('Primitives', 'Grundformen') },
      ], () => prefs.generator, (id) => { prefs.generator = id as Generator; savePrefs(); mount(); render(); }, 'buttons'),
      h('p', { class: 'note' }, prefs.generator === 'mesh'
        ? L('A skinned low-poly mesh, seen from any angle: turn it with the arrows or drag the figure.', 'Ein gehäutetes Low-Poly-Netz, aus jedem Winkel: drehe es mit den Pfeilen oder ziehe die Figur.')
        : L('Shapes ray-marched in the puppet\'s five drawn views, mirrored for the other three.', 'Formen, in den fünf gezeichneten Ansichten der Puppe abgetastet, für die anderen drei gespiegelt.')),
      ...(prefs.generator === 'mesh' ? [fields(
        field({ words: L('Face', 'Gesicht') }, choice(L('The face the head wears', 'Das Gesicht auf dem Kopf'), [{ id: '', words: L('None', 'Keins') }, ...Object.keys(rule().faces).map((id) => ({ id, words: id }))],
          () => prefs.face, (id) => { prefs.face = id; savePrefs(); cache = new Map(); dirty = sheetDirty = true; }, 'list')),
        field({ words: L('Template', 'Vorlage') }, slider(L('How strongly the mesh itself shows over its pixels', 'Wie stark das Netz selbst über seinen Pixeln zu sehen ist'), prefs.template,
          (v) => { prefs.template = v; savePrefs(); dirty = true; }, 60, (v) => `${Math.round(v * 100)}%`)),
        ...(referenceFrame(4) ? [field({ words: L('Reference', 'Referenz') }, slider(L('How strongly the reference turnaround shows over the figure, in the facing nearest the angle', 'Wie stark die Referenz über der Figur zu sehen ist, in der Richtung nächst dem Winkel'), prefs.reference,
          (v) => { prefs.reference = v; savePrefs(); dirty = true; }, 60, (v) => `${Math.round(v * 100)}%`))] : []),
        field({ words: L('Puppet', 'Puppe') }, slider(L('How strongly the puppet\'s rule body shows over the figure, in the facing nearest the angle', 'Wie stark der Regelkörper der Puppe über der Figur zu sehen ist, in der Richtung nächst dem Winkel'), prefs.puppet,
          (v) => { prefs.puppet = v; savePrefs(); dirty = true; }, 60, (v) => `${Math.round(v * 100)}%`)),
        num(L('Spread', 'Abstand'), L('How far apart shoulders and hips are, of the puppet\'s spacing', 'Wie weit Schultern und Hüften auseinander sind, vom Abstand der Puppe'), prefs.shape.spread, 0.5, 1.2, (n, v) => (n.spread = v), 0.05),
        num(L('Tilt', 'Neigung'), L('How far from above the body is seen, in degrees: 30 is the world\'s view, less shows the face fuller', 'Wie weit von oben der Körper gesehen wird, in Grad: 30 ist die Sicht der Welt, weniger zeigt das Gesicht voller'), prefs.shape.tilt, 0, 45, (n, v) => (n.tilt = v), 1),
        num(L('Top', 'Oben'), L('Where the shirt starts, in pixels below the shoulders: 0 up to the neck', 'Wo das Hemd beginnt, in Pixeln unter den Schultern: 0 bis zum Hals'), prefs.shape.clothes.top, 0, 6, (n, v) => (n.clothes.top = v), 0.5),
        num(L('Hem', 'Saum'), L('Where the shirt ends, in pixels above the hips', 'Wo das Hemd endet, in Pixeln über der Hüfte'), prefs.shape.clothes.hem, -1, 9, (n, v) => (n.clothes.hem = v), 0.5),
        num(L('Rise', 'Bund'), L('Where the shorts start, in pixels above the hips', 'Wo die Hose beginnt, in Pixeln über der Hüfte'), prefs.shape.clothes.rise, -1, 9, (n, v) => (n.clothes.rise = v), 0.5),
        num(L('Sleeve', 'Ärmel'), L('How far the shirt\'s sleeves reach down the arm, in pixels: 0 none', 'Wie weit die Ärmel den Arm hinab reichen, in Pixeln: 0 keine'), prefs.shape.clothes.sleeve, 0, 10, (n, v) => (n.clothes.sleeve = v), 0.5),
        num(L('Shorts', 'Hose'), L('How far the shorts reach down the legs, in pixels: 0 none', 'Wie weit die Hose die Beine hinab reicht, in Pixeln: 0 keine'), prefs.shape.clothes.shorts, 0, 11, (n, v) => (n.clothes.shorts = v), 0.5),
        num(L('Hair', 'Haar'), L('Hair hanging this far down the back, sorted against body and arms by depth: 0 none', 'Haar, so weit den Rücken hinab, nach Tiefe gegen Körper und Arme sortiert: 0 keins'), prefs.shape.hair, 0, 20, (n, v) => (n.hair = v), 1),
      ), toggle(L('Clothes tint the body: a shirt over the torso and arms', 'Kleidung färbt den Körper: ein Hemd über Rumpf und Armen'), { words: L('Shirt', 'Hemd') }, prefs.shape.clothes.shirt, (on) => { change((n) => (n.clothes.shirt = on)); render(); }),
      toggle(L('Smooth shading across faces', 'Weiche Schattierung über die Flächen'), { icon: 'smooth', words: L('Smooth', 'Weich') }, prefs.smooth, (on) => { prefs.smooth = on; savePrefs(); cache = new Map(); dirty = sheetDirty = true; })] : []),
    ]),
    ...(prefs.generator === 'mesh' ? [section({ words: L('Sprites', 'Sprites') }, [
      h('p', { class: 'note' }, L('A part as a sprite: rendered once into an image you paint in the image editor, then drawn from it. Arms (with the hand) and legs (with the foot) have an image per clip frame.', 'Ein Teil als Sprite: einmal in ein Bild gerendert, das du im Bildeditor malst, dann daraus gezeichnet. Arme (mit der Hand) und Beine (mit dem Fuß) haben ein Bild je Clip-Bild.')),
      ...GROUPS.map((g) => {
        const on = prefs.sprites.includes(g.id);
        // The view and clip in front now; a clip without its images yet gets them first.
        const edit = () => { const a = prefs.angle % 360; void editSprite(g, nearestFacing(a > 180 ? 360 - a : a)); };
        return h('div', { class: 'body__sprite' },
          toggle(L(`Draw the ${g.words[0].toLowerCase()} from its sprite`, `${g.words[1]} aus seinem Sprite zeichnen`), { words: L(...g.words) }, on, (v) => void setSprite(g, v)),
          on ? pixelButton(L('Edit the sprite of this view and clip in the image editor', 'Das Sprite dieser Ansicht und dieses Clips im Bildeditor bearbeiten'), { icon: 'pencil' }, () => void edit()) : null,
          spritesOf(g).length ? pixelButton(L(`Make the ${g.words[0].toLowerCase()}'s sprites of the other body types from this type's, carried over the mesh; sprites they have already are kept`,
            `Die Sprites von ${g.words[1]} der anderen Körpertypen aus denen dieses Typs machen, über das Netz übertragen; vorhandene bleiben`), { icon: 'copy' }, () => void deriveSprites(g)) : null,
          // Gone at once, painted pixels too; the part is drawn from the mesh again.
          spritesOf(g).length ? pixelButton(L(`Delete the ${g.words[0].toLowerCase()}'s sprites of this body type`, `Die Sprites von ${g.words[1]} dieses Körpertyps löschen`), { icon: 'close' },
            async () => { if (await deleteSprites(g)) await setSprite(g, false); }) : null);
      }),
    ])] : []),
    section({ words: L('Head', 'Kopf') }, [fields(
      num(L('Width', 'Breite'), L('Half the head\'s width, in pixels', 'Halbe Kopfbreite, in Pixeln'), s.head.rx, 3, 10, (n, v) => (n.head.rx = v)),
      num(L('Height', 'Höhe'), L('Half the head\'s height', 'Halbe Kopfhöhe'), s.head.ry, 3, 10, (n, v) => (n.head.ry = v)),
      num(L('Depth', 'Tiefe'), L('Half the head\'s depth', 'Halbe Kopftiefe'), s.head.rz, 3, 10, (n, v) => (n.head.rz = v)),
      num(L('Above neck', 'Über Hals'), L('How far the head\'s middle sits above the neck joint', 'Wie weit die Kopfmitte über dem Halsgelenk sitzt'), s.head.lift, 3, 12, (n, v) => (n.head.lift = v)),
      num(L('Round', 'Rundung'), L('The mesh head only: how much of its half height rounds its top and bottom edges', 'Nur der Netzkopf: wie viel seiner halben Höhe die obere und untere Kante rundet'), s.head.round, 0.05, 1, (n, v) => (n.head.round = v), 0.05),
      num(L('Nose', 'Nase'), L('The nose\'s radius; 0 for none', 'Radius der Nase; 0 für keine'), s.nose, 0, 3, (n, v) => (n.nose = v)),
      num(L('Ears', 'Ohren'), L('The ears\' size; 0 for none', 'Größe der Ohren; 0 für keine'), s.ears, 0, 3, (n, v) => (n.ears = v)),
    )]),
    section({ words: L('Torso', 'Rumpf') }, [fields(
      num(L('Width', 'Breite'), L('Shoulder to shoulder, in pixels', 'Schulter zu Schulter, in Pixeln'), s.torso.width, 4, 14, (n, v) => (n.torso.width = v), 0.5),
      num(L('Depth', 'Tiefe'), L('Chest to back', 'Brust zu Rücken'), s.torso.depth, 2, 10, (n, v) => (n.torso.depth = v), 0.5),
      num(L('Round', 'Rund'), L('How round its edges are', 'Wie rund die Kanten sind'), s.torso.round, 0, 5, (n, v) => (n.torso.round = v)),
      num(L('Waist', 'Taille'), L('The mesh only: how wide the waist is, of the torso\'s width', 'Nur das Netz: wie breit die Taille ist, von der Rumpfbreite'), s.torso.waist, 0.5, 1.2, (n, v) => (n.torso.waist = v), 0.05),
    )]),
    section({ words: L('Limbs', 'Glieder') }, [fields(
      num(L('Arm top', 'Arm oben'), L('The arm\'s radius at the shoulder', 'Radius des Arms an der Schulter'), s.arm.top, 0.5, 3, (n, v) => (n.arm.top = v)),
      num(L('Arm wrist', 'Arm Hand'), L('The arm\'s radius at the wrist', 'Radius des Arms am Handgelenk'), s.arm.bottom, 0.5, 3, (n, v) => (n.arm.bottom = v)),
      num(L('Leg top', 'Bein oben'), L('The leg\'s radius at the hip', 'Radius des Beins an der Hüfte'), s.leg.top, 0.5, 4, (n, v) => (n.leg.top = v)),
      num(L('Leg ankle', 'Bein Knöchel'), L('The leg\'s radius at the ankle', 'Radius des Beins am Knöchel'), s.leg.bottom, 0.5, 4, (n, v) => (n.leg.bottom = v)),
      num(L('Hand', 'Hand'), L('The hand\'s size', 'Größe der Hand'), s.hand.size, 0.5, 3, (n, v) => (n.hand.size = v)),
      num(L('Thumb', 'Daumen'), L('The thumb\'s radius; 0 for none', 'Radius des Daumens; 0 für keinen'), s.hand.thumb, 0, 1.5, (n, v) => (n.hand.thumb = v), 0.05),
      num(L('Foot length', 'Fußlänge'), L('Heel to toe', 'Ferse bis Zehen'), s.foot.length, 1, 8, (n, v) => (n.foot.length = v), 0.2),
      num(L('Foot width', 'Fußbreite'), L('Side to side', 'Seite zu Seite'), s.foot.width, 1, 6, (n, v) => (n.foot.width = v), 0.2),
      num(L('Joins', 'Übergänge'), L('How softly parts melt into each other; 0 is a hard edge', 'Wie weich Teile ineinander übergehen; 0 ist eine harte Kante'), s.blend, 0, 3, (n, v) => (n.blend = v)),
    )]),
    section({ words: L('Light', 'Licht') }, [fields(
      num(L('From above', 'Von oben'), L('How much the light comes from above rather than the front', 'Wie sehr das Licht von oben statt von vorn kommt'), s.light.up, -1, 2, (n, v) => (n.light.up = v)),
      num(L('From the side', 'Von der Seite'), L('Sideways light; anything but 0 is wrong in mirrored facings', 'Seitliches Licht; alles außer 0 stimmt in gespiegelten Richtungen nicht'), s.light.side, -1, 1, (n, v) => (n.light.side = v)),
      num(L('Shade below', 'Schatten unter'), L('Facing the light less than this is in shade', 'Weniger zum Licht gewandt ist im Schatten'), s.light.shade, -1, 1, (n, v) => (n.light.shade = v), 0.05),
      num(L('Light above', 'Licht über'), L('Facing the light more than this is lit', 'Mehr zum Licht gewandt ist hell'), s.light.lit, -1, 1, (n, v) => (n.light.lit = v), 0.05),
    )]),
    section({ words: L('Colour', 'Farbe') }, [
      choice(L('Shown in', 'Gezeigt in'), [
        { id: 'grey', words: L('Grey', 'Grau') }, { id: 'skin', words: L('Skin', 'Haut') }, { id: 'parts', words: L('Parts', 'Teile') },
      ], () => prefs.colour, (id) => { prefs.colour = id as Colour; savePrefs(); dirty = sheetDirty = true; }, 'buttons'),
      choice(L('Skin', 'Haut'), SKIN_KEYS.map((k) => ({ id: k, color: PALETTE[k].base })), () => prefs.skin, (k) => { prefs.skin = k as PaletteKey; savePrefs(); dirty = sheetDirty = true; }, 'colors', 44),
    ]),
    section({ words: L('Start again', 'Neu anfangen') }, [
      pixelButton(L('Back to the first shape of the body type', 'Zurück zur ersten Form des Körpertyps'), { icon: 'reset', words: L('Reset', 'Zurücksetzen') }, () => { change((s) => { Object.assign(s, structuredClone(DEFAULT_SHAPE)); typeShape(prefs.type, s); }); render(); }),
    ]),
  ];
}

// ------------------------------------------------------------------ page

const root = document.getElementById('body')!;
const stage = h('div', { class: 'stage props__stage body__stage' });
const stageTag = h('span', { class: 'stage__tag' });
// A step is an eighth of a turn, from the nearest facing: turnFacing's ring goes the other way round from the angle.
const arrows = turnView(stage, (step) => { prefs.angle = (((Math.round(prefs.angle / 45) - step) * 45) % 360 + 360) % 360; savePrefs(); dirty = true; });
const side = h('div', { class: 'uside__list' });
const barSlot = h('div', { style: 'display: contents' });
let shelf: Library;
let dirty = true, sheetDirty = true;

function render(): void {
  const { bar, pops } = topBar({
    sidebar: true,
    tool: 'body',
    title: word('body'),
    about: [
      L('A workshop for ways of generating the bare body. Here: the body built from 3D primitives (round cones for limbs, ellipsoids for head, nose and ears, rounded boxes for torso, hands and feet, a cone for the thumb), placed on the puppet\'s own joints and shaded in three grey tones.',
        'Eine Werkstatt für Wege, den nackten Körper zu erzeugen. Hier: der Körper aus 3D-Grundformen (runde Kegel für Glieder, Ellipsoide für Kopf, Nase und Ohren, abgerundete Quader für Rumpf, Hände und Füße, ein Kegel als Daumen), auf die Gelenke der Puppe gesetzt und in drei Grautönen schattiert.'),
      L('Or a skinned low-poly mesh made from the same shapes, bent at the joints, seen from any angle round the body.', 'Oder ein gehäutetes Low-Poly-Netz aus denselben Formen, an den Gelenken gebogen, aus jedem Winkel um den Körper.'),
      L('Grey maps to any colour: every pixel is only a tone. Light comes from above and in front, so mirrored facings stay right. Nothing here is saved to the project.',
        'Grau passt zu jeder Farbe: jedes Pixel ist nur ein Ton. Das Licht kommt von oben und vorn, so stimmen gespiegelte Richtungen. Hier wird nichts im Projekt gespeichert.'),
    ],
    more: [],
    status: h('span', { class: 'bar__status' }),
    relabel: () => { mount(); render(); },
  });
  barSlot.replaceChildren(bar, ...pops);
  shelf.redraw();
  const scroll = side.scrollTop;
  side.replaceChildren(...panel());
  side.scrollTop = scroll;
  dirty = sheetDirty = true;
}

function mount(): void {
  document.documentElement.lang = currentLang();
  document.title = L('Body workshop', 'Körperwerkstatt');
  const zoom = (by: number) => { prefs.zoom = Math.max(2, Math.min(10, prefs.zoom + by)); savePrefs(); dirty = true; };
  stage.replaceChildren(figure, stageTag, ...arrows, viewTools(
    toggle(L('Play the clip', 'Clip abspielen'), { icon: 'play' }, prefs.play, (on) => { prefs.play = on; savePrefs(); }),
    prefs.generator === 'mesh' && toggle(L('Turn round and round', 'Rundherum drehen'), { icon: 'turnright' }, prefs.spin, (on) => { prefs.spin = on; savePrefs(); }),
    toggle(L('The puppet\'s rule body beside it', 'Den Regelkörper der Puppe daneben'), { icon: 'person' }, prefs.compare, (on) => { prefs.compare = on; savePrefs(); dirty = true; }),
    pixelButton(L('Zoom in', 'Vergrößern'), { icon: 'zoomin' }, () => zoom(1)),
    pixelButton(L('Zoom out', 'Verkleinern'), { icon: 'zoomout' }, () => zoom(-1)),
    snapButton(() => savePicture(big, L('body', 'koerper'), 8)),
  ));
  shelf = library({
    key: 'pixel-body', label: word('search'), empty: word('nothing'),
    // Each clip by its middle frame, front right, in grey.
    items: () => CLIPS.map(([id, c]) => {
      const p = body(id, Math.floor(c.frames.length / 2), 0);
      const picture = h('canvas', { class: 'body__thumb', width: String(B.w), height: String(B.h) });
      paint(picture.getContext('2d')!, (x, y) => { const t = toneAt(p, x, y); return t ? GREY[t] : null; }, 0, 0);
      return { id, picture, words: c.name };
    }),
    selected: () => prefs.clip,
    pick: (id) => { prefs.clip = id; frame = 0; stripAt = -1; savePrefs(); shelf.redraw(); dirty = true; },
  });
  root.replaceChildren(h('div', { class: 'shell' }, barSlot, workspace({
    key: 'pixel-body', left: [shelf], right: [side], leftWidth: 220, rightWidth: 360,
    centre: [stage, box(h('div', { class: 'body__under' },
      h('p', { class: 'note' }, L('All eight facings: generated above, the puppet below.', 'Alle acht Richtungen: oben erzeugt, unten die Puppe.')), strip,
      h('p', { class: 'note' }, L('Each part alone, standing, in the five drawn views: the templates.', 'Jedes Teil allein, stehend, in den fünf gezeichneten Ansichten: die Vorlagen.')), sheet))],
  })));
}

mount();
render();
let last = 0, before = 0;
const tick = (ms: number) => {
  const clip = AUTHORED[prefs.clip];
  // Turning: a full turn in six seconds.
  if (prefs.spin && prefs.generator === 'mesh') { prefs.angle = (prefs.angle + (ms - before) * 0.06) % 360; dirty = true; }
  // Every generator steps through the clip's own frames, as the game does.
  if (prefs.play && ms - last > 1000 / clip.rate) {
    last = ms;
    frame = (Math.floor(frame) + 1) % clip.frames.length;
    dirty = true;
  }
  frame %= clip.frames.length;
  before = ms;
  // Whatever changes the templates changes the strip too.
  if (sheetDirty) { stripAt = -1; dirty = true; }
  if (dirty) { dirty = false; drawFigures(); }
  if (sheetDirty) { sheetDirty = false; drawSheet(); }
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
document.body.dataset.ready = '1';
