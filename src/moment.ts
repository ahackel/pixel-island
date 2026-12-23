// The moment a game was left at for the scene editor (F2, dev server only), so F2 there comes back to it: the game as it
// was, in the middle of the day, on the scene as it was edited meanwhile. Kept for this tab alone and taken once; the real
// saved game, written on waking, is not touched. What swims is not kept: the fish are spread anew.
import type { Crab } from '@pixel/engine/world/crab.ts';
import type { PlacedPlant, Scene } from '@pixel/engine/world/scene.ts';
import { isBagItem, type BagItem } from './crafts.ts';
import type { Game } from './save.ts';

interface Spot { i: number; j: number }
/** Something the story box was still to say: a thought, or a talk at one of its nodes. */
export type Pending = { key: string } | { talk: string; node: string };

export interface Moment {
  game: Game;
  /** Game seconds since the morning. */
  time: number;
  /** The island's scene, and the one the survivor stood in, by file name; where, and which way they looked. */
  home: string;
  scene: string;
  at: Spot;
  facing: number;
  hand: BagItem | null;
  /** Where they had left the island by a way, when elsewhere. */
  outside: Spot | null;
  crabs: Crab[];
  crabsOut: number;
  stormWoken: boolean;
  strikeNow: boolean;
  dogStays: boolean;
  /** The hints and warnings already given. */
  taught: string[];
  warned: string[];
  pending: Pending[];
  /** The menu was open. */
  paused: boolean;
}
/** The island as it was: its palms, which the game counts by number, and how far its borders had moved it. */
interface Ground { palms: Pick<PlacedPlant, 'plant' | 'i' | 'j'>[]; shift: Spot }

/** The address part that says to go on at the moment kept. */
export const BACK = '#back';
const KEY = 'pixel-island-moment';

const groundOf = (island: Scene, palms: readonly PlacedPlant[]): Ground => ({
  palms: palms.map(({ plant, i, j }) => ({ plant, i, j })), shift: island.shift ?? { i: 0, j: 0 },
});

/** A moment as text, on the island as it is now. */
export const momentText = (m: Moment, island: Scene, palms: readonly PlacedPlant[]): string => JSON.stringify({ ...m, ground: groundOf(island, palms) });

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const spot = (v: any): v is Spot => !!v && num(v.i) && num(v.j);
const words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/**
 * Reads a moment back onto the island as it is now, which may have been edited: moved along with its borders, and with the
 * palms felled or burnt found again where they stood (one moved or deleted meanwhile is not). `read` checks the game itself
 * (`leftGame`, given here so the tests need no save.ts, which loads only under Vite). Null when it is no use.
 */
export function readMoment(text: string | null, island: Scene, palms: readonly PlacedPlant[], read: (g: unknown) => Game | null): Moment | null {
  let m: any;
  try { m = JSON.parse(text ?? 'null'); } catch { return null; }
  if (!m?.game || !Array.isArray(m.ground?.palms) || !spot(m.ground.shift) || !spot(m.at) || typeof m.scene !== 'string') return null;
  const now = groundOf(island, palms);
  const di = now.shift.i - m.ground.shift.i, dj = now.shift.j - m.ground.shift.j;
  const moved = <T>(v: T): T => (spot(v) ? { ...(v as object), i: v.i + di, j: v.j + dj } as T : v);
  const list = (v: unknown) => (Array.isArray(v) ? v.map(moved) : v);
  const palmNow = (k: unknown): number => {
    const was = moved(m.ground.palms[k as number]);
    return was ? now.palms.findIndex((p) => p.plant === was.plant && Math.hypot(p.i - was.i, p.j - was.j) < 1e-6) : -1;
  };
  const g = m.game, burnt = palmNow(g.struck);
  const game = read({
    ...g, at: moved(g.at), hat: moved(g.hat), items: list(g.items), lying: list(g.lying), fires: list(g.fires), builds: list(g.builds),
    felled: Array.isArray(g.felled) ? g.felled.map(palmNow).filter((k: number) => k >= 0) : [], struck: burnt >= 0 ? burnt : null,
  });
  if (!game) return null;
  const hand = isBagItem(m.hand) && game.bag.includes(m.hand) ? m.hand : null;
  return {
    home: String(m.home), game, hand, time: num(m.time) ? Math.max(0, m.time) : 0, scene: m.scene, at: m.scene === m.home ? moved(m.at) : m.at,
    facing: [0, 1, 2, 3, 4, 5, 6, 7].includes(m.facing) ? m.facing : 0,
    outside: spot(m.outside) ? moved(m.outside) : null,
    crabs: Array.isArray(m.crabs) ? m.crabs.filter((c: any): c is Crab => spot(c) && num((c as Crab).a) && num((c as Crab).walk) && num((c as Crab).until)).map((c: Crab) => ({ ...moved(c), ...(c.ashore && { ashore: moved(c.ashore) }) })) : [],
    crabsOut: num(m.crabsOut) ? m.crabsOut : 0,
    stormWoken: m.stormWoken === true, strikeNow: m.strikeNow === true, dogStays: m.dogStays === true, paused: m.paused === true,
    taught: words(m.taught), warned: words(m.warned),
    pending: Array.isArray(m.pending) ? m.pending.filter((p: any) => typeof p?.key === 'string' || (typeof p?.talk === 'string' && typeof p?.node === 'string')) : [],
  };
}

/** Keeps a moment for this tab. False when the browser refuses. */
export function keepMoment(text: string): boolean {
  try { sessionStorage.setItem(KEY, text); return true; } catch { return false; }
}
/** The moment kept, once: it is gone afterwards, whether it is gone back to or the game was opened some other way. */
export function takeMoment(): string | null {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return location.hash === BACK ? text : null;
  } catch { return null; }
}
