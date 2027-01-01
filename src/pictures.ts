// The pictures of the bag's things: in the bag's slots, lying on the ground, and the quests' pictures in the corner;
// and how near a tap must come to a thing on the ground to pick it.
import { ICONS, PAINT } from '@pixel/shared/game-ui.ts';
import { heldItem } from '@pixel/engine/character/items.ts';
import type { Item } from '@pixel/engine/core/puppet.ts';
import { BAG_ITEMS, type BagItem } from './crafts.ts';
import { EXTRA_ICONS, type QuestIcon } from './quests.ts';
import { item, ITEMS, rowsOf, thingOf, type Rows } from './rows.ts';

/** The image of the items sheet that is each bag thing's picture, where its name is not the bag thing's. */
const IMAGE: Partial<Record<BagItem, string>> = { fire: 'torch', fishSoup: 'fish-soup', crabStew: 'crab-stew', mushroomStew: 'mushroom-stew', grilledFish: 'grilled-fish', grilledCrab: 'grilled-crab' };
const imageOf = (k: BagItem) => IMAGE[k] ?? k;

/** Each bag thing's picture in its slot. */
export const BAG_PICTURES = Object.fromEntries(BAG_ITEMS.map((k) => [k, rowsOf(imageOf(k))])) as Record<BagItem, Rows>;
const inHand = new Map<BagItem, Item>();
/**
 * A bag thing as the survivor holds it: its image `<name>-held` where the sheet has one, else its own picture. Where the fist closes
 * and how it is held are the image's (`heldItem`). Made once, so the looks kept per held thing are found again.
 */
export function heldThing(k: BagItem): Item {
  let made = inHand.get(k);
  if (!made) inHand.set(k, (made = heldItem(ITEMS.images[`${imageOf(k)}-held`] ?? item(imageOf(k)))));
  return made;
}
/** The quests' pictures in the corner that are no bag item's. */
const EXTRA_PICTURES: Record<(typeof EXTRA_ICONS)[number], Rows> = { moon: { rows: ICONS.moon, colors: PAINT }, storm: { rows: ICONS.storm, colors: PAINT }, raft: rowsOf('raft-icon'), talk: rowsOf('talk-icon'), dog: rowsOf('dog-icon') };
/** A quest's picture in the corner: a bag item's own, or one of the extras. */
export const questPicture = (icon: QuestIcon): Rows => (icon in EXTRA_PICTURES ? EXTRA_PICTURES[icon as keyof typeof EXTRA_PICTURES] : BAG_PICTURES[icon as BagItem]);
/** Bag things on the ground: their pictures standing at their feet. */
export const LYING = Object.fromEntries(BAG_ITEMS.map((k) => [k, thingOf(imageOf(k), 0, false)])) as Record<BagItem, ReturnType<typeof thingOf>>;
/** What a piece of wood on the ground looks like: which of these goes by where it lies. */
const WOOD = ['wood', 'wood-2', 'wood-3', 'wood-4'].map((name) => thingOf(name, 0, false));
/** A bag thing's picture lying at a place on the ground. */
export const lyingAt = (k: BagItem, { i, j }: { i: number; j: number }) => (k === 'wood' ? WOOD[Math.floor(i * 7 + j * 13) % WOOD.length] : LYING[k]);
/** How near a tap must be to a thing on the ground to pick it, in pixels, round a point `up` pixels over its foot (an image's `pick`). */
export const PICK_NEAR: Partial<Record<BagItem, [r: number, up: number]>> = Object.fromEntries(
  BAG_ITEMS.flatMap((k) => { const p = item(imageOf(k)).data.pick; return Array.isArray(p) ? [[k, p as [number, number]]] : []; }));
