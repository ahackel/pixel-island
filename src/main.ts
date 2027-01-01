// Pixel Island: days on the island, quest by quest. Tap to walk, pick up coconuts and eat them,
// watch the sun set, get tired, sleep, wake to what the sea brought: wood. Tie a stone
// to a stick for a spear, and spear the fish that swim near. On windy days crabs come out on the
// beach: speared, or grabbed by hand if lucky. A crate smashed gives rope and wood; a hut of
// wood keeps the rain and the storm off. Once lightning has burnt a palm, hold wood to its fire
// for a torch, and with the torch light wood: a campfire. A vine makes an axe, which fells palms;
// logs, rope and the cloth make a raft, and setting sail ends the island. On the rocky island the survivor cooks for a
// smuggler, frees a dog and finds the map to the next one; each island is a page of its own (voyage.ts), on a sea chart.
import './style.css';
import { lookOf, type State } from '@pixel/engine/character/character.ts';
import { characterWardrobe } from '@pixel/engine/character/wardrobe.ts';
import { characters } from './characters.ts';
import { clearGames, dressPlayer, notebook, player, playAs, writeDown } from './players.ts';
import { confirmDialog } from '@pixel/ui/components.ts';
import type { Mood } from '@pixel/engine/character/base.ts';
import { PALETTE } from '@pixel/engine/core/palette.ts';
import type { Item, Look } from '@pixel/engine/core/puppet.ts';
import { FRAMES } from '@pixel/engine/flora/flora.ts';
import { Actor } from '@pixel/engine/world/actor.ts';
import { markerOf, settingsOf, type PlacedPerson } from '@pixel/engine/world/scene.ts';
import { FACING_VIEWS, turnFacing } from '@pixel/engine/core/puppet.ts';
import { light, lightByTile, TINTS } from '@pixel/engine/world/daylight.ts';
import { flameOn } from '@pixel/engine/world/flame.ts';
import { CLEAR, flashAt, lightning, type Weather } from '@pixel/engine/world/weather.ts';
import { drift, kindFor, weatherAt } from './weather.ts';
import { aimRims } from '@pixel/engine/world/rim.ts';
import { emittersOf, halos, particleSystem, Particles, tileHalo } from '@pixel/engine/world/particles.ts';
import { heightAt, inside, isLand, standingHeight, surfaceAt, TILE_H, TILE_W } from '@pixel/engine/world/terrain.ts';
import { plantBlock, World, type Thing, type TileLamp } from '@pixel/engine/world/world.ts';
import { caveLamps as caveOwnLamps, caveThings, caveTint, dripsOn, drawBeams, drawDrips, setUpCave } from '@pixel/engine/world/cave.ts';
import { openFrames } from '@pixel/engine/world/props.ts';
import { Viewport } from '@pixel/shared/viewport.ts';
import { findPath, type Waypoint } from '@pixel/engine/world/path.ts';
import { ladderSpots, type SceneDoor } from '@pixel/engine/world/ways.ts';
import { spawnFish, swim, swimmable } from '@pixel/engine/world/fish.ts';
import { crabAt, crabThing, scare, scuttle, spawnCrab, type Crab } from '@pixel/engine/world/crab.ts';
import { cruise, finShows, finThing, sharkNear, spawnSharks } from './shark.ts';
import { chanceAt, newSeed, setChance, startOf, stateOf, stream } from './chance.ts';
import { DARK_AT, DAY_S, drain, faints, LOW, MORNING_AT, phaseAt, rested, restsAt, speedOf, SUNSET_S, wake, wakesAt, type Rest } from './clock.ts';
import { C, caps, hud, pixelButton, S, slot } from '@pixel/shared/game-ui.ts';
import { label, panel, pixelCanvas } from '@pixel/shared/pixel-ui.ts';
import { text, textWidth, wrap } from '@pixel/shared/pixel-font.ts';
import { caveScene, tutorialIsland, rockyIsland, savedScene } from './island.ts';
import { adoptGames, islandId, leftGame, loadGame, saveGame, saveLooks, type Game } from './save.ts';
import { t, type Key } from './i18n.ts';
import { idle, run } from './effects.ts';
import { hasRule, isFor, type Paw, ruleFor } from './interactions.ts';
import { advance, atNight, dayOf, KINDS, next, startProgress, waiting, type Goal, type Kind, type Progress, type Quest, type QuestIcon } from './quests.ts';
import { bundleOf, SCENE_OF } from './islands.ts';
import { DOG_FREE, doneAlready, holdsNow, overnight, spotsNow } from './spots.ts';
import { passed, storyOf } from './story-view.ts';
import { PEOPLE } from './people.ts';
import { animalOf, dogOf } from './dog.ts';
import { flockOf, gullThings } from './gulls.ts';
import { chartView, kept } from './chart.ts';
import { questLink, storyChart } from './story-chart.ts';
import { finishIsland, islandAt, islandOf, lastPlayed, pathTo, playing, savedDay } from './voyage.ts';
import { ITEMS } from './rows.ts';
import { cheatDrawer, statsOverlay } from '@pixel/shared/cheats.ts';
import { frameDone, part } from '@pixel/shared/stats.ts';
import { BUILDS, canMake, cellsOf, FOOD, hasRoom, holds, isPart, BUILD_KINDS, HUT_AT, lacking, placeHut, takeFrom, takeOne, type BagItem, type BuildKind, type Place, type Recipe } from './crafts.ts';
import { blanketThing, hatThing, hutBuilding, hutSiteThing, mouthThing, PIECE_KINDS, raftAfloat, raftSiteThing, raftThing, spotThing, swell } from './things.ts';
import { dropCoconuts, headSide, lacksAt, lay, layStones, morningGifts, placeOf, spotsNear, topUpStones, washedUp, washUp, washWood, type Around, type Shore } from './shore.ts';
import { eyesIn } from './wild.ts';
import { reactions, type Reaction } from './react.ts';
import { SetSail } from './sail.ts';
import { drawFarLight, farLight } from './far-light.ts';
import { hintNow, stepsOf } from './hints.ts';
import { prefs } from './prefs.ts';
import { BLANKET, burning, burnPalm, canSail, fireNear, hutOpen, isTall, onBlanket, sheltered, sleepRefused, stormWakes, wantsFire, type HutOpen } from './camp.ts';
import { WallFade } from '@pixel/engine/world/wall-fade.ts';
import type { Building } from '@pixel/engine/world/building/building.ts';
import { passable as canPass } from './places.ts';
import { bagView } from './bag-ui.ts';
import { craftView } from './craft-ui.ts';
import { menuView, wordButton } from './menu.ts';
import { BAG_PICTURES, heldThing, LYING, lyingAt, PICK_NEAR, questPicture } from './pictures.ts';
import { flight, landed, landing, type Thrown } from './throw.ts';
import { drawFace, FACE, isHint, talkView } from './talk.ts';
import { optionsOf, withoutQuest } from './options.ts';
import { actionsOf, SPEAR_REACH, type Pick, type Placed } from './actions.ts';
import { travelOf } from './travel.ts';
import type { Play } from './play.ts';
import { BACK, keepMoment, momentText, readMoment, takeMoment } from './moment.ts';
import { setReturn } from '@pixel/shared/return.ts';
import { asSeen, nightfall, tintAt, weatherLight } from './sky.ts';
import { breakOf, Burst, campfireThings, cutStump, Fall, flameThing, Strike, stumpThings } from './fire.ts';

adoptGames(t('who.default'));
clearGames();

/** The debug options in the address (options.ts); a tryout ends when a new game is started from the menu. */
// Which island's story is played: the one the address names (`?island=`, or its path, /rocky-island), else the one played last; a scene tried out has the story it is part of, or else the tutorial's.
const first = optionsOf(location.search, []);
const bundle = bundleOf(first.island ?? (first.scene ? storyOf(first.scene)?.id ?? 'tutorial' : islandAt(location.pathname)?.id ?? lastPlayed()));
const opts = optionsOf(location.search, bundle.quests.map((q) => q.id));
/** Starting over from the menu is a real game: the first quest, saved, and the tryout's `?quest` gone from the address. The first start is the tryout itself. */
function endTryout(): void {
  if (!opts.tryout || !started) return;
  opts.tryout = false;
  opts.startQuest = 0;
  history.replaceState(null, '', location.pathname + withoutQuest(location.search));
}
/** The saved scene `?scene=` names, if there is one by that name. */
const SCENE_NAMED = opts.scene ? savedScene(opts.scene) : null;
/** Whether it is one of the story's own, played with all that stands in it: the island itself, or a cave of it to start in. */
const inStory = !!SCENE_NAMED && storyOf(opts.scene!) === bundle, startsIn = inStory && opts.scene !== SCENE_OF[bundle.id];
/** Else it is played bare, as the island. */
const SCENE_TRY = inStory ? null : SCENE_NAMED;
/** Whether this game is the real, saved one: not a tryout, a look into the cave or a saved scene. */
const saves = () => !opts.tryout && !opts.cave && !SCENE_NAMED;
if (saves()) playing(bundle.id);
/** How near the survivor must come to pick something up, in metres. */
const REACH = 0.7;
const FADE = { out: 1200, hold: 1000, in: 1200 };
/** How many fish swim round the island; the ones caught are back by the next morning. */
const FISH_COUNT = 14;
/** How many sharks cruise the deep water, and how near one has to pass for the survivor in the water to see it. */
const SHARK_COUNT = 4;
/** How much slower fish swim at night. */
const FISH_DOZE = 0.65;
const SHARK_SEEN = 5;
/** How many crabs come out on a windy day, and as many again in the night. */
const CRAB_NIGHT = 5;

// ------------------------------------------------------------------ the world

const rocky = bundle.id === 'rocky' ? rockyIsland() : null;
const islandScene = rocky?.scene ?? SCENE_TRY ?? tutorialIsland();
/** The island; everything of the island's own (its fish, palms, crabs and hut) lives here, wherever the survivor is. */
const island = new World(islandScene);
island.pieceKinds = PIECE_KINDS;
// What the scene has standing in it (ways to other scenes, furniture); loose items are the game's (see `game.items`).
island.fixed = islandScene.items;
// A scene tried on its own that is a cave (`?scene=`) needs its rock walls.
if (islandScene.cave) setUpCave(island);
/** The caves in the island with their mouths, worlds of their own with nothing beyond their rock: walked into at the mouth, out at the daylight. */
const mouths = (rocky?.mouths ?? []).map((m) => {
  const c = caveScene(m.cave);
  const w = new World(c.scene);
  setUpCave(w);
  return { ...m, ...c, world: w, open: () => !m.flag || game.flags.includes(m.flag) };
});
/** The first of them, which the CAVE cheat and `?cave` lead into. */
const cave = mouths.at(0);
/** The scene and world the survivor is in: the island, or the cave. */
let scene = islandScene;
let world = island;
/** Whether the survivor is in a cave (the rocky island's, one a way led to, or a cave tried on its own): drawn and lit as one. */
const inCave = () => !!world.scene.cave;
/** Whether the scene the survivor is in is dark but where its lights reach (a cave's settings, see `SceneSettings.light`). */
const inDark = () => settingsOf(world.scene).light === 'dark';
/** Whether the survivor is on the island's open ground, where the island's own things (hut, fires, crabs, palms, bag drops) are. */
const onIsland = () => world === island && !inCave();
// The hut and its blanket stand at the island scene's `hut` marker (before the save is read: a hut in it stands there).
const hutMarker = markerOf(islandScene, 'hut');
if (hutMarker) placeHut(hutMarker);
/** Every palm, by the index the save uses; one cut down stays as its stump; and the other plants, which only stand there. */
const palms = islandScene.plants.filter((q) => q.plant.startsWith('plant-palms-'));
const greens = islandScene.plants.filter((q) => !palms.includes(q));
/** Those thick enough for something to hide in. */
const thickets = greens.filter((q) => /^plant-(jungle-|grass-[14])/.test(q.plant));
/** The island's fingerprint, kept in the save, so a save of another island (one edited since) is not loaded onto this one. */
const ISLAND_ID = islandId(islandScene.levels, palms);
/** The moment the game was left at for the editor, when F2 there came back to it (moment.ts). */
const back = import.meta.env.DEV ? readMoment(takeMoment(), islandScene, palms, (g) => leftGame(g, scene.w, palms.length, bundle.id)) : null;
if (import.meta.env.DEV) {
  setReturn(null);
  if (location.hash === BACK) history.replaceState(null, '', location.pathname + location.search);
}
const saved = back ? back.game : opts.fresh || !saves() ? null : loadGame(scene.w, palms.length, ISLAND_ID, bundle.id);
/**
 * What is left to chance in play comes from one seed, in a stream for each part of the game (chance.ts): where the sea
 * leaves things that have no marker, the fish, sharks and crabs, and a grab's luck. A new game's seed is `?seed=`, else
 * a new one; it is kept in the save, with where each stream had got to, so a loaded game goes on the same way every
 * time (an older save without one gets a new seed). With the same seed and the same moves a game plays out the same
 * (the playthrough relies on it).
 */
const SEED = saved?.seed ?? opts.seed ?? newSeed();
const chance = chanceAt(saved?.seed !== undefined && saved.chance ? saved.chance : startOf(SEED));
const shoreRandom = chance.shore;
const fishRandom = chance.fish;
const luck = chance.luck;
island.fish = spawnFish(island.floor, FISH_COUNT, fishRandom);
/** The sharks out in the deep water: never caught, never gone, the reason there is no swimming away. */
const sharks = spawnSharks(island.floor, SHARK_COUNT, fishRandom);
// The palms first, so a palm's number is its place among the plants drawn. One cut down leaves its stump, in the way as the trunk was.
islandScene.plants = [...palms, ...greens];
/** The crabs out today, and how many have come out so far; all gone by the next morning. */
const crabs: Crab[] = [];
let crabsOut = 0;
/** Seconds until the next one comes: never so long that the shore seems empty. */
let crabIn = 0;
const CRAB_EVERY = [4, 12] as const;
/** When the island was left behind, which ends the game: the fade starts then. Infinity while the raft is still on its way out. */
let ended: number | null = null;
/** The raft's way out, once under way. */
let sailing: SetSail | null = null;

/** The survivor as the wardrobe first shows them: the project's, with no spear, which they must make. */
const firstWho = (): State => {
  const who = structuredClone(PEOPLE.survivor);
  who.worn.tool = null;
  return who;
};

/** Turns the survivor so that, lying down, the head is on the dry side (see `headSide`). */
function faceToLie(): void {
  // Facing 0 lies with the head to the left, 1 to the right (the engine mirrors facings 1, 2, 5 and 6).
  const right = headSide(dry, actor) === 1;
  actor.facing = right ? 1 : 0;
  actor.lookAt(right ? 0 : 1, right ? 1 : 0);
}

/**
 * Where a quest's wash-up or stones go: at the island scene's marker `mark` if it is named (and the scene has it), else
 * within `near` metres of the survivor at `at`, else anywhere on the beach.
 */
function around(at: { i: number; j: number }, near?: number, mark?: string): Around | undefined {
  const m = mark ? markerOf(islandScene, mark) : undefined;
  if (mark && !m) console.warn(`No marker "${mark}" in the island's scene: laid anywhere on the beach.`);
  return m ? { marker: m } : near ? { at, within: near } : undefined;
}

/** What a quest leaves behind, for a game that begins after it: what the survivor has (`Quest.skip`), no longer lying about, and what its goal made or broke. */
function skipped(g: Game, q: Quest): void {
  for (const e of q.skip ?? []) {
    const k = g.lying.findIndex((l) => l.item === ('give' in e ? e.give : 'take' in e ? e.take : null));
    if (k >= 0) g.lying.splice(k, 1);
  }
  passed(g, q, (it) => lay(g, it, g.at));
  if (q.goal === 'open') for (let k = g.items.length; k--;) if (g.items[k].item === 'crate') g.items.splice(k, 1);
  if (q.goal === 'hut') g.builds = [...g.builds.filter((b) => b.kind !== 'hut'), { kind: 'hut', ...HUT_AT, stage: BUILDS.hut.stages.length }];
  if (['campfire', 'made:fishSoup'].includes(q.goal) && !g.fires.length) g.fires.push(...spotsNear(isle, HUT_AT, 1, 2, 0.8));
}

