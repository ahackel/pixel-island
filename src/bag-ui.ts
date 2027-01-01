// The bag: a brown panel that slides up from the bottom edge, opened and shut by the backpack button at the bottom right.
// Each kind of thing lies in a place of its own (crafts.ts `cellsOf`), with how many. Tapped, it is taken in hand (then the
// buttons over the bag eat it or put it down). Dragged onto another place it moves there; dragged out it is used where it is
// let go. Let go on the bag's edge or a button, nothing happens. While crafting (craft-ui.ts) a tap or a drag lays it in the
// tray, and what nothing is made of is faded. The game's state comes in through `BagHooks`.
import { C, S } from '@pixel/shared/game-ui.ts';
import { drawRows, label, panel, pixelCanvas } from '@pixel/shared/pixel-ui.ts';
import { type BagItem } from './crafts.ts';
import { rowsOf, type Rows } from './rows.ts';

export interface BagHooks {
  /** The bag's button and tooltip. */
  name: string;
  /** What is in the bag now. */
  items(): readonly BagItem[];
  /** What lies in each of its places. */
  cells(): readonly (BagItem | null)[];
  /** The thing in hand; its place shows a little hand. */
  hand(): BagItem | null;
  /** Whether the survivor can use the bag now (not paused or asleep). */
  canAct(): boolean;
  picture(item: BagItem): Rows;
  /** What a thing is called, for its label and tooltip. */
  words(item: BagItem): string;
  /** What of it lies in the tray now, and whether a thing is of no use there. */
  laid(): readonly BagItem[];
  faded(item: BagItem): boolean;
  tap(item: BagItem): void;
  /** Opened or shut. */
  opened(on: boolean): void;
  /** Dropped onto another place in the bag, empty or not. */
  move(item: BagItem, cell: number): void;
  /** Dragged over a point on the screen, or no more (null). Whether the survivor tries it in their hand there. */
  over(item: BagItem | null, x: number, y: number): boolean;
  /** Dropped out over the island or the survivor, at a point on the screen. */
  letGo(item: BagItem, x: number, y: number): void;
  /** Where the thing being dragged is shown under the finger. */
  ghostParent: HTMLElement;
}

export interface BagView {
  el: HTMLElement;
  /** The backpack that opens and shuts it. */
  button: HTMLButtonElement;
  show(): void;
  open(on: boolean): void;
}

const picture = (p: Rows, scale = S) => {
  const { canvas, ctx } = pixelCanvas(p.rows[0].length, p.rows.length, scale);
  drawRows(ctx, p.rows, 0, 0, p.colors);
  return canvas;
};

export function bagView(h: BagHooks): BagView {
  const bag = Object.assign(document.createElement('div'), { className: 'bag shut' });
  const button = Object.assign(document.createElement('button'), { className: 'pbtn pack', title: h.name });
  button.setAttribute('aria-label', h.name);

  /** The thing being dragged, where the drag began, its picture under the finger once it moved, and the place under it. */
  let dragging: { item: BagItem; x: number; y: number; id: number; ghost: HTMLElement | null; at: number; still?: ReturnType<typeof setTimeout>; over?: number } | null = null;
  /** The press that just ended was a drag: the click that may follow it is none. */
  let dragged = false;
  const places = () => [...bag.children] as HTMLElement[];
  /** The bag's place under a point, or -1. */
  const placeAt = (x: number, y: number) => places().findIndex((b) => { const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });

  function open(on: boolean): void {
    bag.classList.toggle('shut', !on);
    h.ghostParent.classList.toggle('bagopen', on);
    button.setAttribute('aria-expanded', String(on));
    h.opened(on);
    const { canvas, ctx } = pixelCanvas(18, 19, S);
    panel(ctx, 0, 0, 18, 18, on ? C.lit : C.paper, C.shadow);
    const { rows, colors } = rowsOf('backpack');
    drawRows(ctx, rows, 2, 2, colors);
    button.replaceChildren(canvas);
  }
  button.addEventListener('click', () => { if (h.canAct()) open(bag.classList.contains('shut')); });

  function show(): void {
    const items = h.items(), hand = h.hand();
    bag.replaceChildren(...h.cells().map((item) => {
      const place = Object.assign(document.createElement('div'), { className: 'place' });
      if (!item) return place;
      const count = items.filter((it) => it === item).length - h.laid().filter((it) => it === item).length;
      const words = h.words(item) + (count > 1 ? ` × ${count}` : '');
      const b = Object.assign(document.createElement('button'), { title: words });
      b.dataset.item = item;
      b.setAttribute('aria-label', words);
      b.setAttribute('aria-pressed', String(item === hand));
      place.classList.toggle('dim', !count || h.faded(item));
      b.append(picture(h.picture(item)));
      if (count > 1) b.append(Object.assign(label(String(count), C.paper, S), { className: 'count' }));
      if (item === hand) b.append(Object.assign(picture(rowsOf('hand')), { className: 'inhand' }));
      b.addEventListener('pointerdown', (e) => {
        dragged = false;
        if (!h.canAct() || dragging || e.button || !count) return;
        dragging = { item, x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null, at: e.clientX };
        b.classList.add('up');
      });
      b.addEventListener('click', () => {
        if (dragged) return void (dragged = false);
        if (!h.canAct()) return;
        h.tap(item);
      });
      place.append(b);
      return place;
    }));
  }

  /** Lights the place under the finger. */
  const markPlace = (over: number) => places().forEach((b, m) => b.classList.toggle('over', m === over));

  window.addEventListener('pointermove', (e) => {
    const d = dragging;
    if (!d || e.pointerId !== d.id) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 8) return;
      d.ghost = Object.assign(document.createElement('div'), { className: 'ghost' });
      d.ghost.append(picture(h.picture(d.item), S + 1));
      h.ghostParent.append(d.ghost);
      const b = bag.querySelector(`[data-item="${d.item}"]`);
      b?.classList.remove('up');
      b?.classList.add('lifted');
    }
    d.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    // It swings at the finger, as clothes do in the wardrobe.
    const hung = d.ghost.firstElementChild as HTMLElement;
    hung.style.rotate = `${Math.max(-20, Math.min(20, (d.at - e.clientX) * 2))}deg`;
    d.at = e.clientX;
    clearTimeout(d.still);
    d.still = setTimeout(() => (hung.style.rotate = '0deg'), 60);
    const over = placeAt(e.clientX, e.clientY);
    if (over !== d.over) markPlace((d.over = over));
    d.ghost.classList.toggle('tried', h.over(onPage(e) ? null : d.item, e.clientX, e.clientY));
  });
  /** Whether a point is on the bag or a button, not on the island. */
  const onPage = (e: PointerEvent) => !!document.elementFromPoint(e.clientX, e.clientY)?.closest('.bag, button:not(.tray *)');
  const endDrag = (e: PointerEvent) => {
    const d = dragging;
    if (!d || e.pointerId !== d.id) return;
    dragging = null;
    for (const b of bag.querySelectorAll('.up, .lifted')) b.classList.remove('up', 'lifted');
    if (!d.ghost) return;
    dragged = true;
    clearTimeout(d.still);
    d.ghost.remove();
    markPlace(-1);
    h.over(null, 0, 0);
    if (e.type !== 'pointerup' || !h.canAct() || !h.items().includes(d.item)) return;
    const over = placeAt(e.clientX, e.clientY);
    if (over < 0) return void (onPage(e) || h.letGo(d.item, e.clientX, e.clientY));
    if (h.cells()[over] !== d.item) h.move(d.item, over);
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  open(false);
  return { el: bag, button, show, open };
}
