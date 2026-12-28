// An animal drawn from painted sprites, as the people are: each part painted once per drawn view, standing, and laid on the
// bones of the frame (animal.ts animalBones). The game's `animals` sheet holds them as `dog-body-7`, their place on the drawing
// canvas in their data `x` and `y`; scripts/animal-seed.mjs cuts the first ones from the drawn animal.
//
//   body, body-sit, body-lie, body-eat   with the neck; sitting with the folded hind legs, lying with all legs
//   head (its second frame blinking), ear, earfar; head-eat, its ears in it
//   tail, hind, hindpaw, front, frontpaw   the far leg is the near one's sprite in its shade: a tone darker, or as the sprite's
//                                          data `far` says, by colour name (`{ "cream+": "warm+" }`)
//
// Body, head and paws only move, by whole pixels; legs, ears and tail turn. Head on, the other side's ear and legs are mirrored.
import { facingOn, laidImage, TURN_STEP } from '../character/bone-rig.ts';
import { colorOfName, type Img, inShadow, picture, sheet, splitName, unshadowed } from '../core/images.ts';
import { CAST, darker } from '../core/palette.ts';
import { ANIMAL_ORIGIN, type Animal, type AnimalBones, animalBones, AnimalSprite, type ClipId } from './animal.ts';

type At = [number, number];
export type Drawn = 0 | 3 | 4 | 6 | 7;
/** What is laid, back to front: seen from behind, the head is the farthest and the tail the nearest; eating head on, the neck bends down before the legs. */
export type Layer = 'tail' | 'hindFar' | 'frontFar' | 'body' | 'hind' | 'front' | 'head' | 'earFar' | 'ear';
export const layersOf = (view: Drawn, clip: ClipId): Layer[] => (view === 4 && clip === 'eat'
  ? ['tail', 'hind', 'front', 'body', 'head']
  : view === 3 || view === 6
  ? ['head', 'earFar', 'ear', 'frontFar', 'hindFar', 'body', 'front', 'hind', 'tail']
  : ['tail', 'hindFar', 'frontFar', 'body', 'hind', 'front', 'head', 'earFar', 'ear']);
/** The clips with a body painted for them; the others use the standing one. */
export const OWN_BODY: readonly ClipId[] = ['sit', 'lie', 'eat'];
/** A nod this deep, in degrees, takes the head a pixel down: turned by so little it would only blur. */
const NOD = 8;

const less = (p: At, q: At): At => [p[0] - q[0], p[1] - q[1]];
const plus = (p: At, q: At): At => [p[0] + q[0], p[1] + q[1]];
const whole = (p: At): At => [Math.round(p[0]), Math.round(p[1])];

/** A colour of a sprite a tone darker, by its name there: a hex alone may be one colour's shade and another's base. `to` names the darker one itself. */
function toneDown(img: Img, hex: string, to: Record<string, string> = {}): string {
  const name = img.colors.find((c, i) => i && c.name && colorOfName(img.palette, c.name) === hex)?.name;
  if (!name) return darker(hex);
  if (to[name]) return colorOfName(img.palette, to[name]) ?? darker(hex);
  const { key, tone } = splitName(name);
  return colorOfName(img.palette, tone === 'light' ? key : `${key}-`) ?? darker(hex);
}

