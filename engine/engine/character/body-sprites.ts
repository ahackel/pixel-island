// The body workshop's part sprites, shared with the image editor: the body types they are kept by, the part groups, the shape a
// type sets, and how sprites are laid on the mesh in place of its parts (moved with their bone, ordered by its depth).
import { picture, sheet, type Img } from '../core/images.ts';
import { BODY_WINDOW as B, BUILDS, drawCharacter, FACING_VIEWS, PART_COLORS, SPRITE_W, type DrawOptions, type Facing, type Look, type Pose, type Sprite, type Stamp } from '../core/puppet.ts';
import { AUTHORED, STAND } from '../core/poses.ts';
import { DEFAULT_FACE, facesFor, headFor, viewsFor, type HeadShape, type NOSES } from './base.ts';
import { PALETTE, type PaletteKey } from '../core/palette.ts';
import { anchorOnScreen, drawMeshBody, FACING_ANGLE, type SpritePart } from './mesh-body.ts';
import { BODY_PARTS, DEFAULT_SHAPE, type BodyPart, type BodyPicture, type BodyShape } from './primitives.ts';

/** A puppet's body type: build, frame, head shape and nose. The body workshop paints a sprite set per type. */
export interface BodyType { build: string; frame: 'm' | 'f'; head: HeadShape; nose: (typeof NOSES)[number] }
export const DEFAULT_TYPE: BodyType = { build: 'slim', frame: 'm', head: 'round', nose: 'small' };
/** The puppet's bare body of a type, wearing nothing. */
export function typeLook(t: BodyType, skin: PaletteKey = 'skinB'): Look {
  const face = { ...DEFAULT_FACE, shape: t.head, nose: t.nose };
  return { skin, kind: { head: t.head, nose: t.nose }, build: BUILDS.find((b) => b.id === t.build), frame: t.frame, head: headFor(skin, t.head), faces: facesFor(skin, face), views: viewsFor(skin, face), items: [] };
}
/** What a body part's sprites are kept by: a head by its shape, a nose by its own, the torso by build and frame, a limb by build (`head-round`, `torso-slim-f`, `arm-slim`). */
export const typeKey = (group: string, t: BodyType) => ({ head: t.head, nose: t.nose, torso: `${t.build}-${t.frame}` } as Record<string, string>)[group] ?? t.build;

/** The part groups: each a template row, and each can be drawn from painted sprites, moved with `anchor` or painted per clip frame. */
export const GROUPS: { id: string; words: [string, string]; parts: BodyPart[]; anchor?: 'head' | 'pelvis' }[] = [
  { id: 'head', words: ['Head', 'Kopf'], parts: ['head', 'ear'], anchor: 'head' },
  { id: 'nose', words: ['Nose', 'Nase'], parts: ['nose'], anchor: 'head' },
  { id: 'torso', words: ['Torso', 'Rumpf'], parts: ['torso'], anchor: 'pelvis' },
  { id: 'arm', words: ['Arm', 'Arm'], parts: ['upperArm', 'forearm', 'hand', 'thumb'] },
  { id: 'leg', words: ['Leg', 'Bein'], parts: ['thigh', 'shin', 'foot'] },
];
export type Group = (typeof GROUPS)[number];

/**
 * What a body type sets on the shape, as a start the sliders still change: the puppet's builds as torso width and limb
 * thickness, the frame as the waist (none for the sturdy build, as the puppet), the head shape as width and rounding, the nose's size.
 * shortcut: the mesh head is a rounded ellipsoid, so a heart head is only rounder and the nose only a size; shape them in the head sprite.
 */
export function typeShape(t: BodyType, s: BodyShape): void {
  const [width, armTop, armBottom, legTop, legBottom] = ({ thin: [7, 1.2, 1, 1.8, 1.4], slim: [9, 1.6, 1.3, 2.2, 1.7], sturdy: [11, 2, 1.7, 2.7, 2.2] } as Record<string, number[]>)[t.build];
  s.torso.width = width;
  s.arm = { top: armTop, bottom: armBottom };
  s.leg = { top: legTop, bottom: legBottom };
  // The puppet's shift for this build (puppet.ts armShift, legShift): arms stay against the torso, legs keep their gap.
  const b = BUILDS.find((x) => x.id === t.build)!;
  s.shift = { arm: ((b.torso - 9) / 2 + (b.arm - 3) / 2) / 0.7071, leg: ((b.leg - 4) / 2) / 0.7071 };
  s.torso.waist = t.build === 'sturdy' ? 1 : t.frame === 'f' ? 0.72 : 0.85;
  Object.assign(s.head, { round: { rx: 7, round: 0.4 }, thin: { rx: 6, round: 0.4 }, square: { rx: 7, round: 0.15 }, heart: { rx: 7.3, round: 0.6 } }[t.head]);
  s.nose = { small: 1.1, long: 1.6, thick: 1.5 }[t.nose];
}