function newGame(who = firstWho(), seed = SEED): Game {
  // Washed ashore along the water's edge, the hat on the sand beyond their head (shore.ts).
  const { at, hat } = washedUp(isle, scene.spawn, dry, !!who.worn.hat);
  const quest: Progress = { ...startProgress(), quest: opts.startQuest };
  const g: Game = {
    day: dayOf(bundle.quests, opts.startQuest), hunger: 0.5, energy: 1, bag: [], items: [], chests: {}, doors: {}, struck: null, fires: [], lying: [], felled: [],
    builds: [], at, hat, who, quest, story: bundle.id, weather: kindFor(bundle.quests, opts.startQuest, dayOf(bundle.quests, opts.startQuest)), seed, flags: [],
  };
  if (opts.cave || startsIn) g.bag.push('lantern');
  // The island starts with two coconuts lying about.
  for (let n = 0; n < 2; n++) dropCoconuts(isle, g);
  washWood(isle, g);
  washWood(isle, g);
  // What the quests so far brought (in a tryout, all those before the one it starts at): their start effects, as far as
  // they lie on the island; a strike before then has burnt its palm.
  for (let k = 0; k <= opts.startQuest; k++) {
    run(bundle.quests[k].start ?? [], { ...idle, washUp: (items, near, mark) => washUp(isle, g, items, around(at, near, mark)), stones: (n, near, mark) => layStones(isle, g, n, around(at, near, mark)), strike: () => { if (k < opts.startQuest) burnPalm(isle, g, at); }, flag: (f) => void g.flags.push(f) });
    if (k < opts.startQuest) skipped(g, bundle.quests[k]);
  }
  return g;
}

/** Whether a spot is on land, above the water (off the map is sea). */
const dry = (p: { i: number; j: number }) => isLand(world.map, Math.floor(p.i), Math.floor(p.j));

const beach: { i: number; j: number }[] = [];
for (let j = 0; j < scene.h; j++) for (let i = 0; i < scene.w; i++) if (surfaceAt(world.map, i, j) === 'beach') beach.push({ i: i + 0.5, j: j + 0.5 });
/** The island's ground for the rules in shore.ts. */
const isle: Shore = {
  beach,
  palms,
  // The tree stump too: nothing is washed up inside it.
  rocks: [...greens.map((q) => ({ i: q.i, j: q.j, r: plantBlock(q) })), ...islandScene.markers?.filter((m) => m.name === 'treeStump').map((m) => ({ i: m.i, j: m.j, r: 0.7 })) ?? []],
  markers: islandScene.markers,
  dry: (p) => isLand(island.map, Math.floor(p.i), Math.floor(p.j)),
  aboveWater: (p) => heightAt(island.map, p.i, p.j) > island.water + 0.1,
  surface: (p) => surfaceAt(island.map, Math.floor(p.i), Math.floor(p.j)),
  random: shoreRandom,
};
let game = saved ?? newGame();
// A raft begun before it had a place of its own is moved there.
for (const b of game.builds) if (b.kind === 'raft') Object.assign(b, { i: placeOf(isle, 'raft')?.i ?? b.i, j: placeOf(isle, 'raft')?.j ?? b.j });
// Saves from before doors kept them have none opened.
game.doors ??= {};
/** Game seconds since the morning. A load starts when the game was saved: on waking, or as a quest was done; one back from the editor when it was left. */
let time = back?.time ?? saved?.time ?? 0;
world.loose = game.items;
const actor = new Actor(lookOf(game.who), game.at);
/** A character placed in a scene as a prop, held in one frame of a clip (a skeleton slumped in the cave). */
const props = new WeakMap<object, Actor>();
function propThing(p: PlacedPerson, ms: number) {
  let a = props.get(p);
  if (!a) {
    props.set(p, (a = new Actor(lookOf(p.state), p)));
    a.frozen = p.pose ?? null;
    a.facing = turnFacing(0, 2 * p.turn);
  }
  return a.thing(world, ms);
}
/** Whether the survivor is on the island: not before the first character is made. */
let present = !!saved;
/** How happy the survivor is, 0 to 1: fed and rested. Their face shows it. */
const happiness = () => game.hunger * game.energy;
const moodOf = (h: number): Mood => (h >= 0.75 ? 'happy' : h >= 0.5 ? 'smile' : h >= 0.25 ? 'neutral' : 'sad');
let mood: Mood | null = null;
/** What the survivor reacts to right now (react.ts), where it is, when they turn to it and when it is over. */
let reacting: { what: Reaction; at: { i: number; j: number } | null; until: number } | null = null;
/** What the survivor holds in their hand, out of the bag: a stick, a torch, a stone or the spear. */
let hand: BagItem | null = null;
/** A thing dragged out of the bag and held over the survivor: they try it in their hand. */
let trying: BagItem | null = null;
/** Draws the survivor with the face their happiness gives, when it changes. */
function feel(): void {
  const next = moodOf(happiness());
  if (next === mood) return;
  mood = next;
  dress();
}
/** The thing in the survivor's hand as it is held, if any. */
let held: Item | null = null;
/** The survivor's look: their face, and in hand whatever they took out of the bag (`heldThing`). */
function dress(): void {
  const inHand = trying ?? hand;
  held = inHand && heldThing(inHand);
  const m = reacting?.what.face ?? mood ?? 'happy';
  // Kept per face and held thing, so a look the actor has drawn already is taken again.
  let byMood = looks.get(held);
  if (!byMood) looks.set(held, (byMood = new Map()));
  let look = byMood.get(m);
  if (!look) {
    look = lookOf({ ...game.who, mood: m });
    look.items = [...look.items.filter((it) => it.slot !== 'tool' && !(it.slot === 'hat' && game.hat)), ...(held ? [held] : [])];
    byMood.set(m, look);
  }
  actor.setLook(look);
  drawPortrait();
}
const looks = new Map<Item | null, Map<Mood, Look>>();
/** The survivor's face, their mood on it, as the button at the top left that opens the wardrobe. */
const portrait = Object.assign(document.createElement('button'), { className: 'pbtn' });
function drawPortrait(): void {
  // As tall as the bars beside it.
  const w = FACE + 6, h = 31, { canvas, ctx } = pixelCanvas(w, h + 1, S);
  panel(ctx, 0, 0, w, h, C.paper, C.shadow);
  drawFace(actor)(ctx, 3, 5);
  portrait.replaceChildren(canvas);
}
feel();
/** A minute with nothing to do and the survivor sits down; any tap gets them up. */
actor.sitAfter = 60_000;

// ------------------------------------------------------------------ pictures

/** Where something lies on the island's ground, its height there worked out once for each spot object (they never move). */
const groundSpots = new WeakMap<object, Thing['spot']>();
function groundSpot(p: { i: number; j: number }): Thing['spot'] {
  let s = groundSpots.get(p);
  if (!s) groundSpots.set(p, (s = { i: p.i, j: p.j, level: standingHeight(island.map, p.i, p.j) }));
  return s;
}
/** The hut's marked place, drawn where the blanket lies, under it. */
const SITE_AT = { ...HUT_AT };
/** And the raft's, by the water. */
const RAFT_SITE = placeOf(isle, 'raft');
/** A thing lying still on the island's ground (a coconut, the blanket, the hat), made once for each spot object, not every frame. */
const stillThings = new WeakMap<object, Thing>();
function still(p: { i: number; j: number }, make: (spot: Thing['spot']) => Thing): Thing {
  let t = stillThings.get(p);
  if (!t) stillThings.set(p, (t = make(groundSpot(p))));
  return t;
}

// ------------------------------------------------------------------ page

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => Object.assign(document.createElement(tag), { className: cls });
// The page is set every frame: each write is made only when it changes something, so the browser is not made to work
// the page out again for nothing.
const setHidden = (e: HTMLElement, hidden: boolean) => { if (e.hidden !== hidden) e.hidden = hidden; };
const setAttr = (e: HTMLElement, name: string, value: string) => { if (e.getAttribute(name) !== value) e.setAttribute(name, value); };
const styled = new WeakMap<HTMLElement, Record<string, string>>();
function setStyle(e: HTMLElement, name: 'opacity' | 'transform', value: string): void {
  let set = styled.get(e);
  if (!set) styled.set(e, (set = {}));
  if (set[name] === value) return;
  set[name] = value;
  e.style[name] = value;
}
const app = document.getElementById('app')!;

/** Where the survivor is going: waypoints round what is in the way (ladders climbed on the way), the last one the goal. */
let target: { way: Waypoint[]; run: boolean; pick?: Pick; replans?: number } | null = null;
/** How often a way that stalls is planned again from where the survivor stands before it is given up. */
const REPLANS = 3;
/** The doors a way may go through: closed ones, which the survivor opens on the way, and locked ones while a key is in the bag. */
const passable = (d: SceneDoor) => canPass(d.state, game.bag);
function goTo(at: { i: number; j: number } | { i: number; j: number }[], run: boolean, pick?: Pick): void {
  const way = findPath(world, actor, at, passable);
  target = way.length ? { way, run, pick } : null;
  // Being sent somewhere gets the survivor up; eating or picking something out of the bag does not.
  if (target) actor.rouse(performance.now());
}

const view = new Viewport({ zoom: 4, min: 2, max: 6, press: (p, start, shift) => { if (start) { if (craftUi.at() && workAt && near(p, workAt, 10, 7)) return; bagUi.open(false); } press(p, start, shift); } });
app.append(view.el);

const status = hud({ hunger: t('hunger'), energy: t('energy') });
const hudBox = el('div', 'hud');
/** The current quest's picture beside the bars; a tap says it again. */
/** When the quest's picture was last pressed, and how long a second press after it asks for a hint. */
let questAsked = -Infinity;
const HINT_AGAIN_MS = 20_000;
const questButton = el('button', 'pbtn quest');
questButton.addEventListener('click', (e) => {
  e.stopPropagation();
  if (paused || sleeping) return;
  // What it is about; a second press soon after, what to do next.
  const hint = performance.now() - questAsked < HINT_AGAIN_MS ? hintNow(game, bundle.quests, nightfall(time) >= 1) : null;
  questAsked = hint ? -Infinity : performance.now();
  think(hint ?? questThought());
});
portrait.title = portrait.ariaLabel = t('dress');
portrait.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!paused && !sleeping && !ended && !telling() && !travel.warping()) openWardrobe();
});
hudBox.append(portrait, status.canvas, questButton);

const buttons = el('div', 'buttons');
const sleepButton = pixelButton(t('sleep'), { icon: 'moon', words: t('sleep'), dark: true }, () => askRest());
const buildButtons = Object.fromEntries(BUILD_KINDS.map((k) => [k, wordButton(`build.${k}`, () => build(k))])) as Record<BuildKind, HTMLButtonElement>;
const sailButton = wordButton('setSail', () => setSail());
// The view's buttons top right; what the survivor can do now (sleep, build, set sail) above the bag, where long words
// have room and never run into the day and bars.
buttons.append(
  pixelButton(t('menu'), { icon: 'menu' }, () => setPaused(true)),
);
const actions = el('div', 'actions');
const potButton = wordButton('act.takePot', () => { if (!paused && !sleeping) acts.takePot(); });
actions.append(...Object.values(buildButtons), sailButton, sleepButton, potButton);
// What the thing in hand is for, by a tap instead of a drag: with them, right over the bag it was picked in.
const eatButton = wordButton('act.eat', () => { if (hand && !paused && !sleeping) eat(hand); });
const putButton = wordButton('act.putDown', () => putAhead());
actions.append(eatButton, putButton);

function hold(item: BagItem | null): void {
  hand = item;
  dress();
  showBag();
}
const craftUi = craftView({
  words: { make: { stump: t('act.craft'), pot: t('act.cook') }, back: t('back'), notebook: t('notebook'), empty: t('notebook.empty') },
  items: () => game.bag,
  picture: (item) => BAG_PICTURES[item],
  name: (item) => t(item),
  known: notebook,
  work: () => actor.emote('use', performance.now()),
  made: make,
  failed: (near) => think(near ? 'think.almost' : 'think.noMatch'),
  leave: () => bagUi.open(false),
  changed: () => showBag(),
});
/** The stump, kitchen or campfire where something is being made, if the survivor is still at it. */
let workAt: { i: number; j: number } | null = null;
const atWork = () => (workAt && Math.hypot(workAt.i - actor.i, workAt.j - actor.j) < 2 ? workAt : null);
/** There the bag is open, and things are laid out of it into the tray, what is in hand at once; it is over when the bag shuts. */
function craft(place: Place, at: { i: number; j: number }): void {
  workAt = at;
  bagUi.open(true);
  craftUi.open(place);
  if (hand && isPart(hand, place)) craftUi.put(hand);
  // What was laid down is in the tray, no longer in hand.
  if (hand && craftUi.laid().includes(hand)) hold(null);
}
const bagUi = bagView({
  name: t('bag'),
  items: () => game.bag,
  cells: () => (game.cells = cellsOf(game.bag, game.cells)),
  hand: () => hand,
  canAct: () => !paused && !sleeping,
  picture: (item) => BAG_PICTURES[item],
  words: (item) => t(item),
  laid: craftUi.laid,
  faded: (item) => !!craftUi.at() && !isPart(item, craftUi.at()!),
  tap: (item) => (craftUi.at() ? craftUi.put(item) : hold(item === hand ? null : item)),
  opened: (on) => { if (!on) craftUi.open(null); },
  move: (item, cell) => {
    const cells = game.cells!, from = cells.indexOf(item);
    [cells[from], cells[cell]] = [cells[cell], item];
    showBag();
  },
  over: (item, x, y) => {
    craftUi.tray.classList.toggle('over', !!item && !!craftUi.at());
    const now = !!item && !craftUi.at() && !FOOD[item] && onBody(view.toGround(x, y), 6) ? item : null;
    if (now !== trying) {
      trying = now;
      dress();
    }
    return !!now;
  },
  letGo: (item, x, y) => (craftUi.at() ? craftUi.put(item) : letGo(item, view.toGround(x, y))),
  ghostParent: app,
});
const bag = bagUi.el;
bag.setAttribute('aria-label', t('bag'));
function showBag(): void {
  bagUi.show();
}

/** A screen offset in ground pixels as a map offset in metres: a tile is TILE_W by TILE_H pixels, map +i is screen right and down. */
const mapOffset = (dx: number, dy: number) => ({ i: dx / TILE_W + dy / TILE_H, j: dy / TILE_H - dx / TILE_W });

/** Things in the air, thrown from the bag (throw.ts). */
let thrown: Thrown[] = [];

/** Whether a ground-image point is on the survivor's body: about 8 pixels either side of the feet and 32 up, and `more` round it. */
const onBody = (p: { x: number; y: number }, more = 0): boolean => {
  const foot = world.screenOf(actor.i, actor.j);
  return Math.abs(p.x - foot.x) <= 8 + more && p.y <= foot.y + 2 + more && p.y >= foot.y - 32 - more;
};

/**
 * Lets go of a thing dragged out of the bag, at a ground-image point. Food let go on the survivor is eaten. Anything else
 * is thrown there, at most THROW.far from the survivor and never over a wall or into the sea (then shorter); it lands to be
 * picked up again. The torch is kept.
 */
function putDown(item: BagItem, p: { x: number; y: number }): void {
  if (!game.bag.includes(item) || paused || sleeping) return;
  if (FOOD[item] && onBody(p, 6)) return eat(item);
  if (item === 'fire') return;
  if (!onIsland()) return think('think.notHere');
  // The point on the map under `p`, taken at the survivor's own ground level.
  const s = world.screenOf(actor.i, actor.j);
  const { i: di, j: dj } = mapOffset(p.x - s.x, p.y - s.y);
  const to = landing(actor, { i: di, j: dj }, (at) => dry(at) && world.canWalk(actor, at));
  takeOne(game.bag, item);
  const now = performance.now();
  thrown.push({ item, from: { i: actor.i, j: actor.j }, to, start: now });
  if (di || dj) actor.lookAt(di, dj);
  actor.emote('use', now);
  hold(hand && game.bag.includes(hand) ? hand : null);
}
/** Whether `item` does something to what is at a ground-image point: the axe on a palm, a stone on the crate, the spear on a fish. */
function isUseAt(item: BagItem, p: { x: number; y: number }): boolean {
  const named = (on: Parameters<typeof isFor>[1], spot?: Placed['def']) => isFor(item, on, bundle.rules, spot);
  const spot = spotAt(p);
  if (spot && named('spot', spot.at.def)) return true;
  if (item === 'key' && travel.doorAt(p)) return true;
  if (!onIsland()) return false;
  if (item === 'spear' && (crabAt(world, crabs, p, 7) || island.fishAt(p, 8))) return true;
  return (named('campfire') && game.fires.some((f) => near(p, f, 8, 5)))
    || (named('stump') && game.struck !== null && near(p, palms[game.struck], 10, 11))
    || (named('crate') && game.items.some((it) => near(p, it, 9, 7)))
    || (named('wood') && game.lying.some((l) => l.item === 'wood' && near(p, l, ...(PICK_NEAR.wood ?? [6, 2]))))
    || (named('palm') && palms.some((q, k) => k !== game.struck && !game.felled.includes(k) && (near(p, q, 6, 8) || near(p, q, 12, 26))));
}
/** A thing dragged out of the bag, let go at a ground-image point: used there as by a tap with it in hand, taken in hand on the survivor (food is eaten), else put down. */
function letGo(item: BagItem, p: { x: number; y: number }): void {
  if (onBody(p, 6)) return FOOD[item] ? eat(item) : hold(item);
  if (!isUseAt(item, p)) return putDown(item, p);
  hold(item);
  press(p, true);
}
/** Lands what has flown its time: on the ground with its kind. */
function land(ms: number): void {
  for (const t of thrown.filter((t) => landed(t, ms))) {
    // Put down, the crate stands on the ground again, in the way like before.
    if (t.item === 'crate') game.items.push({ item: 'crate', ...t.to });
    else lay(game, t.item, t.to);
  }
  thrown = thrown.filter((t) => !landed(t, ms));
}
/** A thing in flight: along the line from hand height up in an arc and down onto the ground. */
function thrownThing(t: Thrown, ms: number): Thing {
  const { i, j, up } = flight(t, ms);
  return lyingAt(t.item, t.to)({ i, j, level: standingHeight(world.map, i, j) + up });
}

