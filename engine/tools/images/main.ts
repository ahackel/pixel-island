// The image editor: every image of the game's sheets (docs/image-spec.md), and the only place pixels are painted. Laid out as
// the scene editor: the library on the left (grouped by sheet), all the image's frames side by side filling the middle, the
// palette floating over its top, the tools over its bottom, the view's buttons at its right and the animation at its left; the
// inspector on the right holds the tool's options, the chosen colour and the image's settings. "Save" writes each changed sheet
// into the game's `src/content/images/` as an indexed PNG and its atlas. The props, walls and parts tools keep their pixels in
// their own sheets and link here (`#props/<image>`); those images are named by their tool, which this page leads back to.
import './style.css';
import { saveSheetToProject, canSaveToProject } from '../../shared/project.ts';
import { history } from '../../shared/history.ts';
import { currentLang } from '../../shared/lang.ts';
import { encodePngInBrowser } from '../../shared/png.ts';
import { label, pixelCanvas } from '../../shared/pixel-ui.ts';
import { h, nameTag, topBar, word } from '../../shared/shell.ts';
import { TOOLS, toolHref, type ToolId } from '../../shared/tools.ts';
import {
  colorOfName, hexOfColor, NAME, pack, paletteNames, readSheet, setEditorColors, splitName, MAX_COLORS,
  type Img, type PaletteId, type RawSheet, type SheetColor,
} from '../../engine/core/images.ts';
import {
  caps, colorField, colorPicker, confirmDialog, field, fields, filterToggles, iconPicture, library, numberField, pixelButton, section,
  swatchGrid, textField, toast, toggle, viewTools, workspace, type Option,
} from '../../ui/components.ts';
import { C, EDITOR_COLORS, S } from '../../ui/theme.ts';
import { underlayOf } from './underlay.ts';

setEditorColors(EDITOR_COLORS);
const L = (en: string, de: string) => (currentLang() === 'de' ? de : en);
/** Words in the pixel font, as they are (names keep their case). */
const words = (s: string) => label(s, C.ink, S, true);

// ---- the sheets: the engine's (read only) and the game's (edited and saved) ----

const ENGINE_RAW = Object.values({
  ...import.meta.glob<RawSheet>('../../ui/images/*.png', { query: '?sheet', eager: true, import: 'default' }),
  ...import.meta.glob<RawSheet>('../../engine/character/images/*.png', { query: '?sheet', eager: true, import: 'default' }),
});
const GAME_RAW = Object.values(import.meta.glob<RawSheet>('/src/content/images/*.png', { query: '?sheet', eager: true, import: 'default' }));

/** One sheet being edited: its palette and colours (one list for all its images), and the game's images by name. */
interface Edit { name: string; palette: PaletteId; colors: SheetColor[]; images: Record<string, Img> }
/** Sheets laid on a fixed grid, and their cell size: the icons, 9 by 9. */
const GRID: Record<string, number> = { icons: 9 };
/** Sheets a tool keeps its pixels in: it names their images and keeps their frames (a prop's views), so here they are only painted. */
const OWNER: Record<string, ToolId> = { parts: 'parts', props: 'props', walls: 'walls' };
const ORDER = ['icons', 'items', 'wear', 'faces', 'parts', 'props', 'walls'];
const SHEET_WORDS: Record<string, [string, string]> = {
  icons: ['Icons', 'Symbole'], items: ['Items', 'Dinge'], wear: ['Wear', 'Kleidung'], faces: ['Faces', 'Gesichter'],
  parts: ['Parts', 'Teile'], props: ['Props', 'Requisiten'], walls: ['Walls', 'Wände'],
};
const sheetWords = (name: string) => (SHEET_WORDS[name] ? L(...SHEET_WORDS[name]) : name);

const engineImages: Record<string, Record<string, Img>> = {};
for (const raw of ENGINE_RAW) engineImages[raw.name] = readSheet(raw, 'engine').images;
const edits: Record<string, Edit> = {};
for (const raw of GAME_RAW) {
  const s = readSheet(raw, 'game');
  const colors = Object.values(s.images)[0]?.colors ?? [{ hex: '#000000' }];
  edits[raw.name] = { name: raw.name, palette: s.palette, colors, images: s.images };
}
for (const raw of ENGINE_RAW) if (!edits[raw.name]) edits[raw.name] = { name: raw.name, palette: raw.atlas.meta.palette, colors: [{ hex: '#000000' }], images: {} };
const sheetNames = () => Object.keys(edits).sort((a, b) => ((ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99)) || (a < b ? -1 : 1));

/** What is shown of a sheet: the engine's images, the game's laid over. */
const shownOf = (sheet: string): Record<string, Img> => ({ ...engineImages[sheet], ...edits[sheet]?.images });

// ---- what is picked, and undo ----

