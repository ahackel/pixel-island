import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Animal, ANIMAL_H, ANIMAL_W, animalBones, CLIP_IDS, CLIPS, drawAnimal } from '@pixel/engine/animals/animal.ts';
import { spriteAnimal } from '@pixel/engine/animals/animal-sprites.ts';
import { sheet } from '@pixel/engine/core/images.ts';
import { BODY_WINDOW, FACING_VIEWS, type Facing } from '@pixel/engine/core/puppet.ts';
import { animalClip, animalFigure, imageInClip } from '../engine/tools/images/animal-figure.ts';
import animals from './content/images/animals.png?sheet';
import { animalOf } from './dog.ts';

const { images } = sheet('animals', null, animals);
const dog: Animal = animalOf('dog');
const VIEWS = [0, 3, 4, 6, 7] as const;
/** The lowest row painted. */
const lowest = (s: { pixels: (string | null)[] }) => s.pixels.reduce((low, hex, i) => (hex ? Math.floor(i / ANIMAL_W) : low), -1);

test('the dog has every part painted in every view', () => {
  const parts = ['body', 'body-sit', 'body-lie', 'body-eat', 'head', 'head-eat', 'ear', 'tail', 'hind', 'hindpaw', 'front', 'frontpaw'];
  const missing = VIEWS.flatMap((v) => [...parts, ...(v === 4 || v === 6 ? [] : ['earfar'])].map((p) => `dog-${p}-${v}`)).filter((n) => !images[n]);
  assert.deepEqual(missing, []);
  assert.deepEqual(VIEWS.filter((v) => images[`dog-head-${v}`].frames !== 2), [], 'a head without its blink');
});

test('every frame of the dog is drawn from its sprites, on the canvas and with its feet on the ground', () => {
  for (const view of VIEWS) for (const clip of CLIP_IDS) for (let n = 0; n < CLIPS[clip].frames; n++) {
    const s = spriteAnimal(dog, clip, n, view), what = `${clip} ${n}, view ${view}`;
    assert(s, what);
    const low = lowest(s), drawn = lowest(drawAnimal(dog, clip, n, view).sprite);
    // Within what a painter may add under a paw and rounding: a part gone astray is farther off.
    assert(low < ANIMAL_H - 1 && Math.abs(low - drawn) <= 3, `${what}: lowest row ${low}, the drawn dog's ${drawn}`);
  }
});

test('an animal without sprites is left to be drawn', () => {
  assert.equal(spriteAnimal(animalOf('cat'), 'idle', 0, 7), null);
  assert.equal(spriteAnimal({ ...dog, sprites: undefined }, 'idle', 0, 7), null);
});

test('the walk swings the legs of a pair against each other', () => {
  const swing = (n: number) => animalBones(dog, 'walk', n, 7).front.map(([joint, foot]) => foot[0] - joint[0]);
  for (const n of [0, 4]) { const [near, far] = swing(n); assert(near * far < 0, `frame ${n}: ${near}, ${far}`); }
});

test('the image editor shows the dog in a clip the open sprite is in, inside its window in every facing', () => {
  assert.equal(animalClip('dog-head-7', images, 'run'), 'run');
  assert.equal(animalClip('dog-head-7', images, 'eat'), 'walk', 'eating has a head of its own');
  assert.equal(animalClip('dog-body-sit-7', images, 'run'), 'sit');
  assert.equal(imageInClip('dog-head-7', images, 'eat'), 'dog-head-eat-7');
  assert.equal(imageInClip('dog-hind-7', images, 'lie'), 'dog-body-lie-7');
  assert.equal(imageInClip('dog-body-lie-7', images, 'run'), 'dog-body-7');
  for (const clip of CLIP_IDS) {
    const fig = animalFigure(images[imageInClip('dog-body-7', images, clip)], images, clip)!;
    for (let f = 0; f < 8; f++) for (let n = 0; n < fig.frames; n++) {
      const at = fig.picture(f as Facing, n);
      let seen = 0;
      for (let y = 0; y < BODY_WINDOW.h; y++) for (let x = 0; x < BODY_WINDOW.w; x++) if (at(x, y)) seen++;
      const all = spriteAnimal(dog, clip, n, FACING_VIEWS[f as Facing].drawn)!.pixels.filter((hex) => hex).length;
      assert.equal(seen, all, `${clip} ${n}, facing ${f}: cut off by the window`);
    }
  }
});