/** A frame of an animal with `sprites` in a drawn facing, or null where they have not been painted. `image` finds a sprite by name: the game's, or as an editor has it. */
export function spriteAnimal(a: Animal, clip: ClipId, frame: number, view: Drawn, image: (name: string) => Img | undefined = (name) => sheet('animals').images[name]): AnimalSprite | null {
  if (!a.sprites) return null;
  const find = (part: string) => image(`${a.sprites}-${part}-${view}`);
  const own = OWN_BODY.includes(clip) ? clip : null, body = find(own ? `body-${own}` : 'body');
  if (!body) return null;

  const out = new AnimalSprite(), headOn = facingOn(view);
  /** Which sprite each pixel shows, for the tone a shadow on it takes. */
  const shown = new Map<number, Img>();
  const put = (x: number, y: number, hex: string, img: Img, far: boolean) => {
    const at = y * out.w + x, cast = hex === CAST;
    let color = cast ? out.get(x, y) : unshadowed(hex);
    if (!color) return;
    if (!cast) shown.set(at, img);
    if (far && !cast) color = toneDown(img, color, img.data.far as Record<string, string> | undefined);
    out.set(x, y, inShadow(hex) ? toneDown(shown.get(at)!, color) : color);
  };
  const place = (img: Img): At => [Number(img.data.x) || 0, Number(img.data.y) || 0];

  const now = animalBones(a, clip, frame, view), stand = animalBones(a, 'idle', 0, view), rest = own ? animalBones(a, clip, 0, view) : stand;
  /** What a bone's joint has moved by: with the body, and what it moves on the body, each by whole pixels, so they never part. */
  const moved = (from: AnimalBones, p: At, p0: At): At => plus(whole(less(now.body, from.body)), whole(less(less(p, now.body), less(p0, from.body))));

  /** A sprite moved, not turned; `mirror` to the other side of the middle. */
  const move = (img: Img | undefined, by: At, { frame = 0, far = false, mirror = false } = {}) => {
    if (!img) return;
    const p = picture(img, frame), [x0, y0] = plus(place(img), by);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const hex = p.get(x, y);
      if (hex) put(mirror ? 2 * ANIMAL_ORIGIN.x - 1 - x0 - x + 2 * by[0] : x0 + x, y0 + y, hex, img, far);
    }
  };
  /** A sprite painted on the standing near bone `painted`, turned onto a bone now at `at` that stands at `from`. */
  const turn = (img: Img | undefined, painted: [At, At], from: [At, At], at: [At, At], { by = [0, 0] as At, far = false, mirror = false } = {}) => {
    if (!img) return;
    const angle = ([p, q]: [At, At]) => Math.atan2(q[1] - p[1], q[0] - p[0]), long = ([p, q]: [At, At]) => Math.hypot(...less(q, p));
    const swing = angle(at) - angle(from), steps = Math.round(Math.atan2(Math.sin(swing), Math.cos(swing)) / TURN_STEP);
    const l = Math.abs(long(at) - long(from)) < 0.5 ? long(from) : long(at), to = angle(from) + steps * TURN_STEP;
    const joint = plus(plus(from[0], moved(stand, at[0], from[0])), by), o = place(img);
    const end: At = [joint[0] + l * Math.cos(to), joint[1] + l * Math.sin(to)];
    for (const { x, y, hex } of laidImage(img, less(painted[0], o), less(painted[1], o), joint, end, mirror)) put(x, y, hex, img, far);
  };
  /** A leg and its paw, which goes with the foot and stays flat on the ground. */
  const leg = (kind: 'hind' | 'front', side: 0 | 1) => {
    if (clip === 'lie' || (clip === 'sit' && kind === 'hind')) return;
    const far = side === 1 && !headOn, mirror = side === 1 && headOn, from = stand[kind][side], at = now[kind][side];
    turn(find(kind), stand[kind][0], from, at, { far, mirror });
    const by = whole(less(at[1], from[1]));
    // The far paw is the near one's, as far off as the legs stand apart.
    move(find(`${kind}paw`), mirror || !far ? by : plus(by, whole(less(from[1], stand[kind][0][1]))), { far, mirror });
  };
  const dip: At = [0, now.dip ? 1 : 0];
  const ear = (side: 0 | 1) => {
    if (clip === 'eat') return;
    const mirror = side === 1 && headOn;
    turn(find(side && !mirror ? 'earfar' : 'ear'), stand.ears[mirror ? 0 : side], stand.ears[side], now.ears[side], { by: dip, mirror });
  };
  // Head on, the two of a pair are as near as each other: both are laid with the near one.
  const pair = (lay: (side: 0 | 1) => void) => ({ far: () => { if (!headOn) lay(1); }, near: () => { if (headOn) lay(1); lay(0); } });
  const hind = pair((side) => leg('hind', side)), front = pair((side) => leg('front', side)), ears = pair(ear);
  const lay: Record<Layer, () => void> = {
    tail: () => turn(find('tail'), stand.tail, stand.tail, now.tail),
    body: () => move(body, whole(less(now.body, rest.body))),
    head: () => (clip === 'eat'
      ? move(find('head-eat'), plus(moved(rest, now.head, rest.head), [0, now.nod - rest.nod >= NOD ? 1 : 0]))
      : move(find('head'), plus(moved(stand, now.head, stand.head), dip), { frame: now.blink ? 1 : 0 })),
    hind: hind.near, hindFar: hind.far, front: front.near, frontFar: front.far, ear: ears.near, earFar: ears.far,
  };
  for (const layer of layersOf(view, clip)) lay[layer]();
  return out;
}