/** Puts the thing in hand down a step in front of the survivor. */
function putAhead(): void {
  if (!hand || paused || sleeping) return;
  const { x, y } = world.screenOf(actor.i, actor.j);
  putDown(hand, { x, y: y + 14 });
}
/** Something made at the stump or in the pot: it is in hand, and written down in the notebook. */
function make(recipe: Recipe, parts: readonly BagItem[]): void {
  takeFrom(game.bag, parts);
  game.bag.push(recipe.makes);
  hold(recipe.makes);
  writeDown(recipe.makes);
  think(recipe.thought);
  reach(`got:${recipe.makes}`);
  reach(`made:${recipe.makes}`);
}

const { bubble, aside, mutter, dialog, think, thinking, tell, talk, ask, pending, goOn, told, telling, forget, step: stepTalk, follow } = talkView(app, actor, () => paused, () => !!target || !!actor.onLadder || !!actor.rising || travel.warping(), () => {
  const open = !bag.classList.contains('shut');
  if (open) bagUi.open(false);
  return open;
});

const veil = el('div', 'veil');
/** The day whose title the veil shows, 0 for none: the title comes up once the screen is black. */
let veilDay = 0;
/** No title while fading out: the last one would show yesterday's day. */
function clearVeil(): void {
  veil.replaceChildren();
  veilDay = 0;
}
// ------------------------------------------------------------------ quests

const questNow = () => bundle.quests[game.quest.quest];
/** Done, with the next quest waiting for the morning: then the survivor should rest. */
const resting = () => !!waiting(game.quest, bundle.quests);
const questThought = () => (resting() ? 'quest.rest' : questNow().goal === 'stormOver' && !sheltered(game, actor) ? 'quest.stormOut' : questNow().thought);
let questShown = '';
/** How far the quest is, `2/4`, on a small panel under its picture. */
function stepsLabel(steps: string): HTMLCanvasElement {
  const w = textWidth(steps) + 4, { canvas, ctx } = pixelCanvas(Math.max(13, w), 10, S);
  panel(ctx, 0, 0, canvas.width, 9, C.paper, C.shadow);
  text(ctx, steps, Math.floor((canvas.width - w) / 2) + 2, 2, C.ink);
  return canvas;
}
/** The quest's picture beside the bars, or the moon once it is done and the next waits for the morning. */
function showQuest(): void {
  const icon: QuestIcon = resting() ? 'moon' : questNow().icon;
  const steps = stepsOf(game, bundle.quests)?.join('/') ?? '';
  const words = t(questThought()) + (steps && ` ${steps}`);
  if (questShown === icon + words) return;
  questShown = icon + words;
  questButton.replaceChildren(slot(questPicture(icon)), ...(steps ? [stepsLabel(steps)] : []));
  questButton.setAttribute('aria-label', words);
  questButton.title = words;
}
/** `goal` happened: the current quest counts it, if it is its own; a next quest that says `now` starts at once. */
function reach(goal: Goal): void {
  const before = game.quest;
  game.quest = advance(game.quest, goal, bundle.quests);
  if (game.quest === before) return;
  const after = next(game.quest, false, bundle.quests);
  if (after !== game.quest) (sleeping ? tellAfterFade : tellOnceRaining)(startQuest(after));
  saveSoon = true;
  showQuest();
}
/** Starts a quest: its start effects are done (its weather sets in, what it brings is on the beach, its lightning waits to strike). Its thought, to tell. */
function startQuest(p: Progress): string {
  game.quest = p;
  onceRaining = null;
  stormSat = 0;
  // A fair day's weather, unless a `weather` effect of the quest says otherwise.
  game.weather = kindFor(bundle.quests, p.quest, game.day);
  run(questNow().start ?? [], acts.doer());
  showQuest();
  return questThought();
}
/** What a quest has to say of its rain, until that falls: the sky clouds over first. */
let onceRaining: string | null = null;
const tellOnceRaining = (key: string) => { onceRaining = key; };
/** Says it once they have looked up at the rain; at once if the quest brings none. */
function rainTalk(ms: number): void {
  if (!onceRaining || sleeping || (weatherAt(kindNow(), kindTomorrow(), time).rain && (noticed !== kindNow() || ms < lookingUp))) return;
  const key = onceRaining;
  onceRaining = null;
  tell(key);
}
/** Today's weather: the one the quest that is under way brought, or the one the cheat forces. */
const kindNow = () => weatherCheat ?? game.weather;
/** Tomorrow's, toward which the afternoon sky turns: unchanged, unless a new quest starts in the morning. */
const kindTomorrow = () => {
  const after = next(game.quest, true, bundle.quests);
  return weatherCheat ?? (after === game.quest ? game.weather : kindFor(bundle.quests, after.quest, game.day + 1));
};

function startNew(who: State): void {
  // The new survivor washes up on the island, wherever the last one was.
  if (world !== island) travel.leaveCave();
  // A new game draws from a new seed (or `?seed=`'s), from its start.
  const seed = opts.seed ?? newSeed();
  setChance(chance, startOf(seed));
  game = newGame(who, seed);
  onceRaining = aghast = null;
  travel.renew();
  dog.heel();
  gullDay();
  flock?.fresh();
  present = true;
  veilDay = 0;
  looks.clear();
  mood = null;
  feel();
  world.loose = game.items;
  Object.assign(actor, game.at);
  falling = null;
  centerOn(actor);
  time = 0;
  stormWoken = false;
  strikeNow = strikeDue();
  saveSoon = false;
  keeping = !opts.fresh;
  weatherCheat = undefined;
  taught.clear();
  ended = sailing = null;
  actor.frozen = actor.deck = null;
  questShown = '';
  showQuest();
  // The new game replaces the old save at once, but with `?new` only from its first sleep.
  if (!opts.fresh) store();
  hold(null);
}

// The menu, which is also the pause (menu.ts).
const menu = menuView({
  state: () => ({ editing: !!editor, present, ended: !!ended, started, loses: started && present && !ended }),
  play,
  // Over the editor, play goes on once the survivor is made and the screen is fading to the island.
  backToEditor: () => { menuBox.hidden = true; editor!.hidden = false; if (editor!.inert) setPaused(false); },
  newGame: () => void startOver(),
  get players() { return player() && makeCharacter; },
  chart: () => chart.show(),
});
const chart = chartView({
  get here() { return SCENE_TRY || ended ? null : bundle.id; },
  loses: () => started && present && !ended,
  stay: () => { if (present && !ended && !editor) play(); },
  back: () => {},
});
const menuBox = menu.el;
/** The story chart (`?cheats`); the game stands still meanwhile. */
const story = storyChart({ here: () => ({ story: bundle.id, quest: game.quest.quest }), tryout: () => opts.tryout, closed: () => { paused = !menuBox.hidden; } });
/** Whether the player has played since the page loaded. */
let started = false;
function play(): void {
  setPaused(false);
  // Back on the island, the survivor recalls what they were about.
  if (!started) tell(questThought());
  started = true;
}
/**
 * The wardrobe the survivor is picked and dressed in, over the menu. Once confirmed the whole screen fades to black over it, and only then is it
 * closed and the survivor washed up on the beach (see `fadeAt`).
 */
let editor: HTMLElement | null = null;
/** Opens the wardrobe on the island for the survivor alone, the game standing still meanwhile, and puts on the survivor what they come out in. */
function openWardrobe(): void {
  if (editor) return;
  forget();
  paused = true;
  const { who, hat } = game;
  // A hat still lying on the beach is not on their head.
  const start = hat ? { ...who, worn: { ...who.worn, hat: null } } : who;
  editor = characterWardrobe({ people: [{ id: '', name: '', state: start }], name: () => '', alone: true, done: ({ state: next }) => {
    editor!.remove();
    editor = null;
    // Another hat takes the place of the one on the beach; with none, that one stays theirs to find.
    const hatOn = !!hat && !!next.worn.hat;
    if (hat && !hatOn) {
      next.worn.hat = who.worn.hat;
      if (who.colors.hat) next.colors.hat = who.colors.hat;
    }
    wear(next, hatOn);
    setPaused(false);
  } });
  buttons.before(editor);
}
/** Puts new looks on the survivor; `hatOn`: the hat lying on the beach is theirs no more. */
function wear(next: State, hatOn: boolean): void {
  if (hatOn) game.hat = null;
  game.who = next;
  dressPlayer(next);
  if (saves()) saveLooks(game, hatOn);
  looks.clear();
  dress();
}
/** Whether the wardrobe is open to pick someone: then, as before the first game, only the sea behind it. */
let editing = false;
function makeCharacter(): void {
  if (editor) return;
  editing = true;
  // After the end the island is behind them, and its black off the screen.
  if (ended) {
    ended = null;
    present = false;
    clearVeil();
  }
  const people = characters(), now = player()?.id;
  editor = characterWardrobe({ people: people.all(), chosen: now, first: now ? undefined : game.who, name: () => t('who.default'), removable: people.own, player: people.isPlayer, changed: people.keep, done: (who) => {
    if (!people.isPlayer(who.id)) people.join(who);
    else if (who.id !== now) {
      playAs(who.id);
      location.href = pathTo(islandOf(lastPlayed())!.slug, location.pathname) + kept();
      return;
    // Still the one who plays: on with the game.
    } else if (present) {
      editor!.remove();
      editor = null;
      editing = false;
      wear(who.state, !!game.hat && who.state.worn.hat !== game.who.worn.hat);
      return play();
    }
    washAshore(who.state);
  } });
  menuBox.hidden = true;
  // Under the menu button and the veil, so it fades to black with everything else.
  buttons.before(editor);
}
/** A new game: the screen fades to black, and there they wash up on the beach (see `fadeAt`). */
function washAshore(state: State): void {
  endTryout();
  if (saves()) playing(bundle.id);
  const who = structuredClone(state);
  // The spear is still to be made.
  who.worn.tool = null;
  // Nothing more to press while it fades.
  if (editor) editor.inert = true;
  ended = null;
  clearVeil();
  setPaused(false);
  forget();
  started = true;
  sleeping = { start: performance.now(), fainted: false, woken: false, wakes: false, rest: 'morning', intro: who };
}
/** Starts over as who plays, asking first if that costs a saved game. */
async function startOver(): Promise<void> {
  const who = player();
  if (!who) return makeCharacter();
  const real = saves() || (opts.tryout && started);
  if (real && !ended && savedDay(bundle.id) && !await confirmDialog(t('newGame.sure'))) return;
  washAshore(who.state);
}
function showMenu(): void {
  // Over the editor, it steps aside meanwhile, so the two do not show through each other.
  if (editor) editor.hidden = true;
  menu.show();
}

app.append(aside, hudBox, buttons, actions, craftUi.book, bag, ...craftUi.els, bagUi.button, bubble, dialog, veil, menuBox, chart.el, story.el);
showBag();
showQuest();

/**
 * To the scene editor, at the scene the survivor is in and where they stand; the game is kept as it is now, and F2 there
 * comes back to it. Before there is a survivor, or after the end, there is no moment to come back to, only the island.
 */
function toEditor(): void {
  const name = travel.nameOf(world), here = present && !editing && !ended;
  if (here) {
    // What is in the air has landed by the time anyone is back.
    land(Infinity);
    game.chance = stateOf(chance);
    const kept = keepMoment(momentText({
      game, time, home: travel.nameOf(island), scene: name, at: { i: actor.i, j: actor.j }, facing: actor.facing, hand, outside: travel.outside(),
      crabs, crabsOut, stormWoken, strikeNow, dogStays: dog.staying(), taught: [...taught], warned: [...warned], pending: [...pending(), ...[...(onceRaining ? [onceRaining] : []), ...soon].map((key) => ({ key }))], paused: paused && !away,
    }, islandScene, palms));
    if (kept) setReturn(location.pathname + location.search + BACK);
  }
  const at = here ? `&at=${actor.i.toFixed(2)},${actor.j.toFixed(2)}` : '';
  location.href = `/engine/tools/scene/index.html?scene=${encodeURIComponent(name)}${at}`;
}
// F2 jumps to the scene editor and back (in the editors too). Dev server only: the published build has no editors.
if (import.meta.env.DEV) addEventListener('keydown', (e) => e.key === 'F2' && !e.repeat && toEditor());

// ?cheats: an orange button in the corner opens a drawer of buttons to get somewhere quickly while developing.
let fast = 1;
/** A weather the cheat forces, instead of the day's own. */
let weatherCheat: Kind | undefined;
if (opts.cheats) {
  const cheat = (words: string, on: () => void) => ({ words, on });
  const openStory = () => { paused = true; story.show(); };
  // Q opens and closes the story chart; comma and full stop go to the quest before and after.
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
    if (e.key === 'q') return story.el.hidden ? openStory() : story.close();
    const to = bundle.quests[game.quest.quest + ({ ',': -1, '.': 1 }[e.key] ?? NaN)];
    if (to) location.href = questLink(bundle.id, to.id);
  });
  // Under the menu, so it does not show over it.
  const stats = statsOverlay(app, S);
  cheatDrawer(app, [
    cheat('STATS', stats),
    ...(import.meta.env.DEV ? [cheat('EDITOR', toEditor)] : []),
    cheat('STORY', openStory),
    cheat('FULL', () => Object.assign(game, { hunger: 1, energy: 1 })),
    cheat('HUNGRY', () => (game.hunger = LOW - 0.01)),
    cheat('TIRED', () => (game.energy = LOW - 0.01)),
    cheat('+COCO', () => {
      for (let n = 0; n < 5; n++) if (hasRoom(game.bag, 'coconut')) game.bag.push('coconut');
      showBag();
    }),
    {
      words: 'GIVE',
      more: (['wood', 'stone', 'spear', 'leaf', 'vine', 'axe', 'rope', 'cloth', 'log', 'fire', 'hammer', 'lantern', 'key', 'pot', 'flint', 'fishSoup', 'fish', 'crab', 'crabStew', 'egg', 'mushroom', 'shovel', 'compass', 'silk', 'map', 'skull'] as const).map((it) => cheat(it.toUpperCase(), () => {
        if (hasRoom(game.bag, it)) game.bag.push(it);
        showBag();
      })),
    },
    cheat('SUNSET', () => (time = DAY_S - SUNSET_S)),
    cheat('NIGHT', () => (time = DARK_AT)),
    cheat('MORNING', () => sleep(false, true)),
    ...(cave ? [cheat('CAVE', () => (world === cave.world ? travel.leaveCave() : travel.goInto(cave.world, cave.entry)))] : []),
    // The current quest done, as if its goal had happened as often as it needs.
    cheat('QUEST+', () => {
      const before = questNow();
      for (let n = 0; n < (questNow().count ?? 1) && !game.quest.done; n++) reach(before.goal);
      skipped(game, before);
      showBag();
      think(questThought());
    }),
    // The survivor as bones, and back; looks are kept per mood, so they are dropped.
    cheat('SKELETON', () => {
      game.who = { ...game.who, skeleton: game.who.skeleton ? undefined : true };
      looks.clear();
      dress();
    }),
    cheat('X10', () => (fast = fast === 1 ? 10 : 1)),
    // The ways of lying, to compare: the survivor lies down awake as each one.
    {
      words: 'LIE',
      more: ([['FRONT UP', {}], ['FRONT DOWN', { down: true }], ['BACK UP', { back: true }], ['BACK DOWN', { back: true, down: true }]] as const)
        .map(([words, how]) => cheat(words, () => actor.lieDown(performance.now(), false, how))),
    },
    {
      words: 'WEATHER',
      more: KINDS.map((k) => cheat(k.toUpperCase(), () => {
        weatherCheat = k;
        think(`think.${k === 'sunny' ? 'morning' : k}`);
      })),
    },
  ], S, menuBox);
}

