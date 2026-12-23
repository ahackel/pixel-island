// The shop: where a player dresses their survivor, with pictures instead of words. The survivor stands on the beach at the
// left; tapping a part of them (or its dot beside them) shows that part's rack at the right: every choice as the survivor
// wearing it, and under it the colours. Sleeves and legs have a grip at their hem that takes the next length.
// The wardrobe tool has its own editor with every choice there is (editor.ts). Laid out for an iPad and a desktop.
import { BROWS, EYE_COLORS, EYE_SHAPES, GLASSES_COLORS, GLASSES_STYLES, NOSES } from './base.ts';
import { drawBody } from './body-sprites.ts';
import { HAIR_COLORS, lookOf, type Saved, type State } from './character.ts';
import { colorOf, dye, FITTED_BUILDS, HAIRS, hangingColor, lengthOf, nextLength, piecesFor, putOn, rollOutfit, SHOP_COLORS, type Dressed } from './outfit.ts';
import { become, codeButton, livePreview, say } from './preview.ts';
import { PALETTE, SKIN_KEYS, type PaletteKey } from '../core/palette.ts';
import { STAND } from '../core/poses.ts';
import { SPRITE_H, SPRITE_W } from '../core/puppet.ts';
import { createHeightMap, renderTerrain, TILE_H, TILE_W } from '../world/terrain.ts';
import { C, pixelButton, S, turnView } from '../../shared/game-ui.ts';
import { drawRows, panel, pixelCanvas } from '../../shared/pixel-ui.ts';
import { setPixel, type Rect } from '../../shared/pixels.ts';
import { iconRows } from '../../ui/icons.ts';
import { PAINT } from '../../ui/theme.ts';
import './shop.css';

/** What can be tapped on the survivor, from head to toe. */
export const ZONES = ['hat', 'hair', 'face', 'beard', 'top', 'skin', 'bottom', 'shoes'] as const;
export type Zone = (typeof ZONES)[number];
/** The characters kept on this device: a rack of their own. */
const PEOPLE = 'people';

export interface ShopOptions {
  /** Done: dressed and ready to go. */
  done(s: State): void;
  /** The characters to pick from; `pick` hears which one is being dressed, null for someone new. */
  people?: { all(): Saved[]; picked(): string | null; pick(id: string | null): void };
}

/** One thing on a rack: the survivor as they would be with it, seen through `crop`. `off`: a cross instead; `bareheaded`: shown without their hat. */
interface Tile { label: string; make(s: State): void; crop: Rect; lit: boolean; run?(): void; off?: boolean; bareheaded?: boolean }
interface Colour { key: PaletteKey; lit: boolean; run(): void }

/** The parts of the sprite the tiles show. */
const CROPS = {
  hat: { x: 18, y: 1, w: 28, h: 28 }, hair: { x: 19, y: 9, w: 26, h: 24 }, face: { x: 24, y: 14, w: 17, h: 18 }, beard: { x: 20, y: 9, w: 26, h: 26 },
  top: { x: 20, y: 25, w: 24, h: 24 }, bottom: { x: 20, y: 34, w: 24, h: 22 }, shoes: { x: 21, y: 41, w: 22, h: 14 }, whole: { x: 19, y: 4, w: 26, h: 50 },
};
/** The survivor's place in the sprite, and how much wider the canvas is for the shadow. */
const FIGURE = { x: 14, y: 0, w: 36, h: 56 }, SHADOW_W = 34;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => Object.assign(document.createElement(tag), { className: cls });

/** Dry beach sand as on the island, w by h pixels. */
function sand(w: number, h: number): ImageData {
  // Flat ground, a square map standing on its corner with the picture inside it; a level over the water, so it is not wet.
  const n = Math.ceil(w / TILE_W + h / TILE_H) + 3, map = { ...createHeightMap(n, n, 1), paint: new Uint8Array(n * n).fill(1) };
  const ground = renderTerrain(map, { w, h, origin: { x: Math.round(w / 2), y: -Math.ceil(w / 4) - TILE_H } });
  return new ImageData(ground.rgba as Uint8ClampedArray<ArrayBuffer>, w, h);
}

