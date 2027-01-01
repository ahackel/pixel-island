// Crafting at the tree stump and cooking in the pot: a tray of three places over the open bag, the button that makes something of what lies in it, a
// way out at the top left, and the notebook, which slides in from the right with what was found out so far. What lies in the
// tray is still in the bag until it is made into something. The game's state comes in through `CraftHooks`.
import { C, caps, pixelButton, S } from '@pixel/shared/game-ui.ts';
import { drawRows, label, panel, pixelCanvas } from '@pixel/shared/pixel-ui.ts';
import { almost, partsOf, recipeOf, recipesAt, without, type BagItem, type Place, type Recipe } from './crafts.ts';
import { rowsOf, type Rows } from './rows.ts';

export interface CraftHooks {
  /** `make`: the tray's button at each place. */
  words: { make: Record<Place, string>; back: string; notebook: string; empty: string };
  /** What is in the bag now, with what lies in the tray. */
  items(): readonly BagItem[];
  picture(item: BagItem): Rows;
  name(item: BagItem): string;
  /** What the notebook tells how to make. */
  known(): readonly BagItem[];
  /** The survivor sets to work. */
  work(): void;
  /** `parts`: what of the bag went into it. */
  made(recipe: Recipe, parts: readonly BagItem[]): void;
  /** Nothing came of it; `near`: something was only missing. */
  failed(near: boolean): void;
  leave(): void;
  /** What lies in the tray changed: the bag shows the rest. */
  changed(): void;
}

/** Places in the tray, and how long the survivor works on what is in it, in ms. */
const PLACES = 3, WORK_MS = 900;
/** The font has none. */
const EQUALS = ['xxxx', '....', 'xxxx'];

const picture = (p: Rows) => {
  const { canvas, ctx } = pixelCanvas(p.rows[0].length, p.rows.length, S);
  drawRows(ctx, p.rows, 0, 0, p.colors);
  return canvas;
};
const el = (tag: string, className: string, ...kids: Node[]) => {
  const e = Object.assign(document.createElement(tag), { className });
  e.append(...kids);
  return e;
};

export type CraftView = ReturnType<typeof craftView>;
export function craftView(h: CraftHooks) {
  let at: Place | null = null, tray: BagItem[] = [], doneAt = 0;
  const places = el('div', 'places');
  const buttonFor = (words: string) => pixelButton(words, { words, lit: true }, () => {
    if (!tray.length || doneAt) return;
    doneAt = performance.now() + WORK_MS;
    h.work();
    show();
  });
  const go = { stump: buttonFor(h.words.make.stump), pot: buttonFor(h.words.make.pot) };
  const trayBox = el('div', 'tray panel');
  const back = pixelButton(h.words.back, { icon: 'left' }, () => h.leave());
  back.classList.add('leave');
  const book = Object.assign(document.createElement('button'), { className: 'pbtn book', title: h.words.notebook });
  book.setAttribute('aria-label', h.words.notebook);
  book.addEventListener('click', () => read(notes.classList.contains('shut')));
  const notes = el('section', 'notes panel shut');
  notes.setAttribute('aria-label', h.words.notebook);

  function read(open: boolean): void {
    notes.classList.toggle('shut', !open);
    book.setAttribute('aria-expanded', String(open));
    book.classList.remove('news');
    const { canvas, ctx } = pixelCanvas(18, 19, S);
    panel(ctx, 0, 0, 18, 18, open ? C.lit : C.paper, C.shadow);
    const { rows, colors } = rowsOf('notebook');
    drawRows(ctx, rows, Math.floor((18 - rows[0].length) / 2), Math.floor((18 - rows.length) / 2), colors);
    book.replaceChildren(canvas);
  }

  /** One of `item` out of the bag into the tray, if there is one left and a place free. */
  function put(item: BagItem): void {
    if (doneAt || tray.length >= PLACES || !without(h.items(), tray).includes(item)) return;
    tray.push(item);
    show();
  }

  /** What was found out: tapped, what it takes goes into the tray. */
  function note(r: Recipe): HTMLElement {
    const parts = partsOf(r.needs, h.items()), missing = parts.includes(null);
    const words = `${h.name(r.makes)}: ${r.needs.map(h.name).join(', ')}`;
    const b = Object.assign(document.createElement('button'), { title: words });
    b.setAttribute('aria-label', words);
    b.setAttribute('aria-disabled', String(missing));
    b.append(el('span', 'place', picture(h.picture(r.makes))), picture({ rows: EQUALS, colors: { x: C.ink } }), ...r.needs.map((n, k) => el('span', parts[k] ? '' : 'no', picture(h.picture(parts[k] ?? n)))));
    b.addEventListener('click', () => {
      if (doneAt || missing) return;
      tray = parts as BagItem[];
      show();
    });
    return b;
  }

  /** What the tray showed last: only what is new in it drops in. */
  let shown: BagItem[] = [];
  function show(): void {
    const before = [...shown];
    shown = [...tray];
    places.replaceChildren(...Array.from({ length: PLACES }, (_, n) => {
      const item = tray[n], place = el('div', 'place');
      if (!item) return place;
      const b = Object.assign(document.createElement('button'), { title: h.name(item) });
      b.setAttribute('aria-label', h.name(item));
      const was = before.indexOf(item);
      if (was >= 0) before.splice(was, 1);
      else b.className = 'laid';
      b.append(picture(h.picture(item)));
      b.addEventListener('click', () => {
        if (doneAt) return;
        tray.splice(n, 1);
        show();
      });
      place.append(b);
      return place;
    }));
    if (at) go[at].setAttribute('aria-disabled', String(!tray.length || !!doneAt));
    const known = recipesAt(at ?? 'stump').filter((r) => h.known().includes(r.makes));
    notes.replaceChildren(label(caps(h.words.notebook), C.ink, S), ...(known.length ? known.map(note) : [label(caps(h.words.empty), C.ink, S)]));
    h.changed();
  }

  /** Begins it at a place, or ends it (null); what lay in the tray is in the bag again. */
  function open(place: Place | null): void {
    if (at === place) return;
    at = place;
    tray = [];
    doneAt = 0;
    read(false);
    trayBox.classList.toggle('shut', !at);
    // Shutting, it sinks as it was.
    if (at) {
      trayBox.classList.toggle('pot', at === 'pot');
      trayBox.replaceChildren(places, go[at]);
    }
    show();
  }

  /** Each frame: the work is done once its time is up. */
  function step(): void {
    if (!at || !doneAt || performance.now() < doneAt) return;
    doneAt = 0;
    const parts = tray, recipe = recipeOf(tray, at), near = almost(tray, at);
    // Something only missing: what is there may stay.
    if (recipe || !near) tray = [];
    if (recipe) {
      if (!h.known().includes(recipe.makes)) book.classList.add('news');
      h.made(recipe, parts);
    } else h.failed(near);
    show();
  }

  read(false);
  trayBox.classList.add('shut');
  return { els: [trayBox, notes, back], tray: trayBox, book, back, open, put, step, at: () => at, laid: (): readonly BagItem[] => tray };
}
