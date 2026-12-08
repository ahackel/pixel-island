// What the image editor shows faintly under an image while it is painted (an onion skin), and lines to help: for wardrobe
// items the bare body standing, front and back; for faces the head of the view; for props and walls the rule-drawn picture
// they were frozen from (and a wall's foot and height); for parts the layer as the rules made it.
import { picture, sheet, type Img } from '../../engine/core/images.ts';
import { BODY_WINDOW, BUILDS, drawCharacter, FACING_VIEWS, SPRITE_H, SPRITE_W, type Facing, type Item, type Look } from '../../engine/core/puppet.ts';
import { AUTHORED, STAND } from '../../engine/core/poses.ts';
import { baseLook, DEFAULT_FACE, FACE_REGIONS, facesFor, headFor, headRows, viewsFor, wear, type FaceView, type HeadShape, type NOSES } from '../../engine/character/base.ts';
import { hexOf, PALETTE, type Cell, type PaletteKey } from '../../engine/core/palette.ts';
import { artImages } from '../../engine/core/content.ts';
import { cellForHex, freeze, gridsOf, type Art, type Grid } from '../../engine/core/stamp.ts';
import { generatedViews, propKind, PROPS_FILE } from '../../engine/world/prop.ts';
import { edgeKindOf, wallKinds, WALLS_FILE } from '../../engine/world/building/walls.ts';
import { freezeWall } from '../../engine/world/building/pieces/painted-wall.ts';
import { LEVEL_PX } from '../../engine/world/terrain.ts';
import { CATALOG } from '../../engine/character/catalog.ts';
import { copyItem } from '../../engine/character/parts.ts';
import { bodyEntries, withBody } from '../../engine/character/body.ts';
import { layersOf, PARTS_FILE } from '../../engine/character/parts.ts';

/** A line over the canvas, in image pixels of one frame. */
export interface Guide { x0: number; y0: number; x1: number; y1: number; color: string }
/** The onion skin of a frame, drawn with its left edge at x (`alpha`: how strongly), and lines over every frame. */
export interface Underlay { draw?: (ctx: CanvasRenderingContext2D, x: number, frame: number) => void; alpha?: number; guides?: Guide[] }

/** Grids drawn with each one's cell (x, y) at (x + dx, y + dy) of the frame, inside the image. */
function gridUnder(grids: (Grid | null | undefined)[], img: Img, dx = 0, dy = 0): Underlay['draw'] {
  return (ctx, left, frame) => grids[frame]?.forEach((row, y) => row.forEach((c, x) => {
    const tx = x + dx, ty = y + dy;
    if (c && tx >= 0 && ty >= 0 && tx < img.w && ty < img.h) { ctx.fillStyle = hexOf(c); ctx.fillRect(left + tx, ty, 1, 1); }
  }));
}
/** Art laid so its pivot is on the image's foot. */
const artUnder = (art: Art, img: Img) => {
  const foot = img.points.foot ?? { x: art.ox, y: art.oy };
  return gridUnder(gridsOf(art), img, foot.x - art.ox, foot.y - art.oy);
};
/** Where an image of a tool's sheet is kept in its file: the path `withoutArt` names it by. */
const pathOf = (file: string, name: string) => artImages(file).find((a) => a.name === name)?.path;

