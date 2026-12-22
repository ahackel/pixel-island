// The characters placed in a scene: an actor for each, standing where it was placed, or roaming in Play.
import { lookOf } from '../../engine/character/character.ts';
import { Actor } from '../../engine/world/actor.ts';
import type { PlacedPerson } from '../../engine/world/scene.ts';
import type { Thing } from '../../engine/world/world.ts';
import { turnFacing } from '../../engine/core/puppet.ts';
import { prefs } from './prefs.ts';
import { world } from './store.ts';

/** Each placed character is drawn by an actor of its own; in Edit it stands where it was placed. */
const extras = new WeakMap<PlacedPerson, { actor: Actor; state: PlacedPerson['state'] }>();
export function personActor(p: PlacedPerson): Actor {
  let e = extras.get(p);
  if (!e) extras.set(p, (e = { actor: new Actor(lookOf(p.state), p), state: p.state }));
  // The character was edited in the wardrobe: it keeps its place and gets the new look.
  else if (e.state !== p.state) { e.actor.setLook(lookOf(p.state)); e.state = p.state; }
  return e.actor;
}
/** Puts a character's actor back where and as it was placed (in the edited world, or another scene's on the desk). */
export function standAtHome(p: PlacedPerson, w = world): Actor {
  const a = personActor(p);
  a.frozen = p.pose ?? null;
  Object.assign(a, w.toView(p));
  a.facing = turnFacing(0, 2 * (p.turn + prefs.rot));
  a.heading = (p.turn + prefs.rot) * (Math.PI / 2);
  return a;
}
export function personThing(p: PlacedPerson, ms: number, w = world): Thing {
  return (prefs.mode === 'play' && w === world ? personActor(p) : standAtHome(p, w)).thing(w, ms);
}

/**
 * In Play the characters roam as the animals do: rest a while, then walk to a spot near where they
 * were placed. Home and target are in scene coordinates, so turning the view does not move them.
 */
const ROAM = { far: 2.5, rest: [3, 9] };
export const roaming = new Map<PlacedPerson, { target: { i: number; j: number } | null; until: number }>();
export function roam(dt: number, ms: number): void {
  for (const p of world.scene.people) {
    const a = personActor(p);
    a.frozen = p.pose ?? null;
    // A prop stays where it is.
    if (p.pose) continue;
    let r = roaming.get(p);
    if (!r) roaming.set(p, (r = { target: null, until: ms + ROAM.rest[0] * 1000 * Math.random() }));
    if (!r.target && ms >= r.until) {
      const angle = Math.random() * Math.PI * 2;
      const far = ROAM.far * Math.sqrt(Math.random());
      r.target = { i: p.i + Math.cos(angle) * far, j: p.j + Math.sin(angle) * far };
    }
    let di = 0, dj = 0;
    if (r.target) {
      const v = world.toView(r.target);
      di = v.i - a.i;
      dj = v.j - a.j;
    }
    const before = [a.i, a.j];
    a.update(world, dt, di, dj, false, ms);
    // Arrived, or the way is blocked: rest.
    if (r.target && (Math.hypot(di, dj) < 0.08 || (before[0] === a.i && before[1] === a.j))) {
      r.target = null;
      r.until = ms + (ROAM.rest[0] + Math.random() * (ROAM.rest[1] - ROAM.rest[0])) * 1000;
    }
  }
}
