// The scene editor's tools and what each works as, and the editor's own settings, kept in this browser.
import { FLORA, plantById } from '../../engine/flora/flora-catalog.ts';
import { MAX_LEVEL, MIN_LEVEL, PAINTS } from '../../engine/world/terrain.ts';
import { CAVE_DEFAULTS, type Scene } from '../../engine/world/scene.ts';
import { DECOR, decorById } from '../../engine/world/decor.ts';
import { wallById } from '../../engine/world/building/walls.ts';
import { propKind, propKinds } from '../../engine/world/prop.ts';
import { AUTHORED } from '../../engine/core/poses.ts';
import { PRESETS } from '../../engine/animals/animal-presets.ts';

// The scene editor: build a scene's ground and plants in Edit, walk around it with a saved
// character in Play. Scenes are files of the project (content/scenes), saved by themselves; the editor's own settings are
// kept in this browser.

/** Tints of a cave's dark to choose from: night blue first (the default), then deep green, purple, red-brown, brown and black. */
export const CAVE_TINTS = [CAVE_DEFAULTS.tint, '#0a3a3a', '#2a1060', '#501010', '#3a2a08', '#000000'];

const TOOLS = ['move', 'ground', 'level', 'smooth', 'edges', 'paint', 'rock', 'walls', 'ways', 'prop', 'plant', 'decor', 'animal', 'person', 'item', 'erase', 'marker', 'exit', 'settings'] as const;
export type Tool = (typeof TOOLS)[number];
/**
 * The Ground tool's modes, each a tool of its own behind the one Ground button: Height (`ground`, press and pull), Level,
 * Smooth, Edges (smooth or cut cells), Material (`paint`) and, in a cave, Rock (carve open or fill).
 */
export const GROUND: Tool[] = ['ground', 'level', 'smooth', 'edges', 'paint', 'rock'];
/** What a stroke works as: a tool, or what the Ways tool does in a cell (shape: ramps and holes). */
export type Work = Tool | 'shape';
/** A cave has ways out, and rock to carve. */
const CAVE_ONLY: Tool[] = ['exit', 'rock'];
/** What the Material tool paints: the top of the ground, or the faces of its steps and a cave's rock walls, as pressed; Shift both. */
export type Target = 'floor' | 'walls' | 'both';
/** What the Edges mode makes of the cells it brushes: smooth or cut (ground.ts). */
export const EDGES = [{ id: 'soft', icon: 'smooth' }, { id: 'hard', icon: 'rect' }] as const;
export type Edges = (typeof EDGES)[number]['id'];
/** What the Ways tool makes: a ladder or a door on an edge, a ramp or a hole in a cell. */
export const WAYS = [{ id: 'ladder', icon: 'ladder' }, { id: 'door', icon: 'door' }, { id: 'ramp', icon: 'slope' }, { id: 'hole', icon: 'down' }] as const;
export type WayPick = (typeof WAYS)[number]['id'];
/** The Ways tool's picks that work on cells (a stroke's `shape` work), not on edges. */
export const cellWay = (way: WayPick): way is 'ramp' | 'hole' => way === 'ramp' || way === 'hole';
export const toolsFor = (s: Scene) => TOOLS.filter((tool) => s.cave || !CAVE_ONLY.includes(tool));
/**
 * The tool at work in a scene: the one chosen, or Move where it has no use (a way out of a cave, on an island). The
 * choice is kept, so going back to an island brings the tool back.
 */
export const toolIn = (s: Scene): Tool => (toolsFor(s).includes(prefs.tool) ? prefs.tool : GROUND.includes(prefs.tool) ? 'ground' : 'move');
export const BRUSHED: Work[] = ['ground', 'smooth', 'level', 'edges', 'paint', 'rock', 'erase'];
/** The tools that shape the ground: their strokes keep to one flat plane, and the tile under the pointer is read out. */
export const SHAPING: Work[] = ['ground', 'smooth', 'level', 'edges', 'shape'];
export const GROUND_TOOLS: Tool[] = GROUND;
/** The tools that pick something up from the tile under a Ctrl-click (Cmd-click on a Mac) instead of working there. */
export const PICKING: Tool[] = ['ground', 'level', 'paint'];