/** A puppet's body type: build, frame, head shape and nose. The body workshop paints a sprite set per type. */
export interface BodyType { build: string; frame: 'm' | 'f'; head: HeadShape; nose: (typeof NOSES)[number] }
export const DEFAULT_TYPE: BodyType = { build: 'slim', frame: 'm', head: 'round', nose: 'small' };
/** The puppet's bare body of a type, wearing nothing. */
export function typeLook(t: BodyType, skin: PaletteKey = 'skinB'): Look {
  const face = { ...DEFAULT_FACE, shape: t.head, nose: t.nose };
  return { skin, build: BUILDS.find((b) => b.id === t.build), frame: t.frame, head: headFor(skin, t.head), faces: facesFor(skin, face), views: viewsFor(skin, face), items: [] };
}
/** What a body part's sprites are kept by: a head by its shape, a nose by its own, the torso by build and frame, a limb by build (`head-round`, `torso-slim-f`, `arm-slim`). */
export const typeKey = (group: string, t: BodyType) => ({ head: t.head, nose: t.nose, torso: `${t.build}-${t.frame}` } as Record<string, string>)[group] ?? t.build;
/** The body type a sprite's name keeps, the rest left as the default. */
function typeOfName(group: string, key: string[]): BodyType {
  if (group === 'head') return { ...DEFAULT_TYPE, head: key[0] as HeadShape };
  if (group === 'nose') return { ...DEFAULT_TYPE, nose: key[0] as BodyType['nose'] };
  return { ...DEFAULT_TYPE, build: key[0], frame: (key[1] as 'm' | 'f' | undefined) ?? DEFAULT_TYPE.frame };
}

/**
 * For a body part sprite of the body workshop (`head-round-4`, `torso-slim-f-4`, `arm-slim-0-walk`): the five drawn views side by side, each the puppet faintly
 * with that view's sprite of the part on it at `frame`, the painted view marked, so it shows how the views line up. Null for other images.
 */
export function partRow(sheet: string, img: Img, find: (name: string) => Img | undefined): { w: number; h: number; draw: (ctx: CanvasRenderingContext2D, frame: number) => void } | null {
  // `head-round-4`, `torso-slim-f-4`, `arm-slim-0-walk`: the group, its type, the view and, for limbs, the clip.
  const m = sheet === 'body-parts' ? img.name.match(/^([a-z]+)-([a-z]+(?:-[mf])?)-(\d)(?:-([a-z]+))?$/) : null;
  if (!m) return null;
  const [, group, key, view, clipName] = m;
  const clip = clipName && Object.keys(AUTHORED).find((k) => k.toLowerCase() === clipName);
  if (clipName && !clip) return null;
  const { x: bx, y: by, w, h } = BODY_WINDOW, look = typeLook(typeOfName(group, key.split('-'))), painted = Number(view);
  // The puppet's five drawn facings, as the parts are painted in.
  const views = [...new Set(Object.values(FACING_VIEWS).map((f) => f.drawn))].sort((a, b) => a - b);
  if (!views.includes(painted as never)) return null;
  return { w: w * views.length, h, draw: (ctx, frame) => {
    views.forEach((v, i) => {
      const x0 = i * w;
      if (v === painted) { ctx.fillStyle = 'rgb(0 0 0 / 0.08)'; ctx.fillRect(x0, 0, w, h); }
      const body = drawCharacter(look, clip ? AUTHORED[clip].frames[frame % AUTHORED[clip].frames.length] : STAND, v as Facing);
      ctx.globalAlpha = 0.35;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const c = body.get(x + bx, y + by);
        if (c) { ctx.fillStyle = c; ctx.fillRect(x0 + x, y, 1, 1); }
      }
      ctx.globalAlpha = 1;
      const part = find(`${group}-${key}-${v}${clipName ? `-${clipName}` : ''}`);
      if (!part) return;
      // A sprite is cut to what it draws; its data keeps where its top left lies in the body window.
      const pic = picture(part, Math.min(frame, part.frames - 1));
      const ax = typeof part.data.x === 'number' ? part.data.x : 0, ay = typeof part.data.y === 'number' ? part.data.y : 0;
      for (let y = 0; y < part.h; y++) for (let x = 0; x < part.w; x++) {
        const c = pic.get(x, y);
        if (c && ax + x < w) { ctx.fillStyle = c; ctx.fillRect(x0 + ax + x, ay + y, 1, 1); }
      }
    });
  } };
}

