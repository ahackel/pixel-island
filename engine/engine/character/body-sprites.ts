// The body workshop's part sprites, shared with the image editor and the game: the body types they are kept by, the part groups
// and the pieces they are painted in, the shape a type sets, and how the pieces are laid on the puppet by the baked rig (their
// order and the bones' places per frame, body-rig.json), with no mesh: the workshop bakes the rig from it (body-bake.ts).
import { cellOfName, names, picture, sheet, type Img } from '../core/images.ts';
import { readContent, writeContent } from '../core/content.ts';
import { BODY_WINDOW as B, BUILDS, drawCharacter, mixed, FACING_VIEWS, lying, gripped, holdArm, mirroredPose, project, swungSteps, HEAD_FRAME, LIMB_CELLS, TORSO_FRAME, PART_COLORS, SLOTS, SPRITE_H, SPRITE_W, type DrawOptions, type Facing, type Item, type Look, type Pose, type Sprite, type Stamp } from '../core/puppet.ts';
import { AUTHORED, STAND } from '../core/poses.ts';
import { DEFAULT_FACE, facesFor, headFor, viewsFor, type NOSES } from './base.ts';
import { BLACK, darker, hexOf, PALETTE, TRIPLE_KEYS, type Cell, type PaletteKey, type Tone } from '../core/palette.ts';
import { BONE, skullFaces } from './skeleton.ts';
import { BODY_PARTS, type BodyPart, type BodyPicture, type BodyShape } from './primitives.ts';
import { clothHex as tagged, clothKey, dressedImg, fittedCloth, fromClothes, hatImg, PART_ON, skirtImg } from './garments.ts';
import { facingOn, laid, laidImage, laidLimb, RIG_PIECES, scale2x, TURN_STEP, rigPieceName, rigPieceOf, wrapAngle, type Px } from './bone-rig.ts';

/** A puppet's body type: build, frame, head shape and nose. The body workshop paints a sprite set per type. */
export interface BodyType { build: string; frame: 'm' | 'f'; nose: (typeof NOSES)[number] }
export const DEFAULT_TYPE: BodyType = { build: 'slim', frame: 'm', nose: 'small' };
/** The one head shape, which names the head sprites (`head-round-4`) and keys the rig's nose places. */
export const HEAD = 'round';
/** The puppet's bare body of a type, wearing nothing. */
export function typeLook(t: BodyType, skin: PaletteKey = 'skinB'): Look {
  const face = { ...DEFAULT_FACE, nose: t.nose };
  if (t.build === SKELETON) return { skeleton: true, skin: BONE, kind: { nose: t.nose }, frame: 'm', head: headFor(BONE), faces: skullFaces(facesFor(BONE, face), headFor(BONE).front), items: [] };
  return { skin, kind: { nose: t.nose }, build: BUILDS.find((b) => b.id === t.build), frame: t.frame, head: headFor(skin), faces: facesFor(skin, face), views: viewsFor(skin, face), items: [] };
}
/** The skeleton's build: one set of sprites for every part (`head-skeleton`, `torso-skeleton`, no nose), on the slim build's rig. */
export const SKELETON = 'skeleton';
/** The skeleton's pieces, each a sprite (`thigh-skeleton-4`). */
export const SKELETON_PIECES = ['head', 'torso', 'upperArm', 'forearm', 'hand', 'thigh', 'shin', 'foot'];
/** The build whose baked rig a type moves by. */
const rigBuild = (t: BodyType) => (t.build === SKELETON ? 'slim' : t.build);
/** What a body part's sprites are kept by: a head by its shape, a nose by its own, the torso by build and frame, a limb by build (`head-round`, `torso-slim-f`, `arm-slim`). */
export const typeKey = (group: string, t: BodyType) => t.build === SKELETON ? SKELETON : ({ head: HEAD, nose: t.nose, torso: `${t.build}-${t.frame}` } as Record<string, string>)[group] ?? t.build;

/** The part groups: each a template row, and each can be drawn from painted sprites, moved with `anchor` or painted per clip frame. */
export const GROUPS: { id: string; words: [string, string]; parts: BodyPart[]; anchor?: 'head' | 'pelvis'; views?: Facing[] }[] = [
  { id: 'head', words: ['Head', 'Kopf'], parts: ['head', 'ear'], anchor: 'head' },
  // No nose is seen from behind.
  { id: 'nose', words: ['Nose', 'Nase'], parts: ['nose'], anchor: 'head', views: [0, 4, 7] },
  { id: 'torso', words: ['Torso', 'Rumpf'], parts: ['torso'], anchor: 'pelvis' },
  { id: 'arm', words: ['Arm', 'Arm'], parts: ['upperArm', 'forearm', 'hand', 'thumb'] },
  { id: 'leg', words: ['Leg', 'Bein'], parts: ['thigh', 'shin', 'foot'] },
];
export type Group = (typeof GROUPS)[number];
/** Whether a group is drawn in a drawn view. */
export const shows = (g: Group, view: Facing) => !g.views || g.views.includes(view);

/**
 * The pieces sprites are painted in: head, nose and torso whole, each arm and leg in two at the elbow or knee, left and right
 * apart (the mesh bones' own sides), so the near arm can pass in front of the torso while the far one stays behind it.
 * `letter` names a piece in the rig's baked order.
 */
export interface Piece { id: string; group: string; parts: BodyPart[]; side?: 'L' | 'R'; letter: string; anchor?: 'head' | 'pelvis'; back?: boolean; mask?: boolean }
export const PIECES: Piece[] = [
  { id: 'head', group: 'head', parts: ['head', 'ear'], letter: 'h', anchor: 'head' },
  { id: 'nose', group: 'nose', parts: ['nose'], letter: 'n', anchor: 'head' },
  { id: 'torso', group: 'torso', parts: ['torso'], letter: 't', anchor: 'pelvis' },
  ...(['L', 'R'] as const).flatMap((side): Piece[] => {
    const l = (c: string) => (side === 'L' ? c : c.toUpperCase());
    return [
      { id: `upperArm${side}`, group: 'arm', parts: ['upperArm'], side, letter: l('a') },
      { id: `forearm${side}`, group: 'arm', parts: ['forearm', 'hand', 'thumb'], side, letter: l('b') },
      { id: `thigh${side}`, group: 'leg', parts: ['thigh'], side, letter: l('l') },
      { id: `shin${side}`, group: 'leg', parts: ['shin', 'foot'], side, letter: l('s') },
    ];
  }),
];
/**
 * What sprites are painted in: head, nose and torso whole, and each limb group's both limbs together (`legs-slim-0-walk`) with a
 * mask (`legsMask-slim-0-walk`), whose painted pixels say which of the limbs' pixels lie behind the torso; the rest lie in front.
 */
export const SPRITE_PIECES: Piece[] = [
  ...PIECES.filter((p) => p.anchor),
  ...GROUPS.filter((g) => !g.anchor).flatMap((g): Piece[] => [
    { id: `${g.id}s`, group: g.id, parts: g.parts, letter: '' },
    { id: `${g.id}sMask`, group: g.id, parts: g.parts, letter: '', mask: true },
  ]),
];
/** A limb sprite's mask piece. */
export const maskOf = (p: Piece) => SPRITE_PIECES.find((m) => m.mask && m.group === p.group)!;
export const piecesOf = (g: Group) => SPRITE_PIECES.filter((p) => p.group === g.id);
/** The rig's piece a letter of a baked order names. */
const pieceOfLetter = (c: string) => PIECES.find((p) => p.letter === c)!;
/**
 * The sprites back to front for a baked order, a limb sprite twice, its pixels behind the torso (`back`) and those in front:
 * the limbs behind the torso first (legs, then arms over them), then head, torso and
 * nose as the rig orders them, the legs in front right after the torso and the arms in front after that, or after the head where
 * the rig has the nearer arm start in front of it. Arms are always over legs.
 */
export function layerOrder(o: string): Piece[] {
  const t = o.indexOf('t'), h = o.indexOf('h'), sprite = (id: string) => SPRITE_PIECES.find((p) => p.id === id)!;
  const firstArm = [...o].findIndex((c, i) => i > t && pieceOfLetter(c).group === 'arm');
  const armsAfterHead = h > t && firstArm > h;
  const back = (id: string): Piece => ({ ...sprite(id), back: true });
  const out: Piece[] = [back('legs'), back('arms')];
  for (const c of o) {
    const p = pieceOfLetter(c);
    if (!p.anchor) continue;
    out.push(sprite(p.id));
    if (c === 't') out.push(sprite('legs'), ...(armsAfterHead ? [] : [sprite('arms')]));
    if (c === 'h' && armsAfterHead) out.push(sprite('arms'));
  }
  return out;
}

