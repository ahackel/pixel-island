// The wardrobe, for players and for the wardrobe tool: people in a line on a beach, scrolled so that whoever is in the middle is
// chosen, those kept first, then strangers without end; and from there a close-up in which they are dressed. What there is to
// give them is parts.ts, how it looks pictures.ts. It is laid out for an iPad on its side and scaled whole to any other screen.
import { FIGURE, paintCast, SHADOW_W } from './beach.ts';
import { drawBody, OFFERED_BUILDS } from './body-sprites.ts';
import { characterFile, defaultState, lookOf, newId, readCharacterFile, type Saved, type State } from './character.ts';
import { allPieces, DRESSED, forSale, pieceOn, rollOutfit, sell, takeOff, type Piece } from './outfit.ts';
import { give, hanging, partsOf, type Extras, type Paint, type Part, type Thing } from './parts.ts';
import { acting, alone, CROPS, drawHung, glasses, IDLE, photo, sandPicture, say, type Playing } from './pictures.ts';
import { PALETTE, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';
import { AUTHORED, STAND } from '../core/poses.ts';
import { CHARACTER_ORIGIN, rimLit, SPRITE_H, SPRITE_W, turnFacing, type Facing } from '../core/puppet.ts';
import { withSunShadow } from '../world/island.ts';
import { history } from '../../shared/history.ts';
import { fill } from '../../shared/lang.ts';
import { drawRows, label, panel, pixelCanvas } from '../../shared/pixel-ui.ts';
import { confirmDialog, formDialog, iconPicture, pixelButton, reel, textField, toast } from '../../ui/components.ts';
import { iconRows } from '../../ui/icons.ts';
import { C, PAINT, S } from '../../ui/theme.ts';
import './wardrobe.css';

export interface WardrobeOptions {
  /** Those kept, first in the line. */
  people: Saved[];
  /** Who is chosen at the start, else the first one. */
  chosen?: string | null;
  /** The first of the strangers. */
  first?: State;
  /** What a stranger is called, once kept. */
  name(): string;
  /** Only the chosen one, close up, with nobody to go back to. */
  alone?: boolean;
  /** Whether someone kept can be let go; no button for it without. */
  removable?(id: string): boolean;
  /**
   * Whether someone is a player: their name stands under them and can be changed, and letting them go is asked first. Anyone else
   * is asked for a name before they are `done`.
   */
  player?(id: string): boolean;
  /** After every finished change, and when another is chosen: everyone kept now (a stranger is once changed) and who is chosen. */
  changed?(kept: Saved[], chosen: Saved): void;
  /** Someone was picked to play; there is a button for it if this is given. */
  done?(who: Saved): void;
  /** An editor's: its own parts, how the chosen one is shown. It also keeps the undo, and puts people back with `show`. */
  editor?: Extras & { playing(): Playing };
}
export type Wardrobe = HTMLElement & {
  /** Shows these as the ones kept, and `id` in the middle. */
  show(kept: Saved[], id: string | null): void;
};

/** `born`: a stranger's first look; `gone`: let go, but undo can bring them back. */
interface Person { id: string; name: string; state: State; story?: true; born?: State; kept: boolean; gone: boolean; facing: Facing; el: HTMLElement; tag: HTMLElement; canvas: HTMLCanvasElement; tryOn: State | null; smile: number; late: number; shown: string; casts: Map<string, ReturnType<typeof withSunShadow>> }
type Held = { thing: Thing } | { paint: Paint; key: PaletteKey };
/** `off`: it was taken off them. */
interface Drag { held: Held; picture: HTMLCanvasElement; ghost: HTMLCanvasElement; off: boolean; over: boolean; x: number; speed: number; swing: number }

/** An iPad on its side, less what a browser takes: what a screen has more is beach. */
const PAD = { w: 1000, h: 680 };
/** Screen pixels per pixel of a person and the sand. */
const BIG = 8;
/** A slot's side, in pixels of `S`. */
const TILE = 22;
/** How far a hand moves to turn someone by one of the eight views. */
const TURN = 36;
/** The most letters of a name: as wide as whoever stands over it. */
const NAME = 12;
const DROP = ['...o...', '..ooo..', '..ooo..', '.ooooo.', 'oolooos', 'olooooS', 'olooosS', '.oosss.', '..sss..'];
const ARROW = ['wwwwwww', 'ooooooo', '.ooooo.', '..ooo..', '...o...'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, ...kids: Node[]) => { const e = Object.assign(document.createElement(tag), { className: cls }); e.append(...kids); return e; };
const scaled = (c: HTMLCanvasElement, by: number) => { c.style.width = `${c.width * by}px`; c.style.height = `${c.height * by}px`; return c; };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function characterWardrobe(options: WardrobeOptions): Wardrobe {
  const { editor } = options, parts = partsOf(editor);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const box = el('div', 'wardrobe'), view = el('div', 'wardrobe__view'), back = el('div', 'wardrobe__back'), ground = el('div', 'wardrobe__ground'), row = el('div', 'wardrobe__row');
  const holder = el('div', 'wardrobe__holder'), tabs = el('div', 'wardrobe__tabs'), choices = el('div', 'wardrobe__choices'), left = el('div', 'wardrobe__left'), right = el('div', 'wardrobe__right'), under = el('div', 'wardrobe__under');
  const marker = pixelCanvas(7, 5, BIG);
  drawRows(marker.ctx, ARROW, 0, 0, { w: '#f6b26b', o: C.lit });
  marker.canvas.classList.add('wardrobe__marker');
  back.append(ground);
  view.append(back, row, holder, marker.canvas, tabs, choices, left, right, under);
  box.append(view, el('div', 'wardrobe__turn', el('i', ''), label(say('char.turnDevice').toUpperCase(), C.ink, 3)));
  /** Ends every listener on the window once the wardrobe is off the page. */
  const life = new AbortController(), { signal } = life;

  // ------------------------------------------------------------------ the people

  const nameTag = (p: Person) => {
    if (options.player?.(p.id)) p.tag.replaceChildren(Object.assign(label(p.name.toUpperCase(), C.ink, S), { role: 'img', ariaLabel: p.name }));
  };
  const person = ({ id, name, state, story }: Saved, stranger = false): Person => {
    const { canvas } = pixelCanvas(FIGURE.w + SHADOW_W, FIGURE.h, BIG), tag = el('div', 'wardrobe__name'), place = el('div', 'wardrobe__person', canvas, tag), s = structuredClone(state);
    if (!OFFERED_BUILDS.includes(s.build)) s.build = OFFERED_BUILDS[0];
    const p: Person = { id, name, state: s, ...(story && { story }), ...(stranger && { born: structuredClone(s) }), kept: !stranger, gone: false, facing: 0, el: place, tag, canvas, tryOn: null, smile: 0, late: Math.random() * 9000, shown: '', casts: new Map() };
    nameTag(p);
    // Seen close they turn, and the row they stand in keeps still.
    place.addEventListener('pointerdown', (e) => { if (close) { e.stopPropagation(); press(e); } });
    place.addEventListener('wheel', (e) => scrollTurns(e), { passive: false });
    return p;
  };
  const stranger = (look?: State) => {
    const s = look ?? defaultState();
    if (!look) rollOutfit(s);
    return person({ id: newId(), name: options.name(), state: s }, true);
  };
  /** Everyone there ever was, in the order they stand. */
  let people = options.people.map((c) => person(c));
  if (options.first && !people.some((p) => same(p.state, options.first))) people.push(stranger(options.first));
  if (!people.length) people.push(stranger());
  const line = () => people.filter((p) => !p.gone);
  let chosen = people.find((p) => p.id === options.chosen) ?? people[0];
  /** Whether the chosen one is seen close, being dressed. */
  let close = !!options.alone;
  /** The category open, and which of its choices lies below: its groups, then its paints. */
  let part = parts.find((p) => p.id === 'top')!, choice = 0;

  const drawPerson = (p: Person, time: number) => {
    const act = p === chosen && editor?.playing() || IDLE, clip = AUTHORED[act.clip] ?? AUTHORED.idle;
    const n = Math.floor(((time + p.late) / 1000) * clip.rate) % clip.frames.length, smiles = p.smile > time || !!p.tryOn, key = `${JSON.stringify(act)}|${n}|${p.facing}|${smiles}`;
    if (p.shown === key) return;
    p.shown = key;
    let cast = p.casts.get(key);
    if (!cast) p.casts.set(key, (cast = withSunShadow(rimLit(acting(p.tryOn ?? p.state, act, p.facing, n, smiles ? 'smile' : undefined)), SPRITE_W, SPRITE_H, CHARACTER_ORIGIN)));
    paintCast(p.canvas.getContext('2d')!, cast);
  };
  const redraw = (p: Person) => { p.casts.clear(); p.shown = ''; };
  const hop = () => { chosen.smile = performance.now() + 1400; chosen.canvas.classList.remove('wardrobe__hop'); void chosen.canvas.offsetWidth; chosen.canvas.classList.add('wardrobe__hop'); };

  // ------------------------------------------------------------------ what is kept, and undo

  const saved = ({ id, name, state, story }: Person): Saved => ({ id, name, state, ...(story && { story }) });
  const kept = () => structuredClone(people.filter((p) => p.kept && !p.gone).map(saved));
  const show = (list: Saved[], id: string | null) => {
    const at = line().indexOf(chosen);
    for (const p of people) {
      const now = list.find((c) => c.id === p.id), state = now?.state ?? p.born;
      p.kept = !!now;
      p.gone = !now && !p.born;
      if (now) { p.name = now.name; nameTag(p); }
      if (state) p.state = structuredClone(state);
      p.tryOn = null;
      redraw(p);
    }
    const fresh = list.filter((c) => !people.some((p) => p.id === c.id)).map((c) => person(c));
    people.splice(people.reduce((last, p, n) => (p.kept ? n + 1 : last), 0), 0, ...fresh);
    if (!line().length) people.push(stranger());
    chosen = line().find((p) => p.id === id) ?? line()[Math.min(Math.max(at, 0), line().length - 1)];
    layRow();
    drawAll();
  };
  let before: Saved[] = [];
  const past = editor ? null : history<Saved[], string>(kept, (list) => { before = list; }, { view: () => chosen.id, show: (id) => show(before, id) });
  /** After every finished change. */
  const commit = () => {
    if (chosen.born && !same(chosen.born, chosen.state)) chosen.kept = true;
    past?.commit();
    options.changed?.(kept(), structuredClone(saved(chosen)));
  };
  /** Does something to the chosen one. */
  const doing = (what: (s: State) => void) => {
    what(chosen.state);
    chosen.tryOn = null;
    redraw(chosen);
    commit();
    drawAll();
  };
  const undo = () => {
    // What is still scrolling is a step of its own.
    commit();
    past?.undo();
    options.changed?.(kept(), structuredClone(saved(chosen)));
  };
  /** What comes off someone hangs as it was worn. */
  const hangUp = (s: State, p: Part) => { const off = p.slot && pieceOn(s, p.slot); if (off) hanging.set(off.id, off); };
  const asHung = (t: Thing): Thing => (t.piece ? { ...t, piece: hanging.get(t.id) ?? t.piece } : t);

  // ------------------------------------------------------------------ dragging

  let drag: Drag | null = null;
  const without = (s: State, piece: Piece) => { const next = structuredClone(s); takeOff(next, piece.slot); return next; };
  const lift = (held: Held, e: PointerEvent, off = false) => {
    let picture: HTMLCanvasElement;
    if ('thing' in held) picture = held.thing.piece ? alone(held.thing.piece, chosen.state) : photo(chosen.state, part.crop, held.thing);
    else {
      const c = PALETTE[held.key], drop = pixelCanvas(7, 9, 1);
      drawRows(drop.ctx, DROP, 0, 0, { o: c.base, l: c.light, s: c.shade, S: c.shade });
      picture = drop.canvas;
    }
    const ghost = el('canvas', 'wardrobe__ghost');
    drag = { held, picture, ghost, off, over: false, x: e.clientX, speed: 0, swing: 0 };
    drawHung(ghost, picture, 0);
    box.append(ghost);
    box.classList.add('wardrobe--drag');
    carry(e);
  };
  /** The part of the chosen one at a point of the screen, whether it is worn there, and whether that point is of its trim. */
  const touched = (e: { clientX: number; clientY: number }): { part: Part; worn: boolean; trim: boolean } => {
    const r = chosen.canvas.getBoundingClientRect(), by = r.width / chosen.canvas.width;
    const x = Math.floor((e.clientX - r.left) / by) + FIGURE.x, y = Math.floor((e.clientY - r.top) / by) + FIGURE.y;
    const draw = (s: State) => drawBody(lookOf(s), STAND, chosen.facing).get(x, y), s = chosen.state, seen = draw(s);
    const skin = seen && draw({ ...s, skin: s.skin === SKIN_KEYS[0] ? SKIN_KEYS[8] : SKIN_KEYS[0] }) !== seen;
    if (seen && !skin) for (const p of parts) {
      const piece = p.slot && pieceOn(s, p.slot);
      if (!piece || draw(without(s, piece)) === seen) continue;
      const trim = p.paints(s)[1], other = structuredClone(s);
      trim?.set(other, trim.get(s) === 'pink' ? 'teal' : 'pink');
      return { part: p, worn: true, trim: !!trim && draw(other) !== seen };
    }
    return { part: parts.find((p) => p.id === 'body')!, worn: !!skin, trim: false };
  };
  /** The chosen one as they would be with what is held let go here. */
  const withHeld = (held: Held, e: PointerEvent): State => {
    const s = structuredClone(chosen.state);
    if ('thing' in held) { give(s, held.thing); return s; }
    // A colour goes to what it falls on, its trim if it falls on that; else where it was meant for.
    const hit = touched(e), onto = hit.worn ? hit.part.paints(s)[hit.trim ? 1 : 0] : undefined;
    (onto?.all.includes(held.key) ? onto : held.paint).set(s, held.key);
    return s;
  };
  const carry = (e: PointerEvent) => {
    if (!drag) return;
    const { held, ghost, off } = drag, thing = 'thing' in held ? held.thing : null, r = chosen.el.getBoundingClientRect();
    drag.speed += e.clientX - drag.x;
    drag.x = e.clientX;
    const top = document.elementFromPoint(e.clientX, e.clientY)?.closest('.wardrobe__stop, .wardrobe__tabs, .wardrobe__choices');
    drag.over = !top && e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom;
    const next = drag.over ? withHeld(held, e) : off && thing?.piece ? without(chosen.state, thing.piece) : null;
    if (!same(next, chosen.tryOn)) { chosen.tryOn = next; redraw(chosen); }
    // What is tried on is on them, not in the hand; a colour stays there, to aim with.
    ghost.classList.toggle('wardrobe__ghost--worn', drag.over && !!thing);
    scaled(ghost, (thing?.piece ? BIG : S) * scale);
    ghost.style.transform = `translate(${Math.round(e.clientX)}px, ${Math.round(e.clientY)}px) translate(-50%, ${thing ? '-25%' : '-100%'})`;
  };
  const letGo = (e: PointerEvent | null) => {
    if (!drag) return;
    const { held, ghost, off, over } = drag, piece = 'thing' in held ? held.thing.piece : undefined;
    drag = null;
    ghost.remove();
    box.classList.remove('wardrobe--drag');
    // Let go, or put back on: nothing happened.
    if (!e || over === off) { chosen.tryOn = null; redraw(chosen); return; }
    const next = off ? without(chosen.state, piece!) : withHeld(held, e);
    doing((s) => {
      const from = piece && parts.find((p) => p.slot === piece.slot);
      if (from) hangUp(s, from);
      chosen.state = next;
    });
    if (over) hop();
  };
  /**
   * Follows a pointer: once it has gone far enough up or down `start` takes something out; sideways a row scrolls (`inRow`) or
   * the chosen one turns.
   */
  const grab = (e: PointerEvent, start: ((e: PointerEvent) => void) | null, inRow: boolean) => {
    if (e.button) return;
    const { pointerId, clientX: x, clientY: y } = e, stop = new AbortController();
    let moved = false, last = x, when = e.timeStamp, speed = 0;
    whirl = 0;
    const on = (type: string, f: (e: PointerEvent) => void) => addEventListener(type, (ev) => (ev as PointerEvent).pointerId === pointerId && f(ev as PointerEvent), { signal: AbortSignal.any([stop.signal, signal]) });
    on('pointermove', (ev) => {
      if (!moved) {
        if (Math.hypot(ev.clientX - x, ev.clientY - y) < 7) return;
        const sideways = Math.abs(ev.clientX - x) > Math.abs(ev.clientY - y);
        if (inRow && (sideways || !start)) return stop.abort();
        moved = true;
        if (!sideways) start?.(ev);
      }
      // The row under it lets go of it (reel).
      if (drag) { ev.preventDefault(); return carry(ev); }
      const by = (ev.clientX - last) / TURN;
      speed = speed * 0.5 + (by / Math.max(1, ev.timeStamp - when)) * 0.5;
      last = ev.clientX;
      when = ev.timeStamp;
      turnBy(by);
    });
    on('pointerup', (ev) => {
      stop.abort();
      if (drag) letGo(ev);
      else if (moved && ev.timeStamp - when < 60 && !calm.matches) whirl = Math.max(-0.03, Math.min(0.03, speed));
    });
    on('pointercancel', () => { stop.abort(); letGo(null); });
  };

  // ------------------------------------------------------------------ turning

  /** Part of a view turned so far, and how fast they go on turning after a flick, in views per ms. */
  let turned = 0, whirl = 0;
  const turnBy = (views: number) => {
    turned += views;
    const whole = Math.trunc(turned);
    turned -= whole;
    if (whole) chosen.facing = turnFacing(chosen.facing, -whole);
  };
  /** Pulled up or down a piece comes off them, sideways they turn. */
  const press = (e: PointerEvent) => {
    const hit = touched(e), piece = hit.worn && hit.part.slot ? pieceOn(chosen.state, hit.part.slot) : null;
    grab(e, piece && ((ev) => lift({ thing: { id: piece.id, name: '', piece, on: () => false } }, ev, true)), false);
  };
  /** Scrolled on, who is dressed turns; a trackpad's own run-out spins them. */
  const scrollTurns = (e: WheelEvent) => {
    if (!close || e.ctrlKey) return;
    e.preventDefault();
    e.stopPropagation();
    whirl = 0;
    turnBy(-(Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / (TURN * 2));
  };
  back.addEventListener('pointerdown', (e) => { if (close) grab(e, null, false); });
  back.addEventListener('wheel', scrollTurns, { passive: false });

  // ------------------------------------------------------------------ the row of people

  /** The line has no end: there are always a few more to the right than anyone can see. */
  const grow = () => {
    for (let more = options.alone ? 0 : line().indexOf(chosen) + 10 - line().length; more > 0; more--) {
      const p = stranger();
      people.push(p);
      row.append(p.el);
    }
  };
  const walk = reel(row, {
    start: line().indexOf(chosen),
    picked: (n) => { chosen = line()[n]; grow(); past?.look(); drawButtons(); },
    settled: () => { hop(); options.changed?.(kept(), structuredClone(saved(chosen))); },
    tapped: (_, middle) => { if (middle && !close) open(); },
    // The sand goes with them.
    moved: () => { ground.style.backgroundPositionX = `${-row.scrollLeft}px`; },
    along: ground,
  });
  row.ariaLabel = say('char.people');
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !close) { e.preventDefault(); open(); } });
  const layRow = () => {
    row.replaceChildren(...line().map((p) => p.el));
    grow();
    walk.go(line().indexOf(chosen), 'at once');
    place();
  };

  /** Lays out the clothes while they are still out of sight, then lets everything move at once. */
  const open = () => {
    walk.go(line().indexOf(chosen), 'at once');
    close = true;
    drawAll();
    void view.offsetWidth;
    place();
    hop();
  };
  const leave = () => {
    whirl = 0;
    close = false;
    place();
    drawButtons();
  };
  /** Who is seen: all of them, or the chosen one alone. */
  const place = () => {
    view.dataset.close = String(close);
    // Close, the arrow keys are for turning.
    if (close) row.removeAttribute('tabindex');
    else row.tabIndex = 0;
    const all = line();
    all.forEach((p, n) => { p.el.dataset.side = p === chosen ? 'middle' : n < all.indexOf(chosen) ? 'left' : 'right'; });
  };

  // ------------------------------------------------------------------ the size of it all

  /** Screen pixels per pixel of the layout: such that a drawn pixel is always a whole number of the screen's own. */
  let scale = 1;
  const layout = () => {
    const W = box.clientWidth, H = box.clientHeight, dots = devicePixelRatio || 1;
    if (!W || !H) return;
    scale = Math.max(1, Math.floor(Math.min(W / PAD.w, H / PAD.h) * S * dots)) / (S * dots);
    const width = Math.ceil(W / scale), height = Math.ceil(H / scale);
    Object.assign(view.style, { width: `${width}px`, height: `${height}px`, transform: `scale(${scale})` });
    view.style.setProperty('--scale', String(scale));
    // Twice as wide as the page, as the row is.
    const w = Math.ceil((width * 2) / BIG / 32) * 32 + 64, h = Math.ceil(height / BIG);
    Object.assign(ground.style, { backgroundImage: sandPicture(w, h), backgroundSize: `${w * BIG}px ${h * BIG}px` });
    view.classList.add('wardrobe__view--still');
    layRow();
    drawAll();
    void view.offsetWidth;
    view.classList.remove('wardrobe__view--still');
  };
  new ResizeObserver(() => { if (!drag) layout(); }).observe(box);

  // ------------------------------------------------------------------ what there is to choose

  /** A picture on a tile. */
  const slot = (picture: HTMLCanvasElement, name: string, near?: boolean) => {
    const place = el('div', 'wardrobe__stop'), tile = pixelCanvas(TILE, TILE + 1, S), canvas = el('canvas', 'wardrobe__picture');
    panel(tile.ctx, 0, 0, TILE, TILE, C.paper, C.shadow);
    Object.assign(canvas, { width: picture.width, height: picture.height });
    canvas.getContext('2d')!.drawImage(picture, 0, 0);
    place.title = name;
    place.append(tile.canvas, scaled(canvas, near ? S * 2 : picture.width < TILE && picture.height < TILE ? S : S / 2));
    return place;
  };
  /** A colour to give: what it paints, in it. */
  const tinted = (paint: Paint, key: PaletteKey) => {
    const s = structuredClone(chosen.state);
    if (paint.bare) s.worn = { ...s.worn, top: null, bottom: null };
    paint.set(s, key);
    const piece = part.slot && pieceOn(s, part.slot);
    const e = slot(piece ? alone(piece, s) : part.id === 'glasses' ? glasses(s) : photo(s, paint.crop ?? part.crop), say(`char.color.${key}`), paint.near);
    e.addEventListener('pointerdown', (ev) => grab(ev, (to) => lift({ paint, key }, to), true));
    return e;
  };
  /** Whether players can wear a piece, for an editor to say. */
  const star = (id: string) => {
    const on = forSale(id), b = el('button', 'wardrobe__star', iconPicture(on ? 'star' : 'star-off', S / 2));
    b.title = b.ariaLabel = say(on ? 'char.starred' : 'char.unstarred');
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); sell(id, !on); commit(); drawHolder(); });
    return b;
  };
  /**
   * The choice open, as a row of slots pushed through a fixed frame: whichever is in the frame is on. One scroll, however many it
   * passes, is one step to undo.
   */
  const drawHolder = () => {
    if (!close) return;
    const p = part, s = chosen.state, groups = p.groups(s), paints = p.paints(s);
    if (choice >= groups.length + paints.length) choice = 0;
    const group = groups[choice], paint = paints[choice - groups.length], rack = !!p.slot && !choice;
    // What is worn can also be taken off.
    const things: (Thing | null)[] = group ? [...(rack ? [null] : []), ...group.things] : [];
    const none = () => { const c = pixelCanvas(9, 9, 1); drawRows(c.ctx, iconRows('close'), 0, 0, PAINT); return slot(c.canvas, say('char.none')); };
    const stops = paint ? paint.all.map((k) => tinted(paint, k)) : things.map((t) => {
      if (!t) return none();
      const e = slot(t.piece ? alone(rack && t.on(s) ? pieceOn(s, t.piece.slot)! : t.piece, s) : photo(s, group.crop ?? p.crop, t), t.name, group.near);
      e.addEventListener('pointerdown', (ev) => grab(ev, t.act ? null : (to) => lift({ thing: rack ? asHung(t) : t }, to), true));
      if (rack && editor && DRESSED.some((d) => d === p.slot && allPieces(d).includes(t.id))) e.append(star(t.id));
      return e;
    });
    const at = Math.max(0, paint ? paint.all.indexOf(paint.get(s)) : things.findIndex((t) => t?.on(s)));
    const row = el('div', 'wardrobe__things', ...stops);
    let start = structuredClone(s), fresh = true;
    row.ariaLabel = (group ?? paint).name;
    const r = reel(row, {
      start: at,
      picked: (n) => {
        const now = chosen.state;
        if (fresh) { start = structuredClone(now); fresh = false; }
        const t = things[n];
        if (rack) hangUp(now, p);
        // A colour goes on what was worn before the scroll, or a trim it passes would take to following it.
        if (paint) paint.set(Object.assign(now, structuredClone(start)), paint.all[n]);
        else if (t) give(now, rack ? asHung(t) : t);
        else takeOff(now, p.slot!);
        chosen.smile = performance.now() + 900;
        redraw(chosen);
      },
      settled: () => { fresh = true; commit(); drawTabs(); drawButtons(); },
    });
    holder.replaceChildren(row, el('div', 'wardrobe__frame'));
    r.go(at, 'at once');
  };
  /** A part's button: what is worn there, as large as it fits. */
  const tab = (p: Part) => {
    // An editor has two more, and they fit just so.
    const w = editor ? 16 : 18, h = 17, { canvas, ctx } = pixelCanvas(w, h + 1, S), s = chosen.state, b = el('button', 'wardrobe__tab', canvas), piece = p.slot && pieceOn(s, p.slot);
    panel(ctx, 0, 0, w, h, p === part ? C.lit : C.paper, C.shadow);
    const put = (c: HTMLCanvasElement, wide = c.width) => { c.className = 'wardrobe__worn'; b.append(scaled(c, wide <= w && c.height < h ? S : S / 2)); };
    const hang = (picture: HTMLCanvasElement, ghost: boolean) => { const c = el('canvas', ''); drawHung(c, picture, 0, ghost); put(c, picture.width); };
    if (p.icon) drawRows(ctx, iconRows(p.icon), Math.floor((w - 9) / 2), 4, PAINT);
    else if (p.id === 'face') { const c = el('canvas', ''); Object.assign(c, { width: 16, height: 15 }); c.getContext('2d')!.drawImage(photo({ ...s, face: { ...s.face, glasses: false } }, CROPS.face), -1, -2); put(c); }
    else if (p.id === 'glasses') hang(glasses(s), !s.face.glasses);
    else { const some = piece || p.groups(s)[0].things[0]?.piece; if (some) hang(alone(some, s), !piece); }
    b.title = b.ariaLabel = p.name;
    b.setAttribute('aria-pressed', String(p === part));
    b.addEventListener('click', () => {
      if (p === part) return;
      part = p;
      choice = 0;
      // A face is dressed from the front.
      if (['face', 'glasses', 'beard'].includes(p.id)) { whirl = 0; chosen.facing = 0; }
      drawHolder();
      drawTabs();
    });
    return b;
  };
  /** The categories, and under them the choices of the one open, its colours too. */
  const drawTabs = () => {
    if (!close) return;
    tabs.replaceChildren(...parts.map(tab));
    const names = [...part.groups(chosen.state), ...part.paints(chosen.state)].map((c) => c.name);
    choices.replaceChildren(...(names.length > 1 ? names.map((name, n) => pixelButton(name, { words: name, lit: n === choice }, () => { choice = n; drawHolder(); drawTabs(); })) : []));
  };

  // ------------------------------------------------------------------ buttons

  const copy = async () => {
    const text = characterFile(saved(chosen));
    try {
      await navigator.clipboard.writeText(text);
      toast(say('char.copied'));
    } catch {
      // No clipboard here (a page without https): to be copied by hand.
      formDialog(say('char.copy'), [textField(say('char.copy'), text, () => {}, { width: 120 })], () => {});
    }
  };
  const put = (text: string) => {
    let next: State;
    try { next = readCharacterFile(text).state; } catch { return toast(say('char.notOne')); }
    doing(() => { chosen.state = next; });
    hop();
  };
  const paste = async () => {
    let text = '';
    try { put(await navigator.clipboard.readText()); } catch {
      formDialog(say('char.paste'), [textField(say('char.paste'), '', (v) => { text = v; }, { width: 120 })], () => put(text));
    }
  };
  const askName = (name: string, then: (name: string) => void) => {
    const field = textField(say('char.name'), name, (v) => { name = v; }, { width: 80 }), input = field.querySelector('input')!;
    input.maxLength = NAME;
    formDialog(say('char.name'), [field], () => { if (name.trim()) then(name.trim()); });
    input.focus();
  };
  const rename = () => askName(chosen.name, (name) => { chosen.name = name; nameTag(chosen); commit(); drawButtons(); });
  const remove = async () => {
    if (options.player?.(chosen.id) && !await confirmDialog(fill(say('char.removeSure'), { name: chosen.name }))) return;
    const at = line().indexOf(chosen);
    chosen.gone = true;
    chosen = line()[at] ?? line()[at - 1];
    layRow();
    commit();
    drawAll();
  };
  const play = () => {
    commit();
    chosen.kept = true;
    commit();
    const done = (name: string) => options.done!(structuredClone({ ...saved(chosen), name }));
    if (options.player && !options.player(chosen.id)) askName('', done);
    else done(chosen.name);
  };
  const drawButtons = () => {
    const last = pixelButton(say('char.undo'), { icon: 'undo' }, undo), start = () => (options.done ? [pixelButton(say('char.start'), { icon: 'play', lit: true }, play)] : []);
    last.disabled = !past?.canUndo();
    left.replaceChildren(
      el('div', '', ...(close && !options.alone ? [pixelButton(say('char.back'), { icon: 'left' }, leave)] : []), ...(past ? [last] : []),
        ...(!close && chosen.kept && options.removable?.(chosen.id) ? [pixelButton(say('char.remove'), { icon: 'trash' }, remove)] : [])),
      ...(!close && options.player?.(chosen.id) ? [pixelButton(say('char.name'), { words: say('char.name') }, rename)] : []),
      pixelButton(say('char.copy'), { words: say('char.copy') }, copy), pixelButton(say('char.paste'), { words: say('char.paste') }, paste),
    );
    right.replaceChildren(...(close ? start() : []));
    under.replaceChildren(...(close ? [] : [pixelButton(say('char.change'), { icon: 'pencil', lit: !options.done }, open), ...start()]));
  };
  const drawAll = () => { drawHolder(); drawTabs(); drawButtons(); };

  addEventListener('keydown', (e) => {
    if (box.hidden || box.inert || (e.target as Element).closest?.('input, textarea, select, [contenteditable]')) return;
    if (past && (e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); }
    if (e.key === 'Escape' && close && !options.alone) leave();
    const by = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    if (close && by) chosen.facing = turnFacing(chosen.facing, by);
  }, { signal });

  // ------------------------------------------------------------------ the clock

  let placed = false, ticked = 0;
  const tick = (time: number) => {
    if (placed && !box.isConnected) return life.abort();
    placed ||= box.isConnected;
    requestAnimationFrame(tick);
    // Only who can be in sight.
    const all = line(), at = all.indexOf(chosen), took = Math.min(50, time - ticked);
    for (const p of close ? [chosen] : all.slice(Math.max(0, at - 6), at + 7)) drawPerson(p, time);
    ticked = time;
    if (whirl) {
      turnBy(whirl * took);
      whirl *= Math.exp(-took / 600);
      if (Math.abs(whirl) < 0.003) whirl = 0;
    }
    if (drag && 'thing' in drag.held && drag.held.thing.piece && !calm.matches) {
      drag.swing += (Math.max(-1, Math.min(1, -drag.speed / 12)) - drag.swing) * 0.2;
      drag.speed *= 0.8;
      drawHung(drag.ghost, drag.picture, drag.swing);
    }
  };
  requestAnimationFrame(tick);
  return Object.assign(box, { show });
}
