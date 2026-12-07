// The body workshop: tries ways of generating the bare body (docs/painted-parts.md). Two so far: a skinned low-poly mesh seen
// from any angle (engine/character/mesh-body.ts), and 3D primitives ray-marched in the puppet's views (primitives.ts); both in three grey tones, posed by the puppet's own clips in all eight facings,
// beside the puppet's rule body; below it each part alone in the five drawn views, as templates to paint over. Nothing is saved.
import '../props/style.css';
import './style.css';
import { readLocal, writeLocal } from '../../shared/files.ts';
import { currentLang } from '../../shared/lang.ts';
import { h, savePicture, snapButton, topBar, word } from '../../shared/shell.ts';
import { box, choice, field, fields, library, numberField, pixelButton, section, slider, toggle, turnView, viewTools, workspace, type Library } from '../../ui/components.ts';
import { PALETTE, PALETTE_KEYS, SKIN_KEYS, type PaletteKey, type Tone } from '../../engine/core/palette.ts';
import { BODY_WINDOW as B, drawCharacter, FACING_NAMES, FACING_VIEWS, HEAD_FRAME, SPRITE_W, type Facing, type Pose, type Stamp } from '../../engine/core/puppet.ts';
import { AUTHORED, STAND } from '../../engine/core/poses.ts';
import { baseLook, viewsFor } from '../../engine/character/base.ts';
import { referenceFrame } from '../images/underlay.ts';
import { drawMeshBody, FACING_ANGLE, meshFaces, meshShading } from '../../engine/character/mesh-body.ts';
import { BODY_PARTS, DEFAULT_SHAPE, drawBody, partAt, toneAt, type BodyPart, type BodyPicture, type BodyShape } from '../../engine/character/primitives.ts';

const L = (en: string, de: string) => (currentLang() === 'de' ? de : en);

// ------------------------------------------------------------------ state

type Colour = 'grey' | 'skin' | 'parts';
type Generator = 'primitives' | 'mesh';
/** `angle`: where the viewer stands round the body, in degrees (mesh-body.ts); the primitives and the puppet take the nearest facing. */
/** `template`: how strongly the mesh itself shows over its pixels, 0 not at all. */
/** `face`: the mood whose face the mesh and the puppet wear, '' for none. */
interface Prefs { clip: string; generator: Generator; angle: number; template: number; reference: number; face: string; spin: boolean; sides: number; smooth: boolean; shape: BodyShape; colour: Colour; skin: PaletteKey; compare: boolean; play: boolean; zoom: number }
const PREFS_KEY = 'pixel-body-tool';
const prefs: Prefs = { clip: 'walk', generator: 'mesh', angle: 45, template: 0.5, reference: 0, face: 'neutral', spin: false, sides: 8, smooth: true, shape: structuredClone(DEFAULT_SHAPE), colour: 'grey', skin: 'skinB', compare: true, play: true, zoom: 6, ...readLocal<Partial<Prefs>>(PREFS_KEY, {}) };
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
 * The puppet's face for the facing nearest `angle`, laid on the mesh after it is drawn as the puppet lays it on its head: the
 * view's own (front, side) or the 3/4 one, mirrored for the left-hand views; none from behind.
 */
const faceStamp = (angle: number): Stamp | undefined => {
  const { mirror, drawn, back } = FACING_VIEWS[nearestFacing(angle)];
  if (!prefs.face || back) return undefined;
  const own = drawn === 4 ? 'S' : drawn === 7 ? 'E' : null;
  const faces = (own && rule.views?.[own]?.faces) || rule.faces;
  const stamp = faces[prefs.face] ?? faces.neutral;
  return mirror ? stamp.map((row) => row.map((_, x) => row[2 * HEAD_FRAME.ax + 1 - x] ?? null)) : stamp;
};

// The rule body to compare with: no items, the chosen face (none for '').
const rule = { ...baseLook(prefs.skin), views: viewsFor(prefs.skin), items: [] };
const NO_FACE = { neutral: [] };
const ruleLook = () => prefs.face ? { ...rule, skin: prefs.skin }
  : { ...rule, skin: prefs.skin, faces: NO_FACE, views: Object.fromEntries(Object.entries(rule.views ?? {}).map(([v, o]) => [v, { ...o, faces: NO_FACE }])) };

