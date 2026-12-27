// The wardrobe: every hairstyle, beard, tool and garment there is, read from the sheets they are painted in.
import { toolItem, WEAR } from './items.ts';
import { HAIR, paintedHair } from './hair-sheet.ts';
import { ACCENT_KEY, BOOT_ANKLE, CLOTH, partOf, setSlot, SLEEVE_SHORT } from './garments.ts';
import { ANIMAL_KEYS, FIRE_KEYS, FIXED_KEYS, PALETTE, PLANT_KEYS, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';
import type { Item, Slot, Stamp } from '../core/puppet.ts';

/** One wearable in the wardrobe. */
export interface Entry {
  id: string;
  label: string;
  slot: Slot;
  item: Item;
  /** The item's own colours, most used first. These are the ones a player may swap. */
  colors: PaletteKey[];
  /** Only right in its own colours (Santa's): it hangs in them on the shop's racks, and the dice put it on nobody. */
  costume?: true;
}

/** The colours of a tool that make up a tenth of it or more, at most two. */
function colorsOf(item: Item): PaletteKey[] {
  const tally = new Map<PaletteKey, number>(), cells = [item.tool!.front, item.tool!.back].flat(2).filter((c) => c && !FIXED_KEYS.includes(c.key));
  for (const c of cells) tally.set(c!.key, (tally.get(c!.key) ?? 0) + 1);
  return [...tally].sort((a, b) => b[1] - a[1]).filter(([, n]) => n / cells.length >= 0.1).slice(0, 2).map(([key]) => key);
}

/** A copy of an item with some palette entries replaced by others. Shading is kept. */
export function recolor(item: Item, swap: Partial<Record<PaletteKey, PaletteKey>>): Item {
  if (!Object.keys(swap).length) return item;
  // A garment of parts without a second colour takes a trim chosen apart under ACCENT_KEY (editor.ts colorRow).
  const accent = item.parts && (item.parts.accent ? swap[item.parts.accent] ?? item.parts.accent : swap[ACCENT_KEY]);
  const parts = item.parts && { ...item.parts, color: swap[item.parts.color] ?? item.parts.color, ...(accent && { accent }) };
  const stamp = (s: Stamp): Stamp => s.map((row) => row.map((c) => (c && swap[c.key] ? { ...c, key: swap[c.key]! } : c)));
  return { ...item, ...(item.tool && { tool: { front: stamp(item.tool.front), back: stamp(item.tool.back) } }), ...(parts && { parts }) };
}

/**
 * The garments offered, each a set of cloth parts (garments.ts) in its own colours, the second its trim's, and as long as it comes
 * (sleeves, legs, a shaft); a player chooses all three. What the clothes of older saves became is in old-clothes.ts.
 */
interface Garment { id: string; label: string; set?: string; colors: PaletteKey[]; length?: number; sleeves?: string; costume?: true }
const GARMENTS: Garment[] = [
  { id: 'top-plain', label: 'Plain top', colors: ['white'], length: SLEEVE_SHORT },
  { id: 'top-shirt', label: 'Shirt', colors: ['red'], length: 1 },
  { id: 'top-sweater', label: 'Sweater', colors: ['green'], length: 1 },
  { id: 'top-hoodie', label: 'Hoodie', colors: ['green'], length: 1 },
  { id: 'top-sailor', label: 'Sailor shirt', colors: ['white', 'blue'], length: 1 },
  { id: 'top-jacket', label: 'Suit jacket', colors: ['hairBlack', 'red'], length: 1 },
  { id: 'top-uniform', label: "Officer's jacket", colors: ['navy', 'yellow'], length: 1 },
  { id: 'top-chef', label: "Chef's jacket", colors: ['white', 'red'], length: 1 },
  { id: 'top-vest', label: 'Laced vest', colors: ['cream', 'brown'], length: 0 },
  { id: 'top-santa', label: "Santa's coat", colors: ['red'], length: 1, costume: true },
  { id: 'bottom-trousers', label: 'Trousers', colors: ['blue'], length: 1 },
  { id: 'bottom-skirt', label: 'Skirt', colors: ['teal'], length: 0.7 },
  { id: 'bottom-pleated', label: 'Pleated skirt', colors: ['red'], length: 0.5 },
  { id: 'bottom-wrap', label: 'Wrap skirt', colors: ['cream', 'red'], length: 0.7 },
  { id: 'bottom-leaf', label: 'Leaf skirt', colors: ['green', 'leaf'], length: 0.7 },
  { id: 'shoes-plain', label: 'Shoes', colors: ['black'], length: 0 },
  { id: 'shoes-ankle', set: 'shoes-plain', label: 'Ankle boots', colors: ['brown'], length: BOOT_ANKLE },
  { id: 'shoes-boots', set: 'shoes-plain', label: 'Boots', colors: ['black'], length: 1 },
  { id: 'shoes-sandals', label: 'Sandals', colors: ['tan', 'brown'] },
  { id: 'shoes-flipflops', label: 'Flip-flops', colors: ['teal', 'orange'] },
  { id: 'shoes-wraps', label: 'Foot wraps', colors: ['cream'] },
  { id: 'hat-sun', label: 'Sun hat', colors: ['straw', 'brown'] },
  { id: 'hat-floppy', label: 'Floppy straw hat', colors: ['straw', 'red'] },
  { id: 'hat-cone', label: 'Woven cone hat', colors: ['straw'] },
  { id: 'hat-captain', label: "Captain's cap", colors: ['navy', 'black'] },
  { id: 'hat-sailor', label: 'Sailor cap', colors: ['white', 'blue'] },
  { id: 'hat-cap', label: 'Peaked cap', colors: ['green', 'cream'] },
  { id: 'hat-chef', label: "Chef's hat", colors: ['white'] },
  { id: 'hat-headband', label: 'Headband', colors: ['red', 'white'] },
  { id: 'hat-scarf', label: 'Headscarf', colors: ['red'] },
  { id: 'hat-santa', label: 'Santa hat', colors: ['red'], costume: true },
  // Animal Hospital's staff.
  { id: 'job-vet-coat', set: 'top-coat', label: "Vet's coat", colors: ['white', 'teal'], length: 1 },
  { id: 'job-scrubs', set: 'top-tunic', label: 'Scrubs top', colors: ['teal'], length: SLEEVE_SHORT },
  { id: 'job-cardigan', set: 'top-cardigan', label: 'Cardigan with badge', colors: ['blue', 'white'], length: 1 },
  { id: 'job-overalls', set: 'top-overalls', label: 'Overalls', colors: ['green', 'cream'], length: SLEEVE_SHORT },
  { id: 'job-keeper-vest', set: 'top-keeper', label: "Keeper's vest", colors: ['leaf', 'tan'], length: SLEEVE_SHORT },
  { id: 'job-scrub-trousers', set: 'bottom-trousers', label: 'Scrubs trousers', colors: ['teal'], length: 1 },
  { id: 'job-work-trousers', set: 'bottom-trousers', label: 'Work trousers', colors: ['green'], length: 1 },
  { id: 'job-surgical-cap', set: 'hat-surgical', label: 'Surgical cap', colors: ['teal'] },
];

/** A garment for each set painted (by its images' names) that the list above lacks, such as a copy made in the image editor: white, long, in plain sleeves if it has none. */
export function unlisted(names: string[]): Garment[] {
  const listed = new Set(GARMENTS.map((g) => g.set ?? g.id)), sets = new Set(names.flatMap((n) => partOf(n)?.set ?? []));
  return [...sets].filter((set) => !listed.has(set)).map((set) => {
    const slot = setSlot(set), word = set.slice(slot.length + 1);
    return {
      id: set, label: word[0].toUpperCase() + word.slice(1), colors: ['white'],
      ...(slot !== 'hat' && { length: slot === 'shoes' ? 0 : 1 }),
      ...(slot === 'top' && !names.some((n) => n.startsWith(`${set}-upperArm-`)) && { sleeves: 'plain' }),
    };
  });
}

const garments = [...GARMENTS, ...unlisted(Object.keys(CLOTH.images))].map(({ id, label, set = id, colors, length, sleeves, costume }): Entry => {
  const slot = set.split('-')[0] as Slot;
  const parts: Item['parts'] = { set, color: colors[0], ...(colors[1] && { accent: colors[1] }), ...(length !== undefined && { length }), ...(sleeves && { sleeves }) };
  return { id, label, slot, item: { name: label, slot, parts }, colors, ...(costume && { costume }) };
});
/** The hairstyles and beards painted in the hair sheet, by the front right view of each. */
const hair = Object.values(HAIR.images).flatMap((img): Entry[] => {
  const [, base, slot] = img.name.match(/^((hair|beard)-.+)-0$/) ?? [];
  if (!base) return [];
  const id = slot === 'beard' ? base : typeof img.data.style === 'string' ? img.data.style : base.slice('hair-'.length);
  const item = paintedHair(id, 'hairBrown', slot as 'hair' | 'beard');
  return item ? [{ id, label: item.name, slot: slot as Slot, item, colors: ['hairBrown'] }] : [];
});
const tools = Object.values(WEAR.images).map((img): Entry => {
  const item = toolItem(img);
  return { id: img.name, label: item.name, slot: 'tool', item, colors: colorsOf(item) };
});

/** Beards by their old ids, from before every beard was named `beard-<name>` (character.ts reads saves with it). */
export const OLD_BEARDS: Record<string, string> = {
  'recipe-beard-0': 'beard-castaway', 'recipe-beard-2': 'beard-bushy', 'sprite-beard-1': 'beard-long',
  ...Object.fromEntries(hair.filter((e) => e.slot === 'beard').map((e) => [`base-${e.id}`, e.id])),
};

export const CATALOG: Entry[] = [...hair, ...tools, ...garments];
export const entryById = (id: string | null | undefined): Entry | undefined => CATALOG.find((e) => e.id === id);

/** Colours offered for clothing and hats. */
export const CLOTH_KEYS = (Object.keys(PALETTE) as PaletteKey[]).filter(
  (key) => !SKIN_KEYS.includes(key) && !FIXED_KEYS.includes(key) && !key.startsWith('hair') && !PLANT_KEYS.includes(key) && !ANIMAL_KEYS.includes(key) && !FIRE_KEYS.includes(key),
).map((key): PaletteKey => (key === 'black' ? 'hairBlack' : key)); // black hair's dark grey, which has room for a shade
