// Clothes by their old ids, from when every garment was a picture of its own and dresses were one piece: what each is now, so
// saved characters and presets that wear them stay dressed, in the colours they had (character.ts reads saves with it).
import { entryById } from './catalog.ts';
import { ACCENT_KEY, SLEEVE_SHORT } from './garments.ts';
import type { PaletteKey } from '../core/palette.ts';

/** How a piece is cut: how long its sleeves or legs are (0 to 1), and which sleeves a top has (garments.ts SLEEVES). */
export interface Cut { length?: number; sleeves?: string }
export type Swap = Partial<Record<PaletteKey, PaletteKey>>;
/** What a piece became: its new id, the old one's own colours, its cut where it is not the new one's own, and a dress's skirt. */
interface Now { id: string; colors: PaletteKey[]; cut?: Cut; skirt?: { id: string; cut?: Cut } }

const now = (id: string, colors: string, length?: number, skirt?: Now['skirt']): Now =>
  ({ id, colors: colors.split(' ') as PaletteKey[], ...(length !== undefined && { cut: { length } }), ...(skirt && { skirt }) });
const S = SLEEVE_SHORT;
const OLD: Record<string, Now> = {
  'recipe-everyday-0': now('top-plain', 'white navy', S), 'recipe-tops-0': now('top-plain', 'white', S),
  'recipe-everyday-1': now('top-plain', 'green', 1), 'recipe-tops-1': now('top-plain', 'teal', 0),
  'recipe-tops-2': now('top-shirt', 'tan', 0), 'recipe-tops-3': now('top-shirt', 'red navy', 1), 'recipe-tops-4': now('top-shirt', 'blue cream', S),
  'parts-sweater-0': now('top-sweater', 'teal', 0), 'parts-sweater-1': now('top-sweater', 'white navy', S), 'parts-sweater-2': now('top-sweater', 'green', 1),
  'parts-hoodie-0': now('top-hoodie', 'tan', 0), 'parts-hoodie-1': now('top-hoodie', 'blue cream', S), 'parts-hoodie-2': now('top-hoodie', 'red navy', 1),
  'sprite-casual-0': now('top-sailor', 'white blue', 1), 'sprite-casual-1': now('top-hoodie', 'green', 1), 'sprite-casual-2': now('top-shirt', 'pink', S),
  'sprite-formal-0': now('top-jacket', 'black', 1), 'sprite-formal-1': now('top-uniform', 'navy', 1), 'sprite-formal-2': now('top-chef', 'white', 1),
  'sprite-vest-0': now('top-vest', 'cream', 0), 'sprite-vest-1': now('top-vest', 'white', 0),
  'sprite-dresses-0': now('top-plain', 'yellow', 0, { id: 'bottom-skirt', cut: { length: 0.7 } }),
  'sprite-dresses-1': now('top-plain', 'black', 0, { id: 'bottom-skirt', cut: { length: 1 } }),
  'sprite-dresses-2': now('top-plain', 'blue white', S, { id: 'bottom-pleated', cut: { length: 0.7 } }),
  'recipe-bottoms-0': now('bottom-trousers', 'navy brown', 1), 'recipe-bottoms-1': now('bottom-trousers', 'tan', 0.7), 'recipe-everyday-4': now('bottom-trousers', 'tan', 0.5),
  'sprite-everyday-bottoms-0': now('bottom-trousers', 'blue brown', 1), 'sprite-everyday-bottoms-1': now('bottom-trousers', 'grey', 1),
  'recipe-bottoms-3': now('bottom-wrap', 'cream red', 0.7), 'recipe-everyday-5': now('bottom-skirt', 'teal', 0.7), 'sprite-everyday-bottoms-2': now('bottom-pleated', 'red', 0.7),
  'sprite-leafskirt-0': now('bottom-leaf', 'green leaf', 0.7), 'sprite-leafskirt-1': now('bottom-leaf', 'leaf green', 1), 'sprite-leafskirt-2': now('bottom-leaf', 'green leaf', 0.5),
  'recipe-everyday-6': now('shoes-plain', 'black'), 'recipe-everyday-7': now('shoes-plain', 'white'), 'recipe-everyday-8': now('shoes-plain', 'red'), 'recipe-footwear-4': now('shoes-plain', 'blue white'),
  'recipe-footwear-1': now('shoes-ankle', 'brown'), 'recipe-footwear-3': now('shoes-ankle', 'wood red'),
  'recipe-footwear-0': now('shoes-boots', 'black'), 'recipe-footwear-2': now('shoes-boots', 'yellow grey'), 'recipe-footwear-7': now('shoes-boots', 'navy white'),
  'recipe-footwear-5': now('shoes-sandals', 'tan brown'), 'recipe-footwear-6': now('shoes-flipflops', 'teal orange'), 'recipe-shoes-2': now('shoes-wraps', 'cream'),
  'recipe-everyday-hats-0': now('hat-sailor', 'white blue'), 'recipe-everyday-hats-1': now('hat-chef', 'white'), 'recipe-everyday-hats-2': now('hat-sun', 'cream pink'),
  'recipe-hat-0': now('hat-sun', 'straw'), 'recipe-hat-1': now('hat-sun', 'straw'), 'recipe-hat-2': now('hat-floppy', 'straw red'),
  'sprite-hat-0': now('hat-sun', 'straw brown'), 'sprite-hat-1': now('hat-cone', 'straw'), 'sprite-hat-2': now('hat-floppy', 'straw red'),
  'sprite-bandana-0': now('hat-headband', 'red red'), 'sprite-bandana-1': now('hat-scarf', 'red'), 'sprite-bandana-2': now('hat-headband', 'red white'),
  'sprite-cap-0': now('hat-captain', 'navy black'), 'sprite-cap-1': now('hat-captain', 'navy black'), 'sprite-cap-2': now('hat-captain', 'navy'),
};
/** The cream briefs, a bottom of their own before the underwear had a colour. */
export const OLD_BRIEFS = 'recipe-bottoms-5';

export interface Worn { id: string; colors: Swap; cut?: Cut }
/** What an old piece in its chosen colours is now, and the skirt an old dress has besides; undefined for a piece that is no old one. */
export function translated(id: string | null | undefined, swap: Swap = {}): (Worn & { skirt?: Worn }) | undefined {
  const o = id ? OLD[id] : undefined;
  if (!o) return undefined;
  const [first, second = ACCENT_KEY] = o.colors, main = swap[first] ?? first, accent = swap[second];
  /** The swap that gives a new piece the old one's colours. */
  const inNew = (to: string): Swap => {
    const own = entryById(to)!.colors, out: Swap = {};
    // Black cloth is black hair's dark grey, which has room for a shade (catalog.ts CLOTH_KEYS), but on a piece that comes black.
    const cloth = main === 'black' && own[0] !== 'black' ? 'hairBlack' : main;
    if (cloth !== own[0]) out[own[0]] = cloth;
    if (accent) out[own[1] ?? ACCENT_KEY] = accent;
    // A trim that was painted, not chosen (an officer's gold), comes with the new piece as its second colour.
    else if (!o.colors[1] && own[1]) out[own[1]] = own[1];
    return out;
  };
  return { id: o.id, colors: inNew(o.id), ...(o.cut && { cut: o.cut }), ...(o.skirt && { skirt: { ...o.skirt, colors: inNew(o.skirt.id) } }) };
}