const PREFS = 'pixel-images-ui';
let prefs: { sheet?: string; image?: string; zoom?: number; filter?: string; grid?: boolean; under?: boolean; mirror?: boolean } = {};
try { prefs = JSON.parse(localStorage.getItem(PREFS) ?? '{}'); } catch { /* none */ }
const keepPrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* not kept */ } };

let sheetName = prefs.sheet && edits[prefs.sheet] ? prefs.sheet : sheetNames()[0];
let imageName = prefs.image && shownOf(sheetName)[prefs.image] ? prefs.image : Object.keys(shownOf(sheetName)).sort()[0] ?? '';
type Tool = 'draw' | 'erase' | 'line' | 'rect' | 'fill' | 'point' | 'settings';
const TOOL_LIST: [Tool, string, string, string, string][] = [
  ['draw', 'pencil', 'Draw', 'Malen', 'B'], ['erase', 'eraser', 'Erase', 'Radieren', 'E'], ['line', 'line', 'Line', 'Linie', 'L'],
  ['rect', 'rect', 'Rectangle', 'Rechteck', 'R'], ['fill', 'bucket', 'Fill', 'Füllen', 'G'],
  ['point', 'pin', 'Points', 'Punkte', 'P'], ['settings', 'cog', 'Settings', 'Einstellungen', 'S'],
];
let tool: Tool = 'draw';
/** The colour painted with: a palette name or a free colour, given a slot of the sheet when it is first painted. */
let ink: SheetColor = { hex: '' };
let pointName = 'foot';
let zoom = prefs.zoom ?? 0;
let filter = prefs.filter ?? 'all';
// A link to a sheet or an image (`#faces`, `#props/<image>`, from the wardrobe and the tools) opens on it.
const [askedSheet, askedImage] = decodeURIComponent(location.hash.slice(1)).split('/');
if (askedSheet && edits[askedSheet]) {
  filter = sheetName = askedSheet;
  imageName = askedImage && shownOf(askedSheet)[askedImage] ? askedImage : Object.keys(shownOf(askedSheet)).sort()[0] ?? '';
}
const owner = () => OWNER[sheetName];

/** A sheet as plain JSON, for undo and to see whether it changed since saving. */
const snap = (e: Edit) => ({
  colors: e.colors,
  images: Object.fromEntries(Object.entries(e.images).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, i]) => [k, { w: i.w, h: i.h, frames: i.frames, fps: i.fps, points: i.points, data: i.data, px: Array.from(i.px) }])),
});
const unsnap = (e: Edit, v: ReturnType<typeof snap>) => {
  e.colors.splice(0, e.colors.length, ...v.colors);
  e.images = Object.fromEntries(Object.entries(v.images).map(([k, i]) => [k, { name: k, ...i, px: Uint8Array.from(i.px), colors: e.colors, palette: e.palette, from: 'game' as const }]));
};
const saved = new Map(Object.values(edits).map((e) => [e.name, JSON.stringify(snap(e))]));
const changedSheets = () => Object.values(edits).filter((e) => JSON.stringify(snap(e)) !== saved.get(e.name));

const undo = history(() => ({ sheet: sheetName, image: imageName, all: Object.fromEntries(Object.values(edits).map((e) => [e.name, snap(e)])) }), (v) => {
  for (const [k, s] of Object.entries(v.all)) unsnap(edits[k], s);
  sheetName = v.sheet;
  imageName = v.image;
  render();
});
const changed = () => { undo.commit(); render(); };

const edit = () => edits[sheetName];
const current = (): Img | undefined => shownOf(sheetName)[imageName];
/** The image to paint: the game's own copy, made from the engine's when it has none yet (it then overrides it). */
function own(): Img | undefined {
  const e = edit(), img = current();
  if (!img) return;
  if (img.from === 'game') return img;
  const copy = adopt(e, img, img.name);
  e.images[img.name] = copy;
  return copy;
}
/** An image copied into a sheet's own colours under a name. */
function adopt(e: Edit, img: Img, name: string): Img {
  const remap = img.colors.map((c, i) => (i ? slotOf(e, c) : 0));
  return { ...img, name, points: structuredClone(img.points), data: structuredClone(img.data), px: img.px.map((v) => remap[v]), colors: e.colors, from: 'game' };
}
const sameColor = (a: SheetColor, b: SheetColor) => (b.name ? a.name === b.name : !a.name && a.hex.toLowerCase() === b.hex.toLowerCase());
/** The slot of a colour in a sheet's colours, added when new. */
function slotOf(e: Edit, c: SheetColor): number {
  const at = e.colors.findIndex((s, i) => i && sameColor(s, c));
  if (at > 0) return at;
  if (e.colors.length >= MAX_COLORS) { toast(L(`A sheet holds at most ${MAX_COLORS - 1} colours`, `Ein Blatt fasst höchstens ${MAX_COLORS - 1} Farben`)); return 0; }
  e.colors.push({ ...c });
  return e.colors.length - 1;
}
/** Whether a sheet may hold colours outside the palette: not wear, nor the tools' sheets (their pixels are palette cells). */
const freeAllowed = () => edit().palette === 'game' && sheetName !== 'wear' && !owner();

