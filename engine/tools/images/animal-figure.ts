// The animal a sprite of the `animals` sheet (`dog-head-7`) is seen on in the preview: moving as in the game, from the sprites as they are painted.
import { ANIMAL_ORIGIN, type Animal, animalBones, CLIP_IDS, CLIPS, type ClipId } from '../../engine/animals/animal.ts';
import { PRESETS } from '../../engine/animals/animal-presets.ts';
import { type Drawn, spriteAnimal } from '../../engine/animals/animal-sprites.ts';
import type { Img } from '../../engine/core/images.ts';
import { BODY_WINDOW, type Facing, FACING_VIEWS } from '../../engine/core/puppet.ts';
import type { Figure, Guide } from './underlay.ts';

type Images = Record<string, Img>;
/** Where the window lies on the drawing canvas: room for every clip, a lying nose and a head eating off the ground included. */
const LEFT = ANIMAL_ORIGIN.x - 15, TOP = ANIMAL_ORIGIN.y - 40;

const BONE = '#e07a2e';

function animalOf(name: string): { animal: Animal; part: string; view: Drawn } | null {
  const preset = PRESETS.find((p) => name.startsWith(`${p.id}-`)), m = preset && name.slice(preset.id.length + 1).match(/^(.+)-([03467])$/);
  return m ? { animal: { ...preset!.animal, sprites: preset!.id }, part: m[1], view: Number(m[2]) as Drawn } : null;
}
/** The sprites a clip is drawn from in a view. */
function usedIn(animal: Animal, clip: ClipId, view: Drawn, images: Images): string[] {
  const used = new Set<string>();
  spriteAnimal(animal, clip, 0, view, (name) => { if (images[name]) used.add(name); return images[name]; });
  return [...used];
}
/** The clip an image is seen in: the one asked where it is drawn from this image, else the first that is, the walk before others. */
export function animalClip(name: string, images: Images, asked?: string): ClipId | null {
  const a = animalOf(name);
  return a && (([asked, 'walk', ...CLIP_IDS] as ClipId[]).find((c) => CLIPS[c] && usedIn(a.animal, c, a.view, images).includes(name)) ?? null);
}
/** The image to open for a clip: the open one where the clip uses it, else the clip's own of that part (`body-sit`), else its body. */
export function imageInClip(name: string, images: Images, clip: ClipId): string {
  const a = animalOf(name)!, used = usedIn(a.animal, clip, a.view, images), of = (part: string) => used.find((n) => n.startsWith(`${a.animal.sprites}-${part}-`));
  return used.includes(name) ? name : of(a.part.split('-')[0]) ?? of('body') ?? name;
}
export function animalFigure(img: Img, images: Images, asked?: string): Figure | null {
  const a = animalOf(img.name), clip = animalClip(img.name, images, asked);
  if (!a || !clip) return null;
  const { w } = BODY_WINDOW;
  return {
    facing: a.view, frames: CLIPS[clip].frames, rate: CLIPS[clip].rate,
    nameOf: (f) => { const n = `${a.animal.sprites}-${a.part}-${FACING_VIEWS[f].drawn}`; return !FACING_VIEWS[f].mirror && images[n] ? n : undefined; },
    picture: (f: Facing, frame) => {
      const { drawn, mirror } = FACING_VIEWS[f], pic = spriteAnimal(a.animal, clip, frame, drawn, (n) => images[n]);
      return (x, y) => pic?.get((mirror ? w - 1 - x : x) + LEFT, y + TOP) ?? null;
    },
    bones: (f, frame) => {
      const { drawn, mirror } = FACING_VIEWS[f], b = animalBones(a.animal, clip, frame, drawn), at = (x: number) => (mirror ? w - (x - LEFT) : x - LEFT);
      const used = usedIn(a.animal, clip, drawn, images), laid = (part: string) => used.includes(`${a.animal.sprites}-${part}-${drawn}`);
      return [...(laid('tail') ? [b.tail] : []), ...(['hind', 'front'] as const).flatMap((k) => (laid(k) ? b[k] : [])), ...(laid('ear') ? b.ears : [])]
        .map(([p, q]) => ({ x0: at(p[0]), y0: p[1] - TOP, x1: at(q[0]), y1: q[1] - TOP, color: BONE }));
    },
  };
}
/** The bone a leg, an ear or the tail turns on, over its image as it is painted, standing; null for a part that only moves. */
export function animalBone(img: Img): Guide | null {
  const a = animalOf(img.name), b = a && animalBones(a.animal, 'idle', 0, a.view);
  const bone = b && ({ tail: b.tail, hind: b.hind[0], front: b.front[0], ear: b.ears[0], earfar: b.ears[1] } as Record<string, [number, number][]>)[a.part];
  const x = Number(img.data.x) || 0, y = Number(img.data.y) || 0;
  return bone ? { x0: bone[0][0] - x, y0: bone[0][1] - y, x1: bone[1][0] - x, y1: bone[1][1] - y, color: BONE } : null;
}
