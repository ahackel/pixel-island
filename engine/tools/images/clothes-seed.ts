// Seeds the game's `clothes` sheet (engine/character/garments.ts) from how the wardrobe's tops and bottoms are drawn without
// it: each worn by the slim body (male and female) standing in each drawn view, the pixels that differ from the bare body,
// cropped. A skirt's rows below the hips are filled edge to edge, as the legs covered it there. Images the sheet has are kept.
// Run `seedClothes()` from the browser console of a dev page, importing this module by its served path.
import { CATALOG } from '../../engine/character/catalog.ts';
import { bakedAt, DEFAULT_TYPE, drawBody, typeLook } from '../../engine/character/body-sprites.ts';
import { BODY_WINDOW as B, SPRITE_H, SPRITE_W, TORSO_FRAME, type Facing, type Item } from '../../engine/core/puppet.ts';
import { DRAWN_VIEWS } from '../../engine/character/body-bake.ts';
import { blankImg, colorOfName, nameOfCell, pack, paintedBox, sheet, type Img } from '../../engine/core/images.ts';
import { cellForHex } from '../../engine/core/stamp.ts';
import { AUTHORED } from '../../engine/core/poses.ts';
import { CLOTHES, clothName, PART_KEY, partName } from '../../engine/character/garments.ts';
import { rigPieceName } from '../../engine/character/bone-rig.ts';
import { encodePngInBrowser } from '../../shared/png.ts';
import { saveSheetToProject } from '../../shared/project.ts';
import type { PaletteKey } from '../../engine/core/palette.ts';

const skirt = (i: Item) => !!i.torso && [i.torso.front, i.torso.back].some((s) => s.slice(TORSO_FRAME.ay + 12).some((r) => r.some(Boolean)));

/**
 * Fills a garment's empty pixels where the bare body (`frame`, drawn `view`) has underwear and the garment lies on both sides
 * in that row, from the nearer side: the old drawing never coloured the underwear, so a seeded top had a hole there. How many
 * pixels were filled; painted ones are never changed.
 */
export function coverUnderwear(img: Img, frame: 'm' | 'f', view: Facing): number {
  const look = typeLook({ ...DEFAULT_TYPE, frame }, 'skinB'), pose = AUTHORED.idle.frames[0];
  const draw = (underwear?: PaletteKey) => drawBody({ ...look, underwear }, pose, view, { face: 'neutral' }, 'idle', 0, { on: true, rig: true, findCloth: () => undefined });
  const plain = draw(), dyed = draw('red'), ox = B.x + (Number(img.data.x) || 0), oy = B.y + (Number(img.data.y) || 0), w = img.w * img.frames;
  let filled = 0;
  for (let y = 0; y < img.h; y++) {
    const row = Array.from({ length: img.w }, (_, x) => img.px[y * w + x]);
    for (let x = 0; x < img.w; x++) {
      if (row[x] || plain.get(ox + x, oy + y) === dyed.get(ox + x, oy + y)) continue;
      let l = x - 1, r = x + 1;
      while (l >= 0 && !row[l]) l--;
      while (r < img.w && !row[r]) r++;
      if (l < 0 || r >= img.w) continue;
      img.px[y * w + x] = x - l <= r - x ? row[l] : row[r];
      filled++;
    }
  }
  return filled;
}

/** The garment images the sheet does not have yet. */
export function clothesSeed(have: Record<string, Img> = sheet(CLOTHES).images): Img[] {
  const out: Img[] = [];
  const pose = AUTHORED.idle.frames[0];
  for (const e of CATALOG) {
    if ((e.slot !== 'top' && e.slot !== 'bottom') || !(e.item.torso || e.item.arm?.some(Boolean) || e.item.leg?.some(Boolean))) continue;
    for (const frame of ['m', 'f'] as const) for (const view of DRAWN_VIEWS) {
      const name = clothName(e.id, frame, view);
      if (have[name]) continue;
      const t = { ...DEFAULT_TYPE, frame };
      const draw = (skin: PaletteKey, underwear: PaletteKey | undefined, items: Item[]) =>
        drawBody({ ...typeLook(t, skin), underwear, items }, pose, view, { face: 'neutral' }, 'idle', 0, { on: true, rig: true, findCloth: () => undefined });
      // Two skins and underwear colours, so a garment pixel the colour of the body in one still shows in the other.
      const a = draw('skinB', undefined, [e.item]), a0 = draw('skinB', undefined, []), b = draw('skinD', 'red', [e.item]), b0 = draw('skinD', 'red', []);
      const px: [number, number, string][] = [];
      for (let Y = 0; Y < SPRITE_H; Y++) for (let X = 0; X < SPRITE_W; X++) {
        const c = a.get(X, Y);
        if (c && (c !== a0.get(X, Y) || b.get(X, Y) !== b0.get(X, Y))) px.push([X, Y, c]);
      }
      if (!px.length) continue;
      const x0 = Math.min(...px.map((p) => p[0])), y0 = Math.min(...px.map((p) => p[1]));
      const w = Math.max(...px.map((p) => p[0])) - x0 + 1, h = Math.max(...px.map((p) => p[1])) - y0 + 1;
      const img = blankImg(name, w, h, 1, 'game');
      const slot = new Map<string, number>();
      for (const [X, Y, c] of px) {
        let k = slot.get(c);
        if (k === undefined) {
          const cell = cellForHex(c);
          k = img.colors.length; slot.set(c, k);
          img.colors.push(cell ? { hex: c, name: nameOfCell(cell) } : { hex: c });
        }
        img.px[(Y - y0) * w + X - x0] = k;
      }
      img.data = { x: x0 - B.x, y: y0 - B.y, ...(skirt(e.item) && { skirt: true }) };
      const legL = bakedAt(t, view, 'idle', 0)?.j?.legL;
      if (img.data.skirt && legL) {
        const hip = Math.round(legL[0][1]) + 1 - B.y - (img.data.y as number);
        for (let y = Math.max(0, hip + 1); y < h; y++) {
          const row = Array.from({ length: w }, (_, x) => img.px[y * w + x]);
          const L = row.findIndex(Boolean), R = w - 1 - [...row].reverse().findIndex(Boolean);
          if (L < 0) continue;
          for (let x = L; x <= R; x++) if (!row[x]) { let d = 1; while (!row[x - d] && !row[x + d]) d++; img.px[y * w + x] = row[x - d] || row[x + d]; }
        }
      }
      coverUnderwear(img, frame, view);
      out.push(img);
    }
  }
  return out;
}

