// The shop: where a player dresses their survivor, with pictures instead of words. The survivor stands on the beach at the
// left; tapping a part of them (or its dot beside them) shows that part's rack at the right: every choice as the survivor
// wearing it, and under it the colours. Sleeves and legs have a grip at their hem: pulled, it sets their length, tapped, it
// takes the next. Clothes can also be dragged: onto the survivor, or onto one of the four hooks over them to compare, where
// what comes off hangs itself too.
// The wardrobe tool has its own editor with every choice there is (editor.ts). Laid out for an iPad and a desktop; on a
// phone the hooks hang beside the survivor, over the rack held upright (`tall`), beside it held sideways (`low`).
import { BROWS, EYE_COLORS, EYE_SHAPES, GLASSES_COLORS, GLASSES_STYLES, NOSES } from './base.ts';
import { FIGURE, paintCast, sand, SHADOW_W } from './beach.ts';
import { drawBody, OFFERED_BUILDS } from './body-sprites.ts';
import { entryById } from './catalog.ts';
import { HAIR_COLORS, lookOf, type State } from './character.ts';
import {
  change, colorOf, dye, HAIRS, hang, hangingColor, lengthOf, nextLength, pieceOn, piecesFor, putOn, rollOutfit, setLength, SHOP_COLORS, swapHook, wearPiece,
  type Dressed, type Hooks, type Piece,
} from './outfit.ts';
import { CROPS, codeButton, livePreview, say } from './preview.ts';
import { PALETTE, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';
import { STAND } from '../core/poses.ts';
import { SPRITE_H, SPRITE_W } from '../core/puppet.ts';
import { C, pixelButton, S, turnView } from '../../shared/game-ui.ts';
import { drawRows, panel, pixelCanvas } from '../../shared/pixel-ui.ts';
import { fitWhole, pictureCache, setPixel, trimmed, type Rect } from '../../shared/pixels.ts';
import { iconRows } from '../../ui/icons.ts';
import { PAINT } from '../../ui/theme.ts';
import './shop.css';

/** What can be tapped on the survivor, from head to toe. */
export const ZONES = ['hat', 'hair', 'face', 'beard', 'top', 'skin', 'bottom', 'shoes'] as const;
export type Zone = (typeof ZONES)[number];

export interface ShopOptions {
  /** Done: dressed and ready to go. */
  done(s: State): void;
  /** Back to where the shop was opened from, and whether anything was changed. Left out, there is only `done`. */
  back?(s: State, touched: boolean): void;
  /** The dice made someone else of them. Left out, they stay who they are: no dice, and no character code to load. */
  rolled?(): void;
}

/** One thing on a rack: the survivor as they would be with it, seen through `crop`. `off`: a cross instead; `bareheaded`: shown without their hat; `slot`: a garment (or, `off`, none) worn there, which can be dragged. */
interface Tile { label: string; make(s: State): void; crop: Rect; lit: boolean; off?: boolean; bareheaded?: boolean; slot?: Dressed }
interface Colour { key: PaletteKey; lit: boolean; run(): void }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => Object.assign(document.createElement(tag), { className: cls });

/** The shop, open on `start` (copied). */
export function characterShop(start: State, options: ShopOptions): HTMLElement {
  const me: State = structuredClone(start);
  me.worn.tool = null;
  if (!OFFERED_BUILDS.includes(me.build)) me.build = OFFERED_BUILDS[0];
  const before = JSON.stringify(me);
  const hooks: Hooks = [null, null, null, null];
  let zone: Zone = 'top';
  const box = el('div', 'shop');

  // ---------------------------------------------------------------- the beach and the survivor on it

  const ground = el('canvas', 'shop__sand'), awning = el('canvas', 'shop__awning');
  const figure = el('div', 'shop__figure'), zones = el('div', 'shop__zones'), rail = el('div', 'shop__rail'), stand = el('div', 'shop__stand');
  const { canvas, ctx } = pixelCanvas(FIGURE.w + SHADOW_W, FIGURE.h, 1);
  /** Screen pixels per pixel of the survivor and the sand under them. */
  let big = 8;
  /** How a phone is held; null on anything larger. */
  let phone: 'tall' | 'low' | null = null;
  /** How wide a hook's place is. */
  let hookRoom = 56;
  const preview = livePreview(box, () => me, (cast) => paintCast(ctx, cast));

  /** Sizes everything to the window; the sand lies on the survivor's pixels, so they stand in it. */
  const fit = () => {
    if (!box.clientWidth) return;
    const was = phone;
    phone = box.clientHeight < 500 && box.clientWidth > box.clientHeight ? 'low' : box.clientWidth < 700 && box.clientHeight >= box.clientWidth ? 'tall' : null;
    box.classList.toggle('shop--phone', !!phone);
    box.classList.toggle('shop--tall', phone === 'tall');
    box.classList.toggle('shop--low', phone === 'low');
    // What the padding leaves, which keeps clear of the awning, a notch and the buttons.
    const css = getComputedStyle(box), px = (v: string) => parseFloat(v) || 0;
    const room = { w: box.clientWidth - px(css.paddingLeft) - px(css.paddingRight), h: box.clientHeight - px(css.paddingTop) - px(css.paddingBottom) };
    // Upright, the rack keeps room for its colours and two rows of clothes, and the dots and arrows theirs beside the survivor.
    if (phone === 'tall') big = Math.max(4, Math.min(8, Math.floor((room.h - 306) / FIGURE.h), Math.floor((room.w - 164) / FIGURE.w)));
    else if (phone) big = Math.max(4, Math.min(8, Math.floor(room.h / FIGURE.h)));
    // Under the awning: the hooks, the survivor, the arrows that turn them, and the buttons at the bottom.
    else big = Math.max(5, Math.min(12, Math.floor((box.clientHeight - 276) / FIGURE.h), Math.floor((box.clientWidth * 0.36) / 44)));
    const size = (c: HTMLCanvasElement, scale: number) => { c.style.width = `${c.width * scale}px`; c.style.height = `${c.height * scale}px`; };
    size(canvas, big);
    figure.style.width = `${FIGURE.w * big}px`;
    figure.style.height = `${FIGURE.h * big}px`;
    // The dots start below the back button; sideways they take the whole height.
    zones.style.height = `${phone === 'low' ? Math.min(384, room.h - 28) : FIGURE.h * big - (phone ? 12 : 0)}px`;
    drawRack(phone !== was);
    // A phone's hooks hang from the awning, clear of a notch, as wide as the buttons at its corners leave.
    const notch = px(css.paddingTop) - (phone === 'tall' ? 72 : 44);
    hookRoom = !phone ? Math.floor((FIGURE.w * big) / hooks.length) : Math.min(56, Math.floor((phone === 'tall' ? box.clientWidth - 136 : FIGURE.w * big + 120) / hooks.length));
    rail.style.top = phone ? `${box.getBoundingClientRect().top + notch + 28 - figure.getBoundingClientRect().top}px` : '';
    drawHooks();
    placeGrip();
    const at = figure.getBoundingClientRect(), to = box.getBoundingClientRect();
    const left = ((at.left - to.left) % big) - big, top = ((at.top - to.top) % big) - big;
    const w = Math.ceil(box.clientWidth / big) + 2, h = Math.ceil(box.clientHeight / big) + 2;
    if (ground.width !== w || ground.height !== h) {
      Object.assign(ground, { width: w, height: h });
      ground.getContext('2d')!.putImageData(sand(w, h), 0, 0);
    }
    Object.assign(ground.style, { left: `${left}px`, top: `${top}px` });
    size(ground, big);
    drawAwning();
  };
  /** The stall's awning along the top, striped, each stripe ending in a rounded flap over its shade. */
  const drawAwning = () => {
    const STRIPE = 12, H = 8;
    Object.assign(awning, { width: Math.ceil(box.clientWidth / S), height: H + 2 });
    Object.assign(awning.style, { width: `${awning.width * S}px`, height: `${awning.height * S}px` });
    const g = awning.getContext('2d')!;
    for (let n = 0; n * STRIPE < awning.width; n++) {
      const flap = (y: number, fill: string) => { g.fillStyle = fill; g.fillRect(n * STRIPE, 0, STRIPE, y); g.fillRect(n * STRIPE + 1, y, STRIPE - 2, 1); };
      flap(H, C.shadow);
      g.clearRect(n * STRIPE, 0, STRIPE, H - 1);
      g.clearRect(n * STRIPE + 1, H - 1, STRIPE - 2, 1);
      flap(H - 1, n % 2 ? C.white : C.low);
    }
  };
  new ResizeObserver(fit).observe(box);

  // ---------------------------------------------------------------- what is tapped on them

  /** The survivor without what a zone holds, to see which pixels are its. */
  const without: Partial<Record<Zone, (s: State) => void>> = {
    hat: (s) => { s.worn.hat = null; }, beard: (s) => { s.worn.beard = null; }, hair: (s) => { s.hair = null; },
    top: (s) => { s.worn.top = null; }, bottom: (s) => { s.worn.bottom = null; }, shoes: (s) => { s.worn.shoes = null; },
  };
  /** The zone at a point of the sprite: what is seen there, else, on bare skin or beside them, what would be worn there. */
  const zoneAt = (x: number, y: number): Zone => {
    const drawn = preview.standing(), seen = drawn(me).get(x, y);
    // Below the face, skin is what changes with the skin's colour: sleeves change the arm beside them too.
    const skin = y >= 33 && !!seen && drawn({ ...me, skin: me.skin === SKIN_KEYS[0] ? SKIN_KEYS[SKIN_KEYS.length - 1] : SKIN_KEYS[0] }).get(x, y) !== seen;
    if (seen && !skin) for (const z of ZONES) {
      const bare = without[z];
      if (!bare) continue;
      const s = structuredClone(me);
      bare(s);
      if (drawn(s).get(x, y) !== seen) return z;
    }
    if (y < 33) return y < 12 ? 'hat' : y < 17 ? 'hair' : y < 28 ? 'face' : 'beard';
    const middle = Math.abs(x - SPRITE_W / 2) < 5;
    if (y >= 49) return 'shoes';
    if (!me.worn.top && middle && y < 40) return 'top';
    if (!me.worn.bottom && middle && y < 46) return 'bottom';
    return seen ? 'skin' : y < 41 ? 'top' : 'bottom';
  };
  let pressed: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => (pressed = { x: e.clientX, y: e.clientY }));
  canvas.addEventListener('pointerup', (e) => {
    // A drag turns them round (turnView); only a tap picks a part.
    const tap = pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 10;
    pressed = null;
    if (!tap) return;
    const at = canvas.getBoundingClientRect(), x = Math.floor((e.clientX - at.left) / big), y = Math.floor((e.clientY - at.top) / big);
    if (x < FIGURE.w) show(zoneAt(x + FIGURE.x, y + FIGURE.y));
  });
  const arrows = turnView(canvas, preview.turn, { left: say('char.turnLeft'), right: say('char.turnRight') });

  /** A dot for each zone beside them, the one shown an arrow. */
  const drawZones = () => zones.replaceChildren(...ZONES.map((z) => {
    const b = el('button', 'shop__zone'), on = z === zone;
    const dot = pixelCanvas(on ? 6 : 5, on ? 9 : 6, S);
    if (on) drawRows(dot.ctx, ['o.....', 'ooo...', 'oooo..', 'ooooo.', 'oooooo', 'ooooo.', 'oooo..', 'ooo...', 'o.....'], 0, 0, { o: C.lit });
    else panel(dot.ctx, 0, 0, 5, 5, C.paper, C.shadow);
    b.title = b.ariaLabel = say(`char.${z}`);
    b.setAttribute('aria-pressed', String(on));
    b.append(dot.canvas);
    b.addEventListener('click', () => show(z));
    return b;
  }));

  /** The grip at the hem of the sleeves or legs: a pull sets the length, a tap takes the next. */
  const grip = pixelButton(say('char.length'), { icon: 'height', lit: true }, () => {
    if (pulled || (zone !== 'top' && zone !== 'bottom')) return;
    nextLength(me, zone);
    changed();
  });
  grip.classList.add('shop__grip');
  /** Where a hem is on the sprite: `at` for nothing, and how much further for the whole limb. */
  const HEMS = { top: { at: 33, long: 8 }, bottom: { at: 41, long: 10 } };
  let pull: { y: number; length: number } | null = null, pulled = false;
  grip.addEventListener('pointerdown', (e) => {
    pulled = false;
    const length = zone === 'top' || zone === 'bottom' ? lengthOf(me, zone) : undefined;
    if (length === undefined) return;
    pull = { y: e.clientY, length };
    grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener('pointermove', (e) => {
    if (!pull || (zone !== 'top' && zone !== 'bottom')) return;
    const by = e.clientY - pull.y, was = lengthOf(me, zone);
    if (Math.abs(by) > 6) pulled = true;
    if (!pulled) return;
    setLength(me, zone, pull.length + by / big / HEMS[zone].long);
    if (lengthOf(me, zone) !== was) changed();
  });
  for (const over of ['pointerup', 'pointercancel']) grip.addEventListener(over, () => (pull = null));
  const placeGrip = () => {
    const limb = zone === 'top' || zone === 'bottom' ? zone : null, length = limb ? lengthOf(me, limb) : undefined;
    grip.hidden = length === undefined;
    if (!limb || length === undefined) return;
    const hem = HEMS[limb].at + HEMS[limb].long * length;
    grip.style.left = `${(43 - FIGURE.x) * big}px`;
    // On a phone never lower than the arrows, clear of the rack under them.
    grip.style.top = `${Math.min((hem - FIGURE.y) * big - (13 * S) / 2, phone ? FIGURE.h * big - 14 * S : Infinity)}px`;
  };

  // ---------------------------------------------------------------- the rack

  const pictures = new Map<string, ImageData>();
  /** The survivor as `s`, neat and standing, through a crop. */
  const picture = (s: State, crop: Rect): ImageData => {
    const key = JSON.stringify([s, crop]);
    let image = pictures.get(key);
    if (image) return image;
    if (pictures.size > 300) pictures.clear();
    const sprite = drawBody(lookOf(s), STAND, 0);
    image = new ImageData(crop.w, crop.h);
    for (let y = 0; y < crop.h; y++) for (let x = 0; x < crop.w; x++) {
      const inside = x + crop.x < SPRITE_W && y + crop.y < SPRITE_H && y + crop.y >= 0;
      const c = inside ? sprite.get(x + crop.x, y + crop.y) : null;
      if (c) setPixel(image, x, y, c);
    }
    pictures.set(key, image);
    return image;
  };
  /** A tile: a card with the picture, or a cross for nothing worn. */
  const card = (tile: Tile): HTMLButtonElement => {
    const { crop } = tile, w = crop.w + 2, h = crop.h + 2;
    const { canvas, ctx } = pixelCanvas(w, h + 1, S);
    panel(ctx, 0, 0, w, h, tile.lit ? C.lit : C.paper, C.shadow);
    if (tile.off) {
      const cross = iconRows('close');
      drawRows(ctx, cross, Math.floor((w - cross[0].length) / 2), Math.floor((h - cross.length) / 2), PAINT);
    } else {
      const s = structuredClone(me), image = el('canvas', '');
      tile.make(s);
      if (tile.bareheaded) s.worn.hat = null;
      Object.assign(image, { width: crop.w, height: crop.h });
      image.getContext('2d')!.putImageData(picture(s, crop), 0, 0);
      ctx.drawImage(image, 1, 1);
    }
    const b = el('button', 'pbtn');
    b.title = b.ariaLabel = tile.label;
    b.setAttribute('aria-pressed', String(tile.lit));
    b.append(canvas);
    const { slot } = tile;
    if (!slot) {
      b.addEventListener('click', () => { tile.make(me); changed(); });
      return b;
    }
    const piece = (): Piece | null => { const s = structuredClone(me); tile.make(s); return pieceOn(s, slot); };
    const put = () => { change(me, hooks, slot, piece()); changed(); };
    if (tile.off) b.addEventListener('click', put);
    else drag(b, () => piece()!, { tap: put, wear: put, hook: (n) => hang(hooks, piece()!, n) });
    return b;
  };

  // ---------------------------------------------------------------- the hooks, and dragging clothes

  const pieces = pictureCache('');
  /** A garment by itself, as large as `box` allows, at most `cap` times: what of someone wearing only it is neither them nor skin. */
  const alone = (p: Piece, box: number, cap: number) => pieces.of(JSON.stringify([p, me.build, me.frame, box, cap]), () => {
    const bare: State = { ...structuredClone(me), skin: SKIN_KEYS[0] as State['skin'], hair: null, worn: { top: null, bottom: null, shoes: null, hat: null, beard: null, tool: null }, colors: {} };
    delete bare.cut;
    const worn = structuredClone(bare);
    wearPiece(worn, p);
    const draw = (s: State) => drawBody(lookOf(s), STAND, 0), other = SKIN_KEYS[SKIN_KEYS.length - 1] as State['skin'];
    const [on, off, tanned] = [draw(worn), draw(bare), draw({ ...worn, skin: other })];
    const get = (x: number, y: number) => { const c = on.get(x, y); return c && c !== off.get(x, y) && c === tanned.get(x, y) ? c : null; };
    return fitWhole(trimmed({ get }, SPRITE_W, SPRITE_H, box), box, cap);
  });
  const within = (e: HTMLElement, x: number, y: number) => { const r = e.getBoundingClientRect(); return x >= r.left && x < r.right && y >= r.top && y < r.bottom; };
  /**
   * Lets a garment be dragged off its button: onto the survivor (`wear`), onto a hook (`hook`), or let go beside them
   * (`away`, else nothing happens). A tap does `tap`.
   */
  const drag = (b: HTMLElement, piece: () => Piece, on: { tap(): void; wear(): void; hook(n: number): void; away?(): void }) => {
    let from: { x: number; y: number } | null = null, ghost: HTMLElement | null = null, dragged = false;
    /** What the finger is over: the survivor, a hook's number, or nothing. */
    const over = (e: PointerEvent): 'me' | number | null => {
      const n = [...rail.children].findIndex((h) => within(h as HTMLElement, e.clientX, e.clientY));
      return n >= 0 ? n : within(figure, e.clientX, e.clientY) ? 'me' : null;
    };
    const end = () => {
      from = null;
      ghost?.remove();
      ghost = null;
      box.classList.remove('shop--drag');
      for (const h of rail.children) h.classList.remove('shop__hook--over');
    };
    b.addEventListener('pointerdown', (e) => {
      dragged = false;
      if (e.button === 0) from = { x: e.clientX, y: e.clientY };
    });
    b.addEventListener('pointermove', (e) => {
      if (!from) return;
      if (!ghost) {
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8) return;
        dragged = true;
        b.setPointerCapture(e.pointerId);
        ghost = el('div', 'shop__ghost');
        // As large as on the survivor, so it lands on them in its own size.
        ghost.append(alone(piece(), SPRITE_W * big, big));
        box.append(ghost);
        box.classList.add('shop--drag');
      }
      const at = box.getBoundingClientRect(), to = over(e);
      ghost.style.transform = `translate(${e.clientX - at.left}px, ${e.clientY - at.top}px) translate(-50%, -50%)`;
      [...rail.children].forEach((h, n) => h.classList.toggle('shop__hook--over', n === to));
    });
    b.addEventListener('pointerup', (e) => {
      const to = ghost && over(e);
      const was = !!ghost;
      end();
      if (!was) return;
      if (to === 'me') { on.wear(); hop(); }
      else if (to !== null) on.hook(to);
      else on.away?.();
      drawHooks();
    });
    b.addEventListener('pointercancel', end);
    // The click that ends a drag is none.
    b.addEventListener('click', () => { if (!dragged) on.tap(); });
  };
  const drawHooks = () => {
    const room = hookRoom;
    rail.replaceChildren(...hooks.map((hung, n) => {
      const b = el('button', 'shop__hook'), hook = pixelCanvas(3, 5, S);
      drawRows(hook.ctx, ['.g.', '.g.', '..g', 'g.g', '.g.'], 0, 0, { g: C.ink });
      hook.canvas.className = 'shop__peg';
      b.style.width = `${room}px`;
      b.append(hook.canvas);
      if (!hung) {
        b.disabled = true;
        b.ariaLabel = say('char.hook');
        return b;
      }
      const { piece } = hung;
      b.title = b.ariaLabel = named(`char.${piece.slot}`, piece.id);
      b.append(alone(piece, Math.min(room - 6, 68), S));
      const put = () => { swapHook(me, hooks, n); show(piece.slot); changed(); };
      drag(b, () => piece, {
        tap: put, wear: put,
        // Onto another hook, the two change places.
        hook: (to) => { if (to !== n) [hooks[n], hooks[to]] = [hooks[to], { ...hung, kept: true }]; else hung.kept = true; },
        away: () => { hooks[n] = null; },
      });
      return b;
    }));
  };
  const named = (key: string, v: string | null) => {
    const id = `${key}.${v}`, text = v === null ? say('char.none') : say(id);
    // One without a text, newly painted: by the name it was painted under.
    return text === id ? entryById(v)?.label ?? id : text;
  };
  const colours = (keys: readonly PaletteKey[], now: PaletteKey | null, set: (k: PaletteKey) => void): Colour[] =>
    keys.map((key) => ({ key, lit: key === now, run: () => { set(key); changed(); } }));

  /** What a zone's rack holds: its tiles, row by row where they are of several kinds, and its colours. */
  const rackOf = (z: Zone): { rows: Tile[][]; colors: Colour[][] } => {
    if (z === 'hair') return {
      rows: [HAIRS.map((id): Tile => ({ label: named('char.hairStyle', id), crop: CROPS.hair, lit: me.hair === id, bareheaded: true, make: (s) => { s.hair = id; } }))],
      colors: [colours(HAIR_COLORS, me.hairColor, (k) => (me.hairColor = k))],
    };
    if (z === 'beard') return {
      rows: [[null, ...piecesFor('beard')].map((id): Tile => ({ label: named('char.beard', id), crop: CROPS.beard, lit: me.worn.beard === id, bareheaded: true, make: (s) => { s.worn.beard = id; } }))],
      colors: me.worn.beard ? [colours(HAIR_COLORS, me.beardColor ?? me.hairColor, (k) => (me.beardColor = k === me.hairColor ? null : k))] : [],
    };
    if (z === 'skin') return {
      rows: [OFFERED_BUILDS.flatMap((build) => (['m', 'f'] as const).map((frame): Tile => ({
        label: `${say(`char.build.${build}`)}, ${say(`char.figure.${frame}`)}`, crop: CROPS.whole, lit: me.build === build && me.frame === frame, make: (s) => { s.build = build; s.frame = frame; },
      })))],
      colors: [colours(SKIN_KEYS as PaletteKey[], me.skin, (k) => (me.skin = k))],
    };
    if (z === 'face') {
      const { face } = me, tile = (label: string, lit: boolean, change: (f: State['face']) => void): Tile => ({ label, lit, crop: CROPS.face, bareheaded: true, make: (s) => change(s.face) });
      const title = (key: string, v: string) => `${say(key)}: ${say(`${key}.${v}`)}`;
      const dark = 'ink' as PaletteKey;
      return {
        rows: [
          EYE_SHAPES.map((v) => tile(title('char.eyes', v), face.eyes === v, (f) => { f.eyes = v; })),
          BROWS.map((v) => tile(title('char.brows', v), face.brows === v, (f) => { f.brows = v; })),
          [...NOSES.map((v) => tile(title('char.nose', v), (face.nose ?? 'small') === v, (f) => { f.nose = v; })), tile(say('char.freckles'), face.freckles, (f) => { f.freckles = !face.freckles; })],
          GLASSES_STYLES.map((v, n) => tile(`${say('char.glasses')} ${n + 1}`, face.glasses && (face.glassesStyle ?? GLASSES_STYLES[0]) === v, (f) => {
              // Tapped again, they come off.
              const on = face.glasses && (face.glassesStyle ?? GLASSES_STYLES[0]) === v;
              f.glasses = !on;
              f.glassesStyle = v;
            })),
        ],
        colors: [
          colours([dark, ...EYE_COLORS.filter((c) => c !== null)], face.eyeColor ?? dark, (k) => (face.eyeColor = k === dark ? null : k)),
          ...(face.glasses ? [colours(GLASSES_COLORS, face.glassesColor ?? 'black', (k) => (face.glassesColor = k))] : []),
        ],
      };
    }
    const slot: Dressed = z, worn = me.worn[slot];
    // Bare, what shows there is the underwear.
    const under = !worn && (slot === 'bottom' || (slot === 'top' && me.frame === 'f'));
    return {
      rows: [[null, ...piecesFor(slot)].map((id): Tile => ({
        label: named(`char.${slot}`, id), crop: CROPS[slot], lit: worn === id, off: id === null, slot,
        make: (s) => { if (worn !== id) putOn(s, slot, id, id === null ? undefined : hangingColor(me, slot, id)); },
      }))],
      colors: worn ? [colours(SHOP_COLORS, colorOf(me, slot), (k) => dye(me, slot, k))] : under ? [colours(SHOP_COLORS, me.underwear ?? null, (k) => (me.underwear = k))] : [],
    };
  };

  /** A colour: a button of nothing but it, lit at its top edge and shaded at its foot, a triangle over the one chosen. */
  const dyeButton = (label: string, { key, lit, run }: Colour): HTMLButtonElement => {
    const { base, light, shade } = PALETTE[key], { canvas, ctx } = pixelCanvas(11, 17, S);
    if (lit) drawRows(ctx, ['ooooooo', '.ooooo.', '..ooo..', '...o...'], 2, 0, { o: C.lit });
    panel(ctx, 0, 5, 11, 11, shade, C.shadow);
    // The palest would be lost on the sand: they are shaded all round.
    const [r, g, b] = [1, 3, 5].map((n) => parseInt(base.slice(n, n + 2), 16)), pale = r * 0.3 + g * 0.59 + b * 0.11 > 215;
    ctx.fillStyle = base;
    if (pale) ctx.fillRect(1, 6, 9, 8);
    else { ctx.fillRect(1, 5, 9, 9); ctx.fillRect(0, 6, 11, 8); ctx.fillStyle = light; ctx.fillRect(1, 5, 9, 1); }
    const button = el('button', 'pbtn');
    button.title = button.ariaLabel = label;
    button.setAttribute('aria-pressed', String(lit));
    button.append(canvas);
    button.addEventListener('click', run);
    return button;
  };

  const rack = el('div', 'shop__rack');
  /** `turned`: the screen is laid out anew, so where the rack was scrolled to says nothing. */
  const drawRack = (turned = false) => {
    const { rows, colors } = rackOf(zone), was = rack.querySelector('.shop__tiles'), at = { left: was?.scrollLeft ?? 0, top: was?.scrollTop ?? 0 };
    const wasBars = [...rack.querySelectorAll('.shop__colors')].map((b) => b.scrollLeft), wasLines = [...rack.querySelectorAll('.shop__line')].map((b) => b.scrollLeft);
    const tiles = el('div', 'shop__tiles');
    // On an upright phone a rack of one kind scrolls sideways, so a pull up takes a piece off it to the survivor.
    if (phone === 'tall' && rows.length === 1) {
      tiles.classList.add('shop__tiles--across');
    }
    // A phone is too narrow for some kinds of a rack of several: each stays one line, scrolled sideways.
    if (phone && rows.length > 1) tiles.append(...rows.map((row) => { const line = el('div', 'shop__line'); line.append(...row.map(card)); return line; }));
    else rows.forEach((row, n) => tiles.append(...(n ? [el('div', 'shop__break')] : []), ...row.map(card)));
    rack.replaceChildren(tiles, ...colors.map((line) => {
      const bar = el('div', 'shop__colors');
      bar.append(...line.map((c, n) => {
        const id = `char.color.${c.key}`, name = say(id);
        return dyeButton(name === id ? `${say('char.color')} ${n + 1}` : name, c);
      }));
      return bar;
    }));
    // Where a phone has little height, two lines of colours are one, scrolled sideways.
    const bars = [...rack.querySelectorAll('.shop__colors')];
    if (phone && bars.length > 1 && rack.clientHeight < 440) {
      bars[0].append(...bars.slice(1).flatMap((b) => [el('div', 'shop__between'), ...b.children]));
      bars.slice(1).forEach((b) => b.remove());
    }
    fitTiles();
    for (const e of rack.querySelectorAll('.shop__tiles, .shop__line, .shop__colors')) e.addEventListener('scroll', hint, { passive: true });
    if (!was || turned) return seek();
    tiles.scrollTo({ ...at, behavior: 'instant' });
    rack.querySelectorAll('.shop__line').forEach((line, n) => (line.scrollLeft = wasLines[n] ?? 0));
    rack.querySelectorAll('.shop__colors').forEach((bar, n) => (bar.scrollLeft = wasBars[n] ?? 0));
    hint();
  };
  /**
   * On a phone the tiles are drawn, by whole pixels, at the size that shows the most of the rack whole: smaller where that makes
   * room for another row, larger only where all of them still fit.
   */
  const fitTiles = () => {
    const tiles = rack.querySelector<HTMLElement>('.shop__tiles');
    if (!tiles) return;
    const pictures = [...tiles.querySelectorAll('canvas')], { width: w, height: h } = pictures[0], GAP = 12;
    const lines = tiles.querySelectorAll('.shop__line').length, room = { w: rack.clientWidth, h: tiles.clientHeight };
    const rowsAt = (scale: number) => Math.floor((room.h + GAP) / (h * scale + GAP)), colsAt = (scale: number) => (room.w + GAP) / (w * scale + GAP);
    let scale = S, rows = 1;
    if (phone) {
      const fits = [5, 4, 3, 2].filter((n) => rowsAt(n) >= 1);
      if (lines) scale = [4, 3].find((n) => rowsAt(n) >= lines) ?? Math.min(3, fits[0] ?? 2);
      else {
        const all = (n: number) => rowsAt(n) * Math.floor(colsAt(n)) >= pictures.length;
        const shown = (n: number) => (all(n) ? pictures.length * 1.3 : Math.min(pictures.length, rowsAt(n) * (phone === 'tall' ? colsAt(n) : Math.floor(colsAt(n))))) * n * n;
        scale = fits.filter((n) => (n < 5 || all(n)) && (n > 2 || fits[0] === 2)).reduce((x, y) => (shown(y) > shown(x) ? y : x), fits.includes(4) ? 4 : fits[0] ?? 2);
        // No more rows than it takes to show them all.
        rows = Math.max(1, Math.min(rowsAt(scale), Math.ceil(pictures.length / Math.floor(colsAt(scale)))));
      }
    }
    for (const c of pictures) Object.assign(c.style, { width: `${c.width * scale}px`, height: `${c.height * scale}px` });
    tiles.style.setProperty('--rows', String(rows));
    scrolls();
  };
  /** A rack that scrolls keeps the finger's way up and down for that. */
  const scrolls = () => {
    const tiles = rack.querySelector('.shop__tiles');
    tiles?.classList.toggle('shop__tiles--scroll', tiles.scrollHeight > tiles.clientHeight + 1);
    hint();
  };
  /** On a phone, where no scroll bar shows, an arrow at each edge that has more behind it. */
  const hint = () => {
    rack.querySelectorAll('.shop__more').forEach((m) => m.remove());
    const tiles = rack.querySelector('.shop__tiles');
    if (!phone || !tiles) return;
    const at = rack.getBoundingClientRect(), whole = tiles.getBoundingClientRect();
    const arrow = (x: number, y: number, turn: number) => {
      const { canvas, ctx } = pixelCanvas(5, 7, S);
      drawRows(ctx, ['oo...', 'oio..', 'oiio.', 'oiiio', 'oiio.', 'oio..', 'oo...'], 0, 0, { i: C.ink, o: C.paper });
      canvas.classList.add('shop__more');
      Object.assign(canvas.style, { left: `${x - at.left}px`, top: `${y - at.top}px`, transform: `translate(-50%, -50%) rotate(${turn}deg)` });
      rack.append(canvas);
    };
    for (const e of [tiles, ...rack.querySelectorAll('.shop__line, .shop__colors')]) {
      const r = e.getBoundingClientRect(), colors = e.classList.contains('shop__colors');
      // Over the colours' buttons, not the room for their triangle.
      const y = colors ? r.top + 42 : (r.top + r.bottom) / 2, inside = colors || (y > whole.top + 10 && y < whole.bottom - 10);
      if (inside && e.scrollWidth > e.clientWidth + 1) {
        if (e.scrollLeft > 4) arrow(r.left + 10, y, 180);
        if (e.scrollLeft < e.scrollWidth - e.clientWidth - 4) arrow(r.right - 10, y, 0);
      }
      if (e === tiles && e.scrollHeight > e.clientHeight + 1) {
        const x = at.right - 10;
        if (e.scrollTop > 4) arrow(x, r.top + 6, 270);
        if (e.scrollTop < e.scrollHeight - e.clientHeight - 4) arrow(x, r.bottom - 6, 90);
      }
    }
  };
  /** Scrolls what is chosen to the middle of its line, or of the rack. */
  const seek = () => {
    for (const e of rack.querySelectorAll<HTMLElement>('.shop__tiles:not(:has(.shop__line)), .shop__line, .shop__colors')) {
      const lit = e.querySelector('[aria-pressed="true"]');
      if (!lit) continue;
      const a = lit.getBoundingClientRect(), b = e.getBoundingClientRect();
      e.scrollBy({ left: (a.left + a.right - b.left - b.right) / 2, top: (a.top + a.bottom - b.top - b.bottom) / 2, behavior: 'instant' });
    }
    hint();
  };
  const show = (z: Zone) => {
    zone = z;
    rack.replaceChildren();
    drawZones();
    drawRack();
    placeGrip();
  };
  const changed = () => {
    preview.changed();
    drawRack();
    drawHooks();
    placeGrip();
  };
  /** A little hop, so what was put on or rolled shows even where little changed. */
  const hop = () => {
    canvas.classList.remove('shop__hop');
    void canvas.offsetWidth;
    canvas.classList.add('shop__hop');
  };

  const end = el('div', 'shop__end');
  const { rolled } = options;
  if (rolled) end.append(codeButton(() => me, changed), pixelButton(say('char.random'), { icon: 'dice' }, () => {
    rollOutfit(me);
    rolled();
    changed();
    seek();
    hop();
  }));
  end.append(pixelButton(say('char.start'), { icon: 'play', lit: true }, () => options.done(structuredClone(me))));

  const back = pixelButton(say('char.back'), { icon: 'left' }, () => options.back?.(structuredClone(me), JSON.stringify(me) !== before));
  back.classList.add('shop__back');
  back.hidden = !options.back;
  figure.append(canvas, grip, ...arrows);
  const place = el('div', 'shop__place');
  place.append(rail, figure);
  stand.append(zones, place);
  box.append(ground, stand, rack, awning, back, end);
  show(zone);
  preview.changed();
  return box;
}
