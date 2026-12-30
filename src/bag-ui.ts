// The bag along the bottom: a pixel slot for each kind of thing in it, with how many, tapped to take in hand (then the buttons over the bag eat it, tie it or put it down), dragged onto another
// slot to tie the two together (crafts.ts `recipeFor`), or dragged out: food onto the survivor to eat it, anything over the island to put it down. While a
// slot is dragged, the slots it goes with light up. The game's state comes in through `BagHooks`.
import { slot } from '@pixel/shared/game-ui.ts';
import { BAG_SLOTS, kindsIn, partsOf, recipeFor, type BagItem, type Recipe } from './crafts.ts';
import type { Rows } from './rows.ts';

export interface BagHooks {
  /** What is in the bag now. */
  items(): readonly BagItem[];
  /** The thing in hand; its slot shows lifted. */
  hand(): BagItem | null;
  /** Whether the survivor can use the bag now (not paused or asleep). */
  canAct(): boolean;
  picture(item: BagItem): Rows;
  /** What a slot says, for its label and tooltip. */
  words(item: BagItem): string;
  /** Tapped: taken in hand, or put away when already there. */
  hold(item: BagItem | null): void;
  /** Dropped onto a slot it ties with. */
  tie(recipe: Recipe): void;
  /** Dropped onto a thing it does not tie with. */
  noMatch(): void;
  /** Dropped out over the island or the survivor, at a point on the screen. */
  putDown(item: BagItem, x: number, y: number): void;
  /** Where the thing being dragged is shown under the finger. */
  ghostParent: HTMLElement;
}

export interface BagView {
  el: HTMLElement;
  show(): void;
  /** Asks what to tie the thing in hand to, by taps instead of a drag: the slots it goes with light up, and the next one tapped is it. Again, or a tap on the thing itself: not after all. */
  choose(): void;
  choosing(): boolean;
}

export function bagView(h: BagHooks): BagView {
  const bag = Object.assign(document.createElement('div'), { className: 'bag' });

  /** The slot being dragged, where the drag began, the thing shown under the finger once it moved, and the slot under it. */
  let dragging: { item: BagItem; x: number; y: number; ghost: HTMLElement | null; over?: number } | null = null;
  /** The thing in hand waits for a tap on what to tie it to. */
  let choosing = false;
  const slots = () => [...bag.children] as HTMLElement[];
  /** The bag slot under a point, or -1. */
  const slotAt = (x: number, y: number) => slots().findIndex((b) => { const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });

  function show(): void {
    const items = h.items(), kinds = kindsIn(items);
    const hand = h.hand();
    choosing = false;
    bag.replaceChildren(...Array.from({ length: BAG_SLOTS }, (_, n) => {
      const item = kinds[n], count = items.filter((it) => it === item).length;
      const b = Object.assign(document.createElement('button'), { className: 'pbtn' });
      b.append(slot(item ? h.picture(item) : null, count));
      if (item && item === hand) b.classList.add('held');
      if (item) {
        b.addEventListener('pointerdown', (e) => { if (h.canAct()) dragging = { item, x: e.clientX, y: e.clientY, ghost: null }; });
        const words = h.words(item) + (count > 1 ? ` × ${count}` : '');
        b.setAttribute('aria-label', words);
        b.title = words;
        b.addEventListener('click', () => {
          if (!h.canAct()) return;
          const held = h.hand();
          if (!choosing || !held) return h.hold(item === held ? null : item);
          choose();
          const recipe = item === held ? null : recipeFor(held, item, h.items());
          if (recipe) h.tie(recipe);
          else if (item !== held) h.noMatch();
        });
      } else b.disabled = true;
      return b;
    }));
  }

  /** Lights the slots the dragged thing goes with, and under the finger the other parts it would use. */
  function markSlots(item: BagItem | null, over = -1): void {
    const items = h.items(), kinds = kindsIn(items);
    const parts = item && kinds[over] ? partsOf(items, item, kinds[over]) : [];
    slots().forEach((b, m) => {
      const kind = kinds[m], fits = !!kind && (!!recipeFor(item, kind, items) || parts.includes(kind));
      b.classList.toggle('fits', fits);
      b.classList.toggle('dim', !!item && kind !== item && !fits);
    });
  }

  function choose(): void {
    choosing = !choosing && !!h.hand();
    markSlots(choosing ? h.hand() : null);
  }

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    if (!dragging.ghost && Math.hypot(e.clientX - dragging.x, e.clientY - dragging.y) > 12) {
      dragging.ghost = Object.assign(document.createElement('div'), { className: 'ghost' });
      dragging.ghost.append(slot(h.picture(dragging.item)));
      h.ghostParent.append(dragging.ghost);
    }
    if (!dragging.ghost) return;
    dragging.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    const over = slotAt(e.clientX, e.clientY);
    if (over !== dragging.over) markSlots(dragging.item, (dragging.over = over));
  });
  const endDrag = (e: PointerEvent) => {
    const d = dragging;
    dragging = null;
    if (!d?.ghost) return;
    d.ghost.remove();
    choosing = false;
    markSlots(null);
    if (e.type !== 'pointerup' || !h.canAct()) return;
    const over = slotAt(e.clientX, e.clientY);
    if (over >= 0) {
      const onto = kindsIn(h.items())[over];
      if (!onto || onto === d.item) return;
      const recipe = recipeFor(d.item, onto, h.items());
      if (recipe) h.tie(recipe);
      else h.noMatch();
      return;
    }
    const r = bag.getBoundingClientRect();
    const overBag = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 16 && e.clientY <= r.bottom;
    if (!overBag) h.putDown(d.item, e.clientX, e.clientY);
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  return { el: bag, show, choose, choosing: () => choosing };
}
