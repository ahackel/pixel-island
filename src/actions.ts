// What the survivor does with what they come up to: picking things up, the rules of content/interactions.json, chests, spearing
// and grabbing, felling, building.
import { PALETTE } from '@pixel/engine/core/palette.ts';
import { scare, type Crab } from '@pixel/engine/world/crab.ts';
import type { PlacedDecor } from '@pixel/engine/world/decor.ts';
import { openFrames, type PlacedItem } from '@pixel/engine/world/props.ts';
import type { SceneDoor } from '@pixel/engine/world/ways.ts';
import type { World } from '@pixel/engine/world/world.ts';
import { byHut, hutOf, isTall, wantsFire } from './camp.ts';
import { BUILDS, FISH_ITEMS, hasRoom, isLoose, takeFrom, takeOne, type BagItem, type BuildKind, type Place } from './crafts.ts';
import { writeDown } from './players.ts';
import { run, type Doer, type Handler } from './effects.ts';
import { Burst } from './fire.ts';
import { ruleFor, type Paw, type Rule, type StaticCondition, type Target } from './interactions.ts';
import { chestKey, takeFromChest } from './places.ts';
import type { Play, Spot } from './play.ts';
import type { Game, Lying } from './save.ts';
import { buildSpot, lay, layStones, placeOf, spotNear, spotsNear, washUp, type Around, type Shore } from './shore.ts';
import type { Quest } from './quests.ts';
import { holdsNow, named, type SpotDef } from './spots.ts';
import type { Travel } from './travel.ts';

/** How near a fish must swim to be speared, in metres. */
export const SPEAR_REACH = 1.8;
/** How near a crab must be to grab it by hand, and how often that works. */
const GRAB_REACH = 1.4;
const GRAB_LUCK = 0.25;
/** How long a chest's lid stays in each of its frames as it opens. */
const LID_MS = 150;

/** What the survivor was sent to, done once there (`arrive`). */
export type Pick = { crab: Crab } | { item: PlacedItem } | { stump: true } | { loose: Lying } | { palm: number } | { hat: true } | { blanket: true } | { campfire: Game['fires'][number] } | { torch: PlacedDecor } | { chest: PlacedItem } | { way: PlacedItem } | { door: SceneDoor } | { spot: Placed };
/** A spot (spots.ts) where it stands in its scene. */
export interface Placed extends Spot { def: SpotDef }
/** What a rule may act on: a crate, a palm's index, wood on the ground, a spot, or nothing (the stump). */
type Subject = Placed | PlacedItem | number | Lying | Game['fires'][number] | null;

/** What the actions need of the game besides what all its parts share. */
export interface ActionHooks {
  isle: Shore;
  palms: Shore['palms'];
  /** The crabs out today: one caught is taken out of the list. */
  crabs: Crab[];
  rules: readonly Rule[];
  quests: readonly Quest[];
  travel: { takeWay: Travel['takeWay']; atDoor: Travel['atDoor'] };
  luck: () => number;
  /** Not paused, asleep or sailing off. */
  canAct: () => boolean;
  onIsland: () => boolean;
  around: (at: Spot, near?: number, mark?: string) => Around | undefined;
  /** The palm is seen to fall. */
  falls: (k: number) => void;
  /** The hat is on the head again. */
  hatOn: () => void;
  burst: (b: Burst) => void;
  /** The storm's lightning strikes as soon as it may. */
  strikeSoon: () => void;
  /** Opens a dialogue, by its id. */
  talk: (id: string) => void;
  /** The survivor runs back the way they came. */
  flee: () => void;
  /** On the blanket: asks how long to rest. */
  lieDown: () => void;
  /** At a campfire with nothing to do to it: sits down there. */
  sitDown: () => void;
  /** At the tree stump, or a pot over a fire: things are made there. */
  craft: (place: Place, at: Spot) => void;
  /** The island's story is over. */
  finish: () => void;
}

export type Actions = ReturnType<typeof actionsOf>;