// ---- saving ----

const status = h('span', { class: 'bar__status' });
const setSaved = (v: boolean | null) => status.replaceChildren(...(v ? [iconPicture('check')] : []));
async function saveNow(): Promise<boolean> {
  for (const e of changedSheets()) {
    try {
      const packed = pack(e.name, e.palette, Object.values(e.images), { grid: GRID[e.name] });
      if (!(await saveSheetToProject(e.name, await encodePngInBrowser(packed), packed.atlas))) return false;
      saved.set(e.name, JSON.stringify(snap(e)));
    } catch (error) {
      toast(String((error as Error).message ?? error));
      return false;
    }
  }
  return true;
}
const uniqueName = (base: string) => {
  let n = 1, name = base;
  while (shownOf(sheetName)[name]) name = `${base}-${++n}`;
  return name;
};
addEventListener('beforeunload', (e) => { if (changedSheets().length) e.preventDefault(); });

// ---- the page ----

/** A picture of an image's frame, `scale` screen pixels a pixel. */
function thumb(img: Img, scale: number, frame = 0): HTMLCanvasElement {
  const { canvas, ctx } = pixelCanvas(img.w, img.h, scale);
  const hexes = img.colors.map((c, i) => (i ? hexOfColor(img.palette, c) : null));
  const stride = img.w * img.frames;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const hex = hexes[img.px[y * stride + frame * img.w + x]];
    if (hex) { ctx.fillStyle = hex; ctx.fillRect(x, y, 1, 1); }
  }
  return canvas;
}

const list = library({
  key: 'pixel-images',
  items: () => sheetNames().filter((s) => filter === 'all' || filter === s).flatMap((s) =>
    Object.values(shownOf(s)).sort((a, b) => (a.name < b.name ? -1 : 1)).map((img) => ({
      id: `${s}/${img.name}`, picture: thumb(img, Math.max(1, Math.min(S, Math.floor(36 / Math.max(img.w, img.h))))),
      words: img.name, find: sheetWords(s), mark: img.from === 'game' && engineImages[s]?.[img.name] ? 'pencil' : undefined,
    }))),
  selected: () => `${sheetName}/${imageName}`,
  pick: (id) => {
    const at = id.indexOf('/');
    sheetName = id.slice(0, at);
    imageName = id.slice(at + 1);
    prefs.sheet = sheetName;
    prefs.image = imageName;
    keepPrefs();
    render();
  },
  filters: () => [filterToggles([{ id: 'all', words: L('All', 'Alle') }, ...sheetNames().map((s) => ({ id: s, words: sheetWords(s) }))], () => filter, (id) => {
    filter = id;
    prefs.filter = id;
    keepPrefs();
    list.redraw();
  })],
});

const barSlot = h('div', { style: 'display: contents' });
const name = nameTag();
name.onRename((to) => rename(to));
/** The middle: the canvas scrolling under the floating panels. */
const scroller = h('div', { class: 'imgview__scroll' });
const paletteSlot = h('div', { class: 'ubox__in toolbar' });
const paletteBox = h('div', { class: 'ubox toolwrap toolwrap--top' }, paletteSlot);
const toolSlot = h('nav', { class: 'ubox__in toolbar' });
const previewSlot = h('div', { class: 'ubox__in imgview__preview' });
const viewSlot = h('div', { style: 'display: contents' });
const view = h('div', { class: 'imgview' },
  scroller,
  paletteBox,
  h('div', { class: 'ubox toolwrap' }, toolSlot),
  h('div', { class: 'ubox imgview__float' }, previewSlot),
  viewSlot);
const inspector = h('div', { class: 'opts__body' });
document.title = word('images');
document.body.append(h('div', { class: 'shell' }, barSlot, workspace({ key: 'pixel-images', left: [list], centre: [view], right: [inspector], rightWidth: 260 })));

