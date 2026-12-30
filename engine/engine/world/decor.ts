// Small things lying flat on the ground: starfish, shells, pebbles, coral. Each is a few pixels of
// hand-drawn art, centred on where it was placed. They are drawn on the ground, under everything
// standing, so walkers step over them and nothing sorts or blocks. A few stand up instead (crystals,
// mushrooms, a wall torch): those are drawn as things, foot on the spot, and some glow and light
// the cells round them. A roof gap is what fell in under a hole in a cave's roof, with the daylight that falls in after it (cave.ts).
// The wall torch is the torch (flame.ts `TORCH`), its light and sparks its particle system's.
import { FLAME_COLORS, FLAME_GLOW, FLAMES, TORCH } from './flame.ts';
import type { Attach } from './island.ts';

export interface DecorKind {
  id: string;
  /** Pixel rows, top to bottom; '.' is empty, other letters look up `colors`. */
  rows: string[];
  colors: Record<string, string>;
  /** Drawn standing, sorted with the things, its foot on the spot, rather than flat on the ground. */
  stands?: boolean;
  /** For a standing one: how many pixels above the ground its foot is drawn, as for a torch on a wall. */
  lift?: number;
  /**
   * It gives light: the light's colour, how far it reaches in tiles and how strong it is, and whether it flickers like a
   * flame. It glows too: kept as drawn in the dark (`Picture.glow`).
   */
  glow?: { color: string; r: number; amount: number; flicker?: boolean };
  /** Its light is the daylight falling in through the roof over it: a beam, and as bright as the day outside (cave.ts). */
  beam?: boolean;
  /** Water drips onto it from the roof over it, from time to time (cave.ts). */
  drip?: boolean;
  /** A particle system attached at a point of its rows (world/particles.ts): the torch's sparks and halo. */
  fx?: Attach;
  /** A flame burns at its `fx` point (flame.ts `flameOn`), a glowing picture of its own over the unlit rows. */
  flame?: boolean;
}

const STAR = ['...a...', 'aaabaaa', '..aba..', '.a...c.', 'a.....c'];

