// The body workshop's mesh side of the body sprites, never loaded by the game: the sprites drawn on the mesh from any angle,
// a whole limb sprite cut into its pieces, and the rig baked from the mesh (the pieces' order and the bones' places per frame).
import { AUTHORED, STAND } from '../core/poses.ts';
import { BODY_WINDOW as B, BUILDS, SPRITE_H, SPRITE_W, type Facing, type Pose } from '../core/puppet.ts';
import { picture, type Img } from '../core/images.ts';
import { anchorOnScreen, FACING_ANGLE, meshPiece, type Bone, type SpritePart } from './mesh-body.ts';
import { BODY_PARTS, DEFAULT_SHAPE, type BodyShape } from './primitives.ts';
import { clipPoses, DEFAULT_TYPE, PIECES, piecesOf, readPixel, rigOf, shows, spriteAt, spriteName, typeShape, type Baked, type BodyType, type Group, type Piece, type Rig } from './body-sprites.ts';

const N = SPRITE_W * SPRITE_H;
export const DRAWN_VIEWS: Facing[] = [0, 3, 4, 6, 7];

/** The shape a build's rig is baked in: its body type's own, as the game draws it. */
export function bakeShape(build: string): BodyShape {
  const s = structuredClone(DEFAULT_SHAPE);
  typeShape({ ...DEFAULT_TYPE, build }, s);
  return s;
}

/** Each piece alone: its depth per pixel, -Infinity where it does not cover. */
function depths(pieces: Piece[], pose: Pose, angle: number, shape: BodyShape): Float32Array[] {
  return pieces.map((p) => {
    const d = new Float32Array(N).fill(-Infinity);
    meshPiece(pose, angle, shape, p.parts, p.side, (at, z) => (d[at] = z));
    return d;
  });
}

/**
 * The pieces back to front as their letters: where two overlap, the one nearer on more of their shared pixels goes in front;
 * otherwise (and to break a loop) the farther on average goes first. The nose lies on the face, so it is always last.
 */
export function pieceOrder(near: Float32Array[]): string {
  const n = PIECES.length;
  const mean = near.map((d) => { let s = 0, c = 0; for (const z of d) if (z > -Infinity) { s += z; c++; } return c ? s / c : -Infinity; });
  const behind = PIECES.map(() => new Set<number>());
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    let aNear = 0, bNear = 0;
    for (let i = 0; i < N; i++) if (near[a][i] > -Infinity && near[b][i] > -Infinity) near[a][i] > near[b][i] ? aNear++ : bNear++;
    if (aNear > bNear) behind[a].add(b);
    else if (bNear > aNear) behind[b].add(a);
  }
  const left = new Set(PIECES.map((_, i) => i)), out: number[] = [];
  while (left.size) {
    const ready = [...left].filter((i) => [...behind[i]].every((j) => !left.has(j)));
    const pick = (ready.length ? ready : [...left]).reduce((x, y) => (mean[y] < mean[x] ? y : x));
    out.push(pick);
    left.delete(pick);
  }
  const nose = PIECES.findIndex((p) => p.id === 'nose');
  return [...out.filter((i) => i !== nose), nose].map((i) => PIECES[i].letter).join('');
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** One baked frame: the order at `pose` and the head and pelvis bones on screen. */
function bakeFrame(pose: Pose, angle: number, shape: BodyShape): Baked {
  const bone = (b: 'head' | 'pelvis') => anchorOnScreen(pose, angle, shape, b).map(r3) as [number, number];
  const r1 = (v: number) => Math.round(v * 10) / 10, at = (b: Bone, end = false) => anchorOnScreen(pose, angle, shape, b, end).map(r1) as [number, number];
  const j = Object.fromEntries((['L', 'R'] as const).flatMap((s) => [
    [`arm${s}`, [at(`upperArm${s}`), at(`forearm${s}`), at(`forearm${s}`, true)]],
    [`leg${s}`, [at(`thigh${s}`), at(`shin${s}`), at(`shin${s}`, true)]],
  ]));
  return { o: pieceOrder(depths(PIECES, pose, angle, shape)), h: bone('head'), p: bone('pelvis'), j };
}

/** The rig's bake: every build, drawn view and upright clip, a frame per clip frame (one for a clip that holds one pose). */
export function bakeRig(): Rig['baked'] {
  const out: Rig['baked'] = {};
  for (const b of BUILDS) {
    const shape = bakeShape(b.id);
    for (const v of DRAWN_VIEWS) {
      const angle = FACING_ANGLE[v], seen = new Map<Pose, Baked>();
      const at = (p: Pose) => seen.get(p) ?? seen.set(p, bakeFrame(p, angle, shape)).get(p)!;
      const clips = Object.fromEntries(Object.entries(AUTHORED).filter(([, c]) => !c.frames[0].lie).map(([id, c]) => {
        const frames = c.frames.map(at);
        return [id, frames.every((f) => JSON.stringify(f) === JSON.stringify(frames[0])) ? [frames[0]] : frames];
      }));
      (out[b.id] ??= {})[v] = { stand: at(STAND), clips };
    }
  }
  return out;
}

