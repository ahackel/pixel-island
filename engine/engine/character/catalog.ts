import { BEARD_STYLES, beardFromBehind, catalogHairViews, stubbled, tidyBeard } from './base.ts';
import { compile } from './items.ts';
import { spriteInput, WEAR } from './wear-sheet.ts';
import shellFile from './data/shell-hair.json' with { type: 'json' };
import { JOB_ITEMS } from './jobs.ts';
import { editedItem } from './parts.ts';
import { ACCENT_KEY, BOOT_ANKLE, SLEEVE_SHORT } from './garments.ts';
import { ANIMAL_KEYS, FIRE_KEYS, FIXED_KEYS, PALETTE, PLANT_KEYS, SKIN_KEYS, type Cell, type PaletteKey } from '../core/palette.ts';
import type { Item, Slot, Stamp, StampPair } from '../core/puppet.ts';

/** One wearable in the wardrobe, compiled from what the model returned. */
export interface Entry {
  id: string;
  label: string;
  slot: Slot;
  /** Which format the model wrote it in. 'shell' is a hairstyle given as one shape round the head. */
  format: 'paint' | 'recipe' | 'shell';
  /** Made or found on the island, so nobody had it before the wreck. */
  island: boolean;
  item: Item;
  /** The item's own colours, most used first. These are the ones a player may swap. */
  colors: PaletteKey[];
  /** Only right in its own colours (Santa's): it hangs in them on the shop's racks, and the dice put it on nobody. */
  costume?: true;
  /** The item as the rules made it, when it was polished by hand in the parts editor. */
  original?: Item;
}

const recipeFiles = import.meta.glob<unknown[]>('./data/recipe-*.json', { eager: true, import: 'default' });

/** The item files as the model wrote them, in order: the recipe answers, then the sprite items of the wear sheet by set. */
function files(): [string, unknown[]][] {
  const sprites = new Map<string, unknown[]>();
  const order = Object.keys(WEAR.images).map((name) => name.match(/^sprite-(.+)-(\d+)$/)).filter((m): m is RegExpMatchArray => !!m)
    .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : +a[2] - +b[2]));
  for (const m of order) {
    const list = sprites.get(m[1]) ?? [];
    list[+m[2]] = spriteInput(WEAR.images[m[0]]);
    sprites.set(m[1], list);
  }
  return [...Object.entries(recipeFiles), ...[...sprites].map(([set, list]) => [`./data/sprite-${set}.json`, list] as [string, unknown[]])];
}

// Sets left out of the wardrobe, with the reason. Everything else is included as returned.
const EXCLUDED: Record<string, string> = {
  'recipe-spear': 'the small-stamp spears lean and break into jagged lines',
  'recipe-shorts': 'came out as briefs because of the length scale in the first format description',
};

// Items left out one by one. Wear is now a value of the character and is applied to any item
// by rule (engine/character/wear.ts), so the candidates that were drawn ragged are no longer needed.
const WORN = 'drawn ragged; the wear level now does this to any item';
const SAME = 'the same garment as another item';
const SUPERSEDED: Record<string, string> = {
  'sprite-shirt-0': WORN, 'sprite-shirt-1': WORN, 'sprite-shirt-2': WORN,
  'recipe-shirt-0': WORN, 'recipe-shirt-1': WORN, 'recipe-shirt-2': WORN,
  'sprite-shorts-0': WORN, 'sprite-shorts-1': WORN, 'sprite-shorts-2': WORN,
  'recipe-bottoms-2': WORN, 'recipe-bottoms-4': WORN, 'recipe-tops-5': WORN, 'sprite-vest-2': WORN,
  'recipe-everyday-3': SAME, 'recipe-everyday-2': SAME,
  'recipe-shoes-0': 'colour only; replaced by the sandals of the footwear set',
  'recipe-shoes-1': 'colour only; replaced by the boots of the footwear set',
  'recipe-beard-1': 'deleted (the straggly beard)',
};

// Things made or found on the island (its garments say so themselves, GARMENTS). Everything else could have been in a passenger's luggage.
const ISLAND_SETS = ['spear', 'axe', 'rod'];

/** Sentence case, so names from different model calls read alike. Words such as "T-shirt" keep their capital. */
const sentence = (text: string) =>
  text
    .split(' ')
    .map((word, i) => (i > 0 && /^[A-Z][a-z]+$/.test(word) ? word.toLowerCase() : word))
    .join(' ')
    .replace(/^./, (c) => c.toUpperCase());

/**
 * A copy of an item with every cell of its paint passed through `cell`: the stamps for the head,
 * its own front, back and side views, the torso and a held tool, the limb strips and the foot.
 * The one place that lists them.
 */