/** The modifier keys held, as last seen on a key or the pointer. */
export const mods = { alt: false, shift: false, pick: false };
export function readMods(e: { altKey: boolean; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): void {
  mods.alt = e.altKey;
  mods.shift = e.shiftKey;
  mods.pick = e.ctrlKey || e.metaKey;
}
/** What a stroke of a tool works as with modifier keys held: Height smooths with Shift and levels with Alt. */
export function withMods(tool: Tool, m: { alt?: boolean; shift?: boolean }): Work {
  if (m.shift && tool === 'ground') return 'smooth';
  if (m.alt && tool === 'ground') return 'level';
  return tool;
}
/** The tool at work in a scene with the modifier keys held now. */
export const toolHeld = (s: Scene) => withMods(toolIn(s), mods);
export const ZOOM = { min: 0.5, max: 8 };
export const BRUSH_MAX = 7;
/** Each tool's icon in the pixel library. */
export const TOOL_ICONS: Record<Work, string> = {
  move: 'pointer', ground: 'mountain', smooth: 'smooth', level: 'flat', edges: 'shapes', rock: 'rock', shape: 'shapes', paint: 'brush', walls: 'wall', ways: 'ladder', prop: 'tool', exit: 'door', plant: 'palm', decor: 'shell', animal: 'paw', person: 'person', item: 'box', erase: 'eraser', marker: 'pin', settings: 'cog',
};

export interface Prefs {
  mode: 'edit' | 'play';
  tool: Tool;
  /** 0 by height, otherwise `PAINTS[n - 1]`. */
  paint: number;
  /** The height the Ground tool levels to with Alt, picked with Ctrl-click; null for the height where a stroke starts. */
  levelTo: number | null;
  /** What the Edges mode makes of the cells it brushes. */
  edges: Edges;
  /** The Ground tool's mode last chosen, which its button goes back to. */
  groundMode: Tool;
  /** The kind of wall the Walls tool builds (building/walls.ts). */
  wall: string;
  /** What the Ways tool makes: a ladder up a step or a door, on an edge; a ramp or a hole, in a cell. */
  way: WayPick;
  /** Brush size in tiles across, 1 to 7; the brush is round. */
  brush: number;
  plant: string;
  /** A prop kind id: what the Props tool sets down, and what its search box holds. */
  prop: string;
  propQuery: string;
  /** A `DECOR` id: what the Decor tool lays down. */
  decor: string;
  /** What the Object tool sets down: an object preset id, or `OWN` and an object editor id. */
  item: string;
  /** Which way it faces, in quarter turns: the way the last object was turned. */
  itemTurn: number;
  /** What the Animal tool sets down: a saved animal's id, or `preset:` and a preset id. */
  animal: string;
  /** A saved character id, or '' for the default one. */
  character: string;
  /** Who the Person tool sets down: a saved character id, or '' for the default one. */
  person: string;
  /** Held pose for the Person tool's next characters: a clip name, or '' for alive and roaming; and the frame of it. */
  pose: string;
  poseFrame: number;
  /** Which side the scene is seen from: quarter turns, 0 to 3. */
  rot: number;
  /** Tile lines on the ground while editing. */
  grid: boolean;
  /** The water drawn while editing; hidden, the sea floor shows bare. */
  water: boolean;
  /** What stops a walker drawn in red. */
  colliders: boolean;
  /** Frames per second under the zoom buttons. */
  fps: boolean;
  /** A cave evenly lit while editing, rather than as dark as in Play. */
  bright: boolean;
  /** The scene's markers drawn while editing (the Marker tool always shows them). */
  markers: boolean;
  /** What the game's story puts at the markers drawn while editing (story.ts), and the step of each story shown, by its name. */
  story: boolean;
  storyStep: Record<string, number>;
  /** The scene being edited and those open on the desk, by project file name; the scenes themselves are only in the project. */
  scene: string;
  open: string[];
}
const PREFS_KEY = 'pixel-scenes-ui';
function loadPrefs(): Prefs {
  const prefs: Prefs = { mode: 'edit', tool: 'ground', paint: 2, levelTo: null, edges: 'hard', groundMode: 'ground', wall: 'brick', way: 'ladder', brush: 1, plant: FLORA.find((e) => e.category === 'palm')?.id ?? FLORA[0].id, prop: propKinds()[0]?.id ?? '', propQuery: '', decor: DECOR[0].id, item: 'crate', itemTurn: 0, animal: `preset:${PRESETS[0].id}`, character: '', person: '', pose: '', poseFrame: 0, rot: 0, grid: false, water: true, colliders: false, fps: false, bright: false, markers: true, story: true, storyStep: {}, scene: '', open: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
    if (saved?.mode === 'edit' || saved?.mode === 'play') prefs.mode = saved.mode;
    if (TOOLS.includes(saved?.tool)) prefs.tool = saved.tool;
    if (Number.isInteger(saved?.paint) && saved.paint >= 0 && saved.paint <= PAINTS.length) prefs.paint = saved.paint;
    if (Number.isInteger(saved?.levelTo) && saved.levelTo >= MIN_LEVEL && saved.levelTo <= MAX_LEVEL) prefs.levelTo = saved.levelTo;
    if (typeof saved?.wall === 'string' && wallById(saved.wall)) prefs.wall = saved.wall;
    if (WAYS.some((p) => p.id === saved?.way)) prefs.way = saved.way;
    if (EDGES.some((p) => p.id === saved?.edges)) prefs.edges = saved.edges;
    if (GROUND.includes(saved?.groundMode)) prefs.groundMode = saved.groundMode;
    if (Number.isInteger(saved?.brush) && saved.brush >= 1 && saved.brush <= BRUSH_MAX) prefs.brush = saved.brush;
    if (plantById(saved?.plant)) prefs.plant = saved.plant;
    if (decorById(saved?.decor)) prefs.decor = saved.decor;
    if (typeof saved?.item === 'string') prefs.item = saved.item;
    if ([0, 1, 2, 3].includes(saved?.itemTurn)) prefs.itemTurn = saved.itemTurn;
    if (propKind(saved?.prop)) prefs.prop = saved.prop;
    if (typeof saved?.propQuery === 'string') prefs.propQuery = saved.propQuery.slice(0, 60);
    if (typeof saved?.animal === 'string') prefs.animal = saved.animal;
    if (typeof saved?.character === 'string') prefs.character = saved.character;
    if (typeof saved?.person === 'string') prefs.person = saved.person;
    if (typeof saved?.pose === 'string' && (saved.pose === '' || AUTHORED[saved.pose])) prefs.pose = saved.pose;
    if (Number.isInteger(saved?.poseFrame) && saved.poseFrame >= 0) prefs.poseFrame = saved.poseFrame;
    if ([0, 1, 2, 3].includes(saved?.rot)) prefs.rot = saved.rot;
    prefs.grid = saved?.grid === true;
    prefs.water = saved?.water !== false;
    prefs.colliders = saved?.colliders === true;
    prefs.fps = saved?.fps === true;
    prefs.bright = saved?.bright === true;
    prefs.markers = saved?.markers !== false;
    prefs.story = saved?.story !== false;
    for (const [id, n] of Object.entries(saved?.storyStep ?? {})) if (Number.isInteger(n) && (n as number) >= 0) prefs.storyStep[id] = n as number;
    if (typeof saved?.scene === 'string') prefs.scene = saved.scene;
    if (Array.isArray(saved?.open)) prefs.open = saved.open.filter((f: unknown) => typeof f === 'string');
  } catch {
    // Settings are a convenience; without storage the defaults apply.
  }
  return prefs;
}
export const prefs = loadPrefs();
export function savePrefs(): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore: they then last for this visit.
  }
}
