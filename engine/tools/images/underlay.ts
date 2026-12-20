// What the image editor shows faintly under an image while it is painted (an onion skin), and lines to help: for wardrobe
// items the bare body standing, front and back; for faces the head of the view; for props and walls the rule-drawn picture
// they were frozen from (and a wall's foot and height); for parts the layer as the rules made it.
import { footOf, framed, picture, type Img, type Rect } from '../../engine/core/images.ts';
import { BODY_WINDOW, drawCharacter, FACING_VIEWS, HEAD_FRAME, HEAD_STAMP, SPRITE_H, SPRITE_W, type Facing, type Item, type Look } from '../../engine/core/puppet.ts';

import { bakedAt, DEFAULT_TYPE, drawBody, rigBodies, SKELETON, upright, SPRITE_PIECES, spriteAt, SPRITES, spriteTopLeft, typeLook, type BodyType, type Limb } from '../../engine/character/body-sprites.ts';
import { AUTHORED, poseAt, STAND } from '../../engine/core/poses.ts';
import { baseLook, beardFor, BROW_STATES, DEFAULT_FACE, EYE_STATES, FACE_REGIONS, FACE_VIEW_DRAWN, FACE_VIEWS, facesFor, HEAD_SHAPES, headItemFor, MOODS, setFaceImages, viewsFor, wear, type FaceOptions, type HeadShape, type Mood } from '../../engine/character/base.ts';
import { hexOf, type PaletteKey } from '../../engine/core/palette.ts';
import { artImages } from '../../engine/core/content.ts';
import { freeze, gridsOf, type Art, type Grid } from '../../engine/core/stamp.ts';
import { generatedViews, propKind, PROPS_FILE } from '../../engine/world/prop.ts';
import { edgeKindOf, wallKinds, WALLS_FILE } from '../../engine/world/building/walls.ts';
import { freezeWall } from '../../engine/world/building/pieces/painted-wall.ts';
import { LEVEL_PX } from '../../engine/world/terrain.ts';
import { CATALOG, entryById } from '../../engine/character/catalog.ts';
import { ACCENT_KEY, CLOTHES, clothName, PART_KEY, partOf, partSibling, setParts, setSlot } from '../../engine/character/garments.ts';
import { hairOf } from '../../engine/character/hair-sheet.ts';
import { compileSprite } from '../../engine/character/items.ts';
import { spriteInput } from '../../engine/character/wear-sheet.ts';
import { paintedSide, pieceBone, restIn, RIG_PIECES } from '../../engine/character/bone-rig.ts';
import { bodyEntries } from '../../engine/character/body.ts';
import { layersOf, PARTS_FILE } from '../../engine/character/parts.ts';

/** A line over the canvas, in image pixels of one frame. */
export interface Guide { x0: number; y0: number; x1: number; y1: number; color: string }
/**
 * The rig's joints of a limb sprite (`legs-sturdy-0-walk`, or its mask) at a frame, as bones between them in image pixels:
 * shoulder, elbow and wrist or hip, knee and ankle, the left limb blue and the right orange. Null for other images.
 */