// ------------------------------------------------------------------ acting

let paused = true;
function setPaused(on: boolean): void {
  paused = on;
  if (on) showMenu();
  menuBox.hidden = !on;
}
setPaused(true);
/** Paused only because the app is in the background or out of focus: no menu, and it goes on by itself. */
let away = false;
const leave = () => { if (!paused) paused = away = true; };
const comeBack = () => { if (away) paused = away = false; };
document.addEventListener('visibilitychange', () => (document.hidden ? leave() : comeBack()));
addEventListener('blur', leave);
addEventListener('focus', comeBack);
// Should a browser not tell of the focus, a tap does.
addEventListener('pointerdown', comeBack, { capture: true });

// Space opens and shuts the bag, as a tap on the backpack does; a talk or a question, and the menus, keep it for their buttons.
addEventListener('keydown', (e) => {
  if (e.key !== ' ' || paused || !bagUi.button.checkVisibility() || (telling() && !dialog.classList.contains('through'))) return;
  // Else it would also press the button last clicked.
  e.preventDefault();
  if (e.repeat) return;
  if (telling()) goOn();
  if (!telling()) bagUi.button.click();
});

/** Asleep, the survivor lies face down, seen in three-quarter from the front. */
const SLEEPS = { down: true };
/** How long lying down takes before the night fades in, and lying awake in the morning before getting up, in ms. */
const LIE_MS = 1100;
const WAKE_MS = 1400;
/**
 * The sleep (or faint) under way: when the fade began, and whether it was a faint. `intro`: not a night but the
 * start, with the survivor made in the editor washed up on the beach. `wakes`: they wake the same day or night, by thunder,
 * by a quest that starts in the night (the storm), or as `rest` said.
 */
let sleeping: { start: number; fainted: boolean; woken: boolean; wakes: boolean; rest: Rest; intro?: State } | null = null;

/** Whether the press under way began on the survivor, or set them down: then moving it walks nowhere. */
let onSelf = false;
/** With `?cheats`, a Shift+click sets the survivor down on the tile clicked, if anyone could stand there. */
function teleport(p: { x: number; y: number }): void {
  onSelf = true;
  const tile = world.tileAt(p.x, p.y), at = tile && { i: tile.i + 0.5, j: tile.j + 0.5 };
  if (!at || actor.onLadder || !world.canWalk(at, at)) return;
  target = null;
  Object.assign(actor, at);
  actor.rouse(performance.now());
}
function press(p: { x: number; y: number }, start: boolean, shift = false): void {
  if (paused || sleeping || ended || travel.warping()) return;
  sitSoon = false;
  if (start) {
    if (opts.cheats && shift) return teleport(p);
    // The survivor themself: they sit down, or get up again if they are already sitting.
    const foot = world.screenOf(actor.i, actor.j);
    onSelf = onBody(p);
    if (onSelf) {
      target = null;
      // Sitting or lying, a tap on themselves gets them up again; standing, it sits them down.
      actor.rouse(performance.now());
      return actor.sit(performance.now());
    }
    const spot = spotAt(p);
    // The dog waits to be told where to go; else a tap on it asks what it should do.
    if (sending) {
      sending = false;
      return order(spot);
    }
    dogAsked = freed() && !dog.busy() && dog.here() && near(p, dog.at(), 9, 6) && !(spot && gap(p, spot.at, upOf(spot.at)) < gap(p, dog.at(), 6));
    if (dogAsked) return actor.lookAt(dog.at().i - actor.i, dog.at().j - actor.j);
    // Wherever the tap is, the survivor turns to look there first: the screen offset from the feet back onto the map,
    // so only the direction counts.
    const look = mapOffset(p.x - foot.x, p.y - foot.y);
    if (look.i || look.j) actor.lookAt(look.i, look.j);
    // A hole or ladder that leads to another scene: walked up to, and taken; a hole from the top of its ladder.
    const way = world.scene.items.find((o) => o.to && near(p, o, 10, 6));
    if (way && !spot) {
      const down = world.holeLadder(way);
      return goTo(down ? ladderSpots(down).top : nearSide(way), false, { way });
    }
    // A door: walked up to, and through; one locked or hidden, or leading to another scene, is seen to there.
    const door = travel.doorAt(p);
    if (door && !spot) {
      if (!door.to && (door.state === 'open' || door.state === 'closed')) { const to = travel.behind(door); return walkTo(world.screenOf(to.i, to.j)); }
      return goTo(travel.nearSideOf(door), false, { door });
    }
    // Off the island (in a cave, or a scene a way led to) nothing of the island's is to pick, only a torch off a wall (its
    // picture stands on the wall, a stick and flame some 4 to 22 pixels over the floor) or a chest.
    if (!onIsland()) {
      if (spot) return toSpot(spot.at);
      const torch = world.scene.decor.find((d) => d.decor === 'torch' && near(p, d, 9, 13));
      if (torch) return goTo(torch, false, { torch });
      // A chest: walked up to, and opened.
      const chest = world.scene.items.find((it) => openFrames(it.item) && near(p, it, 10, 6));
      return chest ? goTo(nearSide(chest), false, { chest }) : walkTo(p);
    }
    // A cave mouth: walked into.
    const mouth = mouths.find((m) => m.open() && near(p, m.face, 9, 8) && (!spot || spot.at.def.at === m.marker));
    if (mouth) return goTo(mouth.mouth, false);
    // A crab: grabbed or speared if near enough, else walked up to, stopping just near enough.
    const crab = crabAt(world, crabs, p, 7);
    if (crab) {
      const reach = acts.crabReach();
      if (Math.hypot(crab.i - actor.i, crab.j - actor.j) <= reach) return acts.catchCrab(crab);
      return goTo(nearSide(crab, reach * 0.8), false, { crab });
    }
    // A shark's fin, while it shows: nothing to be done about it but keep out of the water.
    if (sharks.some((s) => finShows(s, performance.now()) && near(p, s, 7, 4))) return think('think.sharks');
    // With the spear in hand, a tap on a fish swimming near spears it.
    const fish = hand === 'spear' ? island.fishAt(p, 8) : null;
    if (fish) {
      if (Math.hypot(fish.i - actor.i, fish.j - actor.j) <= SPEAR_REACH) return acts.spear(fish);
      think('think.missed');
    }
    // A lit campfire, if what is in hand can be done to it (cooking): walked up to.
    const fire = game.fires.find((f) => near(p, f, 8, 5));
    if (fire && ruleFor('campfire', hand, (c) => (c === 'potOn' ? !!fire.pot : !!holdsNow(c, game, bundle.quests)), bundle.rules)) return goTo(nearSide(fire), false, { campfire: fire });
    // The stump, a loose thing, the hat, a crate or a palm: the one whose picture is closest to the tap, so a stick lying behind a crate does
    // not take a tap on the crate (the first in reach did, and the playthrough found it so). A crate comes before the
    // blanket: one that washed up beside the blanket lies wholly inside the blanket's reach.
    type Pick = { gap: number; go: () => void };
    const picks: Pick[] = [];
    if (spot) picks.push({ gap: spot.gap, go: () => toSpot(spot.at) });
    // The burning stump, so a tap on its flames wins over coconuts lying under it but one on a rope beside it does not;
    // it blocks the way like the palm did, so the goal is the near side of it.
    const stump = game.struck === null ? null : palms[game.struck];
    if (stump && near(p, stump, 10, 11)) picks.push({ gap: gap(p, stump, 11) / 10, go: () => goTo(nearSide(stump), false, { stump: true }) });
    for (const l of game.lying) {
      const [r, up] = PICK_NEAR[l.item] ?? [6, 2];
      if (near(p, l, r, up)) picks.push({ gap: gap(p, l, up) / r, go: () => goTo(l, false, { loose: l }) });
    }
    if (game.hat && near(p, game.hat, 6, 2)) { const hat = game.hat; picks.push({ gap: gap(p, hat, 2) / 6, go: () => goTo(hat, false, { hat: true }) }); }
    // A crate blocks the way, so the goal is the near side of it.
    for (const it of game.items) if (near(p, it, 9, 7)) picks.push({ gap: gap(p, it, 7) / 9, go: () => goTo(nearSide(it), false, { item: it }) });
    // A campfire: they sit down by it.
    for (const f of game.fires) if (near(p, f, 8, 5)) picks.push({ gap: gap(p, f, 5) / 8, go: () => goTo(nearSide(f), false, { campfire: f }) });
    // A palm's trunk or crown: walked up to, for its leaves or, with the axe, to cut it down. So a tap on the crown is
    // for the palm, not for a stick lying at its foot.
    palms.forEach((q, k) => {
      if (k === game.struck || game.felled.includes(k)) return;
      const d = Math.min(near(p, q, 6, 8) ? gap(p, q, 8) / 6 : Infinity, near(p, q, 12, 26) ? gap(p, q, 26) / 12 : Infinity);
      if (d < Infinity) picks.push({ gap: d, go: () => goTo(nearSide(q), false, { palm: k }) });
    });
    const pick = picks.sort((a, b) => a.gap - b.gap)[0];
    if (pick) return pick.go();
    // While the hut is to be built, all of its marked place is a way there.
    const tile = buildingHut() ? world.tileAt(p.x, p.y) : null;
    if (near(p, BLANKET, 15, 0) || (tile && Math.abs(tile.i + 0.5 - HUT_AT.i) < 1 && Math.abs(tile.j + 0.5 - HUT_AT.j) < 1)) return goTo(BLANKET, false, { blanket: true });
  }
  if (target?.pick || onSelf) return;
  walkTo(p);
}
/** Walks to the tile under a ground pixel, running if it is far. */
function walkTo(p: { x: number; y: number }): void {
  const tile = world.tileAt(p.x, p.y);
  if (!tile) return;
  const far = Math.hypot(tile.i + 0.5 - actor.i, tile.j + 0.5 - actor.j) > 4;
  goTo({ i: tile.i + 0.5, j: tile.j + 0.5 }, far && speedOf(game) === 1);
}

// ------------------------------------------------------------------ spots and the dog

/** The spots there now in the scene the survivor is in, where they stand (spots.ts); worked out every frame. */
let spots: Placed[] = [];
const placedSpots = new Map<string, Placed>();
/** Works out which spots are here now, and puts those that stand in the way there. */
function placeSpots(): void {
  const here = travel.nameOf(world);
  spots = (SCENE_TRY ? [] : spotsNow(bundle.spots, game, bundle.quests)).filter((s) => (s.scene ?? SCENE_OF[bundle.id]) === here).flatMap((def) => {
    let s = placedSpots.get(def.id);
    if (!s) {
      const m = markerOf(world.scene, def.at);
      if (!m) return [];
      placedSpots.set(def.id, (s = { def, i: m.i, j: m.j }));
    }
    return [s];
  });
  world.obstacles = spots.filter((s) => s.def.r).map((s) => ({ i: s.i, j: s.j, r: s.def.r! }));
}
/** How big a spot's picture is, and how far up its middle is, in pixels, for a tap. */
const sizeOf = (s: Placed) => (s.def.look ? spotThing(s.def.look, s, world) : { w: 14, h: s.def.person ? 30 : 14 });
const upOf = (s: Placed) => sizeOf(s).h / 2;
/** The spot whose picture is under a ground pixel, the closest first, and how far off its middle the pixel is (1: just in reach). */
function spotAt(p: { x: number; y: number }): { at: Placed; gap: number } | null {
  let best: { at: Placed; gap: number } | null = null;
  for (const s of spots) {
    // One that does not show is for the dog's nose only.
    if (!s.def.look && !s.def.person && !s.def.animal) continue;
    const { w, h } = sizeOf(s), at = world.screenOf(s.i, s.j);
    const g = Math.hypot((p.x - at.x) / (w / 2 + 3), (p.y - (at.y - h / 2)) / (h / 2 + 3));
    if (g <= 1 && (!best || g < best.gap)) best = { at: s, gap: g };
  }
  return best;
}
/** Walks up to a spot, to the side of it nearest the survivor that can be stood on, and acts on it. */
function toSpot(s: Placed): void {
  const far = s.def.stand ?? (s.def.r ?? 0) + 0.5;
  const from = Math.atan2(actor.j - s.j, actor.i - s.i);
  // Near enough already: no need for a walk.
  if (Math.hypot(actor.i - s.i, actor.j - s.j) <= far + 0.3) return void (target = null, acts.arrive({ spot: s }));
  // The near side may be up on a cliff with no way there (the heap of rubble, seen from the cove): then round to one that can be reached.
  const sides = Array.from({ length: 12 }, (_, k) => from + (k * Math.PI) / 6).map((a) => ({ i: s.i + far * Math.cos(a), j: s.j + far * Math.sin(a) }));
  goTo(sides, Math.hypot(sides[0].i - actor.i, sides[0].j - actor.j) > 4 && speedOf(game) === 1, { spot: s });
}
/**
 * Spots with a rule for coming near, which run once each time the survivor does: those near now. Near is further than
 * anything is done from (a spot's `stand` and REACH), so a cage is found before it is opened.
 */
const nearNow = new Set<string>();
const COMES_NEAR = 2, GOES = 2.8;
function comeNear(): void {
  for (const s of spots) {
    const d = Math.hypot(s.i - actor.i, s.j - actor.j);
    if (d > GOES) nearNow.delete(s.def.id);
    else if (d < COMES_NEAR && !nearNow.has(s.def.id) && hasRule('near', hand, bundle.rules, s.def)) {
      nearNow.add(s.def.id);
      if (acts.interact('near', s)) return;
    }
  }
}
/** Where the survivor has been lately, oldest first, half a metre apart: the way they run back when something scares them. */
let steps: { i: number; j: number }[] = [];
let stepsIn: World | null = null;
function remember(): void {
  if (stepsIn !== world) { steps = []; stepsIn = world; }
  const last = steps[steps.length - 1];
  if (!last || Math.hypot(last.i - actor.i, last.j - actor.j) > 0.5) steps.push({ i: actor.i, j: actor.j });
  if (steps.length > 12) steps.shift();
}
function flee(): void {
  const back = steps[Math.max(0, steps.length - 7)];
  if (back) goTo(back, true);
}

/** Whether the dog follows the survivor (else it is still in its cage, or on another island). */
const freed = () => present && game.flags.includes(DOG_FREE);
/** The dog's commands show; it waits to be told where to go. */
let dogAsked = false;
let sending = false;
/** How far the dog smells what is buried, in metres. */
const NOSE = 9;
const dogButtons = {
  go: wordButton('dog.go', () => { dogAsked = false; sending = true; think('dog.where'); }),
  stay: wordButton('dog.stay', () => { dogAsked = false; dog.stay(true); }),
  come: wordButton('dog.come', () => { dogAsked = false; dog.stay(false); }),
  sniff: wordButton('dog.sniff', () => sniff()),
  pet: wordButton('dog.pet', () => {
    dogAsked = false;
    actor.emote('use', performance.now());
    const at = world.screenOf(dog.at().i, dog.at().j);
    bursts.push(new Burst({ x: at.x, y: at.y - 14 }, at.y, performance.now(), [PALETTE.red.base, PALETTE.pink.base], 8));
    think('dog.happy');
  }),
};
actions.append(...Object.values(dogButtons));
const canOrder = () => !paused && !sleeping && !ended;
/** Sends the dog to the spot tapped, if there is something for it there. */
function order(spot: ReturnType<typeof spotAt>): void {
  if (!spot || !hasRule('spot', 'dog', bundle.rules, spot.at.def)) return think('dog.what');
  send(spot.at, 'dog');
}
function send(s: Placed, paw: Paw): void {
  const from = world;
  dog.send(s, !!s.def.inside, () => { if (canOrder() && world === from && spots.includes(s)) acts.interact('spot', s, paw); });
}
/** The dog goes to the nearest thing it can smell. */
function sniff(): void {
  dogAsked = false;
  if (!canOrder()) return;
  const d = (s: Placed) => Math.hypot(s.i - dog.at().i, s.j - dog.at().j);
  const found = spots.filter((s) => d(s) <= NOSE && hasRule('spot', 'sniff', bundle.rules, s.def)).sort((a, b) => d(a) - d(b))[0];
  if (found) send(found, 'sniff');
  else think('dog.nothing');
}