// A group in sprite mode is drawn from images of the game's `body-parts` sheet, painted in the image editor: one per drawn view
// (`head-round-4`), and for the limbs one per view and clip with a frame per clip frame (`arm-slim-0-walk`). They hold the parts'
// tones in a fixed ramp per material, so they read back as part and tone and still take the workshop's colours; any other colour is kept.
export const SPRITES = 'body-parts';
export const RAMPS: Record<'skin' | 'shirt' | 'shorts' | 'hair', PaletteKey> = { skin: 'skinB', shirt: 'white', shorts: 'blue', hair: 'hairBrown' };
const TONES = ['shade', 'base', 'light'] as const;
/** A stored colour: its material and tone. */
const READ = new Map(Object.entries(RAMPS).flatMap(([m, k]) => TONES.map((t, i) => [PALETTE[k][t].toLowerCase(), { m, tone: i + 1 }] as const)));

/** The poses a limb sprite of a clip is painted in, a frame each: one for a clip that holds one pose (idle), as drawing takes the last frame for every later one. */
export const clipPoses = (clip: string): Pose[] => {
  const frames = AUTHORED[clip].frames;
  return frames.every((p) => p === frames[0]) ? [frames[0]] : frames;
};
/** A group's sprite of a body type: `head-round-4`, `torso-slim-f-4`, `arm-slim-0-walk`. */
export const spriteName = (g: Group, t: BodyType, view: Facing, clip: string) => `${g.id}-${typeKey(g.id, t)}-${view}${g.anchor ? '' : `-${clip.toLowerCase()}`}`;
/** Where a sprite's top left lies in the body window (its data `x`, `y`): sprites are cut to what is painted. */
export const spriteAt = (img: Img) => ({ x: typeof img.data.x === 'number' ? img.data.x : 0, y: typeof img.data.y === 'number' ? img.data.y : 0 });

/**
 * The groups' sprites of type `t` as the mesh takes them, in drawn view `view` seen from `angle` at frame `n` of `clip`, the mesh
 * in `shape`; a group without its image is left out.
 */