/** The rig's pieces back to front for a baked order, each limb's lower piece right after its upper one where the order has it before. */
function rigOrder(o: string): Piece[] {
  const out = [...o].map(pieceOfLetter);
  for (const up of out.filter((p) => p.side && rigPieceOf(p.id)?.from === 0)) {
    const low = out.find((q) => q !== up && q.group === up.group && q.side === up.side)!;
    if (out.indexOf(low) < out.indexOf(up)) { out.splice(out.indexOf(low), 1); out.splice(out.indexOf(up) + 1, 0, low); }
  }
  return out;
}

/**
 * A garment's parts (or body pieces) front first as the rig lays them in a view, standing (the image editor's layers): by the piece each lies on, the
 * nearer limb's for an arm or leg, and on one piece the part laid last (garments.ts dressedImg) first.
 */
export function partsFrontFirst(parts: string[], t: BodyType, view: Facing): string[] {
  const o = bakedAt(t, view, 'idle', 0)?.o;
  if (!o) return parts;
  const order = rigOrder(o);
  const depth = (part: string) => Math.max(-1, ...order.flatMap((p, i) => (p.parts.includes((PART_ON[part] ?? part) as BodyPart) ? [i] : [])));
  return parts.map((p, k) => ({ p, k, d: depth(p) })).sort((a, b) => b.d - a.d || b.k - a.k).map((x) => x.p);
}

/**
 * What a body type sets on the shape, as a start the sliders still change: the puppet's builds as torso width and limb
 * thickness, the frame as the waist (none for the sturdy build, as the puppet), the head shape as width and rounding, the nose's size.
 * shortcut: the mesh head is a rounded ellipsoid, so a head shape is only its width and rounding and the nose only a size; shape them in the head sprite.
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
  Object.assign(s.head, { rx: 7, round: 0.4 });
  s.nose = { small: 1.1, long: 1.6, thick: 1.5 }[t.nose];
}

// A group in sprite mode is drawn from images of the game's `body-parts` sheet, painted in the image editor: one per drawn view
// (`head-round-4`), and for the limbs one per view and clip with a frame per clip frame (`arm-slim-0-walk`). They hold the parts'
// tones in a fixed ramp per material, so they read back as part and tone and still take the workshop's colours; any other colour is kept.
export const SPRITES = 'body-parts';
export const RAMPS: Record<'skin' | 'shirt' | 'shorts' | 'hair', PaletteKey> = { skin: 'skinB', shirt: 'white', shorts: 'blue', hair: 'hairBrown' };
const TONES = ['shade', 'base', 'light'] as const;
/** A stored colour: its material and tone. The palette's own skin row reads as skin too: it is the one the image editor shows for painting skin. */
const READ = new Map([...Object.entries(RAMPS), ['skin', 'skin'] as const].flatMap(([m, k]) => TONES.map((t, i) => [PALETTE[k][t].toLowerCase(), { m, tone: i + 1 }] as const)));

/** The poses a limb sprite of a clip is painted in, a frame each: one for a clip that holds one pose (idle), as drawing takes the last frame for every later one. */
export const clipPoses = (clip: string): Pose[] => {
  const frames = AUTHORED[clip].frames;
  return frames.every((p) => p === frames[0]) ? [frames[0]] : frames;
};
/** A piece's sprite of a body type: `head-round-4`, `torso-slim-f-4`, `armsBack-slim-0-walk`. */
export const spriteName = (p: Piece, t: BodyType, view: Facing, clip: string) => `${p.id}-${typeKey(p.group, t)}-${view}${p.anchor ? '' : `-${clip.toLowerCase()}`}`;
/** Whether a group of a body type is painted in a view (and clip): limbs are drawn all from sprites or all by the puppet. */
export const hasGroup = (find: (name: string) => Img | undefined, g: Group, t: BodyType, view: Facing, clip: string) =>
  shows(g, view) && piecesOf(g).some((p) => !p.mask && find(spriteName(p, t, view, clip)));
/** Where a sprite's top left lies in the body window (its data `x`, `y`): sprites are cut to what is painted. */
/** A sprite's pivot: its `foot` point, by default its middle (a nose lies by its middle). */
export const middleOf = (img: Img) => img.points.foot ?? { x: Math.floor(img.w / 2), y: Math.floor(img.h / 2) };
export const spriteAt = (img: Img) => ({ x: typeof img.data.x === 'number' ? img.data.x : 0, y: typeof img.data.y === 'number' ? img.data.y : 0 });

/**
 * The body rig, the project's `body-rig.json`: placement kept apart from the sprites, so no sprite depends on another. `nose`: where
 * the nose's middle sits from the head bone on screen, in pixels, per head (`HEAD`) and drawn view (`{ "round": { "4": [0, 5] } }`).
 * `baked`: made by the body workshop from its mesh, per build and drawn view, standing and every frame of every clip: the pieces
 * back to front as their letters and the head and pelvis bones on screen.
 */
/** A baked frame: pieces back to front (`o`), the head and pelvis bones on screen, and each limb's three joints (shoulder, elbow, hand; hip, knee, ankle) as `j`. */
export interface Baked { o: string; h: [number, number]; p: [number, number]; j?: Partial<Record<Limb, [number, number][]>> }
export type Limb = 'armL' | 'armR' | 'legL' | 'legR';
export type Places = Record<string, Partial<Record<string, [number, number]>>>;
export interface Rig { nose: Places; baked: Record<string, Partial<Record<string, { stand: Baked; clips: Record<string, Baked[]> }>>> }
export const RIG_FILE = 'body-rig.json';
const LETTERS = new Set(PIECES.map((p) => p.letter));
const point = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
const bakedOk = (f: unknown): f is Baked => !!f && typeof (f as Baked).o === 'string' && [...(f as Baked).o].every((c) => LETTERS.has(c)) && point((f as Baked).h) && point((f as Baked).p)
  && (!(f as Baked).j || Object.values((f as Baked).j!).every((js) => Array.isArray(js) && js.length === 3 && js.every(point)));
/** A rig read back, anything malformed left out. */
function cleanRig(raw: unknown): Rig {
  const places = (from: unknown) => {
    const out: Places = {};
    if (from && typeof from === 'object') for (const [head, views] of Object.entries(from)) if (views && typeof views === 'object')
      for (const [v, p] of Object.entries(views)) if (Array.isArray(p) && p.length === 2 && p.every(Number.isInteger)) (out[head] ??= {})[v] = [p[0], p[1]];
    return out;
  };
  const baked: Rig['baked'] = {}, bakedFrom = (raw as Partial<Rig> | null)?.baked;
  if (bakedFrom && typeof bakedFrom === 'object') for (const [build, views] of Object.entries(bakedFrom)) if (views && typeof views === 'object')
    for (const [v, at] of Object.entries(views)) {
      if (!at || !bakedOk(at.stand) || !at.clips || typeof at.clips !== 'object') continue;
      const clips = Object.fromEntries(Object.entries(at.clips).filter(([, f]) => Array.isArray(f) && f.length && f.every(bakedOk)));
      (baked[build] ??= {})[v] = { stand: at.stand, clips };
    }
  return { nose: places((raw as Partial<Rig> | null)?.nose), baked };
}
let rig: Rig | null = null;
export const rigOf = (): Rig => (rig ??= cleanRig(readContent(RIG_FILE, {})));
/** Changes the rig (in memory; the body workshop saves it by itself). */
export function changeRig(next: Rig): void {
  rig = cleanRig(next);
  writeContent(RIG_FILE, rig);
}
/** The baked frame `n` of `clip` for a body type's build in a drawn view, or undefined where the rig has none. */
export function bakedAt(t: BodyType, view: Facing, clip: string, n: number): Baked | undefined {
  const frames = rigOf().baked[rigBuild(t)]?.[view]?.clips[clip];
  if (!frames) return undefined;
  const L = frames.length, i = Math.floor(n), k = n - i, a = frames[((i % L) + L) % L];
  if (!k) return a;
  // Between two frames (the rig's in-betweens): bones blended towards the next, looping, in the nearer frame's order.
  const b = frames[(((i + 1) % L) + L) % L], mix = (p: [number, number], q: [number, number]): [number, number] => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  // Head and pelvis move together by whole pixels from the nearer frame, so the head never parts from the torso by rounding.
  const near = k < 0.5 ? a : b, m = mix(a.p, b.p), d = m.map((v, x) => Math.round(v - near.p[x])), p: [number, number] = [near.p[0] + d[0], near.p[1] + d[1]];
  // The arms ride on the torso, so they go with the pelvis's whole pixels too; the legs keep their blend (feet stay planted).
  const j = a.j && b.j ? Object.fromEntries(Object.entries(a.j).map(([l, js]) => [l, js.map((q, x) => {
    const at = mix(q, b.j![l as Limb]![x]);
    return l.startsWith('arm') ? [at[0] + p[0] - m[0], at[1] + p[1] - m[1]] : at;
  })])) : a.j;
  return { o: near.o, h: [near.h[0] + d[0], near.h[1] + d[1]], p, ...(j && { j }) };
}
/**
 * The spine's turn from upright as a drawn view sees it, hips to chest (clockwise leans right): `exact`, and `drawn` in whole turn
 * steps towards upright, as the rig turns the torso (a walk's slight lean stays upright).
 */
