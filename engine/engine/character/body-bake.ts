// The body workshop's mesh side of the body sprites, never loaded by the game: the sprites drawn on the mesh from any angle,
// a whole limb sprite cut into its pieces, and the rig baked from the mesh (the pieces' order and the bones' places per frame).
import { AUTHORED, STAND } from '../core/poses.ts';
import { BODY_WINDOW as B, BUILDS, SPRITE_H, SPRITE_W, type Facing, type Pose } from '../core/puppet.ts';
import { blankImg, picture, type Img, type SheetColor } from '../core/images.ts';
import { anchorOnScreen, drawMeshBody, FACING_ANGLE, meshPiece, meshWarp, type Bone, type SpritePart } from './mesh-body.ts';
import { BODY_PARTS, DEFAULT_SHAPE, type BodyPart, type BodyShape } from './primitives.ts';
import { bakedAt, clipPoses, DEFAULT_TYPE, PIECES, piecesOf, readPixel, rigOf, shows, spriteAt, spriteName, typeShape, type Baked, type BodyType, type Group, type Piece, type Rig } from './body-sprites.ts';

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
  const pieces = PIECES.filter((p) => p.group === g.id), poses = clipPoses(clip), shape = bakeShape(t.build), at = spriteAt(img), stride = img.w * img.frames;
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
  return limbLayers(pieces.map((p, k) => [p, out[k]]), g, t, view, clip);
}

/**
 * A limb group's sprites, one per rig piece (both arms or both legs, upper and lower), laid into the group's sprite and its mask:
 * at each frame a piece lies behind the torso where the rig orders it before the torso, else in front, later pieces over earlier.
 */
export function limbLayers(pieces: [Piece, Img][], g: Group, t: BodyType, view: Facing, clip: string): Img[] {
  const frames = Math.max(1, ...pieces.map(([, img]) => img.frames)), colors: SheetColor[] = [{ hex: '#000000' }], slot = new Map<string, number>();
  const [front, back] = [0, 1].map(() => {
    const img = blankImg('', B.w, B.h, frames, 'game', colors);
    img.data = { x: 0, y: 0, parts: g.parts.join(',') };
    return img;
  });
  for (let f = 0; f < frames; f++) {
    const o = bakedAt(t, view, clip, f)?.o ?? '', torso = o.indexOf('t');
    for (const [p, img] of [...pieces].sort(([a], [b]) => o.indexOf(a.letter) - o.indexOf(b.letter))) {
      const to = torso >= 0 && o.indexOf(p.letter) < torso ? back : front, at = spriteAt(img), sf = Math.min(f, img.frames - 1);
      for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
        const c = img.colors[img.px[y * img.w * img.frames + sf * img.w + x]], X = at.x + x, Y = at.y + y;
        if (!img.px[y * img.w * img.frames + sf * img.w + x] || !c || X < 0 || Y < 0 || X >= B.w || Y >= B.h) continue;
        const key = c.name ?? c.hex;
        if (!slot.has(key)) { slot.set(key, colors.length); colors.push({ ...c }); }
        to.px[Y * B.w * frames + f * B.w + X] = slot.get(key)!;
      }
    }
  }
  const [sprite, mask] = piecesOf(g);
  return masked(front, back, [spriteName(sprite, t, view, clip), spriteName(mask, t, view, clip)]);
}
/**
 * What lies in front of the torso and what behind it, as one sprite with the front over the back and a mask over the back's
 * pixels it still shows (a back pixel under a front one never shows, so it goes). The mask holds the back's colours and lies on
 * the sprite, the same size and place.
 */
export function masked(front: Img, back: Img, [spriteName, maskName]: [string, string]): Img[] {
  const frames = Math.max(front.frames, back.frames), colors: SheetColor[] = [{ hex: '#000000' }], slot = new Map<string, number>();
  const [sprite, mask] = [spriteName, maskName].map((name) => {
    const img = blankImg(name, B.w, B.h, frames, 'game', colors);
    img.data = { ...front.data, x: 0, y: 0 };
    return img;
  });
  for (const [from, behind] of [[back, true], [front, false]] as const) {
    const at = spriteAt(from);
    for (let f = 0; f < frames; f++) for (let y = 0; y < from.h; y++) for (let x = 0; x < from.w; x++) {
      const k = from.px[y * from.w * from.frames + Math.min(f, from.frames - 1) * from.w + x], c = from.colors[k], X = at.x + x, Y = at.y + y;
      if (!k || !c || f >= from.frames && from.frames > 1 || X < 0 || Y < 0 || X >= B.w || Y >= B.h) continue;
      const key = c.name ?? c.hex;
      if (!slot.has(key)) { slot.set(key, colors.length); colors.push({ ...c }); }
      const i = Y * B.w * frames + f * B.w + X;
      sprite.px[i] = slot.get(key)!;
      mask.px[i] = behind ? slot.get(key)! : 0;
    }
  }
  const cut = cropSprite(sprite), dx = Number(cut.data.x) || 0, dy = Number(cut.data.y) || 0, px = new Uint8Array(cut.w * cut.h * frames);
  for (let f = 0; f < frames; f++) for (let y = 0; y < cut.h; y++) for (let x = 0; x < cut.w; x++)
    px[y * cut.w * frames + f * cut.w + x] = mask.px[(dy + y) * B.w * frames + f * B.w + dx + x];
  return [cut, { ...mask, w: cut.w, h: cut.h, px, data: { ...mask.data, x: dx, y: dy } }];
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
  // shortcut: a limb layer holds both limbs, so its pixels take the nearer limb's depth and the back layer can show in front of the torso here; give layers a depth of their own if the workshop's turning view needs it.
  return groups.filter((g) => shows(g, view)).flatMap(piecesOf).flatMap((p) => {
    const img = find(spriteName(p, t, view, clip));
    if (!img) return [];
    const pic = picture(img, p.anchor ? 0 : Math.min(n, img.frames - 1)), skin = BODY_PARTS.indexOf(p.parts[0]);
    const place = p.id === 'nose' ? rigOf().nose[t.head]?.[view] : undefined;
    const [fx, fy] = p.id === 'nose' ? rigOf().face[t.head]?.[view] ?? [0, 0] : [0, 0];
    let at: { x: number; y: number };
    if (place) {
      const [hx, hy] = anchorOnScreen(pose, angle, shape, 'head').map(Math.round);
      at = { x: hx + place[0] + fx - Math.floor(img.w / 2), y: hy + place[1] + fy - Math.floor(img.h / 2) };
    } else {
      const from = spriteAt(img), { dx, dy } = meshMove(p, shape, pose, view, angle);
      at = { x: B.x + from.x + dx + fx, y: B.y + from.y + dy + fy };
    }
    return [{ parts: p.parts, side: p.side, front: p.id === 'nose', get: (x: number, y: number) => {
      const hex = pic.get(x - at.x, y - at.y);
      return hex ? readPixel(hex, skin) : null;
    } }];
  });
}