export const DECOR: DecorKind[] = [
  { id: 'starfish-orange', rows: STAR, colors: { a: '#f0793a', b: '#ffbf73', c: '#b9552c' } },
  { id: 'starfish-pink', rows: STAR, colors: { a: '#ea6f9a', b: '#ffb3cb', c: '#a8476d' } },
  { id: 'shell-spiral', rows: ['.ccc.', 'cbbac', 'cbaac', '.aaa.'], colors: { a: '#e9c49c', b: '#fff1da', c: '#b88d66' } },
  { id: 'shell-scallop', rows: ['.aba.', 'ababa', 'ababa', '..c..'], colors: { a: '#f0947f', b: '#ffd3c6', c: '#b8665a' } },
  { id: 'pebbles-grey', rows: ['.aa...', 'abba.a', '.aa.ab'], colors: { a: '#8f8b83', b: '#c9c5bd' } },
  { id: 'pebbles-brown', rows: ['.aa...', 'abba.a', '.aa.ab'], colors: { a: '#94735a', b: '#cdab88' } },
  { id: 'coral', rows: ['a.a.a', 'babab', '.bab.', '..b..'], colors: { a: '#ff9c8a', b: '#e2574c' } },
  { id: 'driftwood', rows: ['..aab...', 'abbaaaab', '.a....a.'], colors: { a: '#9c7650', b: '#c9a679' } },
  {
    id: 'moss', colors: { a: '#8a9648', b: '#4f823d', c: '#9fc452' },
    rows: ['.....b.bb......', '..b.bacabb.b...', '.bbacaabbabbb..', 'b.babbacaabab.b', '..bbabbabbbb.b.', '....b.bbb.b....'],
  },
  {
    id: 'gravel', colors: { b: '#bfbfbf', c: '#808080', d: '#5f4f43' },
    rows: ['....bb.....b..', '.b..ccd..b.cd.', 'cd.b....bbc...', '..ccd.b.ccdd.b', '......cd....cd'],
  },
  {
    id: 'roof-gap', glow: { color: '#fff0c8', r: 4, amount: 1 }, beam: true, colors: { a: '#6cae4e', b: '#9fc452', c: '#808080', d: '#5b5c61' },
    rows: ['.....a......b....', '..cc...b.....cc..', '.cdd.a....a..dd.a', '....b..cc......b.', 'a......dd..a.....', '...a.......b..cc.', '.....b..a.....d..'],
  },
  {
    // The wet patch the drops have left on the stone.
    id: 'drip', drip: true, colors: { a: '#3a4358', b: '#6c7486' },
    rows: ['...aaaaa...', '.aaaabbaaa.', 'aaaaaaabaaa', '..aaaaaaa..'],
  },
  {
    id: 'crystal', stands: true, glow: { color: '#5fe6ff', r: 2.4, amount: 0.55 },
    rows: [
      '...............', '.......wc......', '.......ac......', '....ac.acc.....', '....awaaccac...',
      '....acbbcdac.ac', 'acc.bcbbcdccacc', 'acc.bcbbcdcdacc', '.bcdbcbbcdcdcd.', '.bcdbcbbcdcacd.',
      '..dabcbbcdcac..', '..dacdbbcdbcd..', '..rrddddddddr..', '...srdrsrsdss..', '.....sssss.....',
    ],
    colors: { w: '#dffcff', a: '#a2efff', b: '#5fe6ff', c: '#2a9fd6', d: '#2b5fa8', r: '#5b5c61', s: '#21243d' },
  },
  {
    id: 'mushrooms', stands: true, glow: { color: '#8cf06a', r: 1.6, amount: 0.4 },
    // A clump, not a row: the tall ones stand further back, the small ones round them nearer.
    rows: [
      '.........www........', '.......wwabaa.......', '......waabaaac......', '......aaaaabac......', '..ww..cbaaaaac......',
      '.wabac.ccsscc.......', '.aaaac...ls.........', '..csc....ls...ww....', '...s.....ls..wabac..', '..ls.....ls..aaaac..',
      '..ls....kls...csc...', '..kk....kkk...ls....', '.....ww.......ls....', '....wabc......kk....', '....aaac............', '.....ls...w.........',
      '.....ls..aac........', '.....kk...s.........', '..........k.........',
    ],
    colors: { w: '#f0ffd0', a: '#8cf06a', b: '#c4ff9a', c: '#3f9a52', l: '#cfc6b0', s: '#8a8070', k: '#2c5e40' },
  },
  {
    // The torch, hung on a wall: its flame where the shorter wall torch's was, the stick reaching further down.
    id: 'torch', stands: true, lift: 4, rows: TORCH.rows, colors: TORCH.colors, fx: TORCH.fx, flame: true,
  },
];

export const decorById = (id: unknown) => DECOR.find((d) => d.id === id);

export interface PlacedDecor {
  /** A `DECOR` id. */
  decor: string;
  /** Where its middle lies, in metres from the north corner of the map. */
  i: number;
  j: number;
}

/** Every coloured pixel of a decoration, relative to its middle, its flame's first frame with it. */
export function decorPixels(kind: DecorKind): { x: number; y: number; color: string }[] {
  const h = kind.rows.length;
  const w = Math.max(...kind.rows.map((r) => r.length));
  const out: { x: number; y: number; color: string }[] = [];
  const paint = (rows: readonly string[], colors: Record<string, string>, dx: number, dy: number) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const color = colors[ch];
    if (color) out.push({ x: x + dx - Math.floor(w / 2), y: y + dy - Math.floor(h / 2), color });
  }));
  paint(kind.rows, kind.colors, 0, 0);
  if (kind.flame && kind.fx) paint(FLAMES[0], FLAME_COLORS, kind.fx.x - FLAME_GLOW.x, kind.fx.y - FLAME_GLOW.y);
  return out;
}