export function leanOf(pose: Pose, view: Facing): { exact: number; drawn: number } {
  const v = view === 4 ? 'S' : view === 6 ? 'N' : view === 7 ? 'E' : (view as 0 | 3), hips = project(pose.hips, v), chest = project(pose.chest, v);
  const exact = Math.atan2(chest.x - hips.x, hips.y - chest.y);
  return { exact, drawn: Math.trunc(exact / TURN_STEP) * TURN_STEP };
}
/** A baked frame with the head and the arms (by their shoulders) swung on the pelvis from the pose's lean to the torso's drawn one. */
export function upright(f: Baked, pose: Pose, view: Facing): Baked {
  const { exact, drawn } = leanOf(pose, view), d = drawn - exact, [c, s] = [Math.cos(d), Math.sin(d)];
  if (!d) return f;
  const moved = ([x, y]: [number, number]): [number, number] => [f.p[0] + (x - f.p[0]) * c - (y - f.p[1]) * s, f.p[1] + (x - f.p[0]) * s + (y - f.p[1]) * c];
  const j = f.j && { ...f.j };
  for (const k of ['armL', 'armR'] as const) {
    const js = j?.[k];
    if (!js) continue;
    const [sx, sy] = moved(js[0]), dx = sx - js[0][0], dy = sy - js[0][1];
    j![k] = js.map(([x, y]) => [x + dx, y + dy]);
  }
  return { ...f, h: moved(f.h), ...(j && { j }) };
}
const standOf = (t: BodyType, view: Facing) => rigOf().baked[rigBuild(t)]?.[view]?.stand;