function mapCells(item: Item, cell: (c: Cell | null) => Cell | null): Item {
  const stamp = (s: Stamp): Stamp => s.map((row) => row.map(cell));
  const pair = (p?: StampPair): StampPair | undefined => p && { front: stamp(p.front), back: stamp(p.back) };
  const views = (v: Item['views']): Item['views'] =>
    v && Object.fromEntries(Object.entries(v).map(([view, own]) => [view, { head: stamp(own.head), ...(own.behind ? { behind: stamp(own.behind) } : {}) }]));
  return {
    ...item,
    head: pair(item.head),
    headBehind: pair(item.headBehind),
    views: views(item.views),
    left: views(item.left),
    torso: pair(item.torso),
    tool: pair(item.tool),
    arm: item.arm?.map(cell),
    leg: item.leg?.map(cell),
    foot: cell(item.foot ?? null),
    sole: item.sole === undefined ? undefined : cell(item.sole),
  };
}

function colorsOf(item: Item): PaletteKey[] {
  const tally = new Map<PaletteKey, number>();
  mapCells(item, (cell) => {
    if (cell && !SKIN_KEYS.includes(cell.key) && !FIXED_KEYS.includes(cell.key)) tally.set(cell.key, (tally.get(cell.key) ?? 0) + 1);
    return cell;
  });
  const total = [...tally.values()].reduce((a, b) => a + b, 0);
  return [...tally.entries()].sort((a, b) => b[1] - a[1]).filter(([, n]) => n / total >= 0.1).slice(0, 2).map(([key]) => key);
}

/** A copy of an item with some palette entries replaced by others. Shading is kept. */
export function recolor(item: Item, swap: Partial<Record<PaletteKey, PaletteKey>>): Item {
  if (!Object.keys(swap).length) return item;
  // A garment of parts without a second colour takes a trim chosen apart under ACCENT_KEY (editor.ts colorRow).
  const accent = item.parts && (item.parts.accent ? swap[item.parts.accent] ?? item.parts.accent : swap[ACCENT_KEY]);
  const parts = item.parts && { ...item.parts, color: swap[item.parts.color] ?? item.parts.color, ...(accent && { accent }) };
  return { ...mapCells(item, (c) => (c && swap[c.key] ? { ...c, key: swap[c.key]! } : c)), ...(parts && { parts }) };
}

/**
 * The garments offered, each a set of cloth parts (garments.ts) in its own colours, the second its trim's, and as long as it comes
 * (sleeves, legs, a shaft); a player chooses all three. `from` is the recipe or sprite item the puppet's own rules draw it by where
 * there are no body sprites: those items are no longer offered themselves (old-clothes.ts has what each became).
 */