export function bonesOf(sheet: string, img: Img): ((frame: number) => Guide[]) | null {
  // A rig piece (`thigh-slim-0`): its bone as it lies standing, which the rig turns.
  const rp = sheet === SPRITES ? img.name.match(/^([a-zA-Z]+)-([a-z]+)-(\d)$/) : null, r = rp && RIG_PIECES.find((q) => q.id === rp[1]);
  if (rp && r) return () => {
    const js = bakedAt({ ...DEFAULT_TYPE, build: rp[2] }, Number(rp[3]) as Facing, 'idle', 0)?.j?.[`${r.kind}${paintedSide(img)}`];
    if (!js) return [];
    // Its own bone through its middle, as the rig lays it (bone-rig.ts pieceBone); a hand's or foot's on from the wrist or ankle.
    const [w0, w1] = restIn(img, r.from < 2 ? [js[r.from], js[r.from + 1]] : [js[2], [2 * js[2][0] - js[1][0], 2 * js[2][1] - js[1][1]]]);
    const [a, b] = pieceBone(img, w0, w1, r.from < 2 ? undefined : r.kind === 'arm' ? 'hand' : 'foot');
    return [{ x0: a[0] - 0.5, y0: a[1] - 0.5, x1: b[0] - 0.5, y1: b[1] - 0.5, color: paintedSide(img) === 'L' ? '#3a7bd5' : '#e07a2e' }];
  };
  const m = sheet === SPRITES ? img.name.match(/^(arms|legs)(?:Mask)?-([a-z]+)-(\d)-([a-z]+)$/) : null;
  const clip = m && Object.keys(AUTHORED).find((k) => k.toLowerCase() === m[4]);
  if (!m || !clip) return null;
  const kind = m[1] === 'arms' ? 'arm' : 'leg', at = spriteAt(img), ox = BODY_WINDOW.x + at.x + 0.5, oy = BODY_WINDOW.y + at.y + 0.5;
  return (frame) => (['L', 'R'] as const).flatMap((side) => {
    const js = bakedAt({ ...DEFAULT_TYPE, build: m[2] }, Number(m[3]) as Facing, clip, frame)?.j?.[`${kind}${side}`];
    const color = side === 'L' ? '#3a7bd5' : '#e07a2e';
    return js ? [0, 1].map((i) => ({ x0: js[i][0] - ox, y0: js[i][1] - oy, x1: js[i + 1][0] - ox, y1: js[i + 1][1] - oy, color })) : [];
  });
}

/** The onion skin of a frame, drawn with its left edge at x (`alpha`: how strongly), and lines over every frame. */
export interface Underlay { draw?: (ctx: CanvasRenderingContext2D, x: number, frame: number, bare?: boolean) => void; alpha?: number; guides?: Guide[]; /** Draws without the body too (`bare`): the other layers, while the body is hidden. */ layers?: boolean }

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

/** The body type a sprite's name keeps, the rest as `base`. */
function typeOfName(group: string, key: string[], base: BodyType): BodyType {
  // The skeleton's sprites are all kept by its build (`head-skeleton-4`).
  if (key[0] === SKELETON) return { ...base, build: SKELETON };
  if (group === 'head') return { ...base, head: key[0] as HeadShape };
  if (group === 'nose') return { ...base, nose: key[0] as BodyType['nose'] };
  return { ...base, build: key[0], frame: (key[1] as 'm' | 'f' | undefined) ?? base.frame };
}

/** A character to see a sprite on, in body-window pixels: as the game draws it in any facing, at a frame of its clip. */
export interface Figure {
  /** The facing the image is painted for, where the figure starts. */
  facing: Facing;
  /** Frames of the clip it moves in, in-betweens included. */
  frames: number;
  /** Frames shown per frame of the clip: 2 where the rig adds an in-between to each (played as much faster). */
  steps?: number;
  /** Frames of the clip a second, as the game plays it (the preview plays clips as much faster or slower than the walk). */
  rate?: number;
  picture: (facing: Facing, frame: number) => (x: number, y: number) => string | null;
  /** The image painted for a facing, where the sheet has one. */
  nameOf: (facing: Facing) => string | undefined;
  /** Where the image lies on the figure in its own facing, for a body part. */
  box?: (frame: number) => Rect;
  /** The limbs' bones in a facing at a frame, in the figure's pixels (a pixel's left top edge at its x, y). */
  bones?: (facing: Facing, frame: number) => Guide[];
}

/** Who the character is: body type, skin and hair colour. */
export interface FigureOptions {
  type: BodyType; skin: PaletteKey; hair: PaletteKey; /** The clip a rig piece is seen moving in (walk by default). */ clip?: string;
  /** A cloth part's garment's colour (its own grey by default) and how far down the legs it reaches (all the way by default). */ cloth?: PaletteKey; accent?: PaletteKey; length?: number;
  /** A face's eye colour (ink by default). */ eyes?: PaletteKey;
  /** Layers left out (the image editor's eyes): a garment's parts by name (`thigh`), a hairstyle's `front` or `behind`. */ hidden?: string[];
}

/**
 * The character an image of a character's sprite is seen on, or null for other images: the bare body of a type and skin
 * (`o`), walking or standing, drawn from the body sprites as the game draws it, with every part that has a sprite in a
 * view drawn from it (`head-round-4`, `torso-slim-f-4`, `legs-slim-0-walk`, laid on as the workshop lays them); a hairstyle
 * (`hair-short-0`) or a garment of the wear sheet (`sprite-shirt-0`) worn by it, from the images as they are painted.
 */
