// What the engine's scene editor shows of the islands' stories (engine/tools/scene/story-hook.ts): the quests, what stands
// at the markers as each one starts, drawn as the game draws it, and what uses a marker. The editor finds this file by its place.
import { lookOf } from '@pixel/engine/character/character.ts';
import type { Facing } from '@pixel/engine/core/puppet.ts';
import { turnFacing } from '@pixel/engine/core/puppet.ts';
import { Actor } from '@pixel/engine/world/actor.ts';
import { markerOf, type Marker } from '@pixel/engine/world/scene.ts';
import { standingHeight } from '@pixel/engine/world/terrain.ts';
import type { Thing, World } from '@pixel/engine/world/world.ts';
import type { SceneStory } from '@pixel/tools/scene/story-hook.ts';
import { animalOf } from '../dog.ts';
import { t } from '../i18n.ts';
import { SCENE_OF } from '../islands.ts';
import { PEOPLE } from '../people.ts';
import { LYING } from '../pictures.ts';
import { thingOf } from '../rows.ts';
import { mouthFace, type SpotDef } from '../spots.ts';
import { alwaysAt, laidAt, spotsAt, storyOf, usesOf } from '../story-view.ts';
import { mouthThing, spotThing } from '../things.ts';

/** Each spot's person and animal, kept, so their pictures are made once. */
const folk = new Map<string, { actor: Actor; facing: Facing }>();
const animals = new Map<string, Parameters<World['animalSprite']>[0]>();

/** What a spot shows at its marker; null for one that does not show (something buried). */
function spotAt({ id, look, person, animal }: SpotDef, m: Marker, world: World, ms: number): Thing | null {
  if (person) {
    let p = folk.get(id);
    if (!p) {
      const actor = new Actor(lookOf(PEOPLE[person]), m);
      folk.set(id, (p = { actor, facing: actor.facing }));
    }
    Object.assign(p.actor, world.toView(m), { facing: turnFacing(p.facing, 2 * world.rot) });
    return p.actor.thing(world, ms);
  }
  if (animal) {
    const placed = animals.get(id) ?? { name: animal, animal: animalOf(animal), i: m.i, j: m.j, facing: 0 };
    animals.set(id, placed);
    return world.animalSprite(Object.assign(placed, { i: m.i, j: m.j }), 0, ms);
  }
  return look ? spotThing(look, world.toView(m), world) : null;
}
/** A thing a quest lays, lying at its marker. */
function laid(item: string, m: Marker, world: World): Thing {
  const { i, j } = world.toView(m);
  return (item in LYING ? LYING[item as keyof typeof LYING] : thingOf(item))({ i, j, level: standingHeight(world.map, i, j) });
}

export default {
  story(scene) {
    const b = storyOf(scene);
    return b && { id: b.id, steps: b.quests.map((q) => ({ name: q.id, words: t(q.thought) })) };
  },
  things(world, scene, step, ms) {
    const b = storyOf(scene);
    if (!b) return [];
    const at = (name: string, make: (m: Marker) => Thing | null) => {
      const marker = markerOf(world.scene, name);
      const thing = marker && make(marker);
      return marker && thing ? [{ marker, thing }] : [];
    };
    return [
      // The dog's cave's mouth, which the game draws by itself.
      ...(scene === SCENE_OF.rocky ? at('caveMouth', (m) => { const f = world.toView(mouthFace(m)); return mouthThing({ ...f, level: standingHeight(world.map, f.i, f.j) }); }) : []),
      ...(step === null ? alwaysAt(b, scene) : spotsAt(b, scene, step)).flatMap((s) => at(s.at, (m) => spotAt(s, m, world, ms))),
      ...(step === null ? [] : laidAt(b, scene, step)).flatMap((l) => at(l.at, (m) => laid(l.item, m, world))),
    ];
  },
  uses: usesOf,
} satisfies SceneStory;