export function actionsOf(p: Play, o: ActionHooks) {
  const { actor, island, think, reach, hold, showBag } = p;
  const { isle, crabs } = o;

  /** Chests opening, and when they began to: the lid swings up a frame at a time. */
  const opening = new Map<PlacedItem, number>();
  /** Swings the lids of the chests opening as far as they are at `ms`. */
  function swingLids(ms: number): void {
    for (const [it, t0] of opening) {
      it.open = Math.min(openFrames(it.item), 1 + Math.floor((ms - t0) / LID_MS));
      if (it.open >= openFrames(it.item)) opening.delete(it);
    }
  }
  /** Chests opened before stand open, in a world come into. */
  function standOpen(w: World): void {
    for (const it of w.scene.items) if (chestKey(it) in p.game.chests && !opening.has(it)) it.open = openFrames(it.item);
  }

  /** Opens a chest: its lid swings up, and what is in it goes into the bag as far as there is room; the rest stays for later. */
  function openChest(it: PlacedItem): void {
    const key = chestKey(it);
    const { first, took } = takeFromChest(p.game, key, it.loot);
    if (first) opening.set(it, performance.now());
    actor.emote('use', performance.now());
    showBag();
    for (const item of took) reach(`got:${item}`);
    if (p.game.chests[key].length) return think('think.full');
    think(took.length ? 'think.chestLoot' : 'think.chestEmpty');
  }

  const bagFull = (item?: BagItem) => !hasRoom(p.game.bag, item);
  /** Into the bag, reached for with the use animation, as for throwing or spearing. */
  function pocket(item: BagItem): void {
    p.game.bag.push(item);
    actor.emote('use', performance.now());
    showBag();
    reach(`got:${item}`);
  }

  /** The questions a rule's `when` and `unless` ask. */
  const IS: Record<StaticCondition, (s: Subject) => boolean> = {
    tall: (s) => isTall(o.palms[s as number]),
    byHut: (s) => byHut(s as Lying),
    wantsFire: () => wantsFire(p.game),
    potOn: (s) => !!(s as Game['fires'][number]).pot,
  };

  /** What only the game can do, for the rules' `call` effects (see interactions.ts). */
  const DO: Record<Handler, (s: Subject) => void> = {
    smashCrate: (s) => breakCrate(s as PlacedItem, true),
    priseCrate: (s) => breakCrate(s as PlacedItem, false),
    removeItem: (s) => void p.game.items.splice(p.game.items.indexOf(s as PlacedItem), 1),
    fell: (s) => fell(s as number),
    // Wood in hand held to the burning stump catches: a torch.
    lightTorch: () => {
      p.game.bag[p.game.bag.indexOf('wood')] = 'fire';
      hold('fire');
    },
    // The torch in hand lights wood where it lies: a campfire.
    lightFire: (s) => {
      const at = s as Lying;
      p.game.lying = p.game.lying.filter((l) => l !== at);
      p.game.fires.push({ i: at.i, j: at.j });
      p.game.bag.splice(p.game.bag.indexOf('fire'), 1);
      hold(null);
    },
    craft: (s) => o.craft('stump', s as Placed),
    // Over a campfire the pot comes out of the bag, and stays there until it is taken off.
    cook: (s) => {
      const fire = p.game.fires.find((f) => f === s);
      if (fire && !fire.pot) {
        takeOne(p.game.bag, 'pot');
        fire.pot = true;
        if (p.hand === 'pot') hold(null);
      }
      o.craft('pot', s as Spot);
    },
  };

  const markerOf = (s: Subject) => (s && typeof s === 'object' && 'def' in s ? s.def.at : undefined);
  /** What effects do in the game (effects.ts): the same for an interaction and a quest's start. `subject`: what a rule acts on. */
  const doer = (subject: Subject = null): Doer => ({
    think,
    reach,
    // With no room for it, what is given lies beside the survivor (in a cave a rule asks for `room` first).
    give: (item) => {
      if (!bagFull(item) || !o.onIsland()) return pocket(item);
      lay(p.game, item, spotNear(isle, actor, 0.5, 0.3) ?? { i: actor.i, j: actor.j });
      think('think.dropped');
    },
    take: (name) => {
      takeOne(p.game.bag, name);
      // Used up what was in the hand: the hand is empty.
      if (p.hand && !p.game.bag.includes(p.hand)) hold(null);
      else showBag();
    },
    full: bagFull,
    call: (h) => DO[h](subject),
    weather: (kind) => void (p.game.weather = kind),
    washUp: (items, near, mark) => washUp(isle, p.game, items, o.around(actor, near, mark)),
    stones: (n, near, mark) => layStones(isle, p.game, n, o.around(actor, near, mark)),
    strike: o.strikeSoon,
    flag: (name) => {
      const f = named(name, markerOf(subject));
      if (!p.game.flags.includes(f)) p.game.flags.push(f);
    },
    talk: o.talk,
    tell: p.tell,
    note: (item) => { if (writeDown(item)) think('think.noted'); },
    // What was in hand drops back into the bag.
    scare: () => { hold(null); o.flee(); },
    end: o.finish,
  });

  /** The hand on a thing: the first rule in content/interactions.json that fits is done. False if none fits. */
  function interact(on: Target, subject: Subject, paw?: Paw): boolean {
    const spot = subject && typeof subject === 'object' && 'def' in subject ? subject.def : undefined;
    const rule = ruleFor(on, paw ?? p.hand, (c) => holdsNow(c, p.game, o.quests, spot?.at) ?? IS[c as StaticCondition](subject), o.rules, spot);
    if (rule) run(rule.do, doer(subject));
    return !!rule;
  }

  // Whatever is picked up, the survivor reaches for it.
  function arrive(pick: Pick): void {
    if ('crab' in pick) {
      const c = pick.crab;
      if (crabs.includes(c) && Math.hypot(c.i - actor.i, c.j - actor.j) <= crabReach() + 0.2) return catchCrab(c);
      return think('think.missed');
    }
    // A torch taken down off a cave wall: into the bag, and into the hand if it is empty.
    if ('torch' in pick) {
      if (!p.world.scene.decor.includes(pick.torch)) return;
      if (bagFull('fire')) return think('think.full');
      p.world.scene.decor = p.world.scene.decor.filter((d) => d !== pick.torch);
      p.game.bag.push('fire');
      actor.emote('use', performance.now());
      if (!p.hand) hold('fire');
      else showBag();
      think('think.wallTorch');
      return reach('got:fire');
    }
    if ('way' in pick) return o.travel.takeWay(pick.way);
    if ('door' in pick) return o.travel.atDoor(pick.door);
    if ('chest' in pick) return openChest(pick.chest);
    if ('spot' in pick) {
      actor.lookAt(pick.spot.i - actor.i, pick.spot.j - actor.j);
      if (interact('spot', pick.spot) && !pick.spot.def.person) actor.emote('use', performance.now());
      return;
    }
    if ('blanket' in pick) return o.lieDown();
    // The hat goes straight on the head, not into the bag.
    if ('hat' in pick) {
      p.game.hat = null;
      actor.emote('use', performance.now());
      o.hatOn();
      return think('think.hat');
    }
    // What a hand does to a crate, a palm, the burning stump or wood is in content/interactions.json.
    if ('item' in pick) return void interact('crate', pick.item);
    if ('palm' in pick) return void interact('palm', pick.palm);
    if ('campfire' in pick) {
      actor.lookAt(pick.campfire.i - actor.i, pick.campfire.j - actor.j);
      return interact('campfire', pick.campfire) ? undefined : o.sitDown();
    }
    if ('stump' in pick) return void interact('stump', null);
    if ('loose' in pick && pick.loose.item === 'wood' && interact('wood', pick.loose)) return;
    const { item } = pick.loose;
    if (bagFull(item)) return think('think.full');
    p.game.lying = p.game.lying.filter((l) => l !== pick.loose);
    pocket(item);
    // Only wood, a stone and what the sea or the crate brought are worth a thought.
    if (item === 'wood') think(!wantsFire(p.game) || p.game.struck === null ? 'think.wood' : p.game.bag.includes('fire') ? 'hint.woodByHut' : 'think.woodFire');
    else if (item === 'stone') think('think.stone');
    else if (isLoose(item)) think(`think.${item}`);
  }

  /** A thrust of the spear at a fish near enough: caught, into the bag, if there is room. */
  function spear(fish: World['fish'][number]): void {
    p.stop();
    actor.lookAt(fish.i - actor.i, fish.j - actor.j);
    actor.emote('use', performance.now());
    const caught = FISH_ITEMS[fish.kind % FISH_ITEMS.length];
    if (bagFull(caught)) return think('think.full');
    island.fish.splice(island.fish.indexOf(fish), 1);
    p.game.bag.push(caught);
    showBag();
    think('think.caught');
    reach(`got:${caught}`);
    reach('fish');
  }

  /** The campfire beside the survivor that the pot hangs over. */
  const potFire = () => p.game.fires.find((f) => f.pot && Math.hypot(f.i - actor.i, f.j - actor.j) < 2);
  function takePot(): void {
    const fire = potFire();
    if (!fire) return;
    if (bagFull('pot')) return think('think.full');
    delete fire.pot;
    pocket('pot');
  }

  const crabReach = () => (p.hand === 'spear' ? SPEAR_REACH : GRAB_REACH);

  /** A crab near enough: speared, or grabbed by hand, which mostly ends in a pinch and the crab running off. */
  function catchCrab(crab: Crab): void {
    p.stop();
    actor.lookAt(crab.i - actor.i, crab.j - actor.j);
    actor.emote('use', performance.now());
    if (bagFull('crab')) return think('think.full');
    if (p.hand !== 'spear' && o.luck() >= GRAB_LUCK) {
      scare(crab, actor);
      return think('think.pinched');
    }
    crabs.splice(crabs.indexOf(crab), 1);
    p.game.bag.push('crab');
    showBag();
    think('think.caught');
    reach('got:crab');
    reach('crab');
  }

  /** The axe prises the crate open, or a stone or the hammer smashes it to boards: rope from the ship, laid beside it. */
  function breakCrate(crate: PlacedItem, smashed: boolean): void {
    actor.emote('use', performance.now());
    p.game.items.splice(p.game.items.indexOf(crate), 1);
    const beside = () => spotNear(isle, crate, 0.4, 0.5) ?? { i: crate.i, j: crate.j };
    lay(p.game, 'rope', beside());
    // Smashed, its boards are wood to build with, and splinters fly.
    if (smashed) for (let n = 0; n < 2; n++) lay(p.game, 'wood', beside());
    const foot = p.world.screenOf(crate.i, crate.j);
    if (smashed) o.burst(new Burst({ x: foot.x, y: foot.y - 6 }, foot.y, performance.now(), [PALETTE.wood.base, PALETTE.wood.shade, PALETTE.bark.shade, PALETTE.wood.light], 24, 4));
  }

  /** The axe cuts a palm down: two logs where it stood, no more coconuts from it. Hard work. */
  function fell(k: number): void {
    actor.emote('use', performance.now());
    p.game.felled.push(k);
    o.falls(k);
    for (const at of spotsNear(isle, o.palms[k], 2, 0.3, 0.8)) {
      lay(p.game, 'log', at);
      reach('log');
    }
    p.game.energy = Math.max(0, p.game.energy - 0.08);
  }

  /** The hut or raft that could be built (or built further) right here with what is in the bag; none in the cave. */
  const buildable = (kind: BuildKind) => (o.onIsland() ? buildSpot(isle, p.game, kind, actor) : null);
  function build(kind: BuildKind): void {
    const b = buildable(kind);
    if (!b || !o.canAct()) return;
    const stage = b === 'new' ? 0 : b.stage;
    takeFrom(p.game.bag, BUILDS[kind].stages[stage]);
    if (b === 'new') p.game.builds.push({ kind, i: placeOf(isle, kind)!.i, j: placeOf(isle, kind)!.j, stage: 1 });
    else b.stage++;
    p.stop();
    actor.emote('use', performance.now());
    p.game.energy = Math.max(0, p.game.energy - 0.05);
    hold(p.hand && p.game.bag.includes(p.hand) ? p.hand : null);
    think(`think.${kind}${stage + 1}`);
    if (kind === 'hut' && hutOf(p.game)) reach('hut');
  }

  return { arrive, bagFull, build, buildable, catchCrab, crabReach, doer, interact, potFire, spear, standOpen, swingLids, takePot };
}