/** A sprite cut to what any of its frames draws, a pixel round it to paint into, its place kept in its data. */
export function cropSprite(img: Img): Img {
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

/**
 * A whole limb sprite (both arms or both legs, a frame per clip frame) cut into its pieces: each painted pixel goes to the piece
 * the mesh shows in front there, or, painted past the mesh, to the nearest pixel's. Every pixel lands in exactly one piece.
 */
export function cutLimb(img: Img, g: Group, t: BodyType, view: Facing, clip: string): Img[] {
  const pieces = piecesOf(g), poses = clipPoses(clip), shape = bakeShape(t.build), at = spriteAt(img), stride = img.w * img.frames;
  const out = pieces.map((p) => ({ ...img, name: spriteName(p, t, view, clip), px: new Uint8Array(img.px.length), data: { ...img.data, parts: p.parts.join(',') } }));
  for (let f = 0; f < img.frames; f++) {
    const near = depths(pieces, poses[Math.min(f, poses.length - 1)], FACING_ANGLE[view], shape);
    const owner = new Int8Array(N).fill(-1);
    for (let i = 0; i < N; i++) near.forEach((d, k) => { if (d[i] > -Infinity && (owner[i] < 0 || d[i] > near[owner[i]][i])) owner[i] = k; });
    const ownerAt = (x: number, y: number) => (x < 0 || y < 0 || x >= SPRITE_W || y >= SPRITE_H ? -1 : owner[y * SPRITE_W + x]);
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const i = y * stride + f * img.w + x;
      if (!img.px[i]) continue;
      const X = B.x + at.x + x, Y = B.y + at.y + y;
      let k = ownerAt(X, Y);
      // Painted past the mesh: the nearest covered pixel's piece, ring by ring.
      for (let r = 1; k < 0 && r < SPRITE_W; r++) for (let j = -r; j <= r && k < 0; j++) for (let e = -r; e <= r && k < 0; e++)
        if (Math.max(Math.abs(j), Math.abs(e)) === r) k = ownerAt(X + e, Y + j);
      out[Math.max(0, k)].px[i] = img.px[i];
    }
  }
  return out.map(cropSprite);
}

/** How far a piece's sprite moves on the mesh from where it was painted: a rigid piece with its bone, from where it stood when made. */
function meshMove(p: Piece, shape: BodyShape, pose: Pose, view: Facing, angle: number): { dx: number; dy: number } {
  if (!p.anchor) return { dx: 0, dy: 0 };
  const [x0, y0] = anchorOnScreen(STAND, FACING_ANGLE[view], shape, p.anchor), [x1, y1] = anchorOnScreen(pose, angle, shape, p.anchor);
  return { dx: Math.round(x1 - x0), dy: Math.round(y1 - y0) };
}

/**
 * The groups' sprites of type `t` as the mesh takes them, in drawn view `view` seen from `angle` at frame `n` of `clip`, the mesh
 * in `shape`: the workshop's figure, turned to any angle. A piece without its image is left out.
 */
export function spritesOn(find: (name: string) => Img | undefined, groups: Group[], t: BodyType, shape: BodyShape, clip: string, n: number, pose: Pose, view: Facing, angle: number): SpritePart[] {
  return groups.filter((g) => shows(g, view)).flatMap(piecesOf).flatMap((p) => {
    const img = find(spriteName(p, t, view, clip));
    if (!img) return [];
    const pic = picture(img, p.anchor ? 0 : Math.min(n, img.frames - 1)), skin = BODY_PARTS.indexOf(p.parts[0]);
    const place = p.id === 'nose' ? rigOf().nose[t.head]?.[view] : undefined;
    let at: { x: number; y: number };
    if (place) {
      const [hx, hy] = anchorOnScreen(pose, angle, shape, 'head').map(Math.round);
      at = { x: hx + place[0] - Math.floor(img.w / 2), y: hy + place[1] - Math.floor(img.h / 2) };
    } else {
      const from = spriteAt(img), { dx, dy } = meshMove(p, shape, pose, view, angle);
      at = { x: B.x + from.x + dx, y: B.y + from.y + dy };
    }
    return [{ parts: p.parts, side: p.side, front: p.id === 'nose', get: (x: number, y: number) => {
      const hex = pic.get(x - at.x, y - at.y);
      return hex ? readPixel(hex, skin) : null;
    } }];
  });
}