interface Garment { id: string; label: string; set?: string; colors: PaletteKey[]; length?: number; from: string; island?: true; costume?: true }
const GARMENTS: Garment[] = [
  { id: 'top-plain', label: 'Plain top', colors: ['white'], length: SLEEVE_SHORT, from: 'recipe-everyday-0' },
  { id: 'top-shirt', label: 'Shirt', colors: ['red'], length: 1, from: 'recipe-tops-3' },
  { id: 'top-sweater', label: 'Sweater', colors: ['green'], length: 1, from: 'recipe-everyday-1' },
  { id: 'top-hoodie', label: 'Hoodie', colors: ['green'], length: 1, from: 'sprite-casual-1' },
  { id: 'top-sailor', label: 'Sailor shirt', colors: ['white', 'blue'], length: 1, from: 'sprite-casual-0' },
  { id: 'top-jacket', label: 'Suit jacket', colors: ['hairBlack', 'red'], length: 1, from: 'sprite-formal-0' },
  { id: 'top-uniform', label: "Officer's jacket", colors: ['navy', 'yellow'], length: 1, from: 'sprite-formal-1' },
  { id: 'top-chef', label: "Chef's jacket", colors: ['white', 'red'], length: 1, from: 'sprite-formal-2' },
  { id: 'top-vest', label: 'Laced vest', colors: ['cream', 'brown'], length: 0, from: 'sprite-vest-1', island: true },
  { id: 'top-santa', label: "Santa's coat", colors: ['red'], length: 1, from: 'job-vet-coat', costume: true },
  { id: 'bottom-trousers', label: 'Trousers', colors: ['blue'], length: 1, from: 'sprite-everyday-bottoms-0' },
  { id: 'bottom-skirt', label: 'Skirt', colors: ['teal'], length: 0.7, from: 'recipe-everyday-5' },
  { id: 'bottom-pleated', label: 'Pleated skirt', colors: ['red'], length: 0.5, from: 'sprite-everyday-bottoms-2' },
  { id: 'bottom-wrap', label: 'Wrap skirt', colors: ['cream', 'red'], length: 0.7, from: 'recipe-bottoms-3' },
  { id: 'bottom-leaf', label: 'Leaf skirt', colors: ['green', 'leaf'], length: 0.7, from: 'sprite-leafskirt-0', island: true },
  { id: 'shoes-plain', label: 'Shoes', colors: ['black'], length: 0, from: 'recipe-everyday-6' },
  { id: 'shoes-ankle', set: 'shoes-plain', label: 'Ankle boots', colors: ['brown'], length: BOOT_ANKLE, from: 'recipe-footwear-1' },
  { id: 'shoes-boots', set: 'shoes-plain', label: 'Boots', colors: ['black'], length: 1, from: 'recipe-footwear-0' },
  { id: 'shoes-sandals', label: 'Sandals', colors: ['tan', 'brown'], from: 'recipe-footwear-5' },
  { id: 'shoes-flipflops', label: 'Flip-flops', colors: ['teal', 'orange'], from: 'recipe-footwear-6' },
  { id: 'shoes-wraps', label: 'Foot wraps', colors: ['cream'], from: 'recipe-shoes-2', island: true },
  { id: 'hat-sun', label: 'Sun hat', colors: ['straw', 'brown'], from: 'sprite-hat-0' },
  { id: 'hat-floppy', label: 'Floppy straw hat', colors: ['straw', 'red'], from: 'sprite-hat-2' },
  { id: 'hat-cone', label: 'Woven cone hat', colors: ['straw'], from: 'sprite-hat-1', island: true },
  { id: 'hat-captain', label: "Captain's cap", colors: ['navy', 'black'], from: 'sprite-cap-0' },
  { id: 'hat-sailor', label: 'Sailor cap', colors: ['white', 'blue'], from: 'recipe-everyday-hats-0' },
  { id: 'hat-chef', label: "Chef's hat", colors: ['white'], from: 'recipe-everyday-hats-1' },
  { id: 'hat-headband', label: 'Headband', colors: ['red', 'white'], from: 'sprite-bandana-0', island: true },
  { id: 'hat-scarf', label: 'Headscarf', colors: ['red'], from: 'sprite-bandana-1', island: true },
  { id: 'hat-santa', label: 'Santa hat', colors: ['red'], from: 'sprite-bandana-1', costume: true },
  // Animal Hospital's staff (jobs.ts).
  { id: 'job-vet-coat', set: 'top-coat', label: "Vet's coat", colors: ['white', 'teal'], length: 1, from: 'job-vet-coat' },
  { id: 'job-scrubs', set: 'top-tunic', label: 'Scrubs top', colors: ['teal'], length: SLEEVE_SHORT, from: 'job-scrubs' },
  { id: 'job-cardigan', set: 'top-cardigan', label: 'Cardigan with badge', colors: ['blue', 'white'], length: 1, from: 'job-cardigan' },
  { id: 'job-overalls', set: 'top-overalls', label: 'Overalls', colors: ['green', 'cream'], length: SLEEVE_SHORT, from: 'job-overalls' },
  { id: 'job-keeper-vest', set: 'top-keeper', label: "Keeper's vest", colors: ['leaf', 'tan'], length: SLEEVE_SHORT, from: 'job-keeper-vest' },
  { id: 'job-scrub-trousers', set: 'bottom-trousers', label: 'Scrubs trousers', colors: ['teal'], length: 1, from: 'job-scrub-trousers' },
  { id: 'job-work-trousers', set: 'bottom-trousers', label: 'Work trousers', colors: ['green'], length: 1, from: 'job-work-trousers' },
  { id: 'job-surgical-cap', set: 'hat-surgical', label: 'Surgical cap', colors: ['teal'], from: 'job-surgical-cap' },
];
const WORN_SLOTS: Slot[] = ['top', 'bottom', 'shoes', 'hat'];