function renderBar(): void {
  const img = current();
  const mine = owner();
  name.set(img?.name ?? '', L('name', 'Name'));
  const { bar } = topBar({
    tool: 'images', title: word('images'), sidebar: true, inspector: true,
    about: [
      L('Every image of the game: icons, items, wear and faces, and the pixels the props, walls and parts tools keep. Pick one on the left, paint its frames in the middle, set its colours, points and data on the right.',
        'Jedes Bild des Spiels: Symbole, Dinge, Kleidung und Gesichter, und die Pixel der Requisiten-, Wand- und Teile-Werkzeuge. Links eines wählen, in der Mitte seine Bilder malen, rechts Farben, Punkte und Daten setzen.'),
      L('Save to project writes each changed sheet into src/content/images/ as an indexed PNG and its atlas.', 'Im Projekt speichern schreibt jedes geänderte Blatt als indiziertes PNG mit Atlas nach src/content/images/.'),
    ],
    name: mine ? words(img?.name ?? '') : name.el,
    more: [
      { label: L('New image', 'Neues Bild'), icon: 'plus', disabled: !!mine, run: () => {
        const g = GRID[sheetName] ?? 16;
        const n = uniqueName('new');
        edit().images[n] = { name: n, w: g, h: g, frames: 1, fps: 0, points: {}, data: {}, px: new Uint8Array(g * g), colors: edit().colors, palette: edit().palette, from: 'game' };
        imageName = n;
        changed();
      } },
      { label: L('Copy', 'Kopieren'), icon: 'copy', disabled: !!mine || !img, run: () => {
        if (!img) return;
        const n = uniqueName(img.name);
        edit().images[n] = adopt(edit(), img, n);
        imageName = n;
        changed();
      } },
      { label: L('Delete (the engine’s image shows again)', 'Löschen (das Bild der Engine erscheint wieder)'), icon: 'trash', danger: true, disabled: !!mine || img?.from !== 'game', run: async () => {
        if (!img || img.from !== 'game' || !(await confirmDialog(L(`Delete ${img.name}?`, `${img.name} löschen?`)))) return;
        delete edit().images[img.name];
        if (!current()) imageName = Object.keys(shownOf(sheetName)).sort()[0] ?? '';
        changed();
      } },
      {
        label: canSaveToProject() ? L('Save to project', 'Im Projekt speichern') : L('Saving needs the dev server', 'Speichern braucht den Dev-Server'),
        icon: 'download', main: true, disabled: !canSaveToProject(), run: async () => setSaved(await saveNow()),
        track: { unsaved: () => changedSheets().length > 0, saveNow },
      },
    ],
    status,
    undo: () => { undo.undo(); setSaved(null); },
    redo: () => { undo.redo(); setSaved(null); },
    // The tool that names this sheet's images: back to it (it opens on what it had picked).
    extra: mine ? pixelButton(L(`Back to ${word(mine)}`, `Zurück zu ${word(mine)}`), { icon: TOOLS.find((t) => t.id === mine)!.icon, words: word(mine), flat: true, lit: true }, () => { location.href = toolHref(mine); }) : undefined,
    relabel: render,
  });
  barSlot.replaceChildren(bar);
}

// ---- the canvas ----

