// First drafts for the game's `clothes` sheet (engine/character/garments.ts), in the shapes of the body pieces they lie on.
// Run `seedParts(build)` from the browser console of a dev page, importing this module by its served path.
import { DRAWN_VIEWS } from '../../engine/character/body-bake.ts';
import { blankImg, colorOfName, pack, sheet, type Img } from '../../engine/core/images.ts';
import { CLOTHES, PART_KEY, partName } from '../../engine/character/garments.ts';
import { rigPieceName } from '../../engine/character/bone-rig.ts';
import { encodePngInBrowser } from '../../shared/png.ts';
import { saveSheetToProject } from '../../shared/project.ts';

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
    for (const [set, piece, part] of [['bottom-trousers', 'thigh'], ['bottom-trousers', 'shin'], ['top-plain', 'upperArm'], ['top-plain', 'forearm'], ['shoes-plain', 'foot'], ['shoes-plain', 'shin', 'boot']]) {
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
      make(partName('bottom-trousers', 'waist', src.name), src, (_, y) => y >= top - 1);
      // The top: the torso down over the waistband's first row.
      make(partName('top-plain', 'torso', src.name), src, (_, y) => y <= top);
    }
  }
  return out;
}

/** Adds the parts' drafts to the project's clothes sheet; how many were added. Throws a SaveError where it could not be saved. */
export async function seedParts(build = 'slim'): Promise<number> {
  const have = sheet(CLOTHES).images, added = partsSeed(build, have);
  if (!added.length) return 0;
  const packed = pack(CLOTHES, 'game', [...Object.values(have), ...added]);
  await saveSheetToProject(CLOTHES, await encodePngInBrowser(packed), packed.atlas);
  return added.length;
}