/** The shop, open on `start` (copied). */
export function characterShop(start: State, options: ShopOptions): HTMLElement {
  const me: State = structuredClone(start);
  me.worn.tool = null;
  if (!FITTED_BUILDS.includes(me.build)) me.build = FITTED_BUILDS[0];
  const { people } = options;
  let zone: Zone | typeof PEOPLE = 'top';
  const box = el('div', 'shop');

  // ---------------------------------------------------------------- the beach and the survivor on it

  const ground = el('canvas', 'shop__sand'), awning = el('canvas', 'shop__awning');
  const figure = el('div', 'shop__figure'), zones = el('div', 'shop__zones'), stand = el('div', 'shop__stand');
  const { canvas, ctx } = pixelCanvas(FIGURE.w + SHADOW_W, FIGURE.h, 1);
  /** Screen pixels per pixel of the survivor and the sand under them. */
  let big = 8;
  const preview = livePreview(box, () => me, (cast) => {
    const image = ctx.createImageData(canvas.width, canvas.height);
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      const c = cast.get(x + FIGURE.x, y + FIGURE.y);
      if (c) setPixel(image, x, y, c);
    }
    ctx.putImageData(image, 0, 0);
  });

  /** Sizes everything to the window; the sand lies on the survivor's pixels, so they stand in it. */
  const fit = () => {
    if (!box.clientWidth) return;
    big = Math.max(5, Math.min(12, Math.floor((box.clientHeight * 0.62) / 50), Math.floor((box.clientWidth * 0.36) / 44)));
    const size = (c: HTMLCanvasElement, scale: number) => { c.style.width = `${c.width * scale}px`; c.style.height = `${c.height * scale}px`; };
    size(canvas, big);
    figure.style.width = `${FIGURE.w * big}px`;
    figure.style.height = `${FIGURE.h * big}px`;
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

  /** The grip at the hem of the sleeves or legs. */
  const grip = pixelButton(say('char.length'), { icon: 'height', lit: true }, () => {
    if (zone !== 'top' && zone !== 'bottom') return;
    nextLength(me, zone);
    changed();
  });
  grip.classList.add('shop__grip');
  const placeGrip = () => {
    const length = zone === 'top' || zone === 'bottom' ? lengthOf(me, zone) : undefined;
    grip.hidden = length === undefined;
    if (length === undefined) return;
    const hem = zone === 'top' ? 33 + 8 * length : 41 + 10 * length;
    grip.style.left = `${(43 - FIGURE.x) * big}px`;
    grip.style.top = `${(hem - FIGURE.y) * big - (13 * S) / 2}px`;
  };

  // ---------------------------------------------------------------- the rack

  const pictures = new Map<string, ImageData>();
  /** The survivor as `s`, neat and standing, through a crop. */
  const picture = (s: State, crop: Rect): ImageData => {
    const key = JSON.stringify([s, crop]);
    let image = pictures.get(key);
    if (image) return image;
    if (pictures.size > 300) pictures.clear();
    const sprite = drawBody(lookOf({ ...s, wear: 0 }), STAND, 0);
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
    b.addEventListener('click', () => { if (tile.run) tile.run(); else { tile.make(me); changed(); } });
    return b;
  };
  const named = (key: string, v: string | null) => (v === null ? say('char.none') : say(`${key}.${v}`));
  const colours = (keys: readonly PaletteKey[], now: PaletteKey | null, set: (k: PaletteKey) => void): Colour[] =>
    keys.map((key) => ({ key, lit: key === now, run: () => { set(key); changed(); } }));

  /** What a zone's rack holds: its tiles, row by row where they are of several kinds, and its colours. */
  const rackOf = (z: Zone | typeof PEOPLE): { rows: Tile[][]; colors: Colour[][] } => {
    if (z === PEOPLE) return { colors: [], rows: [[
      ...people!.all().map((c): Tile => ({
        label: c.name, crop: CROPS.whole, lit: c.id === people!.picked(), make: (s) => { become(s, c.state); s.worn.tool = null; },
        run: () => { become(me, c.state); me.worn.tool = null; people!.pick(c.id); changed(); },
      })),
    ]] };
    if (z === 'hair') return {
      rows: [HAIRS.map((id): Tile => ({ label: named('char.hairStyle', id), crop: CROPS.hair, lit: me.hair === id, bareheaded: true, make: (s) => { s.hair = id; } }))],
      colors: [colours(HAIR_COLORS, me.hairColor, (k) => (me.hairColor = k))],
    };
    if (z === 'beard') return {
      rows: [[null, ...piecesFor('beard')].map((id): Tile => ({ label: named('char.beard', id), crop: CROPS.beard, lit: me.worn.beard === id, bareheaded: true, make: (s) => { s.worn.beard = id; } }))],
      colors: me.worn.beard ? [colours(HAIR_COLORS, me.beardColor ?? me.hairColor, (k) => (me.beardColor = k === me.hairColor ? null : k))] : [],
    };
    if (z === 'skin') return {
      rows: [FITTED_BUILDS.flatMap((build) => (['m', 'f'] as const).map((frame): Tile => ({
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
        label: named(`char.${slot}`, id), crop: CROPS[slot], lit: worn === id, off: id === null,
        make: (s) => { if (worn !== id) putOn(s, slot, id, id === null ? undefined : hangingColor(me, slot, id)); },
      }))],
      colors: worn ? [colours(SHOP_COLORS, colorOf(me, slot), (k) => dye(me, slot, k))] : under ? [colours(SHOP_COLORS, me.underwear ?? null, (k) => (me.underwear = k))] : [],
    };
  };

  const rack = el('div', 'shop__rack');
  const drawRack = () => {
    const { rows, colors } = rackOf(zone), was = rack.querySelector('.shop__tiles')?.scrollTop ?? 0;
    const tiles = el('div', 'shop__tiles');
    rows.forEach((row, n) => tiles.append(...(n ? [el('div', 'shop__break')] : []), ...row.map(card)));
    rack.replaceChildren(tiles, ...colors.map((line) => {
      const bar = el('div', 'shop__colors');
      bar.append(...line.map((c, n) => {
        const id = `char.color.${c.key}`, name = say(id);
        const b = pixelButton(name === id ? `${say('char.color')} ${n + 1}` : name, { color: PALETTE[c.key].base, lit: c.lit }, c.run);
        b.setAttribute('aria-pressed', String(c.lit));
        return b;
      }));
      return bar;
    }));
    tiles.scrollTop = was;
  };
  const show = (z: Zone | typeof PEOPLE) => {
    zone = z;
    rack.replaceChildren();
    drawZones();
    drawRack();
    placeGrip();
  };
  const changed = () => {
    preview.changed();
    drawRack();
    placeGrip();
  };

  const end = el('div', 'shop__end');
  if (people?.all().length) end.append(pixelButton(say('char.people'), { icon: 'person' }, () => show(PEOPLE)));
  end.append(codeButton(() => me, changed), pixelButton(say('char.random'), { icon: 'dice' }, () => {
    rollOutfit(me);
    // Someone new, so whoever was picked stays as they are.
    people?.pick(null);
    changed();
    // A little hop, so a new roll shows even where little changed.
    canvas.classList.remove('shop__hop');
    void canvas.offsetWidth;
    canvas.classList.add('shop__hop');
  }), pixelButton(say('char.start'), { icon: 'play', lit: true }, () => options.done(structuredClone(me))));

  figure.append(canvas, grip, ...arrows);
  stand.append(zones, figure);
  box.append(ground, stand, rack, awning, end);
  show(zone);
  preview.changed();
  return box;
}