type P = [number, number];
function lineCells(a: P, b: P): P[] {
  const out: P[] = [];
  let [x, y] = a;
  const dx = Math.abs(b[0] - x), dy = -Math.abs(b[1] - y), sx = x < b[0] ? 1 : -1, sy = y < b[1] ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push([x, y]);
    if (x === b[0] && y === b[1]) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
const rectCells = (a: P, b: P): P[] => [lineCells(a, [b[0], a[1]]), lineCells([b[0], a[1]], b), lineCells(b, [a[0], b[1]]), lineCells([a[0], b[1]], a)].flat();

/** Screen pixels per image pixel: as large as fits, or the zoom chosen. */
const cellSize = (img: Img) => zoom || Math.max(4, Math.min(32, Math.floor(560 / Math.max(img.w * img.frames, img.h * 1.5))));
const setZoom = (z: number) => { zoom = prefs.zoom = z; keepPrefs(); render(); };

function canvasOf(img: Img): HTMLElement {
  const stride = img.w * img.frames;
  const cell = cellSize(img);
  const wrap = h('div', { class: 'imgview__canvas' });
  const { canvas, ctx } = pixelCanvas(stride, img.h, cell);
  // Each pixel shows a 2×2 checker where it is empty, so an empty pixel reads as one.
  canvas.style.background = `repeating-conic-gradient(${C.track} 0 25%, ${C.paper} 0 50%) 0 0 / ${cell}px ${cell}px`;
  const under = underlayOf(sheetName, img);
  const grid = h('canvas', { width: String(stride * cell), height: String(img.h * cell), style: 'position:absolute;left:0;top:0;pointer-events:none' });
  const g = grid.getContext('2d')!;
  g.fillStyle = '#0000001a';
  if (prefs.grid !== false && cell >= 8) {
    for (let x = 1; x < stride; x++) g.fillRect(x * cell, 0, 1, grid.height);
    for (let y = 1; y < img.h; y++) g.fillRect(0, y * cell, grid.width, 1);
  }
  g.fillStyle = C.ink;
  for (let f = 1; f < img.frames; f++) g.fillRect(f * img.w * cell - 1, 0, 2, grid.height);
  g.lineWidth = Math.max(1, cell / 6);
  for (const l of prefs.under === false ? [] : under?.guides ?? []) for (let f = 0; f < img.frames; f++) {
    g.strokeStyle = l.color;
    g.beginPath();
    g.moveTo((f * img.w + l.x0 + 0.5) * cell, (l.y0 + 0.5) * cell);
    g.lineTo((f * img.w + l.x1 + 0.5) * cell, (l.y1 + 0.5) * cell);
    g.stroke();
  }
  for (const [n, p] of Object.entries(img.points)) {
    g.strokeStyle = n === 'foot' ? '#d9412b' : '#2f3b6e';
    g.lineWidth = 2;
    for (let f = 0; f < img.frames; f++) g.strokeRect((f * img.w + p.x) * cell + 1, p.y * cell + 1, cell - 2, cell - 2);
  }
  if (prefs.mirror) {
    g.fillStyle = '#3a7bd588';
    for (let f = 0; f < img.frames; f++) g.fillRect((f * img.w + img.w / 2) * cell - 1, 0, 2, grid.height);
  }
  const redraw = () => {
    ctx.clearRect(0, 0, stride, img.h);
    if (under?.draw && prefs.under !== false) { ctx.globalAlpha = under.alpha ?? 0.3; for (let f = 0; f < img.frames; f++) under.draw(ctx, f * img.w, f); ctx.globalAlpha = 1; }
    for (let y = 0; y < img.h; y++) for (let x = 0; x < stride; x++) {
      const i = img.px[y * stride + x];
      if (i) { ctx.fillStyle = hexOfColor(img.palette, img.colors[i] ?? { hex: '#ff00ff' }); ctx.fillRect(x, y, 1, 1); }
    }
  };
  redraw();
  const at = (e: PointerEvent): P => { const r = canvas.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * stride), Math.floor((e.clientY - r.top) / r.height * img.h)]; };
  const inside = ([x, y]: P) => x >= 0 && y >= 0 && x < stride && y < img.h;
  /** A pixel and, while mirroring, its twin across the middle of its frame. */
  const twins = ([x, y]: P): P[] => {
    if (!prefs.mirror) return [[x, y]];
    const f0 = Math.floor(x / img.w) * img.w;
    return [[x, y], [f0 + img.w - 1 - (x - f0), y]];
  };
  let target: Img | null = null;
  let v = 0;
  const set = (t: Img, p: P) => { for (const [x, y] of twins(p)) if (inside([x, y])) t.px[y * stride + x] = v; };
  let from: P | null = null, last: P = [0, 0], base: Uint8Array | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    const p = at(e);
    if (!inside(p)) return;
    // Alt-click picks the colour under the pointer, with any tool.
    if (e.altKey) {
      const c = img.colors[img.px[p[1] * stride + p[0]]];
      if (img.px[p[1] * stride + p[0]] && c) { ink = { ...c }; render(); }
      return;
    }
    if (tool === 'settings') return;
    // Painting an engine image makes the game's copy, in the sheet's colours; the ink gets a slot there.
    target = own() ?? null;
    if (!target) return;
    if (tool === 'point') { target.points[pointName] = { x: p[0] % img.w, y: p[1] }; return changed(); }
    v = tool === 'erase' ? 0 : slotOf(edit(), ink);
    if (tool !== 'erase' && !v) return;
    if (tool === 'fill') {
      const t = target;
      for (const q of twins(p)) {
        const was = t.px[q[1] * stride + q[0]];
        const f0 = Math.floor(q[0] / img.w) * img.w;
        if (was === v) continue;
        const todo: P[] = [q];
        while (todo.length) {
          const [x, y] = todo.pop()!;
          if (x < f0 || x >= f0 + img.w || y < 0 || y >= img.h || t.px[y * stride + x] !== was) continue;
          t.px[y * stride + x] = v;
          todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
      }
      return changed();
    }
    canvas.setPointerCapture(e.pointerId);
    from = last = p;
    base = target.px.slice();
    set(target, p);
    img = target;
    redraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!from || !target || !base) return;
    const p = at(e);
    if (tool === 'draw' || tool === 'erase') { for (const q of lineCells(last, p)) set(target, q); last = p; }
    else { target.px.set(base); for (const q of (tool === 'rect' ? rectCells : lineCells)(from, p)) set(target, q); }
    redraw();
  });
  canvas.addEventListener('pointerup', () => { if (from) { from = null; changed(); setSaved(null); } });
  canvas.style.touchAction = 'none';
  wrap.append(canvas, grid);
  return wrap;
}

// ---- the floating panels ----

const TONES = ['light', 'base', 'shade'] as const;
const toneName = (key: string, tone: (typeof TONES)[number]) => key + (tone === 'shade' ? '-' : tone === 'light' ? '+' : '');
const inkId = () => (tool === 'erase' ? null : ink.name ?? `#${ink.hex.toLowerCase()}`);
/** Takes an ink; a tool that does not paint turns back to drawing. */
function pickInk(c: SheetColor): void {
  ink = c;
  if (tool === 'erase' || tool === 'point' || tool === 'settings') tool = 'draw';
  render();
}