/** A body picture turned on `pivot` by `angle` (clockwise on screen) with RotSprite, as the limbs are (bone-rig.ts laid). */
function turnedPicture(src: BodyPicture, pivot: [number, number], angle: number): BodyPicture {
  const N = SPRITE_W * SPRITE_H, out: BodyPicture = { tone: new Uint8Array(N), part: new Uint8Array(N), face: new Array(N).fill(null) };
  let [x0, y0, x1, y1] = [SPRITE_W, SPRITE_H, -1, -1];
  for (let i = 0; i < N; i++) if (src.tone[i]) { const x = i % SPRITE_W, y = Math.floor(i / SPRITE_W); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return out;
  // Each pixel as its tone, part and colour together, so RotSprite keeps edges between like pixels.
  const key = (i: number) => `${src.tone[i]}|${src.part[i]}|${src.face?.[i] ?? ''}`;
  let g: (string | null)[][] = Array.from({ length: y1 - y0 + 1 }, (_, y) => Array.from({ length: x1 - x0 + 1 }, (_, x) => {
    const i = (y + y0) * SPRITE_W + x + x0;
    return src.tone[i] ? key(i) : null;
  }));
  for (let k = 0; k < 3; k++) g = scale2x(g);
  const a0: [number, number] = [pivot[0] - x0, pivot[1] - y0], b: [number, number] = [pivot[0] + 10 * Math.sin(angle), pivot[1] - 10 * Math.cos(angle)];
  for (const q of laid(g, a0, [a0[0], a0[1] - 10], pivot, b)) {
    if (q.x < 0 || q.y < 0 || q.x >= SPRITE_W || q.y >= SPRITE_H) continue;
    const [tone, part, face] = q.hex.split('|'), i = q.y * SPRITE_W + q.x;
    out.tone[i] = Number(tone); out.part[i] = Number(part); out.face![i] = face || null;
  }
  return out;
}

/** Where a nose painted at its place in the image lies in the rig: its middle from the head bone, standing. */
export const paintedPlace = (img: Img, t: BodyType, view: Facing): [number, number] => {
  const at = spriteAt(img), m = middleOf(img), [hx, hy] = (standOf(t, view)?.h ?? [0, 0]).map(Math.round);
  return [B.x + at.x + m.x - hx, B.y + at.y + m.y - hy];
};
/** Clips drawn with another clip's limb sprites while they have none of their own. */
const LIMBS_OF: Record<string, string> = { run: 'walk' };

/** How far the puppet's head is to be moved to lie on the head sprite: the sprite's move from standing less the puppet's own. */
function headMove(t: BodyType, view: Facing, now: Baked, pose: Pose, still: Pose): [number, number] {
  const stand = standOf(t, view);
  if (!stand) return [0, 0];
  const v = view === 4 ? 'S' : view === 6 ? 'N' : view === 7 ? 'E' : (view as 0 | 3);
  const a = project(pose.neck, v), b = project(still.neck, v);
  return [Math.round(now.h[0] - stand.h[0]) - (Math.floor(a.x) - Math.floor(b.x)), Math.round(now.h[1] - stand.h[1]) - (Math.round(a.y) - Math.round(b.y))];
}

/**
 * Where a piece's sprite lies at frame `n` of `clip`: its top left in the puppet's sprite, by the baked rig. A nose with a place in
 * the rig has its middle there, moved with the face; otherwise a sprite lies where it was painted, a rigid piece moved with its bone from where it stood.
 */
export function spriteTopLeft(p: Piece, img: Img, t: BodyType, clip: string, n: number, view: Facing, frame?: Baked): { x: number; y: number } {
  const now = frame ?? bakedAt(t, view, clip, n), stand = standOf(t, view);
  const place = p.id === 'nose' ? rigOf().nose[HEAD]?.[view] : undefined;
  if (place && now) {
    const [hx, hy] = now.h.map(Math.round);
    const m = middleOf(img);
    return { x: hx + place[0] - m.x, y: hy + place[1] - m.y };
  }
  const at = spriteAt(img), bone = p.anchor === 'head' ? 'h' : 'p';
  const [dx, dy] = p.anchor && now && stand ? [Math.round(now[bone][0] - stand[bone][0]), Math.round(now[bone][1] - stand[bone][1])] : [0, 0];
  return { x: B.x + at.x + dx, y: B.y + at.y + dy };
}

/** What a sprite pixel says: a stored ramp colour reads back as its part and tone, any other colour is kept as it is. */
export function readPixel(hex: string, skin: number): { tone: number; part: number; colour: string | null; cloth?: boolean; ramp?: PaletteKey } {
  // A cloth part pasted on the piece (garments.ts clothHex): its colour as it is, whatever the body's own colours mean.
  if (hex.length === 9) return { tone: 2, part: skin, colour: hex.slice(0, 7).toLowerCase(), cloth: true, ramp: clothKey(hex) };
  const r = READ.get(hex.toLowerCase());
  return r ? { tone: r.tone, part: r.m === 'skin' ? skin : BODY_PARTS.indexOf(r.m as BodyPart), colour: null } : { tone: 2, part: skin, colour: hex.toLowerCase() };
}

/**
 * Lays a puppet face stamp on a picture's head pixels as the puppet lays it on its head: its anchor at the head bone `[nx, ny]`
 * on screen, a row under it. Skin in a face is the head's own (shaded where the face shades it); any other colour is kept.
 */
/** A cell's colour, as `#rrggbbaa` where it is see-through (its `mix`), for the colour pass to blend. */
const hexA = (cell: Cell): string => hexOf(cell) + (cell.mix ? Math.round(cell.mix * 255).toString(16).padStart(2, '0') : '');
/** `hex` laid on `under` by its alpha (`#rrggbbaa`); null where it is see-through over nothing. */
const over = (under: string | null | undefined, hex: string): string | null => {
  const a = hex.length > 7 ? parseInt(hex.slice(7), 16) / 255 : 1;
  return a >= 1 ? hex.slice(0, 7) : under ? mixed(under, hex, a) : null;
};

export function layFace(out: BodyPicture, face: Stamp | undefined, [nx, ny]: [number, number]): void {
  const HEAD = BODY_PARTS.indexOf('head'), hx = Math.floor(nx) - HEAD_FRAME.ax, hy = Math.round(ny) + 1 - HEAD_FRAME.ay;
  face?.forEach((row, y) => row.forEach((cell, x) => {
    const at = (hy + y) * SPRITE_W + hx + x;
    if (!cell || hx + x < 0 || hx + x >= SPRITE_W || hy + y < 0 || hy + y >= SPRITE_H || !out.tone[at] || out.part[at] !== HEAD) return;
    const under = cell.under ? hexOf(cell.under) : out.face![at];
    if (!cell.key.startsWith('skin')) out.face![at] = cell.mix && under ? over(under, hexA(cell)) : hexA(cell);
    else if (cell.shade) out.tone[at] = 1;
  }));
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

/** Whether characters are drawn from the body sprites (and their limbs by the rig), in the game too; the wardrobe's switch turns it off. */
export let spriteBodies = true;
export const setSpriteBodies = (on: boolean) => void (spriteBodies = on);
/** Sprite bodies lay their limbs from rig pieces on bones (bone-rig.ts), in every clip; limb sprites per frame only where a view has no rig pieces. */
export const rigBodies = true;

const fromSheet = (name: string): Img | undefined => sheet(SPRITES).images[name];
/** A look's body type (its head shape and nose from `kind`); a skeleton's build is `SKELETON`. */
export const typeOfLook = (look: Look): BodyType =>
  ({ build: look.skeleton ? SKELETON : look.build?.id ?? 'slim', frame: look.frame ?? 'm', nose: (look.kind?.nose ?? 'small') as BodyType['nose'] });
/** Whether a look is drawn with a torso sprite, which has its underwear painted on. */
export const spriteTorso = (look: Look): boolean => {
  const t = spriteBodies && typeOfLook(look);
  return !!t && !!fromSheet(spriteName(PIECES.find((p) => p.id === 'torso')!, t, 4, ''));
};

/** The puppet's parts (`PART_COLORS`) a group's sprite takes the place of; a stray piece the bare puppet draws as clothes goes with the torso. */
export const COVERS: Record<string, string[]> = {
  head: [PART_COLORS.head, PART_COLORS.face, PART_COLORS.ear], torso: [PART_COLORS.torso, PART_COLORS.clothes],
  arm: [PART_COLORS.workArm, PART_COLORS.freeArm, PART_COLORS.behind], leg: [PART_COLORS.legs],
};
const TONE_NAMES = [null, 'shade', 'base', 'light'] as const;
const farTones = new Map<string, string>();
for (const t of ['light', 'base', 'shade'] as const) for (const k of TRIPLE_KEYS) farTones.set(PALETTE[k][t].toLowerCase(), PALETTE[k][t === 'light' ? 'base' : 'shade']);
farTones.set(BLACK, BLACK);
/** A colour's tones one down its own ramp, its shade kept: what a far limb shows of it. */
const rampDown = (k: PaletteKey, into = new Map<string, string>()) => {
  const { light, base, shade } = PALETTE[k];
  into.set(shade.toLowerCase(), shade).set(base.toLowerCase(), shade);
  if (light !== base) into.set(light.toLowerCase(), base);
  return into;
};
/**
 * A colour on the far limb: a tone down its ramp as the body's skin is, a shade (and the outline) kept as it is. A hex several
 * colours share (one's shade, another's base) goes by the colours worn (`worn`), then by the palette's first.
 */
const farTone = (hex: string, worn?: Map<string, string>): string => worn?.get(hex.toLowerCase()) ?? farTones.get(hex.toLowerCase()) ?? darker(hex);

/** A nose's colour: the skin's tone warmed towards the blush, as the puppet warms its nose and ears. */
export const noseColour = (skin: PaletteKey, tone: Tone): string => hexOf({ key: skin, shade: tone === 'shade', light: tone === 'light', flush: true });
/** A face or head stamp without its nose: the warmed cells (the puppet warms only the nose there; ears are warmed as drawn). */
export const noseless = (s: Stamp): Stamp => s.map((row) => row.map((c) => (c?.flush ? null : c)));
const noselessFaces = (faces: Record<string, Stamp>) => Object.fromEntries(Object.entries(faces).map(([k, s]) => [k, noseless(s)]));
/** The look without its nose, in every face and in the side head, where it breaks the outline: for a nose drawn from its sprite. */
export const withoutNose = (look: Look): Look => ({
  ...look, faces: noselessFaces(look.faces),
  views: look.views && Object.fromEntries(Object.entries(look.views).map(([v, o]) => [v, { ...o, head: noseless(o.head), faces: noselessFaces(o.faces) }])),
});
/** The underwear's two painted colours and the tones of `Look.underwear` they take. */
const UNDERWEAR: Record<string, 'base' | 'shade'> = { [PALETTE.cream.light]: 'base', [PALETTE.bone.base]: 'shade' };

/**
 * What a limb sprite wears at a sprite pixel, from the worn items' strips (later items over earlier, as the puppet lays them):
 * the pixel belongs to the nearest bone between the baked joints of the rig pieces the frame lays in the sprite's layer (all the
 * group's where it lays none there), and its place along the limb is its projection onto that bone, the upper bone the strip's first half and the lower its second; the hand bare, past a leg's ankle
 * the shoe. Null where it is bare, or the frame has no joints.
 */
function clothOn(items: Item[], layer: Piece, frame: Baked): ((x: number, y: number) => Cell | null) | null {
  const leg = layer.group === 'leg', kind = leg ? 'leg' : 'arm', t = frame.o.indexOf('t');
  const boneOf = (p: Piece) => {
    const js = frame.j?.[`${kind}${p.side!}`], lower = p.parts.length > 1;
    return js ? [{ a: lower ? js[1] : js[0], b: lower ? js[2] : js[1], lower }] : [];
  };
  const all = PIECES.filter((p) => p.group === layer.group), mine = all.filter((p) => (frame.o.indexOf(p.letter) < t) === !!layer.back);
  const bones = (mine.length ? mine : all).flatMap(boneOf);
  if (!bones.length) return null;
  const far = (x: number, y: number, { a, b }: (typeof bones)[number]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const k = l2 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
    return (x - a[0] - k * dx) ** 2 + (y - a[1] - k * dy) ** 2;
  };
  // Topmost first: the puppet's slot order, reversed.
  const top = [...SLOTS].reverse().flatMap((slot) => items.filter((i) => i.slot === slot));
  const foot = leg ? top.find((i) => i.foot)?.foot ?? null : null;
  return (x, y) => {
    const { a, b, lower } = bones.reduce((m, o) => (far(x + 0.5, y + 0.5, o) < far(x + 0.5, y + 0.5, m) ? o : m));
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    // A bone seen end on: the middle of it.
    const along = l2 < 0.25 ? 0.5 : ((x + 0.5 - a[0]) * dx + (y + 0.5 - a[1]) * dy) / l2;
    // The hand is skin, and the foot the shoe, from a pixel before the hand or ankle point.
    if (lower && l2 >= 0.25 && (along - 1) * Math.sqrt(l2) > -1) return leg ? foot : null;
    const index = Math.min(LIMB_CELLS - 1, Math.max(0, Math.floor(((lower ? 1 : 0) + Math.min(1, Math.max(0, along))) / 2 * LIMB_CELLS)));
    return top.find((i) => i[kind]?.[index])?.[kind]![index] ?? null;
  };
}

/** Whether a worn item hangs below the hips (a skirt, a long coat): the puppet still draws it on a torso sprite. */
const skirt = (i: Item): boolean => !!i.torso && [i.torso.front, i.torso.back].some((st) => st.slice(TORSO_FRAME.ay + 12).some((row) => row.some(Boolean)));

/**
 * What the torso sprite wears at a sprite pixel: the worn items' torso stamps, topmost first, laid as the puppet lays them from
 * the chest (under the neck) to the waist, a little above the pelvis; a stamp's row reaches the body's edges (it tints, it does
 * not outline). Turned back by the torso's `turn` first. Side on, the near half of the front stamp mirrored, as the puppet does.
 */
function torsoCloth(items: Item[], view: Facing, frame: Baked, turn: number): ((x: number, y: number) => Cell | null) | null {
  const back = view === 3 || view === 6;
  const stamps = [...SLOTS].reverse().flatMap((slot) => items.filter((i) => i.slot === slot && i.torso)).map((i) => {
    const st = back ? i.torso!.back : i.torso!.front;
    return view === 7 ? st.map((row) => row.map((cell, c) => (c > TORSO_FRAME.ax ? row[2 * TORSO_FRAME.ax - c] ?? null : cell))) : st;
  });
  if (!stamps.length) return null;
  const [hx, hy] = frame.h, [px, py] = frame.p, top = Math.round(hy) + 1, bottom = Math.round(py) - 2, rows = Math.max(1, bottom - top);
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return (X, Y) => {
    // Upright again, about the pelvis the torso turns on.
    const x = px + (X - px) * cos + (Y - py) * sin, y = py - (X - px) * sin + (Y - py) * cos;
    const b = y <= top ? y - top : y >= bottom ? 11 + y - bottom : ((y - top) * 11) / rows;
    const r = Math.round(b) + TORSO_FRAME.ay, cx = Math.floor(hx + (px - hx) * Math.min(1, Math.max(0, b / 11)));
    for (const st of stamps) {
      const row = st[r];
      const first = row?.findIndex(Boolean) ?? -1;
      if (!row || first < 0) continue;
      const last = row.length - 1 - [...row].reverse().findIndex(Boolean);
      const cell = row[Math.min(last, Math.max(first, Math.round(x) - cx + TORSO_FRAME.ax))];
      if (cell) return cell;
    }
    return null;
  };
}

/**
 * The puppet as `drawCharacter` draws it, with every part the look's body type has sprites of in this view (frame `n` of `clip`
 * for the limbs; standing still is `idle`) drawn from them instead, laid on back to front as the baked rig orders them; what is
 * worn stays on top. Only the puppet while `on` is false, lying down, nothing is painted, or the rig has no bake of the clip.
 * The image editor passes its own `find`.
 */
export function drawBody(look: Look, pose: Pose, facing: Facing, options: DrawOptions = {}, clip = 'idle', n = 0,
  { find = fromSheet, findCloth = fromClothes, on = spriteBodies, rig = rigBodies, bones, held }: {
    find?: (name: string) => Img | undefined; on?: boolean; rig?: boolean;
    /** Where cloth parts are found (garments.ts), the clothes sheet by default. */
    findCloth?: (name: string) => Img | undefined;
    /** With the rig, drawn in this frame instead of the clip's (held.ts heldFrame): the torso turned by `lean`, the feet flat while `planted`. */
    held?: { frame: Baked; lean: number; planted: boolean };
    /**
     * Filled per limb (`armL`) with its pieces' bones as the rig laid them, upper, lower and hand or foot, each through the middle
     * of its painted pixels (bone-rig.ts pieceBone), in the drawn view's sprite pixels (before mirroring).
     */
    bones?: Partial<Record<Limb, [[number, number], [number, number]][]>>;
  } = {}): Sprite {
  // Lying, the sprite body is drawn standing (the idle's first frame, as lying clips are not baked) and laid down, underwear and all.
  if (on && pose.lie && typeOfLook(look)) return lying(look, pose, facing, options, (l, p, f) => drawBody(l, p, f, options, 'idle', 0, { find, findCloth, on, rig }));
  // A hat of the clothes sheet, as the stamps the puppet lays on the head, wherever the look is drawn from.
  look = { ...look, items: look.items.map((i) => (i.parts && i.slot === 'hat' ? hatOf(i, findCloth) ?? { ...i, parts: undefined } : i)) };
  const t = on ? typeOfLook(look) : null;
  const { drawn: view, mirror } = FACING_VIEWS[facing];
  // The rig where the build has rig pieces in this view; elsewhere the limb sprites per frame.
  rig = rig && !!t && RIG_PIECES.some((r) => find(rigPieceName(r.id, t.build, view)));
  // Only the rig draws in-betweens; limb sprites are painted for whole frames, so the whole frame's pose goes with them.
  if (!rig && n % 1) { n = Math.floor(n); pose = AUTHORED[clip]?.frames[n] ?? pose; }
  // With the rig the torso stands straighter than the pose leans, so the head and arms come with it.
  const baked = t ? bakedAt(t, view, clip, n) : undefined, frame = t && rig && held ? held.frame : baked && rig ? upright(baked, pose, view) : baked;
  // A clip without limb sprites of its own borrows another's (the run the walk's), moved with the pelvis frame by frame.
  const borrowed = t && frame && LIMBS_OF[clip] && !GROUPS.some((g) => !g.anchor && hasGroup(find, g, t, view, clip)) ? LIMBS_OF[clip] : clip;
  // With the rig, a limb group is drawn from its rig pieces where the view has them, else by the puppet.
  const rigged = (g: Group) => !!t && shows(g, view) && RIG_PIECES.some((r) => r.kind === g.id && find(rigPieceName(r.id, t.build, view)));
  // A skeleton has no nose, even where another type's stands in (the image editor's preview).
  const have = t && frame ? GROUPS.filter((g) => !(g.id === 'nose' && t.build === SKELETON) && (rig && !g.anchor ? rigged(g) : hasGroup(find, g, t, view, borrowed))) : [];
  // A nose sprite takes the place of the face's own nose.
  if (have.some((g) => g.id === 'nose')) look = withoutNose(look);
  const groups = new Set(have.map((g) => g.id));
  // A head drawn from sprites faces as the body does, so the puppet does not turn its head either: hair and hats follow the head.
  // shortcut: looking aside (`pose.look`) is dropped while the head is a sprite; turn the head sprite itself to keep it.
  if (groups.has('head') && pose.look) pose = { ...pose, look: 0 };
  // Sleeves, trouser legs and shoes are coloured onto the limb sprites below, so the puppet leaves them off its own limbs.
  // Items made of shared cloth parts: pasted onto the body pieces' images before they are laid (garments.ts dressedImg).
  const parted = rig && t ? [...look.items].filter((i) => i.parts).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)) : [];
  const partFind = fittedCloth(findCloth, find), dressedFind = (name: string) => (parted.length ? dressedImg(find(name), name, parted, partFind) : find(name));
  if (parted.length) look = { ...look, items: look.items.filter((i) => !i.parts) };
  const wornKeys = parted.flatMap((i) => [i.parts!.color, ...(i.parts!.accent ? [i.parts!.accent] : [])]);
  // Each worn colour's tones, ranked by the slot worn in: where pieces overlap, boots over trousers, a top over both.
  const clothHex = new Map(parted.flatMap((i, rank) => [i.parts!.color, ...(i.parts!.accent ? [i.parts!.accent] : [])]
    .flatMap((c) => (['light', 'base', 'shade'] as const).map((k) => [tagged(PALETTE[c as PaletteKey][k], c), rank] as const))));
  const wornTones = new Map<string, string>();
  for (const c of wornKeys) rampDown(c, wornTones);
  // What hangs over the legs, the lowest slot first (a coat's tails over a skirt).
  const torsoPiece = PIECES.find((p) => p.id === 'torso')!;
  const skirts = parted.flatMap((i) => skirtImg(i.parts!, spriteName(torsoPiece, t!, view, 'idle'), partFind) ?? []);
  const strips = look.items;
  if (groups.has('arm') || groups.has('leg')) look = { ...look, items: look.items.map((i) => ({ ...i,
    ...(groups.has('arm') && { arm: undefined }), ...(groups.has('leg') && { leg: undefined, foot: undefined, sole: undefined, footOpen: undefined }) })) };
  // The head sprite moves with the rig's head bone, the puppet's head with the pose's neck; they round apart by a pixel in some
  // frames, so the puppet's head, and the hair and hat on it, is moved to where the sprite's is.
  // A broad build's double chin raises the puppet's head a row; the head sprite stays where it is, so the hat on it does too.
  const move: [number, number] = groups.has('head') ? headMove(t!, view, frame!, mirror ? mirroredPose(pose) : pose, mirror ? mirroredPose(STAND) : STAND) : [0, 0];
  if (groups.has('head')) options = { ...options, headMove: [move[0], move[1] + (look.build?.chin ? 1 : 0)] };
  // Painted hair is drawn from its own stamps, laid at the head bone as the head sprite is, never by the puppet: what hangs behind
  // under the body sprites, the rest over everything but the pieces in front of the head (an arm). Under a hat the puppet still draws it, tucked under the hat.
  const hair = groups.has('head') && !look.items.some((i) => i.slot === 'hat') ? look.items.find((i) => i.slot === 'hair' && i.painted) : undefined;
  if (hair) look = { ...look, items: look.items.filter((i) => i !== hair) };
  // A painted beard's head the puppet draws (the face shows through it); what of it hangs behind is laid here as hair's is, under the
  // body sprites, as the puppet would lay it over them.
  const beard = groups.has('head') ? look.items.find((i) => i.slot === 'beard' && i.painted) : undefined;
  const beardBack = beard && hairStamps(beard, view).behind;
  if (beard) look = { ...look, items: look.items.map((i) => (i !== beard ? i : { ...i, headBehind: undefined,
    ...(i.views && { views: Object.fromEntries(Object.entries(i.views).map(([k, v]) => [k, { head: v!.head }])) }) })) };
  // Arms drawn from sprites, the puppet's are left out: where they lay over the clothes, the torso sprite would show through.
  if (groups.has('arm')) options = { ...options, noArms: true };
  // What is held goes with the arm that is seen: laid in the rig's hand below, never by the puppet.
  const tool = groups.has('arm') ? look.items.find((i) => i.tool) : undefined;
  if (tool) look = { ...look, items: look.items.filter((i) => i !== tool) };
  // On a torso sprite a top and trousers tint it (torsoCloth), so the puppet leaves them off; a skirt it still draws.
  // A skeleton's ribs would show the top only on its bones, so the puppet draws it whole.
  if (groups.has('torso') && !look.skeleton) look = { ...look, items: look.items.filter((i) => !i.torso || skirt(i)) };
  const dressed = drawCharacter(look, pose, facing, options);
  if (!t || !frame || !have.length) return dressed;
  // The bare puppet tells its body from what is worn, and which part each body pixel is.
  const bareLook: Look = { ...look, items: [], body: undefined };
  const bare = drawCharacter(bareLook, pose, facing, options), parts = drawCharacter(bareLook, pose, facing, { ...options, parts: true });
  const covered = new Set(have.flatMap((g) => COVERS[g.id] ?? []));
  // The pieces back to front, each over what is behind it.
  const N = SPRITE_W * SPRITE_H;
  const blank = (): BodyPicture => ({ tone: new Uint8Array(N), part: new Uint8Array(N), face: new Array(N).fill(null) });
  let pic: BodyPicture = blank();
  let top: BodyPicture | undefined;
  // With the rig the head turns on the neck with the torso (not while held by the neck: held.ts keeps it upright). The head, its
  // face and its hair are laid apart, turned and laid on after.
  const headTurn = rig && !held ? leanOf(mirror ? mirroredPose(pose) : pose, view).drawn : 0;
  const hp = headTurn && groups.has('head') ? blank() : null, behindHair = hp && blank();
  // `ahead`: what pieces after the head lay, which stays in front of it and its hair; `front`: a limb laid in front of the torso,
  // which shows over what is worn there.
  let ahead: Uint8Array = new Uint8Array(N), front: Uint8Array = new Uint8Array(N);
  const [hx, hy] = hairAnchor(mirror ? mirroredPose(pose) : pose, view, move);
  if (beardBack) layStamp(behindHair ?? pic, beardBack, hx, hy);
  if (hair) {
    const { head, behind } = hairStamps(hair, view);
    if (behind) layStamp(behindHair ?? pic, behind, hx, hy);
    // The rest over everything but what lies in front of the head.
    top = { tone: new Uint8Array(N), part: new Uint8Array(N), face: new Array(N).fill(null) };
    layStamp(top, head, hx, hy);
  }
  // Pieces after the head in the order (an arm in front) cover the hair too.
  let headDone = false, torsoDone = false;
  /** Lays a sprite pixel of a piece at (X, Y), a tone darker where `far`. */
  // Where a near arm's cloth part lies: the torso's bare skin does not cover it (a sleeve's shoulder over a tank top's cut-out).
  const sleeve = new Uint8Array(N);
  // Where an arm lies in front of the torso: a skirt does not cover it.
  const armOver = new Uint8Array(N);
  // Where an arm on the camera's side shows, and where what is held shows in front of the head, and so of a hat.
  let nearArm: Uint8Array = new Uint8Array(N), toolOver: Uint8Array = new Uint8Array(N);
  const put = (p: Piece, X: number, Y: number, hex: string, skin: number, wear: ((x: number, y: number) => Cell | null) | null, far = false) => {
    const px = readPixel(hex, skin), i = Y * SPRITE_W + X, under = px.colour && !px.cloth ? UNDERWEAR[px.colour] : undefined;
    if (p.id === 'torso' && !px.cloth && sleeve[i]) return;
    sleeve[i] = px.cloth && !far && p.group === 'arm' ? 1 : 0;
    const dye = under && !pants && look.underwear && under;
    const cell = under && pants ? { ...pants, shade: under === 'shade' } : wear && !px.colour ? wear(X, Y) : null;
    const out = hp && p.anchor === 'head' ? hp : pic;
    if (headDone && p.anchor !== 'head') ahead[i] = 1;
    if (out === pic) front[i] = torsoDone && p.side ? 1 : 0;
    if (out === pic) { armOver[i] = torsoDone && p.group === 'arm' ? 1 : 0; nearArm[i] = p.group === 'arm' && !far ? 1 : 0; toolOver[i] = 0; }
    out.tone[i] = far ? Math.max(1, px.tone - 1) : px.tone; out.part[i] = px.part;
    out.face![i] = cell ? hexOf({ ...cell, shade: cell.shade || px.tone === 1, light: !cell.shade && px.tone === 3 })
      : dye ? PALETTE[look.underwear!][dye] : far && px.ramp && rampDown(px.ramp).has(px.colour!) ? rampDown(px.ramp).get(px.colour!)! : far && px.colour ? farTone(px.colour, wornTones) : px.colour;
  };
  // With the rig, every piece in the baked order, the limbs' from their rig pieces on the frame's joints.
  const torsoAt = frame.o.indexOf('t');
  /**
   * Seen straight on, whether a limb piece lies over a unit further from the viewer than the other side's, by the joint it ends
   * in: an upper arm or thigh by its elbow or knee, a forearm or shin by its hand or foot.
   */
  const swungAway = (kind: 'arm' | 'leg', lower: boolean, side: 'L' | 'R') => {
    const seen = mirror ? mirroredPose(pose) : pose, v = view === 4 ? 'S' : 'N';
    const end = kind === 'arm' ? (lower ? 'hand' : 'elbow') : lower ? 'foot' : 'knee';
    const depth = (s: 'L' | 'R') => project(seen[`${end}${s}`], v).depth;
    return depth(side) < depth(side === 'L' ? 'R' : 'L') - 1;
  };
  // Each limb's pieces laid once (bone-rig.ts), painted standing: from the idle's joints of the limb a piece is painted for.
  const limbs = new Map<string, { body: Map<string, Px[]> }>();
  const seenPose = mirror ? mirroredPose(pose) : pose;
  // How far the torso is turned, which the arms hang from.
  const torsoTurn = held ? held.lean : leanOf(seenPose, view).drawn;
  // The torso sprite tinted by the top and trousers; its underwear, under trousers, in their colour at the hip.
  const torsoWear = groups.has('torso') ? torsoCloth(strips, view, frame, rig ? torsoTurn : 0) : null;
  const pants = groups.has('torso') ? [...strips].reverse().find((i) => i.slot === 'bottom' && i.leg?.[0])?.leg?.[0] ?? null : null;
  // The hand that holds: the one nearer the viewer, but for a staff, which stays in the right hand wherever that is not hidden
  // behind the body from the side. Where only that arm is raised in the clip (a wave), the other hand takes over (the baked
  // clip is drawn the same in a mirrored view, so its arms are asked for as drawn).
  const hold = tool?.hold ?? 'hang', other = (s: 'L' | 'R') => (s === 'L' ? 'R' : 'L');
  const lifted = (s: 'L' | 'R') => !options.swing && (AUTHORED[clip]?.frames ?? []).some((q) => q[`hand${s}`][1] > q[`shoulder${s}`][1] + 2);
  const nearest = mirror && hold === 'staff' && view !== 7 ? 'L' : 'R', holder = lifted(nearest) && !lifted(other(nearest)) ? other(nearest) : nearest;
  // Held up, the arm leaves the clip for the hold's own pose; both arms busy (climbing), or dangling, it follows them.
  const heldUp = !!tool && hold !== 'hang' && !options.swing && !held && !lifted(holder);
  const armPose = holdArm(hold, holder, view === 7), shoulder3 = seenPose[`shoulder${holder}`];
  const onScreen = (v: readonly number[]) => project(v as [number, number, number], view === 4 ? 'S' : view === 6 ? 'N' : view === 7 ? 'E' : (view as 0 | 3));
  const seen = (v: readonly number[] = [0, 0, 0]) => onScreen(v.map((x, i) => shoulder3[i] + x));
  const limbOf = (kind: 'arm' | 'leg', side: 'L' | 'R') => {
    const key = kind + side, baked = frame.j?.[key as Limb];
    if (limbs.has(key)) return limbs.get(key)!;
    // The shoulder or hip goes with the torso, which moves by whole pixels from where it stands (spriteTopLeft).
    const idle = bakedAt(t, view, 'idle', 0), stand = standOf(t, view);
    const cur = baked && [...outward(kind, side, baked)], rest = idle?.j?.[key as Limb];
    // An arm hangs from the torso as drawn, which keeps its shape: the shoulder where it stands, moved with the pelvis and turned
    // with the torso, never drifting the baked fraction of a pixel that would round it against the torso (and the head) now and then.
    if (cur && rest && idle && kind === 'arm') {
      const l = torsoTurn, [c, s] = [Math.cos(l), Math.sin(l)], x = rest[0][0] - idle.p[0], y = rest[0][1] - idle.p[1];
      cur[0] = [frame.p[0] + x * c - y * s, frame.p[1] + x * s + y * c];
    }
    if (cur && heldUp && kind === 'arm' && side === holder) {
      const from = seen();
      [armPose.elbow, armPose.hand].forEach((v, i) => { const to = seen(v); cur[i + 1] = [cur[0][0] + to.x - from.x, cur[0][1] + to.y - from.y]; });
    }
    const root = idle && stand && {
      exact: [0, 1].map((i) => frame.p[i] - idle.p[i]) as [number, number],
      whole: [0, 1].map((i) => Math.round(frame.p[i] - stand.p[i]) - Math.round(idle.p[i] - stand.p[i])) as [number, number],
    };
    // A skeleton's far limbs lie as painted, not shifted across their bones: its thin bones would part from their hands.
    const shift = t.build !== SKELETON, end = cur ? endTurn(kind, side, key as Limb, cur) : undefined, restOf = (s: 'L' | 'R') => idle?.j?.[`${kind}${s}`];
    const laidPx = {
      body: cur ? laidLimb((id) => dressedFind(rigPieceName(id, t.build, view)), kind, side, view, restOf, cur, {
        end, shift, ...(bones && { bones: (bones[key as Limb] = []) }), ...(root && { root }), over: clothHex,
      }) : new Map<string, Px[]>(),
    };
    limbs.set(key, laidPx);
    return laidPx;
  };
  /** Seen straight on, a leg's joints moved out from the body, up to a pixel, the nearer they come to the viewer than its hip. */
  const outward = (kind: 'arm' | 'leg', side: 'L' | 'R', js: [number, number][]): [number, number][] => {
    // Legs only: arms hang beside the body, and moved out they stand off it (the painted walk keeps them where they are).
    if (!facingOn(view) || !frame.p || kind === 'arm') return js;
    const v = view === 4 ? 'S' : 'N', names = ['hip', 'knee', 'foot'];
    const depth = (i: number) => project(seenPose[`${names[i]}${side}` as keyof Pose] as [number, number, number], v).depth, out = Math.sign(js[0][0] - frame.p[0]);
    return js.map(([x, y], i) => [x + out * Math.min(1, Math.max(0, (depth(i) - depth(0)) / 8)), y]);
  };
  /**
   * How a hand or foot turns: a hand with its forearm and a little behind its swing (from half a frame before); a foot flat while
   * planted, turning with its shin as it lifts over the other foot (by a pixel and a bit fully).
   */
  const endTurn = (kind: 'arm' | 'leg', side: 'L' | 'R', key: Limb, js: [number, number][]) => {
    if (held) return { follow: kind === 'leg' && held.planted ? 0 : 1, extra: 0 };
    if (heldUp && kind === 'arm' && side === holder) return { follow: 1, extra: 0 };
    if (kind === 'leg') {
      const lift = seenPose[`foot${side}`][1] - Math.min(seenPose.footL[1], seenPose.footR[1]);
      return { follow: Math.min(1, Math.max(0, lift - 0.3)), extra: 0 };
    }
    const before = bakedAt(t, view, clip, n - 0.5)?.j?.[key], at = (q: [number, number][]) => Math.atan2(q[2][1] - q[1][1], q[2][0] - q[1][0]);
    return { follow: 1, extra: before ? Math.min(Math.PI / 6, Math.max(-Math.PI / 6, -0.8 * wrapAngle(at(js) - at(before)))) : 0 };
  };
  const order = rig && have.some((g) => !g.anchor) ? rigOrder(frame.o) : layerOrder(frame.o);
  // A forearm held up on the viewer's side is in front of everything, the head too.
  const fore = order.findIndex((p) => p.id === `forearm${holder}`);
  const inFront = view === 4 || fore > order.findIndex((p) => p.id === 'torso');
  if (heldUp && fore >= 0 && inFront) order.push(...order.splice(fore, 1));
  /** The middle of a hand as drawn. */
  const handAt = (side: 'L' | 'R') => {
    const px = limbOf('arm', side).body.get('hand');
    return px?.length ? { x: Math.round(px.reduce((s, q) => s + q.x, 0) / px.length), y: Math.round(px.reduce((s, q) => s + q.y, 0) / px.length) } : null;
  };
  // What is held is laid right before the hand holding it, which closes over it; a staff seen from the side goes behind the head.
  const toolAt = heldUp && hold === 'staff' && view === 7 ? 'head' : `forearm${holder}`;
  let toolFx: Sprite['fx'] = null;
  const layTool = () => {
    const at = tool && handAt(holder);
    if (!at) return;
    const steps = options.swing ? swungSteps(hold, onScreen(seenPose[`elbow${holder}`]), onScreen(seenPose[`hand${holder}`]), 1) : 0;
    const { cells, fx } = gripped(tool, view === 3 || view === 6, steps);
    for (const { dx, dy, cell } of cells) {
      const x = at.x + dx, y = at.y + dy, i = y * SPRITE_W + x;
      if (x < 0 || y < 0 || x >= SPRITE_W || y >= SPRITE_H) continue;
      pic.tone[i] = 2; pic.part[i] = BODY_PARTS.indexOf('hand'); pic.face![i] = hexOf(cell);
      ahead[i] = toolOver[i] = headDone ? 1 : 0;
      front[i] = armOver[i] = torsoDone ? 1 : 0;
      nearArm[i] = sleeve[i] = 0;
    }
    if (fx) toolFx = { system: fx.system, x: at.x + fx.x, y: at.y + fx.y };
  };
  // A skirt hangs over both legs and the trousers' waist, laid after the last of them.
  const underSkirt = Math.max(groups.has('leg') ? order.map((p) => p.group).lastIndexOf('leg') : -1, order.findIndex((p) => p.id === 'torso'));
  /**
   * The garments' skirts, moved with the pelvis as the torso is, each row widened towards its hem as far as the knees are
   * further apart than standing, so the legs stay under it. Sitting, it ends on the ground, where the lowest of the body lies.
   */
  const laySkirts = () => {
    let last = N - 1;
    while (last > 0 && !pic.tone[last]) last--;
    const ground = Math.floor(last / SPRITE_W);
    const idle = bakedAt(t, view, 'idle', 0), rest = [idle?.j?.legL, idle?.j?.legR], cur = [frame.j?.legL, frame.j?.legR];
    for (const g of skirts) {
      const at = spriteTopLeft(torsoPiece, g, t, clip, n, view, frame), stand = spriteTopLeft(torsoPiece, g, t, 'idle', 0, view, idle);
      const dx = at.x - stand.x, sprite = picture(g, 0);
      let dl = 0, dr = 0, knee = at.y + g.h;
      if (rest[0] && rest[1] && cur[0] && cur[1]) {
        const r0 = [rest[0][1][0], rest[1][1][0]], c0 = [cur[0][1][0] - dx, cur[1][1][0] - dx];
        dl = Math.max(0, Math.min(...r0) - Math.min(...c0)); dr = Math.max(0, Math.max(...c0) - Math.max(...r0));
        knee = rest[0][1][1] + at.y - stand.y;
      }
      const span = Math.max(1, knee - at.y);
      for (let y = 0; y < g.h; y++) {
        let L = -1, R = -1;
        for (let x = 0; x < g.w; x++) if (sprite.get(x, y)) { if (L < 0) L = x; R = x; }
        if (L < 0) continue;
        const k = Math.min(2, y / span), L2 = L - dl * k, R2 = R + dr * k;
        for (let X = Math.floor(L2); X <= Math.ceil(R2); X++) {
          const sx = Math.floor(L + ((X + 0.5 - L2) * (R + 1 - L)) / (R2 + 1 - L2)), hex = sx >= L && sx <= R ? sprite.get(sx, y) : null;
          const px = at.x + X, py = at.y + y, i = py * SPRITE_W + px;
          if (!hex || px < 0 || py < 0 || px >= SPRITE_W || py > ground || armOver[i]) continue;
          if (headDone) ahead[i] = 1;
          front[i] = 0;
          pic.tone[i] ||= 2; pic.part[i] = BODY_PARTS.indexOf('torso'); pic.face![i] = hex;
        }
      }
    }
  };
  for (const [k, p] of order.entries()) {
    if (p.id === toolAt) layTool();
    if (p.id === 'head') headDone = true;
    if (p.id === 'torso') torsoDone = true;
    const r = rig && p.side ? rigPieceOf(p.id) : undefined;
    if (r) {
      if (!groups.has(p.group)) continue;
      // The far limb a tone darker: at an angle the one behind the torso, seen straight on the one swung further away.
      const skin = BODY_PARTS.indexOf(p.parts[0]), wear = clothOn(strips, p, frame);
      const far = facingOn(view) ? swungAway(r.kind, r.from === 1, p.side!) : frame.o.indexOf(p.letter) < torsoAt;
      // A forearm or shin brings its hand or foot, over it.
      const laidPx = limbOf(r.kind, p.side!);
      const ids = r.from === 1 ? [r.id, r.kind === 'arm' ? 'hand' : 'foot'] : [r.id];
      for (const id of ids) for (const { x, y, hex } of laidPx.body.get(id) ?? []) if (x >= 0 && y >= 0 && x < SPRITE_W && y < SPRITE_H) put(p, x, y, hex, skin, wear, far);
      if (k === underSkirt) laySkirts();
      continue;
    }
    if (rig && p.side) continue;
    const img = groups.has(p.group) ? (p.id === 'torso' ? dressedFind : find)(spriteName(p, t, view, borrowed)) : undefined;
    if (!img) continue;
    const at = spriteTopLeft(p, img, t, clip, n, view, frame);
    if (!p.anchor && borrowed !== clip) {
      const own = bakedAt(t, view, borrowed, n);
      if (own) { at.x += Math.round(frame.p[0] - own.p[0]); at.y += Math.round(frame.p[1] - own.p[1]); }
    }
    const f = p.anchor ? 0 : Math.min(n, img.frames - 1), sprite = picture(img, f), skin = BODY_PARTS.indexOf(p.parts[0]);
    // With the rig, the torso turns on the pelvis with the pose's lean as this view sees it, by whole turn steps (the head turns
    // with it on the neck, below).
    const lean = rig && p.id === 'torso' ? torsoTurn : 0;
    if (lean) {
      const a: [number, number] = [frame.p[0], frame.p[1]], a0: [number, number] = [a[0] - at.x, a[1] - at.y];
      for (const q of laidImage(img, a0, [a0[0], a0[1] - 10], a, [a[0] + 10 * Math.sin(lean), a[1] - 10 * Math.cos(lean)]))
        if (q.x >= 0 && q.y >= 0 && q.x < SPRITE_W && q.y < SPRITE_H) put(p, q.x, q.y, q.hex, skin, torsoWear);
      if (k === underSkirt) laySkirts();
      continue;
    }
    const wear = p.id === 'torso' ? torsoWear : !p.anchor && clothOn(strips, p, frame);
    // A limb's pixels behind the torso are those its mask covers, laid where the mask lies against the sprite.
    const mask = p.anchor ? undefined : find(spriteName(maskOf(p), t, view, borrowed));
    const cover = mask && picture(mask, Math.min(f, mask.frames - 1)), mx = mask ? spriteAt(mask).x - spriteAt(img).x : 0, my = mask ? spriteAt(mask).y - spriteAt(img).y : 0;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const hex = sprite.get(x, y), X = at.x + x, Y = at.y + y;
      if (!hex || X < 0 || Y < 0 || X >= SPRITE_W || Y >= SPRITE_H) continue;
      if (!p.anchor && !!cover?.get(x - mx, y - my) !== !!p.back) continue;
      put(p, X, Y, hex, skin, wear || null);
    }
    if (k === underSkirt) laySkirts();
  }
  // A skull's face is painted on the head sprite: it never changes.
  if (groups.has('head') && !look.skeleton) layFace(hp ?? pic, faceStamp(look, options.face ?? 'neutral', view), [frame.h[0], frame.h[1]]);
  if (hp) {
    const lay = (from: BodyPicture, to: BodyPicture, where: (i: number) => boolean) => {
      for (let i = 0; i < N; i++) if (from.tone[i] && where(i)) { to.tone[i] = from.tone[i]; to.part[i] = from.part[i]; to.face![i] = from.face![i]; }
    };
    const on = (q: BodyPicture) => turnedPicture(q, frame.h, headTurn);
    lay(on(behindHair!), pic, (i) => !pic.tone[i]);
    lay(on(hp), pic, (i) => !ahead[i]);
    if (top) top = on(top);
  }
  if (mirror) {
    const flip = (a: Uint8Array) => mirrored({ tone: a, part: a }).tone;
    pic = mirrored(pic); ahead = flip(ahead); front = flip(front); nearArm = flip(nearArm); toolOver = flip(toolOver);
    if (top) top = mirrored(top);
  }
  const shown = new Uint8Array(N);
  for (let i = 0; i < dressed.pixels.length; i++) {
    const own = dressed.pixels[i];
    const tone = TONE_NAMES[pic.tone[i]], part = BODY_PARTS[pic.part[i]] as string;
    // The body's own pixels give way where a sprite stands in for them, and to the nose in front of the face; what is worn stays,
    // but on the body under a limb in front of the torso (its sleeve is on the limb).
    if (own && !toolOver[i] && !(tone && front[i] && parts.pixels[i]) && !(own === bare.pixels[i] && (covered.has(parts.pixels[i] ?? '') || (tone && part === 'nose')))) continue;
    const kept = pic.face?.[i];
    if (tone) {
      const body = part === 'nose' ? noseColour(look.skin, tone) : PALETTE[part in RAMPS && part !== 'skin' ? RAMPS[part as keyof typeof RAMPS] : look.skin][tone];
      // A see-through pixel over the body's colour; laid hair hangs over what the puppet drew, if anything.
      dressed.pixels[i] = kept ? over(part === 'hair' ? own : body, kept) : body;
      shown[i] = 1;
    } else if (own) dressed.pixels[i] = null;
  }
  // The hair over all but a piece in front of the head where that piece shows.
  // A pixel painted see-through blends with what is under it, nothing where nothing is.
  if (top) for (let i = 0; i < top.tone.length; i++) if (top.tone[i] && !(ahead[i] && shown[i])) dressed.pixels[i] = over(dressed.pixels[i], top.face![i]!);
  // The arms as drawn, for what is carried in both (actor.ts) and for the held tool's particle system.
  if (groups.has('arm')) {
    dressed.nearArm.set(nearArm);
    const flipX = (x: number) => (mirror ? SPRITE_W - x : x), l = handAt('L'), r = handAt('R');
    if (l && r) dressed.hands = { x: flipX((l.x + r.x) / 2), y: (l.y + r.y) / 2 };
    const g = toolFx as Sprite['fx'];
    if (g) dressed.fx = { ...g, x: flipX(g.x) };
  }
  return dressed;
}