/** The people at spots, each a character of their own standing there. */
const folk = new Map<string, Actor>();
/** Someone's look with a mood on their face, their own without one; kept, so one drawn already is taken again. */
const personLooks = new Map<string, Look>();
function personLook(id: string, mood: Mood = PEOPLE[id].mood): Look {
  const key = `${id}|${mood}`;
  return personLooks.get(key) ?? personLooks.set(key, lookOf({ ...PEOPLE[id], mood })).get(key)!;
}
function personAt(s: Placed): Actor {
  const id = s.def.person!;
  let a = folk.get(s.def.id);
  if (!a) folk.set(s.def.id, (a = new Actor(personLook(id), s)));
  return a;
}
/** The way people who keep to the campfire still have to go, and the fire it leads to. */
const strolls = new Map<Placed, { fire: Game['fires'][number] | undefined; way: { i: number; j: number }[] }>();
/** Where there is room to stand beside a fire: off the survivor, the hut's place and everything that stands at a marker. */
function besideFire(f: { i: number; j: number }): { i: number; j: number }[] {
  const off = (p: { i: number; j: number }, q: { i: number; j: number }, r: number) => Math.hypot(p.i - q.i, p.j - q.j) >= r;
  const stood = bundle.spots.filter((s) => !s.scene).flatMap((s) => markerOf(islandScene, s.at) ?? []);
  return Array.from({ length: 12 }, (_, k) => ({ i: f.i + 1.3 * Math.cos((k * Math.PI) / 6), j: f.j + 1.3 * Math.sin((k * Math.PI) / 6) }))
    .filter((p) => isle.dry(p) && off(p, actor, 0.9) && off(p, HUT_AT, 2) && stood.every((q) => off(p, q, 1)));
}
/** Walks someone to the last campfire lit, on through what shuts the survivor out (the rocks are their own). Whether they are on their way. */
function stroll(s: Placed, a: Actor, dt: number, ms: number): boolean {
  const fire = game.fires.at(-1), blocks = world.obstacles;
  world.obstacles = [];
  let on = strolls.get(s);
  if (on?.fire !== fire || !on) {
    const home = markerOf(islandScene, s.def.at)!, { comes } = s.def, beside = fire ? besideFire(fire) : [], goals = beside.length ? beside : [home];
    const from = !on && comes && holdsNow(comes.when, game, bundle.quests) ? markerOf(islandScene, comes.from)! : on ? a : null;
    const way = from ? findPath(world, from, goals) : [];
    // Here from the start, or with no way there: they stand there already.
    const { i, j } = way.length ? from! : findPath(world, home, goals).at(-1) ?? home;
    Object.assign(a, { i, j });
    strolls.set(s, (on = { fire, way }));
  }
  // Walked up to, they wait.
  const waits = target?.pick && 'spot' in target.pick && target.pick.spot === s;
  const to = waits ? undefined : on.way[0], was = { i: a.i, j: a.j };
  a.update(world, dt, to ? to.i - a.i : 0, to ? to.j - a.j : 0, false, ms);
  // On at each turn, and past one that something stands on.
  if (to && (Math.hypot(to.i - a.i, to.j - a.j) < 0.05 || (dt && was.i === a.i && was.j === a.j && !a.rising))) on.way.shift();
  world.obstacles = blocks;
  s.i = a.i;
  s.j = a.j;
  return !!to;
}
const spotPictures = new Map<string, Thing>();
function spotThings(ms: number): Thing[] {
  return spots.flatMap((s) => {
    const { look, person, animal } = s.def;
    if (person) return [personAt(s).thing(world, ms)];
    if (animal) return [world.animalSprite(strays.get(s) ?? strays.set(s, { name: animal, animal: animalOf(animal), i: s.i, j: s.j, facing: 0 }).get(s)!, 0, ms)];
    if (!look) return [];
    const rise = look === 'boat' ? swell(ms) : 0, key = `${s.def.id}|${rise}`;
    let t = spotPictures.get(key);
    if (!t) spotPictures.set(key, (t = spotThing(look, s, world, rise)));
    // The dog's eyes catch the light even in the dark, and blink.
    if (look === 'cage') return ms % 3300 < 170 ? [t] : [t, flameThing('cage-eyes', t.spot, ms)];
    // One that burns has its flame as an image of its own (`kitchen-4-flame`).
    const flame = `${look}-flame`;
    return ITEMS.images[flame] ? [t, flameThing(flame, t.spot, ms)] : [t];
  });
}
const strays = new Map<Placed, Parameters<World['animalSprite']>[0]>();

/** What the game's other parts read and call (play.ts). */
const shared: Play = {
  get game() { return game; },
  get world() { return world; },
  get hand() { return hand; },
  island, actor, hold, showBag, think, reach,
  // Once the morning has come, if it is told in the night's dark.
  tell: (key) => (sleeping ? tellAfterFade : tell)(key),
  stop: () => { target = null; },
};
const dog = dogOf(shared);
/** The gulls, on the rocky island; their chance is the day's own, so a game loaded in the morning has the same ones. */
const gullRandom = stream(0);
const gullDay = () => { gullRandom.state = ((game.seed ?? SEED) ^ 0x4b1d57a3 ^ Math.imul(game.day, 2654435761)) >>> 0; };
gullDay();
const flock = rocky && (() => {
  const nests = islandScene.markers?.filter((m) => m.name.startsWith('nest')) ?? [];
  const stands = (s: { i: number; j: number }) => isle.dry(s) && island.canWalk(s, s);
  const by = (r: number) => nests.flatMap((n) => Array.from({ length: 6 }, (_, k) => ({ i: n.i + r * Math.cos((k * Math.PI) / 3), j: n.j + r * Math.sin((k * Math.PI) / 3) }))).filter(stands);
  const ledges = by(1);
  const swims = (s: { i: number; j: number }) => swimmable(island.floor, s.i, s.j);
  return flockOf({
    ground: (s) => (inside(island.map, Math.floor(s.i), Math.floor(s.j)) ? Math.max(island.water, standingHeight(island.map, s.i, s.j)) : island.water),
    walks: (from, to) => isle.dry(to) && island.canWalk(from, to),
    // As much on the ledges by the nests as on the beach.
    land: [...beach.filter(stands), ...Array.from({ length: Math.ceil(beach.length / Math.max(1, ledges.length)) }, () => ledges).flat()],
    // Off the beach, a few metres out, where the survivor sees them.
    sea: beach.flatMap((b) => Array.from({ length: 8 }, (_, k) => ({ i: b.i + 3 * Math.cos((k * Math.PI) / 4), j: b.j + 3 * Math.sin((k * Math.PI) / 4) }))).filter(swims),
    swims,
    // One to a nest, then the next round of them.
    roosts: nests.length ? Array.from({ length: ledges.length }, (_, k) => ledges[(k * 7) % ledges.length]) : [],
  }, gullRandom);
})();
/** How far the dog sees a gull to chase, in metres, and how long it leaves them alone after a chase, in ms (not a thief). */
const DOG_SEES = 5, DOG_CALM = 15_000;
let dogChased = -Infinity;
/** The gulls fly, and steal what food lies out; the dog, once free and with nothing to do, chases those that come down. */
function gulls(dt: number, ms: number): void {
  if (!flock || !onIsland()) return;
  const quiet = present && !paused && !sleeping && !telling() && !ended && !travel.warping();
  const pet = freed() && dog.here() ? dog.at() : null;
  // No gull flies in a storm.
  const storm = kindNow() === 'storm';
  const stolen = flock.update(paused || storm ? 0 : dt, ms, {
    night: nightfall(time) > 0, feared: present ? [actor, ...(pet ? [pet] : [])] : [], open: quiet,
    lit: burning(game, palms, hand === 'fire' && present ? actor : null), lying: game.lying,
  });
  if (stolen) {
    game.lying = game.lying.filter((l) => l !== stolen);
    robbed = stolen;
    // On the way to it, the survivor stops: it is gone.
    if (target?.pick && 'loose' in target.pick && target.pick.loose === stolen) target = null;
    teach('think.gull', () => true);
  }
  if (!pet || !quiet || dogAsked || sending || dog.chasing()) return;
  const g = storm ? null : flock.quarry(pet, DOG_SEES);
  if (!g || (g !== flock.thief() && ms - dogChased < DOG_CALM)) return;
  dog.chase(() => (g.mode === 'soar' || g.mode === 'roost' ? null : g));
  if (dog.chasing()) dogChased = ms;
}
const travel = travelOf(shared, {
  islandName: SCENE_TRY ? opts.scene! : SCENE_OF[bundle.id], mouths, walkTo,
  finds: (door) => {
    const d = door.id ? bundle.extra.doors?.[door.id] : undefined;
    return d ? { found: !!holdsNow(d.when, game, bundle.quests), think: d.think } : null;
  },
  enter: (to, at) => {
    acts.standOpen(to);
    world = to;
    scene = to.scene;
    Object.assign(actor, { i: at.i, j: at.j });
    target = null;
    dogAsked = sending = false;
    nearNow.clear();
    placeSpots();
    centerOn(actor);
  },
});
const acts = actionsOf(shared, {
  isle, palms, crabs, travel, luck, onIsland, around, rules: bundle.rules, quests: bundle.quests,
  canAct: () => !paused && !sleeping && !ended,
  hatOn: () => { looks.clear(); mood = null; feel(); },
  burst: (b) => void bursts.push(b),
  falls: (k) => { falling = { k, fall: null }; },
  strikeSoon: () => { strikeNow = true; },
  // Not while the hut goes up there: then the survivor has come to build.
  lieDown: () => { if (!buildingHut()) askRest(); },
  sitDown: () => { sitSoon = true; },
  craft,
  talk: (id) => talkTo(id),
  flee, finish,
});

/** Talk with someone, from the dialogue's start or the node `from`. */
function talkTo(id: string, from?: string): void {
  const d = bundle.dialogues[id];
  const other = spots.find((s) => s.def.person === d.with);
  const them = other ? personAt(other) : new Actor(personLook(d.with), actor);
  if (other) {
    them.lookAt(actor.i - other.i, actor.j - other.j);
    actor.lookAt(other.i - actor.i, other.j - actor.j);
  }
  talk(id, d, them, (effects) => run(effects, acts.doer()), (mood) => them.setLook(personLook(d.with, mood)), from);
}

/** What of the hut is out of the survivor's way, and how far its walls have shrunk. */
let hutNow: HutOpen = { down: new Set(), roof: false };
const hutFade = new WallFade();
let hutMs = 0;
/** The hut's parts, every wall before the survivor shrinking to a stub for itself, and its roof off to see under it or behind. */
function hutThings(hut: Building, seen: boolean, ms: number): Thing[] {
  const me = world.screenOf(actor.i, actor.j), middle = world.screenOf(HUT_AT.i, HUT_AT.j), walls = [...hut.edges.values()];
  hutNow = seen ? hutOpen(walls.map((w) => w.edge), actor, { x: me.x - middle.x, y: me.y - middle.y }, hutNow) : { down: new Set(), roof: false };
  hutFade.target.clear();
  for (const k of hutNow.down) hutFade.target.set(k, 1);
  hutFade.advance(ms - hutMs);
  hutMs = ms;
  for (const w of walls) w.fade = hutFade.fadeOf(w.edge);
  hut.open = hutNow.roof;
  return island.buildingThings();
}

/** `gap` metres (half a metre unless given) short of something that blocks the way, on the survivor's side of it. */
function nearSide(at: { i: number; j: number }, gap = 0.5): { i: number; j: number } {
  const d = Math.hypot(actor.i - at.i, actor.j - at.j) || 1;
  return { i: at.i + ((actor.i - at.i) / d) * gap, j: at.j + ((actor.j - at.j) / d) * gap };
}

/** Whether a ground pixel is within `r` pixels of a map point's picture, centred `up` pixels above its foot. */
function near(p: { x: number; y: number }, at: { i: number; j: number }, r: number, up: number): boolean {
  return gap(p, at, up) <= r;
}
/** How many pixels a ground pixel is from a map point's picture, centred `up` pixels above its foot. */
function gap(p: { x: number; y: number }, at: { i: number; j: number }, up: number): number {
  const s = world.screenOf(at.i, at.j);
  return Math.hypot(p.x - s.x, p.y - (s.y - up));
}

/** How fast a frightened fish turns away, in radians a second. */
const FISH_TURN = 3;
/** No animal stays by a fire: a crab runs off sideways as it does from the survivor, a fish turns and swims away. */
function fleeFire(dt: number): void {
  const lit = burning(game, palms, hand === 'fire' && present ? actor : null);
  if (!lit.length) return;
  for (const c of crabs) {
    const f = fireNear(c, lit);
    if (f) scare(c, f);
  }
  for (const fish of island.fish) {
    const f = fireNear(fish, lit);
    if (!f) continue;
    // Round to the heading straight away from the fire, the short way about.
    const d = Math.atan2(fish.j - f.j, fish.i - f.i) - fish.a;
    fish.a += Math.max(-FISH_TURN * dt, Math.min(FISH_TURN * dt, Math.atan2(Math.sin(d), Math.cos(d))));
  }
}

const END_FADE = 2500;
function setSail(): void {
  if (!canSail(game, actor, kindNow()) || paused || sleeping || ended) return;
  reach('sail');
  target = null;
  forget();
  bagUi.open(false);
  hold(null);
  ended = Infinity;
  sailing = new SetSail(world, actor, game.builds.find((b) => b.kind === 'raft')!, performance.now());
}
/** How far right the island reaches, in ground pixels, its palms' crowns with it. */
const ISLAND_END = Math.max(...beach.map((b) => island.screenOf(b.i, b.j).x)) + 40;
/** The raft sails on; once the island is out of view, the screen fades. */
function sailOn(dt: number, ms: number): void {
  sailing!.step(dt, ms, swell(ms));
  if (ended === Infinity && view.rect().x > ISLAND_END) finish();
}
/** The island's story is over: the sea chart, to sail on, or the end card the island has; under it the menu. */
function finish(): void {
  target = null;
  forget();
  if (saves()) finishIsland(bundle.id);
  ended = performance.now();
  const end = bundle.extra.end;
  veil.replaceChildren(...(end ? [label(caps(t(end[0])), C.moon, S * 2), ...wrap(t(end[1]), 100).map((line) => label(line, C.paper, S))] : []));
  veilDay = -1;
  setTimeout(() => {
    setPaused(true);
    if (!end) chart.show();
  }, END_FADE + (end ? 3500 : 0));
}

/** The storm's lightning burns down the tall palm nearest the survivor, so they see it. */
function strike(ms: number): void {
  if (!burnPalm(isle, game, actor)) return;
  target = null;
  think('think.aaah');
  // The mouth stays wide open instead of talking.
  actor.talkUntil = 0;
  aghast = ms;
  startle(SHOCK, ms);
}
/** When the lightning struck, while the survivor has not found words for it yet. */
let aghast: number | null = null;
/** They jump a moment after it, this high (in levels) and long, and speak once the shock is over. */
const JUMP = { after: 120, ms: 420, up: 1.2 };
const SHOCK: Reaction = { face: 'surprised', gesture: 'tremble', lasts: 1700, every: 0 };
/** How high they are in that jump. */
const jumpAt = (ms: number) => {
  const k = aghast === null ? 0 : (ms - aghast - JUMP.after) / JUMP.ms;
  return k > 0 && k < 1 ? JUMP.up * 4 * k * (1 - k) : 0;
};
function eat(item: BagItem): void {
  if (paused || sleeping) return;
  const food = FOOD[item]!;
  takeOne(game.bag, item);
  game.hunger = Math.min(1, game.hunger + food.fills);
  hold(hand && game.bag.includes(hand) ? hand : null);
  think(food.yum);
  reach(`ate:${item}`);
  reach('eat');
}

/** The hut, or the raft, is the quest, the survivor has said so, and it is not finished. */
const building = (kind: BuildKind) => questNow().goal === (kind === 'hut' ? 'hut' : 'sail') && !game.quest.done && !onceRaining && told()?.key !== questThought();
const buildingHut = () => building('hut');
/** What a build still lacks here, said at its place; else it is built, or built further. */
function build(kind: BuildKind): void {
  if (acts.buildable(kind)) return acts.build(kind);
  const lacks = lacksAt(isle, game, kind, actor);
  if (lacks?.length) think(`lack.${kind === 'raft' ? 'raft.' : ''}${lacks.includes('hammer') ? 'hammer' : lacks[0]}`);
}