/**
 * The palette, floating over the top of the canvas: every colour of the sheet's palette, each a column of its tones (light over
 * base over shade), up to 16 columns a band; then the sheet's free colours, and a picker for a new one where the sheet may hold them.
 */
function palette(): Node[] {
  const e = edit();
  const names = paletteNames(e.palette);
  const keys = [...new Set(names.map((n) => splitName(n).key))];
  const tones = TONES.filter((t) => names.some((n) => splitName(n).tone === t));
  const hexOf = (n: string) => colorOfName(e.palette, n) ?? undefined;
  const band = (ks: string[]) => swatchGrid(L('Colours', 'Farben'), tones.flatMap((t) => ks.map((k): Option => {
    const n = toneName(k, t);
    return names.includes(n) ? { id: n, color: hexOf(n), words: n } : { id: '' };
  })), inkId, (n) => pickInk({ hex: hexOf(n) ?? '#ff00ff', name: n }), ks.length, 7);
  const bands: Node[] = [];
  for (let i = 0; i < keys.length; i += 16) bands.push(band(keys.slice(i, i + 16)));
  const free = e.colors.filter((c, i) => i && !c.name);
  return [
    h('div', { class: 'imgview__bands' }, ...bands,
      ...(free.length ? [swatchGrid(L('Free colours', 'Freie Farben'), free.map((c) => ({ id: `#${c.hex.toLowerCase()}`, color: c.hex, words: c.hex })), inkId, (id) => pickInk({ hex: id }), Math.min(16, free.length), 7)] : [])),
    ...(freeAllowed() ? [colorPicker(L('Add a free colour', 'Freie Farbe hinzufügen'), () => (ink.name ? '#888888' : ink.hex), () => {}, { done: (hex) => pickInk({ hex }) })] : []),
  ];
}

/** One tone lighter (+1) or darker (-1) of the ink's palette colour. */
function stepTone(step: 1 | -1): void {
  if (!ink.name) return;
  const { key, tone } = splitName(ink.name);
  const at = Math.max(0, Math.min(2, TONES.indexOf(tone) - step));
  const n = toneName(key, TONES[at]);
  const hex = colorOfName(edit().palette, n);
  if (hex) pickInk({ hex, name: n });
}

let playing = true;
let timer = 0;
function preview(img: Img): Node[] {
  const scale = Math.max(2, Math.min(8, Math.floor(96 / Math.max(img.w, img.h))));
  const holder = h('div', { style: 'line-height: 0' });
  let f = 0;
  const show = () => holder.replaceChildren(thumb(img, scale, f));
  show();
  clearInterval(timer);
  if (img.frames > 1 && playing) timer = window.setInterval(() => { f = (f + 1) % img.frames; show(); }, 1000 / Math.max(1, img.fps || 4));
  return [holder, ...(img.frames > 1 ? [pixelButton(playing ? L('Pause', 'Anhalten') : L('Play', 'Abspielen'), { icon: playing ? 'pause' : 'play', flat: true }, () => { playing = !playing; render(); })] : [])];
}

// ---- the inspector ----

function rename(to: string) {
  to = to.trim().toLowerCase();
  const img = current();
  if (!img || to === img.name || owner()) return;
  if (!NAME.test(to) || shownOf(sheetName)[to]) return void (toast(L('Names are lower case letters, digits, “-” and “.”, and unique in their sheet', 'Namen sind Kleinbuchstaben, Ziffern, „-“ und „.“, eindeutig im Blatt')), render());
  const mine = own()!;
  delete edit().images[img.name];
  mine.name = to;
  edit().images[to] = mine;
  imageName = to;
  changed();
}
/** Changes an image's frame size or frame count, keeping each frame's pixels where they were (top left). */
function reshape(w: number, hh: number, frames: number) {
  const img = own();
  if (!img || (w === img.w && hh === img.h && frames === img.frames)) return;
  const px = new Uint8Array(w * frames * hh);
  for (let f = 0; f < frames; f++) {
    const src = Math.min(f, img.frames - 1);
    for (let y = 0; y < Math.min(hh, img.h); y++) for (let x = 0; x < Math.min(w, img.w); x++) px[y * w * frames + f * w + x] = img.px[y * img.w * img.frames + src * img.w + x];
  }
  Object.assign(img, { w, h: hh, frames, px });
  changed();
}
const usedSlots = (e: Edit) => new Set(Object.values(e.images).flatMap((i) => [...new Set(i.px)]));