/** A painted hair's stamps for a drawn view (mirrored with the body for a left-hand facing). */
function hairStamps(hair: Item, view: Facing): { head: Stamp; behind?: Stamp } {
  const own = view === 4 ? hair.views?.S : view === 6 ? hair.views?.N : view === 7 ? hair.views?.E : undefined;
  if (own) return own;
  const side = view === 3 || view === 6 ? 'back' : 'front';
  return { head: hair.head![side], behind: hair.headBehind?.[side] };
}

/**
 * Where a hair stamp's anchor (puppet.ts HEAD_FRAME ax, ay) lies: where the puppet lays its head, moved onto the head sprite. Not
 * widened or raised for a broad build's double chin as the puppet's head is: the head sprite is the same for every build.
 */
function hairAnchor(pose: Pose, view: Facing, move: [number, number]): [number, number] {
  const neck = project(pose.neck, view === 4 ? 'S' : view === 6 ? 'N' : view === 7 ? 'E' : (view as 0 | 3));
  return [Math.floor(neck.x) + move[0], Math.round(neck.y) + 1 + move[1]];
}

/** A look with its hat of the clothes sheet as the stamps the body sprites wear it by, for the puppet to draw it alone (drawCharacter). */
export const withHatSprite = (look: Look): Look => ({ ...look, items: look.items.map((i) => (i.parts && i.slot === 'hat' ? hatOf(i, fromClothes) ?? i : i)) });