/** Covers the underwear (coverUnderwear) in every garment of the project's clothes sheet and saves it; how many images changed, or false where it could not be saved. */
export async function patchUnderwear(): Promise<number | false> {
  const all = Object.values(sheet(CLOTHES).images).map((i) => ({ ...i, px: i.px.slice() }));
  let changed = 0;
  for (const img of all) {
    const m = img.name.match(/-([mf])-(\d)$/);
    if (m && coverUnderwear(img, m[1] as 'm' | 'f', Number(m[2]) as Facing)) changed++;
  }
  if (!changed) return 0;
  const packed = pack(CLOTHES, 'game', all);
  return (await saveSheetToProject(CLOTHES, await encodePngInBrowser(packed), packed.atlas)) && changed;
}

/** Adds the seed to the project's clothes sheet; how many images were added, or false where it could not be saved. */
export async function seedClothes(): Promise<number | false> {
  const have = sheet(CLOTHES).images, added = clothesSeed(have);
  if (!added.length) return 0;
  const packed = pack(CLOTHES, 'game', [...Object.values(have), ...added]);
  return (await saveSheetToProject(CLOTHES, await encodePngInBrowser(packed), packed.atlas)) && added.length;
}

/**
 * First drafts of the shared cloth parts (garments.ts partName) for a build, to be painted over: the limb parts the body's rig
 * pieces' shapes, `waist` the torso from a row above its briefs down, a top's `torso` from its top down over that row, all in the
 * part colour by the body's tones. Images the sheet has are kept.
 */
export function partsSeed(build = 'slim', have: Record<string, Img> = sheet(CLOTHES).images): Img[] {
  const body = sheet('body-parts').images, out: Img[] = [];
  const tone = (name = '') => (name.endsWith('-') || name === 'bone' ? '-' : name.endsWith('+') && name !== 'cream+' ? '+' : '');
  const make = (name: string, src: Img, keep: (x: number, y: number) => boolean) => {
    if (have[name]) return;
    const img = blankImg(name, src.w, src.h, 1, 'game', [{ hex: '#000000' }, ...['-', '', '+'].map((t) => ({ hex: colorOfName('game', PART_KEY + t)!, name: PART_KEY + t }))]);
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const c = src.px[y * src.w * src.frames + x];
      if (c && keep(x, y)) img.px[y * src.w + x] = 1 + ['-', '', '+'].indexOf(tone(src.colors[c].name));
    }
    img.data = { x: src.data.x, y: src.data.y, ...(src.data.side ? { side: src.data.side } : {}) };
    out.push(img);
  };
  for (const view of DRAWN_VIEWS) {
    for (const [set, piece, part] of [['trousers', 'thigh'], ['trousers', 'shin'], ['top', 'upperArm'], ['top', 'forearm'], ['shoes', 'foot'], ['shoes', 'shin', 'boot']]) {
      const src = body[rigPieceName(piece, build, view)];
      if (src) make(partName(set, part ?? piece, src.name), src, () => true);
    }
    for (const frame of ['m', 'f']) {
      const src = body[`torso-${build}-${frame}-${view}`];
      if (!src) continue;
      // The briefs: underwear colours in the lower half.
      let top = src.h;
      for (let y = Math.floor(src.h / 2); y < src.h; y++) for (let x = 0; x < src.w; x++) {
        const n = src.colors[src.px[y * src.w * src.frames + x]]?.name;
        if (n === 'bone' || n === 'cream+') top = Math.min(top, y);
      }
      make(partName('trousers', 'waist', src.name), src, (_, y) => y >= top - 1);
      // The top: the torso down over the waistband's first row; its shoulders what a torso painted already leaves bare at its
      // sides in its top rows.
      make(partName('top', 'torso', src.name), src, (_, y) => y <= top);
      const torso = have[partName('top', 'torso', src.name)];
      const box = torso && paintedBox(torso), dy = torso ? (Number(src.data.y) || 0) - (Number(torso.data.y) || 0) : 0;
      const rowEnds = (y: number) => {
        const xs = torso ? [...Array(torso.w).keys()].filter((x) => torso.px[y * torso.w * torso.frames + x]) : [];
        return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
      };
      make(partName('top', 'shoulders', src.name), src, (x, y) => {
        const e = box && y + dy < box.y0 + 4 ? rowEnds(y + dy) : null, tx = x + (Number(src.data.x) || 0) - (Number(torso?.data.x) || 0);
        return !!e && (tx < e[0] || tx > e[1]);
      });
    }
  }
  return out;
}

/** Adds the parts' drafts to the project's clothes sheet; how many were added, or false where it could not be saved. */
export async function seedParts(build = 'slim'): Promise<number | false> {
  const have = sheet(CLOTHES).images, added = partsSeed(build, have);
  if (!added.length) return 0;
  const packed = pack(CLOTHES, 'game', [...Object.values(have), ...added]);
  return (await saveSheetToProject(CLOTHES, await encodePngInBrowser(packed), packed.atlas)) && added.length;
}