// Pictures cost a few milliseconds each: kept until the shape changes.
let cache = new Map<string, BodyPicture>();
const body = (clip: string, n: number, facing: Facing, only?: BodyPart[], angle?: number): BodyPicture => {
  const mesh = prefs.generator === 'mesh';
  const a = (((Math.round(angle ?? FACING_ANGLE[facing])) % 360) + 360) % 360;
  const key = `${prefs.generator} ${clip} ${n} ${mesh ? a : facing} ${only?.join() ?? ''} ${prefs.face}`;
  let p = cache.get(key);
  if (!p) {
    // Turning round makes a picture per degree and frame: a few thousand at most are kept.
    if (cache.size > 3000) cache = new Map();
    const pose = clip ? AUTHORED[clip].frames[n] : STAND, set = only && new Set(only);
    cache.set(key, (p = mesh ? drawMeshBody(pose, a, prefs.shape, prefs.sides, prefs.smooth, set, faceStamp(a)) : drawBody(pose, facing, prefs.shape, set)));
  }
  return p;
};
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
  const ctx = overlay.getContext('2d')!;
  // Shaded smoothly, normals blended across faces, at the canvas's own pixels.
  const lit = meshShading(pose, prefs.angle, prefs.shape, prefs.sides, k, B);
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
  for (const f of meshFaces(pose, prefs.angle, prefs.shape, prefs.sides)) {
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
  if (both) {
    const s = drawCharacter(ruleLook(), pose, facing(), { face: prefs.face || undefined });
    paint(ctx, (x, y) => s.get(x, y), B.w + 4, 0);
  }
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
const GROUPS: { words: [string, string]; parts: BodyPart[] }[] = [
  { words: ['Head', 'Kopf'], parts: ['head', 'nose', 'ear'] },
  { words: ['Torso', 'Rumpf'], parts: ['torso'] },
  { words: ['Arm', 'Arm'], parts: ['upperArm', 'forearm'] },
  { words: ['Hand', 'Hand'], parts: ['hand', 'thumb'] },
  { words: ['Leg', 'Bein'], parts: ['thigh', 'shin'] },
  { words: ['Foot', 'Fuß'], parts: ['foot'] },
];
const VIEWS: Facing[] = [0, 3, 4, 6, 7];
function drawSheet(): void {
  sheet.replaceChildren(...GROUPS.map((g) => h('div', { class: 'body__group' },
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
      return c;
    }))));
}

// ------------------------------------------------------------------ panel

const num = (words: string, tip: string, value: number, min: number, max: number, set: (s: BodyShape, v: number) => void, step = 0.1) =>
  field({ words }, numberField({ words: '', tip }, value, (v) => change((s) => set(s, v)), { min, max, step, width: 44 }));

function panel(): Node[] {
  const s = prefs.shape;
  return [
    section({ words: L('Generator', 'Erzeugung') }, [
      choice(L('Made from', 'Gemacht aus'), [
        { id: 'mesh', words: L('Mesh', 'Netz') }, { id: 'primitives', words: L('Primitives', 'Grundformen') },
      ], () => prefs.generator, (id) => { prefs.generator = id as Generator; savePrefs(); mount(); render(); }, 'buttons'),
      h('p', { class: 'note' }, prefs.generator === 'mesh'
        ? L('A skinned low-poly mesh, seen from any angle: drag the figure or set the angle.', 'Ein gehäutetes Low-Poly-Netz, aus jedem Winkel: ziehe die Figur oder stelle den Winkel ein.')
        : L('Shapes ray-marched in the puppet\'s five drawn views, mirrored for the other three.', 'Formen, in den fünf gezeichneten Ansichten der Puppe abgetastet, für die anderen drei gespiegelt.')),
      ...(prefs.generator === 'mesh' ? [fields(
        field({ words: L('Angle', 'Winkel') }, numberField({ words: '°', tip: L('Where you stand round the body: 0 in front, 90 at its right', 'Wo du um den Körper stehst: 0 vorn, 90 rechts von ihm') }, Math.round(prefs.angle) % 360, (v) => { prefs.angle = v; savePrefs(); dirty = true; }, { min: 0, max: 359, step: 1, width: 44 })),
        field({ words: L('Sides', 'Seiten') }, numberField({ words: 'N', tip: L('Sides of each tube: fewer is lower poly', 'Seiten jeder Röhre: weniger ist gröber') }, prefs.sides, (v) => { prefs.sides = v; savePrefs(); cache = new Map(); dirty = sheetDirty = true; }, { min: 3, max: 16, step: 1, width: 44 })),
        field({ words: L('Face', 'Gesicht') }, choice(L('The face the head wears', 'Das Gesicht auf dem Kopf'), [{ id: '', words: L('None', 'Keins') }, ...Object.keys(rule.faces).map((id) => ({ id, words: id }))],
          () => prefs.face, (id) => { prefs.face = id; savePrefs(); cache = new Map(); dirty = sheetDirty = true; }, 'list')),
        field({ words: L('Template', 'Vorlage') }, slider(L('How strongly the mesh itself shows over its pixels', 'Wie stark das Netz selbst über seinen Pixeln zu sehen ist'), prefs.template,
          (v) => { prefs.template = v; savePrefs(); dirty = true; }, 60, (v) => `${Math.round(v * 100)}%`)),
        ...(referenceFrame(4) ? [field({ words: L('Reference', 'Referenz') }, slider(L('How strongly the reference turnaround shows over the figure, in the facing nearest the angle', 'Wie stark die Referenz über der Figur zu sehen ist, in der Richtung nächst dem Winkel'), prefs.reference,
          (v) => { prefs.reference = v; savePrefs(); dirty = true; }, 60, (v) => `${Math.round(v * 100)}%`))] : []),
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
      pixelButton(L('Back to the first shape', 'Zurück zur ersten Form'), { icon: 'reset', words: L('Reset', 'Zurücksetzen') }, () => { change((s) => Object.assign(s, structuredClone(DEFAULT_SHAPE))); render(); }),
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
