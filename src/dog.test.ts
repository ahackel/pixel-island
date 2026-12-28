import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLIPS, type ClipId } from '@pixel/engine/animals/animal.ts';
import type { Herd } from '@pixel/engine/world/herd.ts';
import { dogOf } from './dog.ts';
import type { Play } from './play.ts';

/** The dog behind a survivor going at `speed` for 8 s round a bend, then standing for 2 s, at an uneven 60 frames a second. */
function follow(speed: number) {
  const actor = { i: 0, j: 0, asleep: false };
  let now = { clip: 'idle' as ClipId, n: 0 };
  const world = {
    canWalk: () => true,
    animalSprite: (_: unknown, k: number, ms: number, herd: Herd) => {
      const { clip, started } = herd.poses[k];
      now = { clip, n: Math.floor(((ms - started) / 1000) * CLIPS[clip].rate) % CLIPS[clip].frames };
    },
  };
  const dog = dogOf({ world, actor } as unknown as Play);
  dog.heel();
  const shown: (typeof now & { ms: number })[] = [];
  for (let f = 0, ms = 0; ms < 10_000; f++) {
    const dt = [0.012, 0.017, 0.025][f % 3];
    ms += dt * 1000;
    if (ms < 8000) actor[ms < 5000 ? 'i' : 'j'] += speed * dt;
    dog.update(dt, ms);
    dog.thing(ms);
    shown.push({ ...now, ms });
  }
  return { shown, away: Math.hypot(actor.i - dog.at().i, actor.j - dog.at().j) };
}

for (const [clip, speed] of [['walk', 1.7], ['run', 3.6]] as const) {
  test(`following at a ${clip}, the dog goes through the whole ${clip} and does not start it over`, () => {
    const { shown, away } = follow(speed);
    const going = shown.filter((s) => s.ms > 2000 && s.ms < 8000);
    assert.deepEqual([...new Set(going.map((s) => s.clip))], [clip]);
    assert.equal(new Set(going.map((s) => s.n)).size, CLIPS[clip].frames);
    // Once the survivor stands, it comes to heel and rests.
    assert.equal(shown.at(-1)!.clip, 'idle');
    assert(away < 1.3, `${away} m away`);
  });
}