export function figureOf(sheet: string, img: Img, images: Record<string, Img>, o: FigureOptions): Figure | null {
  images = withoutHidden(sheet, img, images, o.hidden);
  const workType = { ...DEFAULT_TYPE, ...o.type };
  if (!(HEAD_SHAPES as readonly string[]).includes(workType.head)) workType.head = 'round';
  const { x: bx, y: by } = BODY_WINDOW;
  /** The figure of a look in a clip, its body parts drawn from sprites found by `find`. */
  const figure = (look: Look, clip: string, facing: Facing, nameOf: Figure['nameOf'], find?: (name: string) => Img | undefined, rig?: boolean, type = workType,
    findCloth?: (name: string) => Img | undefined): Figure => {
    // With the rig an in-between after each frame (bones and pose blended), as the game plays it (actor.ts).
    const length = AUTHORED[clip].frames.length, steps = (rig ?? rigBodies) && length > 1 ? 2 : 1;
    return {
      facing, frames: length * steps, steps, rate: AUTHORED[clip].rate, nameOf,
      picture: (f, frame) => {
        const n = (frame / steps) % length;
        const pic = drawBody(look, poseAt(AUTHORED[clip], n), f, { face: 'neutral' }, clip, n, { ...(find && { find }), ...(findCloth && { findCloth }), on: true, ...(rig && { rig }) });
        return (x, y) => pic.get(x + bx, y + by);
      },
      bones: (f, frame) => {
        const n = (frame / steps) % length, { drawn, mirror } = FACING_VIEWS[f], raw = bakedAt(type, drawn as Facing, clip, n), j = raw?.j;
        if (!raw || !j) return [];
        // The head where the rig draws it, on the torso as it is turned.
        const baked = rig ?? rigBodies ? upright(raw, poseAt(AUTHORED[clip], n), drawn as Facing) : raw;
        // With the rig, each piece's own bone through its middle, as drawn (hands and feet turned as they are): from drawing the frame.
        const laid: Parameters<typeof drawBody>[6] & {} = { ...(find && { find }), ...(findCloth && { findCloth }), on: true, rig: !!(rig ?? rigBodies), bones: {} };
        const pic = drawBody(look, poseAt(AUTHORED[clip], n), f, { face: 'neutral' }, clip, n, laid);
        // Mirrored facings: pixel x lies at SPRITE_W - x (body-sprites.ts mirrored), a point X at SPRITE_W + 1 - X.
        const at = ([x, y]: [number, number]): [number, number] => [(mirror ? SPRITE_W + 1 - x : x) - bx, y - by];
        const line = (a: [number, number], b: [number, number], color: string) => ({ x0: a[0], y0: a[1], x1: b[0], y1: b[1], color });
        // Each limb's bones, from the rig's pieces where it laid them, else the baked joints.
        const limb = (key: Limb): [number, number][][] => laid.bones![key]?.length ? laid.bones![key]! : j[key] ? [0, 1].map((i) => [j[key]![i], j[key]![i + 1]]) : [];
        // The body: the spine from the pelvis to the neck (the head bone's foot), the chest on it level with the shoulders, each
        // shoulder joined to the chest and each hip to the pelvis, and the head from the neck to the top of the head.
        const body = '#6b5a4a', [p, neck] = [at(baked.p), at(baked.h)];
        const roots = (kind: 'arm' | 'leg') => (['L', 'R'] as const).map((side) => limb(`${kind}${side}`)[0]?.[0]).filter((q) => !!q).map((q) => at(q as [number, number]));
        const shoulders = roots('arm'), level = shoulders.length ? shoulders.reduce((sum, q) => sum + q[1], 0) / shoulders.length : neck[1];
        const k = p[1] === neck[1] ? 1 : Math.max(0, Math.min(1, (p[1] - level) / (p[1] - neck[1]))), chest: [number, number] = [p[0] + (neck[0] - p[0]) * k, p[1] + (neck[1] - p[1]) * k];
        // The top of the head: the highest pixel drawn in the neck's column.
        const col = Math.floor(neck[0]) + bx;
        let top = neck[1];
        for (let y = 0; y < neck[1]; y++) if (pic.get(col, y + by)) { top = y; break; }
        return [line(p, chest, body), line(chest, neck, body), line(neck, [neck[0], top], body),
          ...shoulders.map((q) => line(chest, q, body)), ...roots('leg').map((q) => line(p, q, body)), ...(['L', 'R'] as const).flatMap((side) => (['arm', 'leg'] as const).flatMap((kind) => {
          const color = (side === 'L') !== mirror ? '#3a7bd5' : '#e07a2e';
          return limb(`${kind}${side}`).map(([a, b]) => line(at(a), at(b), color));
        }))];
      },
    };
  };
  // A face's eyes, brows, mouth or glasses (`eyes-round-4`): the standing body's face in the frame's state, as the game makes
  // it (a mood, blinking or looking aside), from the faces as they are painted; it turns to the view each image is for.
  const fm = sheet === 'faces' ? img.name.match(/^(eyes|brows|mouths|glasses)(?:-(.+))?-([047])$/) : null;
  if (fm) {
    try { setFaceImages(images); } catch { return null; }
    const [, kind, style, view] = fm;
    const face: FaceOptions = { ...DEFAULT_FACE, shape: workType.head, nose: workType.nose, eyeColor: o.eyes && o.eyes !== 'ink' ? o.eyes : null,
      ...(kind === 'eyes' && { eyes: style as FaceOptions['eyes'] }), ...(kind === 'brows' && { brows: style as FaceOptions['brows'] }),
      ...(kind === 'glasses' && { glasses: true, glassesStyle: style }) };
    /** A frame's state as a mood and the face of it shown (base.ts faceSet: 'neutral', 'blink' or 'aside'). */
    const stateOf = (f: number): [Mood, string] => {
      if (kind === 'mouths') return [MOODS[f] ?? 'neutral', 'neutral'];
      if (kind === 'brows') { const b = BROW_STATES[f]; return [b === 'plain' || !b ? 'neutral' : b, 'neutral']; }
      if (kind !== 'eyes') return ['neutral', 'neutral'];
      const e = EYE_STATES[f] ?? 'open', [mood, aside] = e.split('-');
      return mood === 'open' || mood === 'aside' || mood === 'blink' ? ['neutral', mood === 'open' ? 'neutral' : mood] : [mood as Mood, aside ? 'aside' : 'neutral'];
    };
    const { x: bx, y: by } = BODY_WINDOW, pose = poseAt(AUTHORED.idle, 0);
    return {
      facing: Number(view) as Facing, frames: img.frames, nameOf: (f) => {
        const n = img.name.replace(/-\d$/, `-${FACING_VIEWS[f].drawn}`);
        return images[n] ? n : undefined;
      },
      picture: (f, frame) => {
        const [mood, shown] = stateOf(frame % img.frames);
        const look = { ...typeLook(workType, o.skin), faces: facesFor(o.skin, face, o.hair, mood), views: viewsFor(o.skin, face, o.hair, mood) };
        const pic = drawBody(look, pose, f, { face: shown }, 'idle', 0, { on: true });
        return (x, y) => pic.get(x + bx, y + by);
      },
    };
  }
  if (sheet === 'hair') {
    // `hair-<style>-<view>`, or a beard's `beard-<name>-<view>` (worn on the bald head).
    const m = img.name.match(/^(hair|beard)-(.+)-(\d)$/);
    const base = m ? `${m[1]}-${m[2]}-` : '';
    // A hidden layer's frame left empty in every view of the style.
    const gone = ['front', 'behind'].map((id, f) => (o.hidden?.includes(id) ? f : -1)).filter((f) => f >= 0);
    if (m && gone.length) images = Object.fromEntries(Object.entries(images).map(([n, i]) => [n, n.startsWith(base) ? withoutFrames(i, gone) : i]));
    const beard = m?.[1] === 'beard';
    const item = m && hairOf(images, beard ? `beard-${m[2]}` : m[2], o.hair, beard ? 'beard' : 'hair');
    if (!m || !item) return null;
    const look = { ...typeLook(workType, o.skin), items: [headItemFor(beard ? beardFor(item, o.skin, workType.head) : item, o.skin, workType.head)] };
    return figure(look, 'idle', Number(m[3]) as Facing, (f) => (images[`${base}${FACING_VIEWS[f].drawn}`] ? `${base}${FACING_VIEWS[f].drawn}` : undefined));
  }
  if (sheet === 'wear' && img.name.startsWith('sprite-')) {
    let item: Item;
    try { item = compileSprite(spriteInput(img)).item; } catch { return null; }
    return figure(wear(typeLook(workType, o.skin), item), 'idle', 0, () => img.name);
  }
  // A cloth part (`trousers-thigh-slim-4`, garments.ts): its whole set worn, as in the game, in the colour and length asked, walking.
  const part = sheet === CLOTHES ? partOf(img.name) : null, body = part && clothBody(img.name, o.type.frame);
  if (part && body) {
    const clip = o.clip && AUTHORED[o.clip] && !AUTHORED[o.clip].frames[0].lie ? o.clip : 'walk';
    const item: Item = { name: part.set, slot: setSlot(part.set), parts: { set: part.set, color: o.cloth ?? (PART_KEY as PaletteKey), accent: o.accent ?? (ACCENT_KEY as PaletteKey), length: o.length ?? 1 } };
    const nameOf = (f: Facing) => { const n = img.name.replace(/-\d$/, `-${FACING_VIEWS[f].drawn}`); return !FACING_VIEWS[f].mirror && images[n] ? n : undefined; };
    return figure({ ...typeLook(body.type, o.skin), items: [item] }, clip, body.view, nameOf, undefined, true, body.type, (n) => (o.hidden?.includes(partOf(n)?.part ?? '') ? undefined : images[n]));
  }
  // A garment (`recipe-tops-0-f-4`, garments.ts): worn by the slim body of its frame, moving with the rig, as painted.
  const cm = sheet === CLOTHES ? img.name.match(/^(.+)-([mf])-(\d)$/) : null, entry = cm && entryById(cm[1]);
  if (cm && entry) {
    const type: BodyType = { ...workType, build: 'slim', frame: cm[2] as 'm' | 'f' }, name = (f: Facing) => clothName(cm[1], type.frame, FACING_VIEWS[f].drawn);
    const clip = o.clip && AUTHORED[o.clip] && !AUTHORED[o.clip].frames[0].lie ? o.clip : 'walk';
    return figure({ ...typeLook(type, o.skin), items: [entry.item] }, clip, Number(cm[3]) as Facing, (f) => (!FACING_VIEWS[f].mirror && images[name(f)] ? name(f) : undefined),
      undefined, true, type, (n) => images[n]);
  }
  // A rig piece (`thigh-slim-0`): the body walking with the rig, whatever the preview's switch says.
  const rp = sheet === SPRITES ? img.name.match(/^([a-zA-Z]+)-([a-z]+)-(\d)$/) : null;
  if (rp && RIG_PIECES.some((r) => r.id === rp[1])) {
    const pieceOf = (f: Facing) => `${rp[1]}-${rp[2]}-${FACING_VIEWS[f].drawn}`;
    const clip = o.clip && AUTHORED[o.clip] && !AUTHORED[o.clip].frames[0].lie ? o.clip : 'walk';
    const type = { ...workType, build: rp[2] };
    return figure(typeLook(type, o.skin), clip, Number(rp[3]) as Facing, (f) => (!FACING_VIEWS[f].mirror && images[pieceOf(f)] ? pieceOf(f) : undefined), (n) => images[n], true, type);
  }
  // `head-round-4`, `torso-slim-f-4`, `legs-slim-0-walk`: the piece, its type, the view and, for limbs, the clip.
  const m = sheet === SPRITES ? img.name.match(/^([a-zA-Z]+)-([a-z]+(?:-[mf])?)-(\d)(?:-([a-z]+))?$/) : null;
  const piece = m && SPRITE_PIECES.find((p) => p.id === m[1]);
  if (!m || !piece) return null;
  const [, id, key, view, clipName] = m, group = piece.group;
  // Always sprites: where this body type has none of a piece, another type's painted one stands in for the puppet's.
  const find = (name: string) => images[name] ?? (() => {
    const [, pid, , v, c] = name.match(/^([a-zA-Z]+)-(.+)-(\d)(-[a-z]+)?$/) ?? [];
    const other = pid && Object.keys(images).filter((n) => n.startsWith(`${pid}-`) && n.endsWith(`-${v}${c ?? ''}`)).sort()[0];
    return other ? images[other] : undefined;
  })();
  const named = clipName && Object.keys(AUTHORED).find((k) => k.toLowerCase() === clipName);
  if (clipName && !named) return null;
  // A head or torso is shown walking, so the limbs come from their sprites too.
  const clip = named || 'walk', t = typeOfName(group, key.split('-'), workType), painted = Number(view) as Facing;
  if (FACING_VIEWS[painted]?.drawn !== painted || FACING_VIEWS[painted].mirror) return null;
  const seen = figure(typeLook(t, o.skin), clip, painted, (f) => {
    const n = `${id}-${key}-${FACING_VIEWS[f].drawn}${clipName ? `-${clipName}` : ''}`;
    return !FACING_VIEWS[f].mirror && images[n] ? n : undefined;
  }, find, undefined, t);
  return {
    ...seen,
    box: (frame) => { const at = spriteTopLeft(piece, img, t, clip, frame / (seen.steps ?? 1), painted); return { x: at.x - bx, y: at.y - by, w: img.w, h: img.h }; },
  };
}