function build(): Entry[] {
  const entries: Entry[] = [];
  for (const [path, list] of files()) {
    const [, format, set] = path.match(/(sprite|recipe)-([\w-]+)\.json$/)!;
    if (EXCLUDED[`${format}-${set}`]) continue;
    list.forEach((raw, index) => {
      if (!raw) return;
      if (SUPERSEDED[`${format}-${set}-${index}`]) return;
      const result = compile(format as 'sprite' | 'recipe', raw);
      if (!result.ok) return;
      const item = result.compiled.item;
      // Rule: the back view of a beard is worked out from its front view. Both formats drew a
      // tuft at the neck there instead.
      if (item.slot === 'hair' && item.head) item.head = { front: stubbled(item.head.front), back: stubbled(item.head.back) };
      const key = item.head?.front.flat().find((c) => c && !c.mix)?.key;
      const drawn = item.slot === 'hair' && key ? catalogHairViews(`${format}-${set}-${index}`, key) : undefined;
      if (drawn) item.views = { ...item.views, ...drawn.views };
      if (drawn?.back && item.head) item.head = { ...item.head, back: drawn.back };
      if (item.slot === 'beard' && item.head) {
        const front = tidyBeard(item.head.front);
        item.head = { front, back: beardFromBehind(front) };
      }
      const id = `${format}-${set}-${index}`;
      entries.push({
        id: OLD_BEARDS[id] ?? id,
        label: sentence(item.name),
        slot: item.slot,
        format: format === 'sprite' ? 'paint' : 'recipe',
        island: ISLAND_SETS.includes(set),
        item,
        colors: colorsOf(item),
      });
    });
  }
  // Hairstyles written as one shape round the head replace the drawn ones of the same id (others are
  // added): every view comes from that one shape. One that fails its check leaves the drawn one in place.
  (shellFile as ({ id?: string } & Record<string, unknown>)[]).forEach(({ id, ...raw }, index) => {
    const result = compile('shell', raw);
    if (!result.ok) return console.warn(`shell ${id ?? index}: ${result.error}`);
    const item = result.compiled.item;
    const entry = entries.find((e) => e.id === id);
    if (entry) Object.assign(entry, { item, format: 'shell', colors: colorsOf(item) });
    else entries.push({ id: id ?? `shell-hair-${index}`, label: sentence(item.name), slot: 'hair', format: 'shell', island: false, item, colors: colorsOf(item) });
  });
  // Job clothes for Animal Hospital's staff.
  for (const job of JOB_ITEMS) {
    entries.push({ id: `job-${job.id}`, label: job.label, slot: job.item.slot, format: 'recipe', island: false, item: job.item, colors: colorsOf(job.item) });
  }
  // Beards drawn by hand, for the everyday shapes the model did not make.
  for (const style of BEARD_STYLES) {
    entries.push({ id: `beard-${style.id}`, label: style.label, slot: 'beard', format: 'paint', island: false, item: style.item, colors: colorsOf(style.item) });
  }
  // Parts polished by hand in the parts editor (the project's parts.json), laid over what the rules made.
  for (const entry of entries) {
    const item = editedItem(entry.id, entry.item);
    if (item !== entry.item) Object.assign(entry, { item, original: entry.item, colors: colorsOf(item) });
  }
  const garments = GARMENTS.flatMap(({ id, label, set = id, colors, length, from, island, costume }): Entry[] => {
    const drawn = entries.find((e) => e.id === from);
    if (!drawn) return [];
    const parts: Item['parts'] = { set, color: colors[0], ...(colors[1] && { accent: colors[1] }), ...(length !== undefined && { length }) };
    const own = { ...drawn.item, name: label, parts }, item = from === id ? own : editedItem(id, own);
    const original = item !== own ? own : from === id && drawn.original ? { ...drawn.original, parts } : undefined;
    return [{ id, label, slot: drawn.slot, format: drawn.format, island: !!island, item, colors, ...(costume && { costume }), ...(original && { original }) }];
  });
  return [...entries.filter((e) => !WORN_SLOTS.includes(e.slot)), ...garments];
}

/** Beards by their old ids, from before every beard was named `beard-<name>` (character.ts reads saves with it). */
export const OLD_BEARDS: Record<string, string> = {
  'recipe-beard-0': 'beard-castaway', 'recipe-beard-2': 'beard-bushy', 'sprite-beard-1': 'beard-long',
  ...Object.fromEntries(BEARD_STYLES.map((s) => [`base-beard-${s.id}`, `beard-${s.id}`])),
};

export const CATALOG: Entry[] = build();
export const entryById = (id: string | null | undefined): Entry | undefined => CATALOG.find((e) => e.id === id);

/** Colours offered for clothing and hats. */
export const CLOTH_KEYS = (Object.keys(PALETTE) as PaletteKey[]).filter(
  (key) => !SKIN_KEYS.includes(key) && !FIXED_KEYS.includes(key) && !key.startsWith('hair') && !PLANT_KEYS.includes(key) && !ANIMAL_KEYS.includes(key) && !FIRE_KEYS.includes(key),
).map((key): PaletteKey => (key === 'black' ? 'hairBlack' : key)); // black hair's dark grey, which has room for a shade