/** Whether the storm has woken the survivor tonight; then only a fire lets them sleep again. */
let stormWoken = false;
/** How long the survivor has been under the hut's roof in the storm quest's storm, and how long it lasts then, in game seconds. */
let stormSat = 0;
const STORM_S = 15;
/** Why the survivor will not rest on the blanket now, if they will not. */
function noRest(): string | null {
  if (!dry(actor)) return 'think.wet';
  return sleepRefused(game, actor, weatherAt(kindNow(), kindTomorrow(), time)) ?? (stormWoken && stormWakes(game, actor, kindNow()) ? 'think.scared' : null);
}
/** On the blanket the narrator asks how long to rest. */
function askRest(): void {
  if (paused || sleeping || ended || telling()) return;
  const refused = noRest();
  if (refused) return think(refused);
  ask(nightfall(time) >= 1 ? 'rest.night' : 'rest.day', [
    ...restsAt(time).map((rest) => ({ text: `rest.${rest}`, pick: () => sleep(false, false, rest) })),
    { text: 'rest.no', pick: () => {} },
  ]);
}
function sleep(fainted: boolean, anywhere = false, rest: Rest = 'morning'): void {
  if (sleeping || ended) return;
  // The night is the island's: a faint in the cave (or a scene a way led to) wakes the survivor back on the island.
  if (world !== island) travel.leaveCave();
  const chosen = !fainted && !anywhere;
  const refused = chosen && noRest();
  if (refused) return think(refused);
  // In a storm, sleep out of the hut and away from a fire is broken by thunder, and then does not come back.
  const wakes = chosen && stormWakes(game, actor, kindNow());
  target = null;
  forget();
  // Chosen, sleep is on the blanket (the button only shows there): settled onto its middle.
  if (chosen) Object.assign(actor, BLANKET);
  // The survivor lies down and shuts their eyes; the night fades in once they lie.
  faceToLie();
  actor.lieDown(performance.now(), true, SLEEPS);
  clearVeil();
  sleeping = { start: performance.now() + LIE_MS, fainted, woken: false, wakes, rest };
}

/** The screen is black: the time slept goes by, until the morning or a waking before it. */
function sleepOver(s: NonNullable<typeof sleeping>): void {
  // Thunder: awake again in the same night.
  if (s.wakes) {
    stormWoken = true;
    return tellAfterFade('think.thunder');
  }
  if (s.fainted) return morning('fainted');
  const from = time, quest = game.quest.quest;
  // The storm slept out under the roof: what comes after it wakes the survivor.
  if (kindNow() === 'storm') reach('stormOver');
  const woken = game.quest.quest !== quest, night = !!waiting(game.quest, bundle.quests)?.night;
  const at = woken || night ? Math.max(time, DARK_AT + 60) : wakesAt(time, s.rest);
  if (at === null) return morning('slept');
  s.wakes = true;
  time = at;
  Object.assign(game, rested(game, time - from));
  if (night) tellAfterFade(startNight());
  else if (!woken) {
    reach('sleep');
    tellAfterFade(s.rest === 'dark' ? 'think.dark' : 'think.napped');
  }
  store();
}
/** The next quest, one that starts in the night, begins; its thought, to tell. */
const startNight = () => startQuest(next(game.quest, true, bundle.quests));

/**
 * The night is over: a new morning, with what the palms dropped and the sea brought, and maybe a new quest. Saved. `awake`:
 * the survivor saw it come, wherever they are, as tired as they were.
 */
function morning(night: 'slept' | 'fainted' | 'awake'): void {
  const awake = night === 'awake';
  if (night === 'slept') reach('sleep');
  if (!awake) Object.assign(game, wake(game, night === 'fainted'));
  game.flags = overnight(game.flags);
  stormWoken = false;
  game.day++;
  time = 0;
  warned.clear();
  // A night slept ends on the blanket: one who fainted somewhere crawled back to it in the dark.
  if (!awake) {
    Object.assign(actor, BLANKET);
    dog.heel();
    crabs.length = 0;
    flock?.fresh();
  }
  // A palm only drops a new coconut once the last one has been eaten.
  morningGifts(isle, game);
  island.fish.push(...spawnFish(island.floor, FISH_COUNT - island.fish.length, fishRandom));
  crabsOut = 0;
  gullDay();
  // A done quest gives way to the next, which brings what it needs; else the morning's own thought.
  const after = next(game.quest, true, bundle.quests);
  const thought = after !== game.quest ? startQuest(after) : awake ? null : morningThought();
  topUpStones(isle, game);
  showQuest();
  store();
  if (!thought) think('think.dawn');
  else (awake ? tell : tellAfterFade)(thought);
}

/** A morning with no new quest: what the weather is like, or on a fine day what the quest still wants. */
function morningThought(): string {
  const kind = kindNow();
  return kind === 'sunny' ? questThought() : `think.${kind}`;
}

/** The storm's lightning is still to come (it is not in the save: a game loaded waits for it again), at the latest when the fire quest needs it. */
const strikeDue = () => game.struck === null && (wantsFire(game) || (!game.quest.done && !!questNow().start?.some((e) => 'strike' in e)));
/** It waits until the survivor is awake and the quest's thought read. */
let strikeNow = strikeDue();
/** A quest was done: the game is saved as soon as nothing is under way. */
let saveSoon = false;
/** Whether this game is kept: one begun with `?new` only from its first sleep. */
let keeping = !opts.fresh;

/** Saves the game, if this one is saved; says so when the browser refuses. */
function store(): void {
  keeping = true;
  saveSoon = false;
  // What is in the air has landed by the time anyone is back.
  land(Infinity);
  game.time = time;
  // Back from a cave, or out of the water, they are on the blanket.
  game.at = onIsland() && dry(actor) && !actor.onLadder ? { i: actor.i, j: actor.j } : { ...BLANKET };
  game.chance = stateOf(chance);
  if (saves() && !saveGame(game, ISLAND_ID)) tellAfterFade('hint.notSaved');
}
/** Tells a thought once the fade has come back in. */
const tellAfterFade = (key: string) => {
  soon.push(key);
  setTimeout(() => { soon.splice(soon.indexOf(key), 1); tell(key); }, FADE.hold + FADE.in);
};
/** The thoughts waiting for the fade. */
const soon: string[] = [];
/** How dark the fade is now, and runs the morning at its darkest. */
function fadeAt(ms: number): number {
  const between = travel.fade(ms);
  if (between !== null) return between;
  if (!sleeping) return 0;
  const e = ms - sleeping.start;
  if (e < FADE.out) return Math.max(0, e) / FADE.out;
  if (!sleeping.woken) {
    sleeping.woken = true;
    if (sleeping.intro) {
      editor?.remove();
      editor = null;
      editing = false;
      startNew(sleeping.intro);
      faceToLie();
      actor.lieDown(ms, true, SLEEPS);
    }
    else sleepOver(sleeping);
  }
  if (e < FADE.out + FADE.hold) return 1;
  if (e < FADE.out + FADE.hold + FADE.in) return 1 - (e - FADE.out - FADE.hold) / FADE.in;
  const intro = !!sleeping.intro;
  sleeping = null;
  // Morning: lying there, the survivor opens their eyes, and a moment later gets up.
  actor.asleep = false;
  // At the start they wonder first, and get up at the tap that puts the thought away.
  if (intro) setTimeout(() => ((bundle.extra.arrives ? undefined : tell('think.howHere')), tell(questThought())), WAKE_MS);
  else setTimeout(() => actor.rouse(performance.now()), WAKE_MS);
  return 0;
}

/**
 * The cave's lights, tile by tile (see `World.lightField`): its own (the daylight at its open side, its crystals,
 * mushrooms and torches), and the torch or lantern in hand, which flickers a little. Reaches are in tiles.
 */
function caveLamps(me: Thing | null, ms: number, night: number): TileLamp[] {
  // The halo of what is in hand (its particle system's), in tiles.
  const held = me?.fx ? tileHalo(particleSystem(me.fx.system), actor, ms) : null;
  return [...caveOwnLamps(world, ms, night), ...(held ? [held] : [])];
}

/** Hints said once a game (and again after a reload): how to eat, where to make something and how to put things down. */
const taught = new Set<Key>();
function teach(key: Key, when: () => boolean): void {
  // The game's own hints hold everything still, so they wait for the walk to end.
  if (!(target && isHint(key)) && !thinking() && !telling() && !taught.has(key) && when()) {
    taught.add(key);
    think(key);
  }
}
/** How long the player has been at the same step, in real seconds, and when they get its hint: the first quest's sooner, and again after as long twice over. */
let stuck = 0;
let stuckAt = '';
const HINT_S = 50, FIRST_HINT_S = 20;
function hintIfStuck(dt: number): void {
  const hint = resting() ? null : hintNow(game, bundle.quests, nightfall(time) >= 1);
  // Any headway counts: the next step is another, or one of several more is done.
  const step = `${game.quest.quest} ${hint} ${stepsOf(game, bundle.quests)}`;
  // Nor is someone stuck who sits by the fire.
  if (step !== stuckAt || actor.sitting) [stuckAt, stuck] = [step, 0];
  stuck += dt;
  if (!hint || thinking() || (target && isHint(hint)) || stuck < (game.quest.quest === 0 ? FIRST_HINT_S : HINT_S)) return;
  stuck = -HINT_S;
  think(hint);
}
/** Asked to sit down by the fire: as soon as the survivor has come to a stand. */
let sitSoon = false;
/** How long they have sat by a fire, in seconds; how near one has to be; when a memory comes; how many there are. */
let satFor = 0;
const BY_FIRE = 2.2, MEMORY_S = 5, MEMORIES = 4;
/** Sitting by a fire does the survivor good, up to this much energy: no bed, but enough to stay up. */
const FIRE_REST = { upTo: 0.6, perS: 1 / 300 };
/** By the fire: they rest, and once a night something comes back to them, each memory once a game, in their order. */
function byTheFire(dt: number): void {
  if (sitSoon && actor.standing) {
    sitSoon = false;
    // Hands free to warm them.
    hold(null);
    actor.sit(performance.now());
  }
  if (!actor.sitting || !onIsland() || !game.fires.some((f) => Math.hypot(f.i - actor.i, f.j - actor.j) < BY_FIRE)) return void (satFor = 0);
  satFor += dt;
  if (game.energy < FIRE_REST.upTo) game.energy = Math.min(FIRE_REST.upTo, game.energy + dt * opts.speed * fast * FIRE_REST.perS);
  if (satFor < MEMORY_S || nightfall(time) < 1 || thinking() || game.flags.includes('day.fireside')) return;
  const n = Array.from({ length: MEMORIES }, (_, k) => k + 1).find((k) => !game.flags.includes(`fireside.${k}`));
  if (!n) return;
  game.flags.push('day.fireside', `fireside.${n}`);
  think(`fireside.${n}`);
}
/** Thoughts said once a day. */
const warned = new Set<Key>();
function warnOnce(key: Key, when: boolean): void {
  if (when && !warned.has(key)) {
    warned.add(key);
    think(key);
  }
}

// ------------------------------------------------------------------ the loop

function centerOn(at: { i: number; j: number }): void {
  const p = world.screenOf(at.i, at.j);
  view.cam.x = p.x;
  view.cam.y = p.y - 16;
}
centerOn(actor);

/**
 * Panning is free, but never so far that the survivor leaves the middle of the view: like a follow camera's dead
 * zone, the view is pushed along when they near its edge, walking or panned. Before there is a survivor, open sea.
 */
/** How far the view has made room for the open bag, 0 to 1. */
let bagRoom = 0;
function keepInView(dt: number): void {
  if (!present || editing) {
    const p = world.screenOf(scene.spawn.i, scene.spawn.j);
    view.cam.x = p.x;
    view.cam.y = p.y - SEA_AWAY;
    return;
  }
  if (sailing) {
    // The raft comes to the middle of the view and stays there.
    const r = world.screenOf(sailing.raft.i, sailing.raft.j), k = Math.min(1, dt * 1.5);
    view.cam.x += (r.x - view.cam.x) * k;
    view.cam.y += (r.y - 20 - view.cam.y) * k;
    return;
  }
  const p = world.screenOf(actor.i, actor.j);
  const work = craftUi.at() && atWork();
  if (work) {
    // The stump or the pot in the middle of what the bag and the tray leave to be seen.
    const s = world.screenOf(work.i, work.j), under = innerHeight - craftUi.tray.getBoundingClientRect().top, k = Math.min(1, dt * 7);
    view.cam.x += (s.x - view.cam.x) * k;
    view.cam.y += (s.y - 14 + under / 2 / view.zoom - view.cam.y) * k;
    bagRoom = 1;
    return;
  }
  // Within the middle half of the view, clear of the bars and the bag at its edges; the body is centred 16 above the feet.
  const mx = view.w / 4;
  const my = view.h / 4;
  view.cam.x = Math.min(p.x + mx, Math.max(p.x - mx, view.cam.x));
  // With the bag open, the feet stay above it.
  const open = !bag.classList.contains('shut');
  bagRoom = Math.max(0, Math.min(1, bagRoom + (open ? dt : -dt) / 0.3));
  const low = 16 + my, clear = Math.min(low, view.h / 2 - bag.offsetHeight / view.zoom - 6);
  view.cam.y = Math.max(p.y - low + (low - clear) * bagRoom, Math.min(p.y - 16 + my, view.cam.y));
}
/** How far up from the island the start screen looks, in ground pixels: far enough that none of it shows. */
const SEA_AWAY = 400;

/** The lightning strike being drawn, for the few seconds its bolt and burst last. */
let strikeFx: Strike | null = null;
/** Splinters flying from the crate smashed. */
let bursts: Burst[] = [];
/** The palm just cut down, while it falls: its fall, once it is drawn. */
let falling: { k: number; fall: Fall | null } | null = null;
const particles = new Particles();
/** The time of the last frame; none before the first, which then moves nothing on (how long the page took to load does not count). */
let last: number | null = null;
/** The moment the game was paused at, while the pause menu is up. */
let stopped: number | null = null;
/** Whether frames draw: the playthrough's test hook turns drawing off to run the game's rules fast (see the end of this file). */
let drawing = true;
/** Whether a frame has failed; the first failure is reported, later ones only logged. */
let failed = false;
/**
 * Runs a frame and asks for the next one whatever happens in it, so one bad frame does not stop the game for good.
 * The first error goes to `reportError` (the console, and the page's error box in index.html).
 */
/** Frames run so far, and the time of the last: the playthrough checks that only its own clock moves the game. */
let frames = 0;
function frame(ms: number): void {
  frames++;
  try {
    step(ms);
  } catch (e) {
    if (failed) console.error(e);
    else reportError(e);
    failed = true;
  }
  requestAnimationFrame(frame);
}
/** One frame: the clock, walking, the creatures, the sky, drawing the world, and the page around it, in that order. */
function step(ms: number): void {
  const begun = performance.now();
  const dt = last === null ? 0 : Math.min(0.1, (ms - last) / 1000);
  last = ms;
  view.update(dt);
  keepInView(dt);
  // Before the first survivor, while making one and in the wardrobe, only the menu or editor, and the menu button.
  for (const b of [bag, bagUi.button, craftUi.tray]) setHidden(b, !present || !!editor || !!sailing);
  // Taken away from there, asleep say, it is over.
  if (craftUi.at() && (sleeping || !atWork())) bagUi.open(false);
  if (!paused) craftUi.step();
  for (const b of [hudBox, actions]) setHidden(b, !present || !!editor || !!sailing || !!craftUi.at());
  for (const b of [craftUi.back, craftUi.book]) setHidden(b, !craftUi.at());
  // Sleep fades out and back in; setting sail fades out for good.
  const fade = ended ? Math.max(0, Math.min(1, (ms - ended) / END_FADE)) : fadeAt(ms);

  placeSpots();
  // Behind the pause menu the whole island stands still, sea and all: drawn on, as the view may change, but at the moment it was
  // paused. Not the sea behind the title, nor a fade under way.
  stopped = paused && started && present && !editing && !sleeping && !ended && !travel.warping() ? stopped ?? ms : null;
  const now = stopped ?? ms, by = stopped === null ? dt : 0;
  live(by);
  walk(by, now);
  stir(by, now);
  const sky = skyNow(now, by);
  react(now, by, sky);
  noticeWeather(now);
  rainTalk(now);
  if (aghast !== null && now >= lookingUp) {
    aghast = null;
    think('think.struck');
  }
  stepTalk();
  if (!drawing) return;
  const { things, me } = sceneThings(now, sky.striking);
  draw(now, by, begun, things, me, fade, sky);
  showPage(ms, fade, sky.weather);
}