/** The onion skin and guides of an image of a sheet, or null for none. */
export function underlayOf(sheet: string, img: Img): Underlay | null {
  if (sheet === 'wear' && img.w === BODY_WINDOW.w && img.h === BODY_WINDOW.h) {
    // The model's grids: front then back, over the standing body.
    const look = baseLook();
    const bodies = [drawCharacter(look, STAND, 0), drawCharacter(look, STAND, 3)];
    return { draw: (ctx, x0, frame) => {
      const body = bodies[frame];
      if (!body) return;
      for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
        const c = body.get(x + BODY_WINDOW.x, y + BODY_WINDOW.y);
        if (c) { ctx.fillStyle = c; ctx.fillRect(x0 + x, y, 1, 1); }
      }
    } };
  }
  const m = sheet === 'faces' ? img.name.match(/^(eyes|mouths|brows)-(diagonal|front|side)\b/) : null;
  if (m) {
    const [x0, y0] = FACE_REGIONS[m[1] as 'eyes'][m[2] as FaceView];
    const head = headRows(m[2] as FaceView);
    const skin = PALETTE.skinB;
    // The head's skin is near the editor's checker, so it shows stronger.
    return { alpha: 0.8, draw: (ctx, left) => {
      for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
        const ch = head[y0 + y]?.[x0 + x];
        if (ch && ch !== '.') { ctx.fillStyle = ch === '%' ? skin.shade : skin.base; ctx.fillRect(left + x, y, 1, 1); }
      }
    } };
  }
  if (sheet === 'props') {
    // ['mine', id, 'art'] or ['over', id, 'lock']: the rule it was frozen from, drawn again.
    const k = propKind(pathOf(PROPS_FILE, img.name)?.[1]);
    const source = k && (k.locked ? { ...k, art: undefined } : k.from ? propKind(k.from) : undefined);
    if (!k || !source || source.art) return null;
    return { draw: artUnder(freeze(generatedViews({ ...source, views: k.views, mirror: k.mirror }), 0), img) };
  }
  if (sheet === 'walls') {
    // ['mine', id, 'art'] or ['locks', id]: the foot, the two ends of its edge, where its height reaches; a locked wall's rule.
    const w = wallKinds().find((x) => x.id === pathOf(WALLS_FILE, img.name)?.[1]);
    if (!w) return null;
    const foot = img.points.foot ?? { x: 0, y: img.h - 1 };
    const top = foot.y - w.height * LEVEL_PX;
    return {
      draw: w.locked ? artUnder(freezeWall(edgeKindOf({ ...w, art: undefined }), w.height), img) : undefined,
      guides: [
        { x0: 0, y0: foot.y, x1: img.w - 1, y1: foot.y, color: '#3a7bd5aa' },
        { x0: foot.x, y0: 0, x1: foot.x, y1: img.h - 1, color: '#3a7bd555' },
        { x0: foot.x + 15, y0: 0, x1: foot.x + 15, y1: img.h - 1, color: '#3a7bd555' },
        { x0: 0, y0: top, x1: img.w - 1, y1: top, color: '#e0332e66' },
      ],
    };
  }
  if (sheet === 'parts') {
    // [item id, layer key]: the reference where the layer lands on the figure, else the layer as the rules made it.
    const [id, key] = pathOf(PARTS_FILE, img.name) ?? [];
    const e = [...bodyEntries(), ...CATALOG].find((x) => x.id === id);
    const original = e && (e.original ?? e.item);
    const g = original && layersOf(original).find((l) => l.key === key)?.get(original);
    if (!g) return null;
    return { draw: referenceUnder(original, key, g) ?? gridUnder([g], img) };
  }
  return null;
}

/** The reference turnaround's frame of a facing (the game's `reference` sheet, engine/scripts/reference.py), in body-window pixels. */
export function referenceFrame(facing: Facing): ((x: number, y: number) => string | null) | null {
  const img = sheet('reference').images.reference;
  if (!img || img.frames < 8) return null;
  const p = picture(img, facing);
  return (x, y) => (x >= 0 && y >= 0 && x < p.w && y < p.h ? p.get(x, y) : null);
}

