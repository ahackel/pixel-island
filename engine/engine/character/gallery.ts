// The gallery: who to play as. Everyone stands in a row on the beach, scrolled sideways: the player's own characters first,
// then, past a sign with a plus, new castaways, more of them the further one goes. A tap picks one; then play, change them in
// the shop (shop.ts), or let one of one's own go (and take that back). No words.
import { FIGURE, paintCast, sand, SHADOW_W } from './beach.ts';
import { defaultState, type Saved, type State } from './character.ts';
import { rollOutfit } from './outfit.ts';
import { livePreview, say } from './preview.ts';
import { characterShop } from './shop.ts';
import { withSunShadow } from '../world/island.ts';
import { C, pixelButton, S } from '../../shared/game-ui.ts';
import { drawRows, pixelCanvas } from '../../shared/pixel-ui.ts';
import { EDITOR_COLORS } from '../../ui/theme.ts';
import './gallery.css';

/** The kept characters, wherever the game keeps them. */
export interface People {
  all(): Saved[];
  /** The one played last, null for none. */
  picked(): string | null;
  /** Whether it can be let go: the player's own, not the game's. */
  own(id: string): boolean;
  /** Keeps a character, as `id` or, for null, as a new one; the id it now has. */
  keep(id: string | null, s: State): string;
  /** Lets one of the player's own go; call what it returns to have them back. */
  remove(id: string): () => void;
}
export interface GalleryOptions {
  people: People;
  /** The first of the new castaways. */
  first: State;
  /** Someone was picked to play: they are kept as `id`. */
  done(s: State, id: string): void;
}

/** Someone in the row: kept (`id`) or new. */
interface One { id: string | null; name: string; state: State; el: HTMLButtonElement; hide?(): void }

/** New castaways come in groups of this many. */
const MORE = 8;
const SIGN = [
  '.wwwwwwwwwww.', 'wllllllllllld', 'wlllllxllllld', 'wlllllxllllld', 'wlllxxxxxllld', 'wlllllxllllld', 'wlllllxllllld', 'wllllllllllld', '.ddddddddddd.',
  '.....wd......', '.....wd......', '.....wd......', '.....wd......', '.....wd......', '.....wd......', '.....wd......', '.....wd......', '.....wd......',
];
const SIGN_COLORS: Record<string, string> = { w: '#a16c50', l: '#e4b38f', d: '#7d5139', x: EDITOR_COLORS.ink };
const ARROW = ['ooooooooo', '.ooooooo.', '..ooooo..', '...ooo...', '....o....'];
/** Where feet and the sign's foot are, in a place's pixels. */
const FOOT_Y = 52;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => Object.assign(document.createElement(tag), { className: cls });
const same = (a: State, b: State) => JSON.stringify(a) === JSON.stringify(b);