const hats = new WeakMap<Img, { imgs: (Img | undefined)[]; made: Pick<Item, 'head' | 'headBehind' | 'views' | 'painted'> }>();
/**
 * A hat of the clothes sheet (garments.ts hatImg) with the stamps the puppet lays on the head: each view's image from where it
 * is painted, on the slim body standing, moved into the head's frame. Null where a view it needs is not painted.
 */
function hatOf(item: Item, findCloth: (name: string) => Img | undefined): Item | null {
  const imgs = (['hat', 'tail'] as const).flatMap((id) => ([0, 3, 4, 6, 7] as Facing[]).map((view) => hatImg(item.parts!, `head-${HEAD}-${view}`, findCloth, id)));
  const [first, back] = imgs;
  if (!first || !back) return null;
  const hit = hats.get(first);
  if (hit && imgs.every((i, k) => i === hit.imgs[k])) return { ...item, ...hit.made, parts: undefined };
  const stamp = (view: Facing, i: Img): Stamp => {
    const idle = bakedAt(DEFAULT_TYPE, view, 'idle', 0), pose = AUTHORED.idle.frames[0];
    const [hx, hy] = hairAnchor(pose, view, idle ? headMove(DEFAULT_TYPE, view, idle, pose, STAND) : [0, 0]), at = spriteAt(i);
    const rows: Stamp = Array.from({ length: HEAD_FRAME.h }, () => Array(HEAD_FRAME.w).fill(null));
    names(i).forEach((row, y) => row.forEach((n, x) => {
      const X = B.x + at.x + x - hx + HEAD_FRAME.ax, Y = B.y + at.y + y - hy + HEAD_FRAME.ay;
      if (n && rows[Y] && X >= 0 && X < HEAD_FRAME.w) rows[Y][X] = cellOfName(n);
    }));
    return rows;
  };
  const views: Item['views'] = {};
  for (const [k, view, key] of [[2, 4, 'S'], [3, 6, 'N'], [4, 7, 'E']] as const) { const i = imgs[k]; const tail = imgs[k + 5]; if (i) views[key] = { head: stamp(view, i), ...(tail && { behind: stamp(view, tail) }) }; }
  const [tail, tailBack] = imgs.slice(5);
  const made = { head: { front: stamp(0, first), back: stamp(3, back) }, ...(tail && tailBack && { headBehind: { front: stamp(0, tail), back: stamp(3, tailBack) } }), views, painted: true };
  hats.set(first, { imgs, made });
  return { ...item, ...made, parts: undefined };
}

/** Paints a head-frame stamp into a body picture, its colours kept as they are. */
function layStamp(pic: BodyPicture, stamp: Stamp, x: number, y: number): void {
  stamp.forEach((row, r) => row.forEach((cell, c) => {
    const X = x + c - HEAD_FRAME.ax, Y = y + r - HEAD_FRAME.ay;
    if (!cell || X < 0 || Y < 0 || X >= SPRITE_W || Y >= SPRITE_H) return;
    const i = Y * SPRITE_W + X;
    pic.tone[i] = 2; pic.part[i] = BODY_PARTS.indexOf('hair'); pic.face![i] = hexA(cell);
  }));
}