/**
 * An underlay made for `full`, the image laid at the size its code reads it (images.ts framed), moved onto the image as it is
 * cropped, by their pivots, and kept inside each frame.
 */
function moved(u: Underlay, img: Img, full: Img): Underlay {
  const [a, b] = [footOf(img), footOf(full)], dx = a.x - b.x, dy = a.y - b.y;
  return {
    ...u,
    draw: u.draw && ((ctx, left, frame) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, 0, img.w, img.h);
      ctx.clip();
      ctx.translate(0, dy);
      u.draw!(ctx, left + dx, frame);
      ctx.restore();
    }),
    guides: u.guides?.map((g) => ({ ...g, x0: g.x0 + dx, x1: g.x1 + dx, y0: g.y0 + dy, y1: g.y1 + dy })),
  };
}

/**
 * The body a clothes image is painted on: a garment's (`recipe-tops-0-f-4`) the slim one of its frame, a part's
 * (`trousers-waist-slim-f-4`, `trousers-thigh-slim-4`) that of the body piece it lies on; and its drawn view.
 */
function clothBody(name: string, frame: 'm' | 'f' = 'm'): { type: BodyType; view: Facing } | null {
  const on = partOf(name)?.body.match(/^[a-zA-Z]+-([a-z]+)(?:-([mf]))?-(\d)$/), whole = name.match(/-([mf])-(\d)$/);
  if (on) return { type: { ...DEFAULT_TYPE, build: on[1], frame: (on[2] as 'm' | 'f' | undefined) ?? frame }, view: Number(on[3]) as Facing };
  return whole ? { type: { ...DEFAULT_TYPE, frame: whole[1] as 'm' | 'f' }, view: Number(whole[2]) as Facing } : null;
}