/**
 * A sprite carried onto another body shape: each pixel of the part drawn in shape `to` takes the source's pixel at the same
 * point of the mesh drawn in the current shape, so the paint, the cleanups and erased edges move with the surface. The painting
 * may sit a pixel or two off the current mesh (the shape moved since it was made): each piece is first lined up where they overlap most.
 */
export function deriveSprite(src: Img, name: string, view: Facing, poses: Pose[], parts: BodyPart[], from: BodyShape, to: BodyShape, smooth = true): Img {
  const img = blankImg(name, B.w, B.h, poses.length, 'game', src.colors.map((c) => ({ ...c })));
  img.data = { ...src.data, x: 0, y: 0 };
  const at = spriteAt(src), stride = src.w * src.frames;
  poses.forEach((pose, f) => {
    const sf = Math.min(f, src.frames - 1);
    /** The source's pixel at sprite pixel (x, y), 0 for none. */
    const painted = (x: number, y: number) => {
      const u = x - B.x - at.x, v = y - B.y - at.y;
      return u >= 0 && v >= 0 && u < src.w && v < src.h ? src.px[v * stride + sf * src.w + u] : 0;
    };
    // Each piece of the mesh's picture (an arm, both legs where they touch) is lined up on its own: limbs can be off by different amounts.
    const mesh = drawMeshBody(pose, FACING_ANGLE[view], from, 8, smooth, new Set(parts)).tone;
    const piece = new Int16Array(mesh.length).fill(-1), offsets: [number, number][] = [];
    for (let start = 0; start < mesh.length; start++) {
      if (!mesh[start] || piece[start] >= 0) continue;
      const id = offsets.length, pixels = [start];
      piece[start] = id;
      for (let k = 0; k < pixels.length; k++) for (const n of [pixels[k] - 1, pixels[k] + 1, pixels[k] - SPRITE_W, pixels[k] + SPRITE_W])
        if (n >= 0 && n < mesh.length && mesh[n] && piece[n] < 0 && Math.abs((n % SPRITE_W) - (pixels[k] % SPRITE_W)) <= 1) { piece[n] = id; pixels.push(n); }
      let best: [number, number] = [0, 0], most = -1;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const n = pixels.filter((at) => painted((at % SPRITE_W) + i, Math.floor(at / SPRITE_W) + j)).length;
        if (n > most || (n === most && Math.abs(i) + Math.abs(j) < Math.abs(best[0]) + Math.abs(best[1]))) [best, most] = [[i, j], n];
      }
      offsets.push(best);
    }
    /** The offset of the piece at or next to sprite pixel (x, y). */
    const offsetAt = (x: number, y: number): [number, number] => {
      for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const id = x + i >= 0 && x + i < SPRITE_W ? piece[(y + j) * SPRITE_W + x + i] : -1;
        if (id >= 0) return offsets[id];
      }
      return [0, 0];
    };
    const warp = meshWarp(pose, FACING_ANGLE[view], from, to, new Set(parts));
    for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) {
      const i = ((B.y + y) * SPRITE_W + B.x + x) * 2;
      if (Number.isNaN(warp[i])) continue;
      const sx = Math.floor(warp[i]), sy = Math.floor(warp[i + 1]), [dx, dy] = offsetAt(sx, sy);
      let c = painted(sx + dx, sy + dy);
      // Empty where the source mesh draws nothing is not erased: the point fell just past its edge, so the nearest painted pixel stands in.
      if (!c && !mesh[sy * SPRITE_W + sx]) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if ((c = painted(sx + dx + u, sy + dy + v))) break;
      // Shifted as the painting is shifted off its mesh (arms painted closer to the body stay closer).
      const tx = x + dx, ty = y + dy;
      if (c && tx >= 0 && ty >= 0 && tx < B.w && ty < B.h) img.px[ty * B.w * poses.length + f * B.w + tx] = c;
    }
  });
  return cropSprite(img);
}