export function spritesOn(find: (name: string) => Img | undefined, groups: Group[], t: BodyType, shape: BodyShape, clip: string, n: number, pose: Pose, view: Facing, angle: number): SpritePart[] {
  return groups.flatMap((g) => {
    const img = g.anchor || clip ? find(spriteName(g, t, view, clip)) : undefined;
    if (!img) return [];
    const pic = picture(img, g.anchor ? 0 : Math.min(n, img.frames - 1)), skin = BODY_PARTS.indexOf(g.parts[0]), at = spriteAt(img);
    // The parts it was made from: an arm made before arms held their hands leaves the hand to the mesh.
    const parts = typeof img.data.parts === 'string' ? (img.data.parts.split(',') as BodyPart[]) : g.parts;
    // A rigid part moves with its bone, from where it stood when its sprite was made.
    let dx = 0, dy = 0;
    if (g.anchor) {
      const [x0, y0] = anchorOnScreen(STAND, FACING_ANGLE[view], shape, g.anchor), [x1, y1] = anchorOnScreen(pose, angle, shape, g.anchor);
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

/**
 * The puppet's face `mood` of `look` for drawn facing `facing`, laid on the mesh after it is drawn as the puppet lays it on its
 * head: the view's own (front, side) or the 3/4 one; none from behind.
 */
export function faceStamp(look: Look, mood: string, facing: Facing): Stamp | undefined {
  const { drawn, back } = FACING_VIEWS[facing];
  if (!mood || back) return undefined;
  const own = drawn === 4 ? 'S' : drawn === 7 ? 'E' : null;
  const faces = (own && look.views?.[own]?.faces) || look.faces;
  return faces[mood] ?? faces.neutral;
}

/** A picture mirrored about the puppet's middle line, between columns 32 and 33: the left-hand facings from the right-hand ones. */
export function mirrored(p: BodyPicture): BodyPicture {
  const out: BodyPicture = { tone: new Uint8Array(p.tone.length), part: new Uint8Array(p.part.length), face: new Array(p.tone.length).fill(null) };
  for (let y = 0; y < SPRITE_W; y++) for (let x = 1; x < SPRITE_W; x++) {
    const from = y * SPRITE_W + SPRITE_W - x, to = y * SPRITE_W + x;
    out.tone[to] = p.tone[from]; out.part[to] = p.part[from]; out.face![to] = p.face?.[from] ?? null;
  }
  return out;
}

/** Whether characters are drawn from the body sprites: `?sprites` in the page's address, or the wardrobe's switch. Off by default while they are painted. */
export let spriteBodies = typeof location !== 'undefined' && new URLSearchParams(location.search).has('sprites');
export const setSpriteBodies = (on: boolean) => void (spriteBodies = on);

const fromSheet = (name: string): Img | undefined => sheet(SPRITES).images[name];
/** A look's body type (its head shape and nose from `kind`), or null for a skeleton. */
export const typeOfLook = (look: Look): BodyType | null =>
  look.skeleton ? null : { build: look.build?.id ?? 'slim', frame: look.frame ?? 'm', head: (look.kind?.head ?? 'round') as HeadShape, nose: (look.kind?.nose ?? 'small') as BodyType['nose'] };
/** Whether a look is drawn with a torso sprite, which has its underwear painted on. */
export const spriteTorso = (look: Look): boolean => {
  const t = spriteBodies && typeOfLook(look);
  return !!t && !!fromSheet(spriteName(GROUPS.find((g) => g.id === 'torso')!, t, 4, ''));
};

/** The puppet's parts (`PART_COLORS`) a group's sprite takes the place of; a stray piece the bare puppet draws as clothes goes with the torso. */
export const COVERS: Record<string, string[]> = {
  head: [PART_COLORS.head, PART_COLORS.face, PART_COLORS.ear], torso: [PART_COLORS.torso, PART_COLORS.clothes],
  arm: [PART_COLORS.workArm, PART_COLORS.freeArm, PART_COLORS.behind], leg: [PART_COLORS.legs],
};
const TONE_NAMES = [null, 'shade', 'base', 'light'] as const;
/** The underwear's two painted colours and the tones of `Look.underwear` they take. */
const UNDERWEAR: Record<string, 'base' | 'shade'> = { [PALETTE.cream.light]: 'base', [PALETTE.bone.base]: 'shade' };

/**
 * The puppet as `drawCharacter` draws it, with every part the look's body type has a sprite of in this view (frame `n` of `clip`
 * for the limbs; standing still is `idle`) drawn from it instead, laid on as the body workshop lays them; what is worn stays on top. Only the puppet while
 * `on` is false, lying down, or nothing is painted. The image editor passes its own `find`, and the workshop's `shape` and `smooth`.
 */
export function drawBody(look: Look, pose: Pose, facing: Facing, options: DrawOptions = {}, clip = 'idle', n = 0,
  { find = fromSheet, shape, smooth = true, on = spriteBodies }: { find?: (name: string) => Img | undefined; shape?: BodyShape; smooth?: boolean; on?: boolean } = {}): Sprite {
  const dressed = drawCharacter(look, pose, facing, options);
  const t = on && !pose.lie ? typeOfLook(look) : null;
  const { drawn: view, mirror } = FACING_VIEWS[facing];
  const have = t ? GROUPS.filter((g) => find(spriteName(g, t, view, clip))) : [];
  if (!t || !have.length) return dressed;
  if (!shape) typeShape(t, (shape = structuredClone(DEFAULT_SHAPE)));
  // The bare puppet tells its body from what is worn, and which part each body pixel is.
  const bareLook: Look = { ...look, items: [], body: undefined };
  const bare = drawCharacter(bareLook, pose, facing, options), parts = drawCharacter(bareLook, pose, facing, { ...options, parts: true });
  const covered = new Set(have.flatMap((g) => COVERS[g.id] ?? []));
  const angle = FACING_ANGLE[view];
  let pic = drawMeshBody(pose, angle, shape, 8, smooth, new Set(have.flatMap((g) => g.parts)),
    have.some((g) => g.id === 'head') ? faceStamp(look, options.face ?? 'neutral', view) : undefined, spritesOn(find, have, t, shape, clip, n, pose, view, angle));
  if (mirror) pic = mirrored(pic);
  for (let i = 0; i < dressed.pixels.length; i++) {
    const own = dressed.pixels[i];
    if (own && !(own === bare.pixels[i] && covered.has(parts.pixels[i] ?? ''))) continue;
    const tone = TONE_NAMES[pic.tone[i]], part = BODY_PARTS[pic.part[i]] as string;
    const kept = pic.face?.[i], dye = kept && look.underwear && UNDERWEAR[kept];
    if (tone) dressed.pixels[i] = dye ? PALETTE[look.underwear!][dye] : kept ?? PALETTE[part in RAMPS && part !== 'skin' ? RAMPS[part as keyof typeof RAMPS] : look.skin][tone];
    else if (own) dressed.pixels[i] = null;
  }
  return dressed;
}