/** The facing each layer is seen in; a left-hand stamp (`left.*`) is that facing drawn as its right-hand twin and mirrored. */
const LAYER_FACING: Record<string, Facing> = { front: 0, back: 3, S: 4, N: 6, E: 7 };
const LEFT_FACING: Record<string, Facing> = { 0: 1, 3: 2, E: 5 };

/**
 * The reference under a stamp, as a lookup in the stamp's own cells: where the stamp lands on the standing figure is found by
 * trying every offset and keeping the one where most of its cells show in their own colour.
 */
const layerFacing = (key: string): Facing | undefined => {
  const parts = key.split('.');
  return parts[0] === 'left' ? LEFT_FACING[parts[1]] : LAYER_FACING[parts[0] === 'views' ? parts[1] : parts[parts.length - 1]];
};
function referenceAt(item: Item, key: string, stamp: Grid): ((x: number, y: number) => string | null) | null {
  const left = key.startsWith('left.');
  const facing = layerFacing(key);
  const frame = facing === undefined ? null : referenceFrame(facing);
  if (!frame || facing === undefined || !stamp[0]?.length) return null;
  // Mirrored about the character's centre line, as Sprite.mirrored does: column x becomes SPRITE_W - x.
  const ref = left ? (x: number, y: number) => frame(SPRITE_W - 2 * BODY_WINDOW.x - x, y) : frame;
  const bare = { ...baseLook('skinC'), views: viewsFor('skinC') };
  const drawn = drawCharacter(item.name === 'Body' ? withBody(bare, item) : wear(bare, item), STAND, facing);
  const figure = left ? drawn.mirrored() : drawn;
  const cells = stamp.flatMap((row, y) => row.flatMap((c, x) => (c ? [{ x, y, hex: hexOf(c).toLowerCase() }] : [])));
  let best = { n: 0, dx: 0, dy: 0 };
  for (let dy = -stamp.length; dy < SPRITE_H; dy++) for (let dx = -stamp[0].length; dx < SPRITE_W; dx++) {
    let n = 0;
    for (const c of cells) if (figure.get(c.x + dx, c.y + dy)?.toLowerCase() === c.hex) n++;
    if (n > best.n) best = { n, dx, dy };
  }
  if (best.n < cells.length / 4) return null; // not found on the figure: nothing to line up with
  return (x, y) => ref(x + best.dx - BODY_WINDOW.x, y + best.dy - BODY_WINDOW.y);
}

function referenceUnder(item: Item, key: string, stamp: Grid): Underlay['draw'] | null {
  const at = referenceAt(item, key, stamp);
  return at && ((ctx, left) => {
    for (let y = 0; y < stamp.length; y++) for (let x = 0; x < stamp[0].length; x++) {
      const c = at(x, y);
      if (c) { ctx.fillStyle = c; ctx.fillRect(left + x, y, 1, 1); }
    }
  });
}

const isSkin = (c: Cell | null) => !!c && c.key.startsWith('skin');
/** The reference's hair colours in a facing: keys of eight or more cells on the head (the frame's top 15 rows), not skin. */
function hairKeys(facing: Facing): Set<string> {
  const frame = referenceFrame(facing)!;
  const count = new Map<string, number>();
  for (let y = 0; y < 15; y++) for (let x = 0; x < BODY_WINDOW.w; x++) {
    const c = cellForHex(frame(x, y));
    if (c && !isSkin(c)) count.set(c.key, (count.get(c.key) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n >= 8).map(([k]) => k));
}
const luma = (hex: string) => 2 * parseInt(hex.slice(1, 3), 16) + 4 * parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);