/** What the chosen tool does with the image: the image's settings, the points to set, mirroring for the painting tools. */
function toolOptions(img: Img): Node[] {
  if (tool === 'settings') return settingsOptions(img);
  if (tool === 'point') {
    const names = [...new Set(['foot', 'fx', ...Object.keys(img.points)])];
    return [
      ...names.map((n) => {
        const p = img.points[n];
        return h('span', { class: 'urow' },
          pixelButton(L(`Set ${n} on the canvas`, `${n} auf der Fläche setzen`), { words: n, pressed: pointName === n }, () => { pointName = n; render(); }),
          words(p ? `${p.x}, ${p.y}` : '—'),
          ...(p ? [pixelButton(L('Remove', 'Entfernen'), { icon: 'close', flat: true }, () => { delete own()!.points[n]; changed(); })] : []));
      }),
      textField(L('New point', 'Neuer Punkt'), '', () => {}, { placeholder: L('name', 'Name'), done: (v) => {
        v = v.trim().toLowerCase();
        if (v && /^[a-z0-9-]+$/.test(v)) { pointName = v; render(); }
      }, width: 60 }),
      h('p', { class: 'opts__tip' }, L('Pick a point, then tap where it goes. The foot is where the thing stands.', 'Wähle einen Punkt und tippe dann, wo er hin soll. Der Fuß ist, wo das Ding steht.')),
    ];
  }
  return [
    field({ words: L('Mirror', 'Spiegeln') }, toggle(L('Paint both halves (M)', 'Beide Hälften malen (M)'), { icon: 'mirror', flat: true }, !!prefs.mirror, (on) => { prefs.mirror = on; keepPrefs(); render(); })),
    h('p', { class: 'opts__tip' }, L('Alt-click picks the colour of a pixel; [ and ] make it darker or lighter.', 'Alt-Klick nimmt die Farbe eines Pixels auf; [ und ] machen sie dunkler oder heller.')),
  ];
}

/** The ink, when it is one of the sheet's own colours: its name, or its hex while it is free. */
function colourSection(img: Img): Node | null {
  const e = edit();
  const slot = e.colors.findIndex((c, i) => i && sameColor(c, ink));
  const chosen = tool !== 'erase' && img.from === 'game' && slot > 0 ? e.colors[slot] : undefined;
  if (!chosen) return null;
  const rows: Node[] = [field({ words: L('Name', 'Name') }, colorField(L('Name of this colour', 'Name dieser Farbe'),
    [...(freeAllowed() ? [{ id: '', words: L('Free colour', 'Freie Farbe'), icon: 'eraser' }] : []), ...paletteNames(e.palette).map((n) => ({ id: n, words: n, color: colorOfName(e.palette, n) ?? undefined }))],
    () => chosen.name ?? '', (n) => {
      if (n) { chosen.name = n; chosen.hex = colorOfName(e.palette, n) ?? chosen.hex; } else delete chosen.name;
      ink = { ...chosen };
      changed();
    }))];
  if (!chosen.name) rows.push(field({ words: 'Hex' }, colorPicker(L('Free colour', 'Freie Farbe'), () => chosen.hex, (hex) => { chosen.hex = ink.hex = hex; renderCanvas(); }, { done: () => changed() })));
  rows.push(h('p', { class: 'opts__tip' }, L('Changing it changes every image of the sheet that uses it.', 'Eine Änderung ändert jedes Bild des Blatts, das sie nutzt.')));
  return section({ words: L('This colour', 'Diese Farbe') }, rows);
}