/** The onion skin and guides of an image of a sheet, or null for none. */
/** A skeleton's hidden pieces (the image editor's eyes) left empty in every view, so the rig draws nothing there, not the puppet. */
function withoutHidden(sheet: string, img: Img, images: Record<string, Img>, hidden: string[] = []): Record<string, Img> {
  if (sheet !== SPRITES || !hidden.length || !/-skeleton-\d$/.test(img.name)) return images;
  const gone = Object.entries(images).filter(([n]) => hidden.includes(n.match(/^([a-zA-Z]+)-skeleton-\d$/)?.[1] ?? ''));
  return { ...images, ...Object.fromEntries(gone.map(([n, i]) => [n, withoutFrames(i, [...Array(i.frames).keys()])])) };
}
/** An image with some of its frames emptied. */
function withoutFrames(img: Img, frames: number[]): Img {
  const px = img.px.slice(), stride = img.w * img.frames;
  for (const f of frames) for (let y = 0; y < img.h; y++) px.fill(0, y * stride + f * img.w, y * stride + (f + 1) * img.w);
  return { ...img, px };
}
export function underlayOf(sheet: string, img: Img, images: Record<string, Img> = {}, frame: 'm' | 'f' = 'm', hidden: string[] = []): Underlay | null {
  images = withoutHidden(sheet, img, images, hidden);
  // A limb sprite's mask (`legsMask-sturdy-0-walk`): the sprite it covers, at the same frame, where it lies.
  const limb = sheet === SPRITES ? img.name.match(/^(arms|legs)Mask-(.+)$/) : null;
  if (limb) {
    const others = [images[`${limb[1]}-${limb[2]}`]].filter((o) => o);
    const at = (o: Img, k: 'x' | 'y') => (Number(o.data[k]) || 0) - (Number(img.data[k]) || 0);
    return { alpha: 1, draw: (ctx, left, frame) => {
      for (const o of others) {
        const p = picture(o, Math.min(frame, o.frames - 1)), dx = at(o, 'x'), dy = at(o, 'y');
        for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
          const c = p.get(x, y), ix = x + dx, iy = y + dy;
          if (c && ix >= 0 && iy >= 0 && ix < img.w && iy < img.h) { ctx.fillStyle = c; ctx.fillRect(left + ix, iy, 1, 1); }
        }
      }
    } };
  }
  // A rig piece (`thigh-slim-0`): the body standing as the rig draws it in the piece's view, the piece among the others; a
  // garment (`recipe-tops-0-f-4`): the bare slim body of its frame standing in its view; a cloth part (`trousers-thigh-slim-4`)
  // the body of `frame` with the other parts of its garment over it, stronger.
  const rp = sheet === SPRITES ? img.name.match(/^([a-zA-Z]+)-([a-z]+)-(\d)$/) : null, cloth = sheet === CLOTHES ? clothBody(img.name, frame) : null;
  const part = sheet === CLOTHES ? partOf(img.name) : null;
  const siblings = part ? setParts(part.set).filter((p) => p !== part.part && !hidden.includes(p)).map((p) => images[partSibling(img.name, p, cloth?.type.frame)!]).filter((i): i is Img => !!i) : [];
  if ((rp && RIG_PIECES.some((r) => r.id === rp[1])) || cloth) {
    const body = rp ? drawBody(typeLook({ ...DEFAULT_TYPE, build: rp[2] }), poseAt(AUTHORED.idle, 0), Number(rp[3]) as Facing, { face: 'neutral' }, 'idle', 0,
      { find: (n) => images[n], on: true, rig: true })
      : drawBody(typeLook(cloth!.type), poseAt(AUTHORED.idle, 0), cloth!.view, { face: 'neutral' }, 'idle', 0, { on: true, rig: true });
    const { x: ox, y: oy } = spriteAt(img);
    return { alpha: siblings.length ? 0.35 : 0.5, layers: siblings.length > 0, draw: (ctx, left, _frame, bare) => {
      if (!bare) for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
        const c = body.get(BODY_WINDOW.x + ox + x, BODY_WINDOW.y + oy + y);
        if (c) { ctx.fillStyle = c; ctx.fillRect(left + x, y, 1, 1); }
      }
      if (!siblings.length) return;
      // The other parts as they look, back first, so the canvas shows the whole garment.
      ctx.globalAlpha = 1;
      for (const s of [...siblings].reverse()) {
        const p = picture(s, 0), { x: sx, y: sy } = spriteAt(s);
        for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
          const c = p.get(x, y), ix = sx - ox + x, iy = sy - oy + y;
          if (c && ix >= 0 && iy >= 0 && ix < img.w && iy < img.h) { ctx.fillStyle = c; ctx.fillRect(left + ix, iy, 1, 1); }
        }
      }
    } };
  }
  if (sheet === 'wear' && img.name.startsWith('sprite-')) {
    // The model's grids: front then back, over the standing body.
    const full = framed(img, BODY_WINDOW.w, BODY_WINDOW.h);
    const look = baseLook();
    const bodies = [drawCharacter(look, STAND, 0), drawCharacter(look, STAND, 3)];
    return moved({ draw: (ctx, x0, frame) => {
      const body = bodies[frame];
      if (!body) return;
      for (let y = 0; y < full.h; y++) for (let x = 0; x < full.w; x++) {
        const c = body.get(x + BODY_WINDOW.x, y + BODY_WINDOW.y);
        if (c) { ctx.fillStyle = c; ctx.fillRect(x0 + x, y, 1, 1); }
      }
    } }, img, full);
  }
  // A painted hairstyle (hair-sheet.ts): the bald body of its view as the game draws it, from the body sprites, under it.
  const hair = sheet === 'hair' ? img.name.match(/^(?:hair|beard)-.+-(\d)$/) : null;
  if (hair) {
    const at = bodyUnderHair(Number(hair[1]) as Facing);
    const full = framed(img, HEAD_FRAME.w, HEAD_FRAME.h, { x: HEAD_FRAME.ax, y: HEAD_FRAME.ay });
    return at && moved({ alpha: 0.6, draw: (ctx, x0) => {
      for (let y = 0; y < full.h; y++) for (let x = 0; x < full.w; x++) {
        const c = at(x, y);
        if (c) { ctx.fillStyle = c; ctx.fillRect(x0 + x, y, 1, 1); }
      }
    } }, img, full);
  }
  // A face feature (`eyes-round-4`): the bare head of its view as the game draws it, without a face, where the feature lies on it.
  const m = sheet === 'faces' ? img.name.match(/^(eyes|mouths|brows|glasses)(?:-.+)?-([047])$/) : null;
  if (m) {
    const view = FACE_VIEWS.find((v) => FACE_VIEW_DRAWN[v] === Number(m[2]))!, [x0, y0] = FACE_REGIONS[m[1] as 'eyes'][view];
    const at = bodyUnderHair(Number(m[2]) as Facing, true), dx = HEAD_FRAME.ax - HEAD_STAMP.ax + x0, dy = HEAD_FRAME.ay - HEAD_STAMP.ay + y0;
    // The head's skin is near the editor's checker, so it shows stronger.
    return at && { alpha: 0.8, draw: (ctx, left) => {
      for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
        const c = at(dx + x, dy + y);
        if (c) { ctx.fillStyle = c; ctx.fillRect(left + x, y, 1, 1); }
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
    // [item id, layer key]: the layer as the rules made it.
    const [id, key] = pathOf(PARTS_FILE, img.name) ?? [];
    const e = [...bodyEntries(), ...CATALOG].find((x) => x.id === id);
    const original = e && (e.original ?? e.item);
    const g = original && layersOf(original).find((l) => l.key === key)?.get(original);
    if (!original || !g?.[0]) return null;
    // A layer's pivot is its top left (parts.ts editedItem).
    const full = framed(img, g[0].length, g.length, { x: 0, y: 0 });
    return moved({ draw: gridUnder([g], full) }, img, full);
  }
  return null;
}

/**
 * The bald body of the default type standing in a facing, drawn from the body sprites as the game draws it, as a lookup in a
 * hair image's head frame: found by drawing it once more wearing hair of one pixel at the frame's top middle, above the head,
 * where the body covers it in no facing (at the anchor, the neck, it does side on). A `left` image is
 * painted as its right-hand twin, so the body is mirrored back.
 */
function bodyUnderHair(facing: Facing, faceless = false): ((x: number, y: number) => string | null) | null {
  const look = typeLook(DEFAULT_TYPE);
  const stamp = () => Array.from({ length: HEAD_FRAME.h }, (_, y) => Array.from({ length: HEAD_FRAME.w }, (_, x) =>
    (x === HEAD_FRAME.ax && y === 1 ? { key: 'white' as PaletteKey, shade: false } : null)));
  const own = () => ({ head: stamp() });
  const probe: Item = { name: 'probe', slot: 'hair', head: { front: stamp(), back: stamp() },
    views: { S: own(), N: own(), E: own() } };
  const draw = (l: typeof look) => drawBody(l, STAND, facing, faceless ? { face: '' } : {}, 'idle', 0, { on: true });
  const bare = draw(look), marked = draw({ ...look, items: [probe] });
  for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) if (bare.get(x, y) !== marked.get(x, y))
    return (fx, fy) => bare.get(fx + x - HEAD_FRAME.ax, fy + y - 1);
  return null;
}