export function characterGallery({ people, first, done }: GalleryOptions): HTMLElement {
  const box = el('div', 'gallery'), beach = el('div', 'gallery__beach'), row = el('div', 'gallery__row'), end = el('div', 'gallery__end');
  /** Screen pixels per pixel of the beach and everyone on it. */
  let big = 6;
  const someone = (): State => { const s = defaultState(); rollOutfit(s); return s; };

  // ---------------------------------------------------------------- everyone

  /** Only who is in sight is drawn and moves. */
  const sight = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const one = everyone().find((o) => o.el === e.target);
      if (!one) continue;
      if (e.isIntersecting) one.hide ??= enter(one);
      else leave(one);
    }
  }, { root: beach, rootMargin: '0px 200px' });
  const leave = (one: One) => { one.hide?.(); delete one.hide; };
  /** Puts someone's picture in their place, alive until taken out again. */
  const enter = (one: One): (() => void) => {
    const { canvas, ctx } = pixelCanvas(FIGURE.w + SHADOW_W, FIGURE.h, big);
    one.el.prepend(canvas);
    livePreview(canvas, () => one.state, (cast) => paintCast(ctx, cast), undefined, Math.random() * 10000).changed();
    return () => canvas.remove();
  };
  const place = (o: Omit<One, 'el'>): One => {
    const b = el('button', 'gallery__one');
    b.title = b.ariaLabel = o.name;
    const one: One = { ...o, el: b };
    b.addEventListener('click', () => { if (!dragged) pick(one, true); });
    return one;
  };
  const newcomer = (state: State) => place({ id: null, name: say('char.new'), state });
  let kept: One[] = [], fresh: One[] = [];
  const everyone = () => [...kept, ...fresh];
  const loadKept = () => { kept = people.all().map((c) => place({ id: c.id, name: c.name, state: c.state })); };
  loadKept();
  fresh = [...(kept.some((o) => same(o.state, first)) ? [] : [newcomer(structuredClone(first))]), ...Array.from({ length: MORE }, () => newcomer(someone()))];
  let picked: One = kept.find((o) => o.id === people.picked()) ?? kept[0] ?? fresh[0];
  /** Has the one last let go back. */
  let undo: (() => void) | null = null;

  /** The sign between one's own and the new ones. */
  const sign = el('div', 'gallery__post');
  const signs = pixelCanvas(13 + 14, FIGURE.h, 1);
  {
    const cell = { get: (x: number, y: number) => SIGN_COLORS[SIGN[y]?.[x]] ?? null };
    paintCast(signs.ctx, withSunShadow(cell, SIGN[0].length, SIGN.length, { x: 5, y: SIGN.length - 1 }), 0, SIGN.length - FOOT_Y);
    sign.append(signs.canvas);
  }
  const arrow = pixelCanvas(ARROW[0].length, ARROW.length, S);
  arrow.canvas.className = 'gallery__arrow';
  drawRows(arrow.ctx, ARROW, 0, 0, { o: C.lit });

  // ---------------------------------------------------------------- the row

  const size = (e: HTMLElement, w: number, h: number) => { e.style.width = `${w * big}px`; e.style.height = `${h * big}px`; };
  const lay = () => {
    sight.disconnect();
    row.replaceChildren(...kept.map((o) => o.el), ...(kept.length ? [sign] : []), ...fresh.map((o) => o.el));
    everyone().forEach(prepare);
    size(sign, 20, FIGURE.h);
    size(signs.canvas, signs.canvas.width, FIGURE.h);
  };
  /** Gives someone their place's size and watches for them coming into sight. */
  const prepare = (o: One) => { size(o.el, FIGURE.w - 4, FIGURE.h); sight.observe(o.el); };
  /** Sizes everything to the window. */
  const fit = () => {
    if (!box.clientHeight) return;
    const next = Math.max(4, Math.min(8, Math.floor((box.clientHeight * 0.5) / 50), Math.floor(box.clientWidth / 140)));
    if (next !== big || !row.childElementCount) {
      big = next;
      everyone().forEach(leave);
      lay();
    }
    // One picture of sand over and over, wider than the window, so its end is never next to its start.
    const canvas = el('canvas', ''), w = Math.ceil(box.clientWidth / big / 32) * 32 + 64, h = Math.ceil(box.clientHeight / big);
    Object.assign(canvas, { width: w, height: h });
    canvas.getContext('2d')!.putImageData(sand(w, h), 0, 0);
    row.style.background = `url(${canvas.toDataURL()}) 0 0 / ${w * big}px ${h * big}px repeat-x`;
    show(picked);
    more();
  };
  new ResizeObserver(fit).observe(box);
  /** More castaways before the row ends. */
  const more = () => {
    while (row.scrollWidth - beach.scrollLeft < beach.clientWidth * 2.5) {
      const next = Array.from({ length: MORE }, () => newcomer(someone()));
      fresh.push(...next);
      row.append(...next.map((o) => o.el));
      next.forEach(prepare);
    }
  };
  beach.addEventListener('scroll', more, { passive: true });

  /** Scrolls until someone is well in sight. */
  const show = (one: One, behavior: ScrollBehavior = 'auto') => {
    const at = one.el.offsetLeft, w = one.el.offsetWidth, from = beach.scrollLeft, room = beach.clientWidth;
    if (at < from + w / 2) beach.scrollTo({ left: at - w / 2, behavior });
    else if (at + w * 1.5 > from + room) beach.scrollTo({ left: at + w * 1.5 - room, behavior });
  };
  const pick = (one: One, seen = false) => {
    picked = one;
    for (const o of everyone()) o.el.setAttribute('aria-pressed', String(o === one));
    one.el.append(arrow.canvas);
    drawEnd();
    if (!seen) return;
    show(one, 'smooth');
    const figure = one.el.querySelector('canvas');
    if (!figure || figure === arrow.canvas) return;
    figure.classList.remove('gallery__hop');
    void figure.offsetWidth;
    figure.classList.add('gallery__hop');
  };

  // A wheel turns sideways, and a mouse drags the beach as a finger does.
  beach.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.ctrlKey) return;
    e.preventDefault();
    beach.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 30 : 1);
  }, { passive: false });
  let grabbed: { x: number; left: number } | null = null, dragged = false;
  beach.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.pointerType === 'mouse' && e.button === 0) grabbed = { x: e.clientX, left: beach.scrollLeft };
  });
  beach.addEventListener('pointermove', (e) => {
    if (!grabbed) return;
    if (!(e.buttons & 1)) return void (grabbed = null);
    if (Math.abs(e.clientX - grabbed.x) > 6) dragged = true;
    if (dragged) beach.scrollLeft = grabbed.left - (e.clientX - grabbed.x);
  });
  beach.addEventListener('pointerup', () => (grabbed = null));
  box.addEventListener('keydown', (e) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, next = everyone()[everyone().indexOf(picked) + by];
    if (!by || !next || shop) return;
    e.preventDefault();
    next.el.focus({ preventScroll: true });
    pick(next, true);
  });

  // ---------------------------------------------------------------- what to do with them

  /** Everyone kept, read again, and `id` picked, or whoever stands where they stood. */
  const reload = (id: string | null, at = 0) => {
    kept.forEach(leave);
    loadKept();
    lay();
    pick(kept.find((o) => o.id === id) ?? kept[Math.min(at, kept.length - 1)] ?? fresh[0]);
    show(picked);
  };
  const play = (id: string | null, s: State) => done(structuredClone(s), people.keep(id, s));
  let shop: HTMLElement | null = null;
  const change = (one: One) => {
    const start = structuredClone(one.state);
    // Rolled anew, it is someone else: whoever was being changed stays as they are.
    let id = one.id, rolled = false;
    shop = characterShop(start, {
      rolled: () => { id = null; rolled = true; },
      done: (s) => play(id, s),
      back: (s, touched) => {
        shop!.remove();
        shop = null;
        beach.inert = false;
        end.hidden = false;
        if (!touched) return;
        undo = null;
        if (!one.id && !rolled) { leave(one); fresh = fresh.filter((o) => o !== one); }
        reload(people.keep(id, s));
      },
    });
    beach.inert = true;
    end.hidden = true;
    box.append(shop);
  };
  const drawEnd = () => {
    const { id } = picked, back = undo;
    end.replaceChildren(
      ...(back ? [pixelButton(say('char.undo'), { icon: 'undo' }, back)] : []),
      ...(id && people.own(id) ? [pixelButton(say('char.remove'), { icon: 'trash' }, () => {
        const at = kept.indexOf(picked), restore = people.remove(id);
        undo = () => { restore(); undo = null; reload(id); };
        reload(null, at);
      })] : []),
      pixelButton(say('char.change'), { icon: 'pencil' }, () => change(picked)),
      pixelButton(say('char.start'), { icon: 'play', lit: true }, () => play(picked.id, picked.state)),
    );
  };

  beach.append(row);
  box.append(beach, end);
  pick(picked);
  return box;
}