/**
 * An item with its stamps taken from the reference, lined up as the underlay is, in the layer's own main colour and toned by
 * how light the reference is there (the darkest quarter shade, the lightest sixth light), so it stays recolourable. A layer
 * where too little is found (under a tenth of its pixels) stays as it was.
 * - a body takes the reference's skin inside its own shape;
 * - a torso layer takes what is not skin inside its own shape, in whole pieces that lie on it (a top: that reach its first
 *   rows, so it does not take the shorts below a bare midriff);
 * - a head layer takes the reference's colours that lie mostly under it (each a tenth of its cells or more), wherever
 *   they reach in the stamp, in whole pieces that touch it. Specks under five pixels go.
 */
export function takeFromReference(item: Item, original: Item): Item {
  const out = copyItem(item);
  const body = item.name === 'Body';
  for (const layer of layersOf(out)) {
    const was = layer.get(original);
    const at = was && referenceAt(original, layer.key, was);
    if (!was || !at) continue;
    const ref = (x: number, y: number) => cellForHex(at(x, y));
    const torso = layer.key.startsWith('torso.');
    let wanted: (x: number, y: number) => boolean;
    if (body) wanted = (x, y) => !!was[y][x] && isSkin(ref(x, y));
    else if (torso) {
      const hair = hairKeys(layerFacing(layer.key)!);
      wanted = (x, y) => !!was[y][x] && !!ref(x, y) && !isSkin(ref(x, y)) && !hair.has(ref(x, y)!.key);
    }
    else {
      const count = new Map<string, number>();
      const n = was.flat().filter(Boolean).length;
      was.forEach((row, y) => row.forEach((c, x) => { const r = ref(x, y); if (c && r && !isSkin(r)) count.set(r.key, (count.get(r.key) ?? 0) + 1); }));
      const family = new Set([...count].filter(([, k]) => k >= n / 10).map(([key]) => key));
      wanted = (x, y) => family.has(ref(x, y)?.key ?? '');
    }
    const main = [...was.flat().reduce((m, c) => (c ? m.set(c.key, (m.get(c.key) ?? 0) + 1) : m), new Map<string, number>())].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!main) continue;
    const first = was.findIndex((row) => row.some(Boolean));
    const anchor = (x: number, y: number) => !!was[y][x] && (body || item.slot !== 'top' || !torso || y <= first + 2);
    // Whole pieces only.
    const keep = was.map((row) => row.map(() => false));
    const seen = was.map((row) => row.map(() => false));
    was.forEach((row, y) => row.forEach((_, x) => {
      if (seen[y][x] || !wanted(x, y)) return;
      const piece: [number, number][] = [[x, y]];
      seen[y][x] = true;
      for (let i = 0; i < piece.length; i++) {
        const [px, py] = piece[i];
        for (const [nx, ny] of [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]]) {
          if (ny >= 0 && ny < was.length && nx >= 0 && nx < row.length && !seen[ny][nx] && wanted(nx, ny)) { seen[ny][nx] = true; piece.push([nx, ny]); }
        }
      }
      if ((piece.length >= 5 || body) && piece.some(([px, py]) => anchor(px, py))) for (const [px, py] of piece) keep[py][px] = true;
    }));
    // Found too little of it: the layer stays as it was.
    const kept = keep.flat().filter(Boolean).length;
    if (!body && kept < was.flat().filter(Boolean).length / 10) continue;
    // Shade the darkest quarter of what was taken, light the lightest sixth, by how light the reference is there.
    const lumas = keep.flatMap((row, y) => row.flatMap((k, x) => (k ? [luma(at(x, y)!)] : []))).sort((a, b) => a - b);
    const [dark, bright] = [lumas[Math.floor(lumas.length / 4)], lumas[Math.floor((lumas.length * 5) / 6)]];
    const tone = (h: string): Cell => ({ key: main as Cell['key'], shade: luma(h) < dark, light: luma(h) > bright });
    // A body keeps its own pixels where the reference shows no skin (under clothes and hair).
    layer.set(out, was.map((row, y) => row.map((c, x) => (keep[y][x] ? tone(at(x, y)!) : body ? c : null))));
  }
  return out;
}