/** How far a build has got: its stages done. */
const stageOf = (kind: BuildKind) => game.builds.find((b) => b.kind === kind)?.stage ?? 0;

/** The clock and the survivor's needs run while they are up and about (fainting when one runs out); their face shows how they feel. */
function live(dt: number): void {
  if (!paused && !sleeping && !ended && !telling()) {
    time += dt * opts.speed * fast;
    Object.assign(game, drain(game, dt * opts.speed * fast));
    warnOnce('think.hungry', game.hunger < LOW);
    warnOnce('think.tired', game.energy < LOW);
    const shark = !dry(actor) && !!sharkNear(sharks, actor, SHARK_SEEN);
    // No thought for later: they stop short at the sight.
    if (shark && !warned.has('think.shark')) target = null;
    warnOnce('think.shark', shark);
    teach('hint.canEat', () => !craftUi.at() && game.bag.some((item) => FOOD[item]));
    teach('hint.canCraft', () => onIsland() && !craftUi.at() && canMake(game.bag, 'stump'));
    teach('hint.canCook', () => onIsland() && !craftUi.at() && game.bag.includes('pot') && game.fires.some((f) => Math.hypot(f.i - actor.i, f.j - actor.j) < 4));
    teach('hint.canDrop', acts.bagFull);
    // All there is to do is go where it is built.
    teach('think.toSite', () => buildingHut() && onIsland() && !lacking('hut', stageOf('hut'), game.bag).length && !lacksAt(isle, game, 'hut', actor));
    teach('think.toBeach', () => questNow().goal === 'sail' && onIsland() && !stageOf('raft') && !lacking('raft', 0, game.bag).length && !acts.buildable('raft'));
    // With a pot at hand the fish is for the soup.
    teach('hint.canGrill', () => onIsland() && !game.bag.includes('pot') && (holds(game.bag, 'fish') || game.bag.includes('crab')) && game.fires.some((f) => !f.pot && Math.hypot(f.i - actor.i, f.j - actor.j) < 4));
    teach('think.nightFish', () => nightfall(time) >= 1 && onIsland() && game.bag.includes('spear') && island.fish.some((f) => Math.hypot(f.i - actor.i, f.j - actor.j) < 3));
    byTheFire(dt);
    hintIfStuck(dt);
    if (saveSoon && keeping && !thrown.length && !travel.warping()) store();
    // The storm passes while the survivor waits under the roof.
    if (questNow().goal === 'stormOver' && kindNow() === 'storm' && onIsland() && sheltered(game, actor) && (stormSat += dt * opts.speed * fast) >= STORM_S) reach('stormOver');
    // The night goes by without being slept too: what starts in it starts once it is dark, and after it comes the morning.
    if (time >= DARK_AT && waiting(game.quest, bundle.quests)?.night) {
      tellOnceRaining(startNight());
      saveSoon = true;
    }
    if (time >= MORNING_AT && !travel.warping()) morning('awake');
    // Not on the way to another scene: they would wake up there.
    if (faints(game) && !travel.warping()) {
      think('think.faint');
      sleep(true);
    }
  }
  feel();
}

/** The survivor walks the way planned: ladders climbed, doors opened on the way, what was tapped picked up at the end. */
function walk(dt: number, ms: number): void {
  if (sailing) return sailOn(dt, ms);
  let di = 0;
  let dj = 0;
  let run = false;
  /** A door opened on the way, which the survivor waits at rather than giving the way up. */
  let doorOpen = false;
  if (target && !paused && !sleeping && !telling() && ms >= lookingUp && !actor.onLadder) {
    // On at each turn of the way once there (the walk stops on it), so the next stretch starts where it was planned from.
    if (target.way.length > 1 && Math.hypot(target.way[0].i - actor.i, target.way[0].j - actor.j) < 0.02) {
      // At the foot or top of a ladder on the way: up or down it, then on.
      const at = target.way.shift()!;
      if (at.climb) actor.climb(at.climb, ms);
    }
    const next = target.way[0];
    const goal = target.way[target.way.length - 1];
    di = next.i - actor.i;
    dj = next.j - actor.j;
    run = target.run;
    // A door on the way opens as the survivor comes up to it; one that will not is as far as they get.
    const door = actor.onLadder ? null : world.doorAhead(actor, next);
    if (door) {
      doorOpen = travel.openDoor(door);
      if (!doorOpen) {
        think(door.state === 'locked' ? 'think.locked' : 'think.noWay');
        target = null;
        di = dj = 0;
      }
    }
    // A crab is walked right up to the spot just near enough, not within the usual reach of it.
    if (!target || actor.onLadder) {
      // Stopped at a door, or climbing.
    } else if (target.pick && !target.way.some((q) => q.climb) && Math.hypot(goal.i - actor.i, goal.j - actor.j) < ('crab' in target.pick || 'blanket' in target.pick ? 0.12 : REACH)) {
      acts.arrive(target.pick);
      target = null;
      di = dj = 0;
    } else if (target.way.length === 1 && Math.hypot(di, dj) < 0.08) {
      target = null;
      di = dj = 0;
    }
  }
  const before = [actor.i, actor.j], climbed = actor.onLadder;
  // shortcut: slowness scales the step, so the walk cycle plays at full rate; add a speed to Actor if it reads as sliding.
  actor.update(world, paused || telling() ? 0 : dt * speedOf(game), di, dj, run, ms);
  // A way that stalls (something moved into it) is planned again from here, a few times; one that still cannot be
  // walked is given up rather than walked against forever (not while climbing, which ends straight up or down).
  if (target && before[0] === actor.i && before[1] === actor.j && !paused && !actor.rising && !climbed && !actor.onLadder && !doorOpen && (di || dj)) {
    const again = (target.replans ?? 0) < REPLANS ? findPath(world, actor, target.way[target.way.length - 1], passable) : [];
    target = again.length ? { ...target, way: again, replans: (target.replans ?? 0) + 1 } : null;
  }
  travel.climbedDown();
  if (present && !sleeping) travel.throughCave();
  if (!present || paused || sleeping || ended || telling() || travel.warping()) return;
  remember();
  comeNear();
  if (doneAlready(game, bundle.quests)) reach(questNow().goal);
}

/** Who talks to themselves now, and what they say. */
let muttering: { at: Placed; key: string } | null = null;
/** One joke in so many spells of `SPELL` ms; its end comes after `END` ms, the laugh at it from `LAUGH` to `OVER`. */
const SPELL = 11_000, JOKE_EVERY = 4, END = 4200, LAUGH = 5400, OVER = 8800;
/** The island's life: animals fleeing fires, fish and sharks swimming, thrown things landing, crabs coming out on a windy day. */
function stir(dt: number, ms: number): void {
  if (!paused && !sleeping && !telling() && onIsland()) fleeFire(dt);
  // At night the fish are half asleep, and easier to spear.
  swim(island.fish, island.floor, dt * (1 - FISH_DOZE * nightfall(time)), fishRandom);
  cruise(sharks, island.floor, paused || sleeping ? 0 : dt, fishRandom);
  land(ms);
  gulls(dt, ms);
  const still = paused || telling() || !!ended;
  if (freed()) dog.update(still && !sleeping ? 0 : dt, ms);
  muttering = null;
  if (onIsland()) for (const s of strolls.keys()) if (!spots.includes(s)) strolls.delete(s);
  for (const s of spots) if (s.def.person) {
    const a = personAt(s), walks = !!s.def.byFire && stroll(s, a, still ? 0 : dt, ms);
    // The eyes and head follow whoever comes near; the body turns only to talk (talkTo), and back once they have gone.
    const close = Math.hypot(s.i - actor.i, s.j - actor.j) < 3;
    a.watch(close ? { i: actor.i - s.i, j: actor.j - s.j } : null);
    if (walks) continue;
    if (!telling()) {
      const fire = s.def.byFire && game.fires.at(-1);
      if (!close) a.lookAt(fire ? fire.i - s.i : 1, fire ? fire.j - s.j : 0);
      // Now and then a grin, and sometimes a joke told to themselves and laughed at; in a talk its words say which face.
      const t = ms % SPELL, spell = Math.floor(ms / SPELL), jokes = bundle.extra.jokes ?? [], joke = spell % JOKE_EVERY === JOKE_EVERY - 1 && jokes[Math.floor(spell / JOKE_EVERY) % jokes.length];
      const laughs = joke && t >= LAUGH && t < OVER;
      if (joke && t < OVER) muttering = { at: s, key: joke[t < END ? 0 : 1] };
      if (joke && (t < 2000 || (t >= END && t < LAUGH))) a.talkUntil = ms + 50;
      if (laughs) a.gesture('chuckle', ms - ((t - LAUGH) % 1200));
      a.setLook(personLook(s.def.person, laughs ? 'laughing' : !joke && t < 2500 ? 'grin' : undefined));
    }
    if (!s.def.byFire) a.update(world, paused ? 0 : dt, 0, 0, false, ms);
  }
  // In the dark the crabs walk up out of the sea, one every so often, and a wind drives them up the beach by day too.
  const dark = nightfall(time) >= 1;
  if (!paused && !sleeping && !telling() && (dark || kindNow() === 'windy') && crabs.length < CRAB_NIGHT && crabsOut < CRAB_NIGHT * (dark ? 2 : 1) && (crabIn -= dt) <= 0) {
    crabIn = CRAB_EVERY[0] + fishRandom() * (CRAB_EVERY[1] - CRAB_EVERY[0]);
    const c = spawnCrab(island, fishRandom);
    if (c) {
      crabs.push(c);
      crabsOut++;
    }
  }
  scuttle(crabs, island, paused ? 0 : dt, fishRandom, sleeping || !onIsland() ? null : actor);
}

const reactTo = reactions();
/** Since when the survivor stands with nothing to do; whether the dog has been away; and what a gull just took. */
let stillSince = 0, dogAway = false, robbed: { i: number; j: number } | null = null;
/** How near things must be to be looked at, in metres. */
const SIGHT = 6;
/** What the quest is about, near the survivor: its spots, or the thing on its icon lying about. */
function sightNear(): { i: number; j: number } | null {
  const { sees, icon } = questNow();
  const all = [...spots.filter((s) => sees && (s.def.who ?? s.def.id) === sees), ...(onIsland() ? game.lying.filter((l) => l.item === icon) : [])];
  const far = (s: { i: number; j: number }) => Math.hypot(s.i - actor.i, s.j - actor.j);
  return all.filter((s) => far(s) < SIGHT).sort((a, b) => far(a) - far(b))[0] ?? null;
}
/** The weather the survivor has noticed, and until when they look up at a new one or at the lightning: a walk waits that long. */
let noticed: Kind | null = null, lookingUp = 0;
const LOOK_UP: Reaction = { face: 'surprised', gesture: 'startle', lasts: 1500, every: 0 };
/** Once a change of weather can be seen they look up at it, surprised; one that came while they slept is no news. */
function noticeWeather(ms: number): void {
  const kind = kindNow();
  if (!present || sleeping || noticed === null) return void (noticed = kind);
  if (kind === noticed || paused || ended || telling() || inCave() || travel.warping() || actor.onLadder || actor.rising || !shownWeather) return;
  const due = weatherAt(kind, kindTomorrow(), time), shown = shownWeather;
  if (shown.rain < due.rain / 2 || (['cloud', 'wind', 'fog'] as const).some((k) => Math.abs(shown[k] - due[k]) > 0.25)) return;
  noticed = kind;
  startle(LOOK_UP, ms);
}
/** They look up, all eyes, whatever they were doing. */
function startle(what: Reaction, ms: number): void {
  lookingUp = ms + what.lasts;
  reacting = { what, at: null, until: lookingUp };
  dress();
  actor.watch(null);
  // Seen from behind they turn round, so their face is seen.
  if (FACING_VIEWS[actor.facing].back) actor.lookAt(1, 1);
  actor.attend(ms, what.lasts, 'up');
  actor.gesture(what.gesture, ms);
}

/** The survivor, standing about, reacts to what goes on: the eyes follow it, and the head where it is too far round for them. Any order given ends it. */
function react(ms: number, dt: number, sky: { flashNow: number; striking: boolean }): void {
  const free = present && !paused && !editing && !sleeping && !ended && !telling() && !travel.warping() && !target && actor.standing;
  if (!free) stillSince = ms;
  if (reacting && ((!free && ms >= lookingUp) || ms >= reacting.until)) {
    reacting = null;
    actor.watch(null);
    dress();
  }
  if (reacting?.at) actor.watch({ i: reacting.at.i - actor.i, j: reacting.at.j - actor.j });
  const taken = robbed, pet = freed() && dog.here() ? dog.at() : null, away = pet ? Math.hypot(pet.i - actor.i, pet.j - actor.j) : Infinity, back = dogAway && away < 2.5;
  robbed = null;
  dogAway = freed() && (away > SIGHT || (dogAway && !back));
  if (!free) return;
  const shark = onIsland() ? sharkNear(sharks, actor, SHARK_SEEN) : null, thief = onIsland() ? flock?.thief() : null;
  const next = reactTo({
    theft: taken, drip: inCave() && dripsOn(world, actor, ms, dt), thunder: !inCave() && ms >= lookingUp && (sky.striking || sky.flashNow > 0.5),
    shark: shark && finShows(shark, ms) && shark, thief: thief && Math.hypot(thief.i - actor.i, thief.j - actor.j) < SIGHT && thief, dog: back && pet, sight: sightNear(),
  }, ms, ms - stillSince);
  if (!next) return;
  const { what, at } = next;
  reacting = { what, at, until: ms + what.lasts };
  dress();
  actor.attend(ms, what.lasts);
  actor.gesture(what.gesture, ms);
}

/** The weather as it is shown, which follows the game's a little behind; none yet before the first frame. */
let shownWeather: Weather | null = null;

/** The weather now and how dark the night is, set on the worlds; and the fire quest's lightning, when it is due. */
function skyNow(ms: number, dt: number): { weather: Weather; night: number; flashNow: number; striking: boolean } {
  // Before the survivor is on the island (the menu, the editor, the fade in), a sunny sea, not the last game's weather.
  const away = !present || editing || (sleeping?.intro && !sleeping.woken);
  const due = away ? weatherAt('sunny', 'sunny', 0) : weatherAt(kindNow(), kindTomorrow(), time);
  const weather = (shownWeather = away || sleeping || !shownWeather ? due : drift(shownWeather, due, dt));
  const night = nightfall(time);
  island.setWeather(asSeen(weather, night));
  island.night = world.night = inCave() ? 0 : night;
  // No weather in the cave; another scene a way led to has the island's.
  if (inCave()) world.setWeather(CLEAR);
  else if (world !== island) world.setWeather(asSeen(weather, night));
  const flashNow = flashAt(ms, weather);
  // The storm's lightning, once the survivor is awake and its thought read: a bolt into the palm, its crown bursting.
  if (game.struck !== null) strikeNow = false;
  const striking = strikeNow && present && !paused && !sleeping && !telling() && !soon.length && !onceRaining && onIsland();
  if (striking) {
    strikeNow = false;
    strike(ms);
  }
  return { weather, night, flashNow, striking };
}

