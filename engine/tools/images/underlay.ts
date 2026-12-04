// What the image editor shows faintly under an image while it is painted (an onion skin), and lines to help: for wardrobe
// items the bare body standing, front and back; for faces the head of the view; for props and walls the rule-drawn picture
// they were frozen from (and a wall's foot and height); for parts the layer as the rules made it.
import { picture, sheet, type Img } from '../../engine/core/images.ts';
import { BODY_WINDOW, drawCharacter, SPRITE_H, SPRITE_W, type Facing, type Item } from '../../engine/core/puppet.ts';
import { STAND } from '../../engine/core/poses.ts';
import { baseLook, FACE_REGIONS, headRows, wear, type FaceView } from '../../engine/character/base.ts';
import { hexOf, PALETTE } from '../../engine/core/palette.ts';
import { artImages } from '../../engine/core/content.ts';
import { freeze, gridsOf, type Art, type Grid } from '../../engine/core/stamp.ts';
import { generatedViews, propKind, PROPS_FILE } from '../../engine/world/prop.ts';
import { edgeKindOf, wallKinds, WALLS_FILE } from '../../engine/world/building/walls.ts';
import { freezeWall } from '../../engine/world/building/pieces/painted-wall.ts';
import { LEVEL_PX } from '../../engine/world/terrain.ts';
import { CATALOG } from '../../engine/character/catalog.ts';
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
    const e = CATALOG.find((x) => x.id === id);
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

/** The facing each layer of the drawn views is seen in. shortcut: the left-hand stamps (`left.*`) get none; add them if they are painted. */
const LAYER_FACING: Record<string, Facing> = { front: 0, back: 3, S: 4, N: 6, E: 7 };

/**
 * The reference under a stamp: where the stamp lands on the standing figure is found by trying every offset and keeping
 * the one where most of its cells show in their own colour, and the reference is drawn through that offset.
 */
function referenceUnder(item: Item, key: string, stamp: Grid): Underlay['draw'] | null {
  const parts = key.split('.');
  const facing = parts[0] === 'left' ? undefined : LAYER_FACING[parts[0] === 'views' ? parts[1] : parts[parts.length - 1]];
  const ref = facing === undefined ? null : referenceFrame(facing);
  if (!ref || facing === undefined) return null;
  const figure = drawCharacter(wear(baseLook(), item), STAND, facing);
  const cells = stamp.flatMap((row, y) => row.flatMap((c, x) => (c ? [{ x, y, hex: hexOf(c).toLowerCase() }] : [])));
  let best = { n: 0, dx: 0, dy: 0 };
  for (let dy = -stamp.length; dy < SPRITE_H; dy++) for (let dx = -stamp[0].length; dx < SPRITE_W; dx++) {
    let n = 0;
    for (const c of cells) if (figure.get(c.x + dx, c.y + dy)?.toLowerCase() === c.hex) n++;
    if (n > best.n) best = { n, dx, dy };
  }
  if (best.n < cells.length / 4) return null; // not found on the figure: nothing to line up with
  const at = (x: number, y: number) => ref(x + best.dx - BODY_WINDOW.x, y + best.dy - BODY_WINDOW.y);
  return (ctx, left) => {
    for (let y = 0; y < stamp.length; y++) for (let x = 0; x < stamp[0].length; x++) {
      const c = at(x, y);
      if (c) { ctx.fillStyle = c; ctx.fillRect(left + x, y, 1, 1); }
    }
  };
}