/** The Settings tool: the image's sheet, size, frames, speed, the sheet's unused colours, and its data. */
function settingsOptions(img: Img): Node[] {
  const e = edit();
  const mine = owner();
  // A tool's image keeps its frames (a prop's views), and a part keeps its size (the item's layer it is laid over).
  const sized = !GRID[sheetName] && mine !== 'parts';
  const rows: Node[] = [
    field({ words: L('Sheet', 'Blatt') }, words(`${sheetWords(sheetName)}${img.from === 'engine' ? L(' (engine)', ' (Engine)') : ''}`)),
    ...(sized ? [fields(
      numberField({ words: 'W' }, img.w, (v) => reshape(v, img.h, img.frames), { min: 1, max: 256, width: 26 }),
      numberField({ words: 'H' }, img.h, (v) => reshape(img.w, v, img.frames), { min: 1, max: 256, width: 26 }),
    )] : []),
    mine ? field({ words: L('Frames', 'Bilder') }, words(String(img.frames)))
      : numberField({ words: L('Frames', 'Bilder') }, img.frames, (v) => reshape(img.w, img.h, v), { min: 1, max: 32, width: 44 }),
    numberField({ words: 'FPS' }, img.fps, (v) => { own()!.fps = v; changed(); }, { min: 0, max: 30, width: 34 }),
  ];
  const unused = e.colors.map((_, i) => i).filter((i) => i && !usedSlots(e).has(i));
  if (unused.length) rows.push(pixelButton(L(`Remove ${unused.length} unused colours`, `${unused.length} ungenutzte Farben entfernen`), { icon: 'trash', words: L('Unused', 'Ungenutzte') }, () => {
    const keep = e.colors.map((_, i) => i).filter((i) => !unused.includes(i));
    const remap = new Map(keep.map((i, n) => [i, n]));
    for (const im of Object.values(e.images)) im.px = im.px.map((v) => remap.get(v) ?? 0);
    e.colors.splice(0, e.colors.length, ...keep.map((i) => e.colors[i]));
    changed();
  }));
  if (img.from !== 'game') rows.push(h('p', { class: 'opts__tip' }, L('Painting makes the game’s own copy of this engine image.', 'Malen legt eine eigene Kopie dieses Engine-Bildes im Spiel an.')));
  if (mine) rows.push(h('p', { class: 'opts__tip' }, L(`${word(mine)} names this image and keeps its frames; paint it here.`, `${word(mine)} benennt dieses Bild und bestimmt seine Bilder; hier wird es gemalt.`)));
  const data = Object.entries(img.data).map(([k, v]) => typeof v === 'string' || typeof v === 'number'
    ? textField(k, String(v), () => {}, { done: (s) => { own()!.data[k] = typeof v === 'number' && s.trim() !== '' && !isNaN(+s) ? +s : s; changed(); }, width: 80 })
    : field({ words: k }, words(JSON.stringify(v))));
  if (data.length) rows.push(h('span', { class: 'opts__label' }, L('Data', 'Daten')), ...data);
  return rows;
}

function renderInspector(img: Img): void {
  const [, icon, en, de, key] = TOOL_LIST.find(([id]) => id === tool)!;
  inspector.replaceChildren(
    h('div', { class: 'opts__head', title: `${L(en, de)} (${key})` }, iconPicture(icon), label(caps(L(en, de)), C.ink, S)),
    ...toolOptions(img),
    tool === 'settings' ? '' : colourSection(img) ?? '',
  );
}

let renderCanvas = () => {};
function render(): void {
  if (!current()) imageName = Object.keys(shownOf(sheetName)).sort()[0] ?? '';
  renderBar();
  list.redraw();
  const img = current();
  if (!img) {
    inspector.replaceChildren(words(L('No image', 'Kein Bild')));
    scroller.replaceChildren(words(L('This sheet has no images yet', 'Dieses Blatt hat noch keine Bilder')));
    return;
  }
  // The ink stays while this sheet can paint it (a palette colour it does not hold yet joins it on the first stroke).
  const paintable = !ink.hex ? false : ink.name ? colorOfName(edit().palette, ink.name) !== null : freeAllowed() || edit().colors.some((c, i) => i && sameColor(c, ink));
  if (!paintable) ink = { ...(img.colors[1] ?? { hex: '#000000' }) };
  renderInspector(img);
  renderCanvas = () => scroller.replaceChildren(canvasOf(current()!));
  renderCanvas();
  paletteSlot.replaceChildren(...palette());
  // The canvas starts below the palette, however tall the sheet's palette makes it.
  requestAnimationFrame(() => { scroller.style.paddingTop = `${paletteBox.offsetHeight + 24}px`; });
  toolSlot.replaceChildren(...TOOL_LIST.map(([id, icon, en, de, key]) => pixelButton(`${L(en, de)} (${key})`, { icon, flat: true, pressed: tool === id }, () => { tool = id; render(); })));
  previewSlot.replaceChildren(...preview(img));
  const under = underlayOf(sheetName, img);
  viewSlot.replaceChildren(viewTools(
    pixelButton(L('Zoom in', 'Vergrößern'), { icon: 'zoomin' }, () => setZoom(Math.min(48, cellSize(img) + 4))),
    pixelButton(L('Zoom out', 'Verkleinern'), { icon: 'zoomout' }, () => setZoom(Math.max(2, cellSize(img) - 4))),
    toggle(L('Grid', 'Raster'), { icon: 'grid' }, prefs.grid !== false, (on) => { prefs.grid = on; keepPrefs(); render(); }),
    !!under && toggle(L('What it is drawn over, and its guides', 'Was darunter liegt, und Hilfslinien'), { icon: 'layers' }, prefs.under !== false, (on) => { prefs.under = on; keepPrefs(); render(); }),
  ));
}
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, textarea')) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); (e.shiftKey ? undo.redo : undo.undo)(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = TOOL_LIST.find(([, , , , key]) => key.toLowerCase() === k);
  if (t) { tool = t[0]; render(); }
  else if (k === 'm') { prefs.mirror = !prefs.mirror; keepPrefs(); render(); }
  else if (e.key === '[') stepTone(-1);
  else if (e.key === ']') stepTone(1);
});
render();