/** The logs of a palm still falling are not seen yet. */
const underFall = (l: { item: string; i: number; j: number }) => !!falling && l.item === 'log' && Math.hypot(l.i - palms[falling.k].i, l.j - palms[falling.k].j) < 1.5;
/** Everything drawn in the scene the survivor is in, the survivor among it (`me`, null before there is one). */
function sceneThings(ms: number, striking: boolean): { things: Thing[]; me: Thing | null } {
  /** The plants' and props' wind frame, six a second. */
  const windFrame = Math.floor((ms / 1000) * 6) % FRAMES;
  const plants = world.plantThings(windFrame);
  const struckAt = onIsland() ? game.struck ?? -1 : -1, cut: Thing[] = [];
  if (onIsland()) for (const k of game.felled) {
    const palm = plants[k], foot = world.screenOf(palm.spot.i, palm.spot.j);
    plants[k] = cutStump(palm);
    if (falling?.k !== k) continue;
    // Away from the survivor.
    const fall = (falling.fall ??= new Fall(palm, foot.x < world.screenOf(actor.i, actor.j).x ? -1 : 1, ms));
    bursts.push(...fall.bursts(foot, ms));
    if (fall.done(ms)) falling = null;
    else cut.push(fall.thing(ms));
  }
  if (striking && struckAt >= 0) {
    const palm = plants[struckAt];
    const foot = world.screenOf(palm.spot.i, palm.spot.j);
    const b = breakOf(palm);
    strikeFx = new Strike({ x: foot.x + b.dx, y: foot.y + b.dy }, foot.y, ms);
  }
  if (struckAt >= 0) plants.splice(struckAt, 1, ...stumpThings(plants[struckAt], ms));
  const campfires = onIsland() ? game.fires.flatMap((f) => [...campfireThings(groundSpot(f), ms), ...(f.pot ? [spotThing('pot-hung', f, world)] : [])]) : [];
  const hutBuild = game.builds.find((b) => b.kind === 'hut'), hut = hutBuild && hutBuilding(hutBuild.stage);
  // A cave tried on its own as the island keeps its rock walls.
  if (!islandScene.cave) island.buildings = hut ? [hut] : [];
  // The survivor shows as a silhouette where ground in front hides them.
  const body = actor.thing(world, ms), up = jumpAt(ms);
  const me = present && !travel.hidden() ? { ...body, ...(up && { spot: { ...body.spot, level: body.spot.level + up }, casts: body.spot }), silhouette: true } : null;
  const hutParts = hut && onIsland() && !islandScene.cave ? hutThings(hut, !!me, ms) : [];
  acts.swingLids(ms);
  // The island's own things lie on the island: none of them show in the cave or in another scene a way led to.
  const pet = freed() ? dog.thing(ms) : null;
  const scenery = [...plants, ...cut, ...world.itemThings(), ...world.propThings(windFrame), ...spotThings(ms), ...(pet ? [pet] : [])];
  const things: Thing[] = inCave() ? [...scenery, ...caveThings(world), ...world.decorThings(ms), ...scene.people.map((p) => propThing(p, ms))]
    : !onIsland() ? [...scenery, ...world.decorThings(ms), ...scene.people.map((p) => propThing(p, ms))] : [
    ...(cave ? [still(cave.face, mouthThing)] : []),
    ...scenery,
    ...(buildingHut() && stageOf('hut') < 4 ? [still(SITE_AT, hutSiteThing)] : []),
    ...(RAFT_SITE && building('raft') && !stageOf('raft') ? [still(RAFT_SITE, raftSiteThing)] : []),
    still(BLANKET, blanketThing), ...game.lying.filter((l) => !underFall(l)).map((l) => still(l, lyingAt(l.item, l))), ...(game.hat ? [still(game.hat, hatThing(game.who))] : []),
    ...thrown.map((t) => thrownThing(t, ms)), ...(sailing ? [raftAfloat(sailing.raft, world, swell(ms))] : game.builds.filter((b) => b.kind === 'raft').map((b) => raftThing(b.stage, groundSpot(b)))),
    ...campfires, ...crabs.map((c) => crabThing(world, c, ms)), ...sharks.map((s) => finThing(s, ms, island.water)),
    ...(flock && kindNow() !== 'storm' ? gullThings(flock, world, ms, LYING) : []),
  ];
  if (nightfall(time) > 0.7 && onIsland()) things.push(...eyesIn(thickets, game.day, ms, [actor, ...(pet ? [dog.at()] : []), ...burning(game, palms, null)]).map((p) => flameThing('eyes', groundSpot(p), ms)));
  // The scene's own walls, those in front of the survivor dissolving as they walk.
  things.push(...world.wallThings(actor, ms));
  things.push(...hutParts, ...(me ? [me, ...actor.dropThings()] : []));
  // The torch's flame, glowing, at its point in the survivor's hand.
  if (me?.fx && hand === 'fire') things.push(flameOn(me, me.fx, ms));
  return { things, me };
}

/** Where the light out at sea is, from the hut, in metres: out in the deep, up the screen. */
const FAR_LIGHT = { i: -4.7, j: -5.5 };
/** How much of a flash is left with soft lightning set. */
const SOFT_FLASH = 0.15;

/** Composes the scene, lights it (the cave's lamps, or daylight, weather and lightning) and shows it, with sparks and bursts. */
function draw(ms: number, dt: number, begun: number, things: Thing[], me: Thing | null, fade: number, sky: ReturnType<typeof skyNow>): void {
  const { weather, night, flashNow, striking } = sky;
  const rect = view.rect();
  const dark = inDark();
  const lamps = dark ? caveLamps(me, ms, night) : things.flatMap((t) => (t.fx && tileHalo(particleSystem(t.fx.system), t.spot, ms)) ?? []);
  const field = dark || lamps.length ? world.lightField(lamps) : null;
  const tint = tintAt(time);
  // A flash lights the world as bright as day for a moment, at night too, then shows it stark.
  const flash = (striking ? 1 : flashNow) * (1 - fade) * (prefs.softFlashes ? SOFT_FLASH : 1);
  aimRims(things, field, dark ? null : { dark: tint.amount / TINTS.night.amount, flash });
  let t0 = part('things', begun);
  const image = world.compose(rect, things, undefined, false, ms);
  t0 = performance.now();
  // The particle systems of what is drawn (fires, wall torches, what is in hand): their sparks, and their halos in the dark.
  const emitters = emittersOf(things, world.ground);
  particles.emit(emitters, ms, paused ? 0 : dt);
  // Smoke is darker at night than the light alone makes it, or it stands out pale against the dark sea.
  particles.draw(image, rect, ms, false, 1 - 0.4 * night);
  if (dark) {
    lightByTile(image, caveTint(scene), fade, world.spots!, field!);
    drawBeams(image, rect, world, ms, night, fade);
    drawDrips(image, rect, world, ms, fade);
  } else {
    light(image, weatherLight(weather, night));
    light(image, { ...tint, amount: tint.amount * (1 - flash) }, fade, halos(emitters, rect, ms));
    lightning(image, flash);
  }
  t0 = part('light', t0);
  particles.draw(image, rect, ms, true);
  const far = bundle.id === 'tutorial' && present && onIsland() ? farLight(game.day, time) * (1 - fade) : 0;
  if (far > 0) drawFarLight(image, rect, world.screenOf(HUT_AT.i + FAR_LIGHT.i, HUT_AT.j + FAR_LIGHT.j), far, ms);
  strikeFx?.draw(image, rect, ms);
  if (strikeFx?.done(ms)) strikeFx = null;
  for (const b of bursts) b.draw(image, rect, ms);
  bursts = bursts.filter((b) => !b.done(ms));
  view.show(image);
  part('show', t0);
  part('whole frame', begun);
  frameDone();
}

/** The page around the picture: the day and bars, the buttons for what can be done here, the night's veil, the thought bubble. */
function showPage(ms: number, fade: number, weather: Weather): void {
  const { phase } = phaseAt(time);
  status.draw(t('day', { n: game.day }), phase === 'day' ? 'sun' : phase === 'night' ? 'moon' : 'dusk', game.hunger, game.energy, LOW);
  const away = !!ended || !onIsland();
  setHidden(potButton, away || !acts.potFire());
  setHidden(sleepButton, away || !onBlanket(actor));
  // Looks disabled while sleep is refused, but still takes a press, which says why not.
  setAttr(sleepButton, 'aria-disabled', String(!!sleepRefused(game, actor, weather)));
  // At the place of the hut or the raft its button shows as soon as it is the task, looking disabled while something is missing: a press says what.
  for (const k of BUILD_KINDS) {
    const can = !away && !!acts.buildable(k);
    setHidden(buildButtons[k], !can && (away || !building(k) || !lacksAt(isle, game, k, actor)));
    setAttr(buildButtons[k], 'aria-disabled', String(!can));
  }
  showQuest();
  setHidden(eatButton, !hand || !FOOD[hand]);
  setHidden(putButton, bag.classList.contains('shut') || !hand || hand === 'fire' || !onIsland());
  setHidden(dogButtons.go, !dogAsked);
  setHidden(dogButtons.stay, !dogAsked || dog.staying());
  setHidden(dogButtons.come, !dogAsked || !dog.staying());
  setHidden(dogButtons.sniff, !dogAsked);
  setHidden(dogButtons.pet, !dogAsked);
  setHidden(sailButton, away || !canSail(game, actor, kindNow()));
  setStyle(veil, 'opacity', String(fade));
  // A new day's title; thunder waking the survivor in the same night gets none.
  if (fade >= 1 && veilDay !== game.day && !ended && !travel.warping() && !sleeping?.wakes) {
    veilDay = game.day;
    veil.replaceChildren(label(caps(t('day', { n: game.day })), C.moon, S * 2));
  }
  // The passing thought over the survivor's head.
  const foot = world.screenOf(actor.i, actor.j);
  const head = view.toScreen(foot.x, foot.y);
  follow(ms, head.x, head.y - 46 * view.zoom);
  // What someone else says to themselves; not over the survivor's own words.
  const by = muttering && !paused && !editing && !sleeping && !ended && !telling() && !thinking() && onIsland() ? muttering : null;
  const at = world.screenOf((by?.at ?? actor).i, (by?.at ?? actor).j), over = view.toScreen(at.x, at.y);
  mutter(by && by.key, over.x, over.y - 40 * view.zoom);
}
requestAnimationFrame(frame);

// `?cave`, or `?scene=` with a cave of the story: a default survivor, straight into it with the lantern in hand, playing at once.
const into = opts.cave ? cave?.world : startsIn ? travel.worldOf(opts.scene!) : null;
if (into && !back) {
  startNew(firstWho());
  hold('lantern');
  travel.goInto(into, into.scene.spawn);
  started = true;
  setPaused(false);
}

// `?quest=`: who plays, or a default survivor, at once at that quest, at its time of day; later than the first one, by the blanket.
if (opts.tryout && !into && !back) {
  startNew(structuredClone(player()?.state ?? firstWho()));
  if (opts.startQuest) {
    Object.assign(actor, BLANKET);
    centerOn(actor);
    dog.heel();
  }
  if (atNight(bundle.quests, opts.startQuest)) time = DARK_AT;
  started = true;
  setPaused(false);
  run(questNow().start ?? [], { ...idle, tell });
  tell(questThought());
}

// Back from the editor: on with the game where it was left.
if (back) {
  travel.arrive(back.scene, back.at, back.outside);
  actor.facing = back.facing as typeof actor.facing;
  hold(back.hand);
  crabs.push(...back.crabs);
  ({ crabsOut, stormWoken, strikeNow } = back);
  dog.heel();
  dog.stay(back.dogStays);
  back.taught.forEach((k) => taught.add(k as Key));
  back.warned.forEach((k) => warned.add(k as Key));
  // No title of the day: it has been going on.
  veilDay = game.day;
  started = true;
  for (const p of back.pending) {
    if ('key' in p) tell(p.key);
    else if (bundle.dialogues[p.talk]?.nodes[p.node]) talkTo(p.talk, p.node);
  }
  setPaused(back.paused);
}

// The dev server's test hook, for scripts/playthrough.mjs: the game's own state to read, and its own handlers to call
// (a tap, holding things in the bag, sleeping, building, sailing). Nothing here changes a rule; the published
// build has none of it.
if (import.meta.env.DEV) {
  const at = (p: { i: number; j: number }) => ({ i: Math.round(p.i * 100) / 100, j: Math.round(p.j * 100) / 100 });
  (window as any).__test = {
    state: () => ({
      seed: game.seed, frames,
      story: bundle.id, day: game.day, hunger: game.hunger, energy: game.energy, weather: game.weather,
      bag: [...game.bag], hand,
      quest: { n: game.quest.quest, id: questNow().id, goal: questNow().goal, count: game.quest.count, done: game.quest.done },
      at: at(actor), walking: !!target, sleeping: !!sleeping, warping: travel.warping(), telling: telling(), thinking: thinking(), ended: ended !== null && ended < Infinity, paused, present,
      lying: game.lying.map((l) => ({ item: l.item, ...at(l) })), crates: game.items.map((it) => ({ item: it.item, ...at(it) })),
      fires: game.fires.map((f) => ({ ...at(f), pot: !!f.pot })), struck: game.struck, felled: [...game.felled],
      time, palms: palms.map((p, k) => ({ k, ...at(p), tall: isTall(p), felled: game.felled.includes(k), struck: game.struck === k })),
      builds: game.builds.map((b) => ({ kind: b.kind, stage: b.stage, ...at(b) })),
      fish: island.fish.map(at), crabs: crabs.map(at), beach: beach.map(at),
      gulls: flock?.gulls.map((g) => ({ ...at(g), up: Math.round(g.level * 10) / 10, mode: g.mode, clip: g.clip, carries: g.carries, thief: g === flock.thief() })) ?? [], chasing: dog.chasing(),
      blanket: at(BLANKET), hut: at(HUT_AT), raftAt: RAFT_SITE && at(RAFT_SITE), canBuild: { hut: !!acts.buildable('hut'), raft: !!acts.buildable('raft') }, canSail: canSail(game, actor, kindNow()),
      scene: travel.nameOf(world), flags: [...game.flags], spots: spots.map((s) => ({ id: s.def.id, who: s.def.who ?? s.def.id, up: upOf(s), stand: s.def.stand ?? (s.def.r ?? 0) + 0.5, ...at(s) })),
      dog: freed() ? { ...at(dog.at()), busy: dog.busy(), here: dog.here() } : null, told: told(),
    }),
    /** A tap on the map spot `i`, `j`, `up` pixels over its foot: the game's own `press`. */
    tap: (i: number, j: number, up = 0) => { const s = world.screenOf(i, j); press({ x: s.x, y: s.y - up }, true); },
    /** Takes a thing in hand, or puts it away (null): a tap on its slot in the bag. */
    hold: (item: BagItem | null) => { if (item !== hand) bag.querySelector<HTMLElement>(`[data-item="${item ?? hand}"]`)?.click(); },
    /** Drags the bag's thing number `n` onto the survivor. */
    eat: (n: number) => { const s = world.screenOf(actor.i, actor.j); putDown(game.bag[n], { x: s.x, y: s.y - 16 }); },
    /** Drags the bag's thing number `n` out onto the map spot `i`, `j`. */
    drop: (n: number, i: number, j: number) => { const s = world.screenOf(i, j); putDown(game.bag[n], { x: s.x, y: s.y }); },
    sleep: (rest?: Rest) => sleep(false, false, rest),
    /** The sleep button on the blanket: asks how long. */
    ask: () => askRest(),
    /** Sets the clock, in game seconds since the morning. */
    clock: (t: number) => { time = t; },
    build: (kind: BuildKind) => acts.build(kind),
    sail: () => setSail(),
    /** Stands the survivor somewhere (to reach a fish or a crab that will not wait), and stops their walk. */
    place: (i: number, j: number) => { target = null; Object.assign(actor, { i, j }); },
    /** Whether the survivor could stand at `i`, `j` and walk from there to `to` (so the playthrough can step aside to a real spot). */
    /** Whether a tap on `i`, `j`, `up` pixels over the ground, would land on the survivor's body (and sit them down). */
    covers: (i: number, j: number, up = 0) => { const s = world.screenOf(i, j); return onBody({ x: s.x, y: s.y - up }); },
    free: (i: number, j: number, to: { i: number; j: number }) => dry({ i, j }) && world.canWalk({ i, j }, { i, j }) && findPath(world, { i, j }, nearSide(to), passable).length > 0,
    /** Draws frames, or not: the rules run the same, and far faster, with no drawing. */
    draw: (on: boolean) => { drawing = on; },
    /** Goes on in the story box as a tap does, picking reply `n` if there are replies. */
    goOn: (n?: number) => goOn(n),
    /** Sends the dog to the spot called `id`, as its Go button and a tap there do. */
    fetch: (id: string) => { const s = spots.find((x) => x.def.id === id); order(s ? { at: s, gap: 0 } : null); },
    sniff: () => sniff(),
    /** Where the scene's marker, or way or door called `name`, is. */
    marker: (name: string) => { const m = markerOf(world.scene, name) ?? world.scene.items.find((o) => o.id === name); return m ? at(m) : null; },
    door: (id: string) => { const d = world.scene.doors?.find((x) => x.id === id); if (d) travel.atDoor(d); return d ? { state: d.state, at: travel.nearSideOf(d) } : null; },
    /** Puts away the thoughts in the story box. */
    dismiss: () => forget(),
    /** Hunger and energy full, as the FULL cheat. */
    fill: () => Object.assign(game, { hunger: 1, energy: 1 }),
  };
}
