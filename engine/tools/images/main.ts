// The image editor: every image of the game's sheets (docs/image-spec.md), and the only place pixels are painted. Laid out as
// the scene editor: the library on the left (grouped by sheet), all the image's frames side by side filling the middle, the
// palette floating over its top, the tools over its bottom, the view's buttons at its right and the animation at its left; the
// inspector on the right holds the tool's options, the chosen colour and the image's settings. "Save" writes each changed sheet
// into the game's `src/content/images/` as an indexed PNG and its atlas. The props and walls tools keep their pixels in
// their own sheets and link here (`#props/<image>`); those images are named by their tool, which this page leads back to.
import './style.css';
import { leaveTo } from '../../shared/autosave.ts';
import { L } from '../../shared/lang.ts';
import { label, pixelCanvas } from '../../shared/pixel-ui.ts';
import { h, nameTag, topBar } from '../../shared/shell.ts';
import { toolHref, toolIcon, toolName } from '../../shared/tools.ts';
import { CLOTHES, partOf, partSibling, setParts } from '../../engine/character/garments.ts';
import { partsFrontFirst, SKELETON, SKELETON_PIECES, SPRITES } from '../../engine/character/body-sprites.ts';
import { alphaOf, colorOfName, cropped, hexOfColor, type Img, NAME, paintedBox, setEditorColors, type SheetColor, splitName, withAlpha } from '../../engine/core/images.ts';
import { brushGizmo, caps, choice, colorPicker, confirmDialog, field, fields, iconPicture, library, numberField, opener, type Option, panelTabs, pixelButton, swatchGrid, textField, toast, toggle, viewTools, workspace } from '../../ui/components.ts';
import { C, EDITOR_COLORS, S } from '../../ui/theme.ts';
import { TRIPLE_KEYS } from '../../engine/core/palette.ts';
import { h01 } from '../../engine/world/faces.ts';
import { roundBrush } from '../../shared/brush.ts';
import type { Facing } from '../../engine/core/puppet.ts';
import { BROW_STATES, EYE_STATES, FACE_KINDS, LASH_STATES, MOODS, TALKS } from '../../engine/character/base.ts';
import { adopt, type Beside, current, edit, type Edit, engineImages, filter, FIXED, GRID, type Guides, imageName, inked, keepPrefs, makeRoom, openImage, openSheet, own, owner, page, pivotOf, prefs, roomOf, sameColor, saver, setFilter, setImage, sheetName, sheetNames, sheetWords, shownOf, slotOf } from './sheets.ts';
import { isLimb, isMask, listedAs, maskTwin, namesUnder, variants } from './names.ts';
import { BESIDE, besideAt, besides, byRows, freeBase, layered, oneFrame, pieceFor, replaced, spriteOf, uniqueName, variantOf, withClips } from './sprites.ts';
import { changed, clipText, copySel, deselect, duplicateSel, fillSel, flipSel, floating, fromClipboard, here, keyOf, land, lift, lineUp, nudge, nudged, paintPreview, paste, redrawShown, relay, sel, select, selectAll, shownCanvases, takeCopy, toClipboard, undo, unselect } from './selection.ts';
import { figureOptions, figurePanel, figureWin, frame, FIGURE_W, hasFigure, playing, preview, showFrame, stepFrame, win } from './figure.ts';
import { boxCells, lineCells, lookOf, offsetOf, type P, pictureOf, setPicture, thumb, tilePicture, tinted, words } from './pictures.ts';
import { bonesOf, underlayOf } from './underlay.ts';

setEditorColors(EDITOR_COLORS);
type Tool = 'select' | 'draw' | 'line' | 'rect' | 'ellipse' | 'fill' | 'tone' | 'point' | 'settings';
const TOOL_LIST: [Tool, string, string, string, string][] = [
  ['select', 'select', 'Select', 'Auswählen', 'V'], ['draw', 'pencil', 'Draw', 'Malen', 'B'], ['line', 'line', 'Line', 'Linie', 'L'],
  ['rect', 'rectfill', 'Rectangle', 'Rechteck', 'R'], ['ellipse', 'ellipse', 'Ellipse', 'Ellipse', 'O'],
  ['fill', 'bucket', 'Fill', 'Füllen', 'G'], ['tone', 'sun', 'Brighten or darken', 'Aufhellen oder abdunkeln', 'D'],
  ['point', 'pin', 'Points', 'Punkte', 'P'], ['settings', 'cog', 'Settings', 'Einstellungen', 'S'],
];
let tool: Tool = 'draw';
/** The colour painted with: a palette name or a free colour, given a slot of the sheet when it is first painted. */
let ink: SheetColor = { hex: '' };
/** Painting transparent: the palette's first colour, which empties pixels (there is no eraser). */
let clear = false;
/** Painting the alpha channel: the canvas shows each pixel's alpha in grey and paints `alphaInk` (0 empties pixels) into their colours. */
let alphaMode = false;
let alphaInk = 255;
/** The alpha palette's eight greys. */
const ALPHAS = Array.from({ length: 8 }, (_, i) => Math.round((i * 255) / 7));
const grey = (a: number) => '#' + a.toString(16).padStart(2, '0').repeat(3);
/** A pixel's slot at the alpha ink: its colour at that alpha, or empty. */
const alphaSlot = (t: Img, slot: number) => (slot && alphaInk ? slotOf(edit(), withAlpha(t.colors[slot], alphaInk)) || slot : 0);
/** The tone tool darkens instead of brightening (Shift turns it the other way while painting). */
let darken = false;
let pointName = 'foot';
export let zoom = prefs.zoom ?? 0;

/** A garment set's name in the library. */
const SET_WORDS: Record<string, [string, string]> = {
  'top-plain': ['Top', 'Oberteil'],
  'top-shirt': ['Shirt', 'Hemd'],
  'top-sweater': ['Sweater', 'Pullover'],
  'top-hoodie': ['Hoodie', 'Hoodie'],
  'top-sailor': ['Sailor shirt', 'Matrosenhemd'],
  'top-jacket': ['Suit jacket', 'Sakko'],
  'top-uniform': ['Officer’s jacket', 'Offiziersjacke'],
  'top-chef': ['Chef’s jacket', 'Kochjacke'],
  'top-vest': ['Laced vest', 'Schnürweste'],
  'top-santa': ['Santa coat', 'Weihnachtsmantel'],
  'top-coat': ['Vet’s coat', 'Arztkittel'],
  'top-tunic': ['Scrubs top', 'Kasack'],
  'top-cardigan': ['Cardigan', 'Strickjacke'],
  'top-overalls': ['Overalls', 'Latzhose'],
  'top-keeper': ['Keeper’s vest', 'Pflegerweste'],
  'bottom-trousers': ['Trousers', 'Hose'],
  'bottom-skirt': ['Skirt', 'Rock'],
  'bottom-pleated': ['Pleated skirt', 'Faltenrock'],
  'bottom-wrap': ['Wrap skirt', 'Wickelrock'],
  'bottom-leaf': ['Leaf skirt', 'Blätterrock'],
  'shoes-plain': ['Shoes', 'Schuhe'],
  'shoes-sandals': ['Sandals', 'Sandalen'],
  'shoes-flipflops': ['Flip-flops', 'Flip-Flops'],
  'shoes-wraps': ['Foot wraps', 'Fußwickel'],
  'hat-sun': ['Sun hat', 'Sonnenhut'],
  'hat-floppy': ['Floppy hat', 'Schlapphut'],
  'hat-cone': ['Cone hat', 'Kegelhut'],
  'hat-captain': ['Captain’s cap', 'Kapitänsmütze'],
  'hat-sailor': ['Sailor cap', 'Matrosenmütze'],
  'hat-cap': ['Peaked cap', 'Schirmmütze'],
  'hat-chef': ['Chef’s hat', 'Kochmütze'],
  'hat-headband': ['Headband', 'Stirnband'],
  'hat-scarf': ['Headscarf', 'Kopftuch'],
  'hat-santa': ['Santa hat', 'Weihnachtsmütze'],
  'hat-surgical': ['Surgical cap', 'OP-Haube'],
};
/** The images of a sheet that get a tile (one per garment set, one per image's views and clips): worked out again only when its names change. */
const listed = new Map<string, { names: string; keep: Set<string> }>();
function listedIn(sheet: string, names: string[]): Set<string> {
  const key = names.join();
  const had = listed.get(sheet);
  if (had?.names === key) return had.keep;
  const keep = new Set(names.filter((n) => !isMask(n) && listedAs(n, names) === n));
  listed.set(sheet, { names: key, keep });
  return keep;
}
const list = library({
  key: 'pixel-images',
  items: () => sheetNames().filter((s) => filter === 'all' || filter === s).flatMap((s) =>
    Object.values(shownOf(s)).filter((img) => !replaced(s, img.name)).sort((a, b) => (a.name < b.name ? -1 : 1)).filter((img, _, all) => listedIn(s, all.map((i) => i.name)).has(img.name)).map((img) => ({
      id: `${s}/${img.name}`, picture: () => {
        const set = s === CLOTHES ? partOf(img.name)?.set : undefined;
        // A garment set's tile is the set worn: any of its images can change it.
        if (set) return tilePicture(`${s}/${img.name}`, Object.values(shownOf(CLOTHES)).filter((i) => partOf(i.name)?.set === set).map(lookOf).join('|'), () => setPicture(set));
        return tilePicture(`${s}/${img.name}`, lookOf(img), () => {
          const t = FIXED.has(s) ? img : cropped(img); // as saved: without the margin to paint into
          return pictureOf(s, t, Math.max(1, Math.min(S, Math.floor(52 / Math.max(t.w, t.h)))));
        });
      },
      words: s === CLOTHES && SET_WORDS[partOf(img.name)?.set ?? ''] ? L(...SET_WORDS[partOf(img.name)!.set]) : img.name, find: sheetWords(s), mark: img.from === 'game' && engineImages[s]?.[img.name] ? 'pencil' : undefined,
    }))),
  selected: () => `${sheetName}/${listedAs(maskTwin(imageName, false), Object.keys(shownOf(sheetName)))}`,
  pick: (id) => {
    const at = id.indexOf('/');
    openSheet(id.slice(0, at), id.slice(at + 1));
    prefs.sheet = sheetName;
    prefs.image = imageName;
    keepPrefs();
    render();
  },
  // A list, not a button per sheet: those took half the panel from the pictures.
  filters: () => [choice(L('Sheet', 'Blatt'), [{ id: 'all', words: L('All', 'Alle') }, ...sheetNames().map((s) => ({ id: s, words: sheetWords(s) }))], () => filter, (id) => {
    setFilter(id);
    prefs.filter = id;
    keepPrefs();
    list.redraw();
  }, 'list')],
});

const barSlot = h('div', { style: 'display: contents' });
export const name = nameTag();
name.onRename((to) => rename(to));
/** The middle: the canvas scrolling under the floating panels. */
const scroller = h('div', { class: 'imgview__scroll' });
const paletteSlot = h('div', { class: 'ubox__in toolbar' });
/** The palette at the bottom of the view, the tools at its top. */
const paletteBox = h('div', { class: 'ubox toolwrap' }, paletteSlot);
const toolSlot = h('nav', { class: 'ubox__in toolbar' });
const toolBox = h('div', { class: 'ubox toolwrap toolwrap--top' }, toolSlot);
const viewSlot = h('div', { style: 'display: contents' });
const brushed = () => tool === 'draw' || tool === 'line' || tool === 'tone';
const BRUSH_MAX = 7;
/** The brush size, floating at the top left corner of the view while Draw or Line is chosen, as in the scene editor. */
const gizmo = brushGizmo(L('Brush', 'Pinsel'), BRUSH_MAX, () => Math.min(BRUSH_MAX, prefs.size ?? 1), (n) => { prefs.size = n; keepPrefs(); });
export const view = h('div', { class: 'imgview' },
  scroller,
  paletteBox,
  toolBox,
  gizmo.el,
  figureWin,
  win,
  viewSlot);
/** The right panel: the chosen tool's options. */
const inspector = h('div', { class: 'opts__body' });
/** The left panel shows the assets, the open image's layers, or who the character in the preview is. */
const sideTabs = h('div', { class: 'imgview__tabs' });
const layersPanel = h('div', { class: 'opts__body' });
function showSide(): void {
  const on = prefs.side ?? 'assets';
  sideTabs.replaceChildren(panelTabs(L('What the panel shows', 'Was das Feld zeigt'), [{ id: 'assets', icon: 'box', words: L('Assets', 'Bilder') }, { id: 'layers', icon: 'layers', words: L('Layers', 'Ebenen') }, { id: 'figure', icon: 'person', words: L('Preview', 'Vorschau') }],
    () => on, (id) => { prefs.side = id as typeof on; keepPrefs(); showSide(); if (id === 'assets') list.redraw(); if (id === 'figure' && current()) preview(current()!); }));
  list.style.display = on === 'assets' ? '' : 'none';
  layersPanel.style.display = on === 'layers' ? '' : 'none';
  figurePanel.style.display = on === 'figure' ? '' : 'none';
}
document.title = toolName('images');
document.body.append(h('div', { class: 'shell' }, barSlot, workspace({ key: 'pixel-images', left: [sideTabs, list, layersPanel, figurePanel], centre: [view], right: [inspector], leftWidth: 290, rightWidth: 260 })));
showSide();

function renderBar(): void {
  const img = current();
  const mine = owner();
  const sprite = img && spriteOf(img.name);
  name.set(sprite?.base ?? '', L('name', 'Name'));
  const { bar, undo: u, redo: r } = topBar({
    tool: 'images', sidebar: true, inspector: true,
    about: [
      L('Every image of the game: icons, items, wear, faces and textures, and the pixels the props and walls tools keep. Pick one on the left, paint its frames in the middle, set its colours, points and data on the right.',
        'Jedes Bild des Spiels: Symbole, Dinge, Kleidung, Gesichter und Texturen, und die Pixel der Requisiten- und Wand-Werkzeuge. Links eines wählen, in der Mitte seine Bilder malen, rechts Farben, Punkte und Daten setzen.'),
      L('Changes are saved by themselves: each changed sheet into src/content/images/ as an indexed PNG and its atlas. Undo takes them back.', 'Änderungen werden von selbst gespeichert: jedes geänderte Blatt als indiziertes PNG mit Atlas nach src/content/images/. Rückgängig nimmt sie zurück.'),
    ],
    name: mine ? words(sprite?.base ?? '') : name.el,
    more: [
      { label: L('New image', 'Neues Bild'), icon: 'plus', disabled: !!mine, run: () => {
        // Beside a sprite of several views or clips: an empty one of the same views, sizes and pivots (blank glasses in each view).
        if (sprite && sprite.members.length > 1) {
          const parts = sprite.base.split('-'), b = freeBase([...parts.slice(0, Math.max(1, parts.length - 1)), 'new'].join('-'), sprite.ends), names = namesUnder(b, sprite.ends);
          sprite.members.forEach((m, k) => {
            const i = shownOf(sheetName)[m];
            edit().images[names[k]] = { ...i, name: names[k], points: structuredClone(i.points), data: {}, px: new Uint8Array(i.px.length), colors: edit().colors, palette: edit().palette, from: 'game' };
          });
          setImage(names[sprite.members.indexOf(img!.name)]);
          return changed();
        }
        const g = GRID[sheetName] ?? 16;
        const n = uniqueName('new');
        edit().images[n] = { name: n, w: g, h: g, frames: 1, fps: 0, points: {}, data: {}, px: new Uint8Array(g * g), colors: edit().colors, palette: edit().palette, from: 'game' };
        setImage(n);
        changed();
      } },
      { label: L('Copy', 'Kopieren'), icon: 'copy', disabled: !!mine || !img, run: () => {
        if (!img || !sprite) return;
        const names = namesUnder(freeBase(sprite.base, sprite.ends), sprite.ends);
        sprite.members.forEach((m, k) => {
          const copy = edit().images[names[k]] = adopt(edit(), shownOf(sheetName)[m], names[k]);
          // The id its hairstyle goes by (hair-sheet.ts): with the same one, the game would never draw the copy.
          delete copy.data.style;
        });
        setImage(names[sprite.members.indexOf(img.name)]);
        changed();
      } },
      { label: L('Delete (the engine’s image shows again)', 'Löschen (das Bild der Engine erscheint wieder)'), icon: 'trash', danger: true, disabled: !!mine || !sprite?.members.some((m) => edit().images[m]), run: async () => {
        if (!img || !sprite || !(await confirmDialog(L(`Delete ${sprite.base}?`, `${sprite.base} löschen?`)))) return;
        for (const m of sprite.members) delete edit().images[m];
        if (!current()) setImage(Object.keys(shownOf(sheetName)).sort()[0] ?? '');
        changed();
      } },
    ],
    saver,
    status: h('span', { class: 'bar__status' }),
    undo: undo.undo,
    redo: undo.redo,
    // The tool that names this sheet's images: back to it (it opens on what it had picked).
    extra: mine ? pixelButton(L(`Back to ${toolName(mine)}`, `Zurück zu ${toolName(mine)}`), { icon: toolIcon(mine), words: toolName(mine), flat: true, lit: true }, () => void leaveTo(toolHref(mine))) : undefined,
    relabel: () => render(),
    keys: [
      ...TOOL_LIST.map(([, , en, de, key]) => ({ keys: key, words: L(en, de) })),
      { keys: 'E', words: L('Paint transparent', 'Durchsichtig malen') }, { keys: 'M', words: L('Mirror while painting', 'Beim Malen spiegeln') },
      { keys: 'Right-drag', words: L('Erase, with any tool', 'Radieren, mit jedem Werkzeug') },
      { keys: 'Alt+click', words: L('Pick the colour of a pixel', 'Die Farbe eines Pixels nehmen') },
      { keys: 'Ctrl+drag', words: L('Tint: the colour, each pixel at its own brightness', 'Tönen: die Farbe, jedes Pixel in seiner Helligkeit') },
      { keys: '[ / ]', words: L('Darker or lighter colour', 'Dunklere oder hellere Farbe') }, { keys: ', / .', words: L('Previous or next frame', 'Voriges oder nächstes Bild') },
      { keys: '1–9', words: L('Pick a layer', 'Eine Ebene wählen') }, { keys: '\\', words: L('Hold: compare with the variant chosen', 'Halten: mit der gewählten Variante vergleichen') },
      { keys: 'Ctrl+C / Ctrl+X / Ctrl+V', words: L('Copy, cut or paste pixels', 'Pixel kopieren, ausschneiden oder einfügen') },
      { keys: 'Ctrl+A', words: L('Select the whole image', 'Das ganze Bild auswählen') }, { keys: 'Ctrl+D', words: L('Duplicate the selected pixels', 'Die ausgewählten Pixel verdoppeln') },
      { keys: '← / → / ↑ / ↓', words: L('Move the selected pixels', 'Die ausgewählten Pixel verschieben') },
      { keys: 'Space+drag', words: L('Pan', 'Ansicht verschieben') }, { keys: '+ / -', words: L('Zoom in or out', 'Vergrößern oder verkleinern') }, { keys: '0', words: L('Fit the image into the view', 'Das Bild in die Ansicht einpassen') },
      { keys: 'Delete', words: L('Empty the selection', 'Die Auswahl leeren') }, { keys: 'Escape', words: L('Drop the selection', 'Die Auswahl aufheben') },
    ],
  });
  u!.disabled = !undo.canUndo();
  r!.disabled = !undo.canRedo();
  barSlot.replaceChildren(bar);
}

/** Screen pixels per image pixel for images laid side by side (variants a frame each): as large as they all fit, or the zoom chosen. */
const cellSize = (imgs: Img[]) => zoom || Math.max(4, Math.min(32, Math.floor(560 / Math.max(imgs.reduce((s, i) => s + i.w * (oneFrame(imgs) ? 1 : i.frames), 0), Math.max(...imgs.map((i) => i.h)) * 1.5))));
/** Screen pixels per image pixel the canvas was last drawn at. */
let drawnCell = 1;
let zoomRedraw = 0;
/**
 * Zooms by a factor round a point on screen, the pixel under it staying where it is: steplessly, between 2 and 48 screen
 * pixels a pixel. Instantly, by scaling what is drawn; drawn anew, sharp, once the zooming pauses.
 */
function zoomBy(f: number, x: number, y: number): void {
  const c = scroller.firstElementChild as HTMLElement | null;
  if (!current() || !c) return;
  const was = zoom || drawnCell, z = Math.max(2, Math.min(48, was * f));
  if (z === was) return;
  zoom = prefs.zoom = z;
  const at = () => c.getBoundingClientRect(), a = at(), k = z / was;
  c.style.transformOrigin = '0 0';
  c.style.transform = `scale(${z / drawnCell})`;
  // The canvas grows round its own corner: scroll so the point's pixel is back under it.
  const n = at();
  scroller.scrollLeft += n.left - (x - (x - a.left) * k);
  scroller.scrollTop += n.top - (y - (y - a.top) * k);
  clearTimeout(zoomRedraw);
  zoomRedraw = window.setTimeout(() => {
    keepPrefs();
    const from = scroller.firstElementChild?.getBoundingClientRect();
    renderCanvas();
    const to = scroller.firstElementChild?.getBoundingClientRect();
    if (from && to) { scroller.scrollLeft += to.left - from.left; scroller.scrollTop += to.top - from.top; }
  }, 150);
}
/** Zooms round the middle of the view. */
function zoomStep(f: number): void {
  const r = scroller.getBoundingClientRect();
  zoomBy(f, r.left + r.width / 2, r.top + r.height / 2);
}
/** Zooms so that all that is painted on fits between the tools, the palette and the view's buttons, and centres it. */
function zoomToFit(): void {
  if (!current()) return;
  clearTimeout(zoomRedraw);
  renderCanvas();
  const all = scroller.firstElementChild!.getBoundingClientRect(), free = freeRoom();
  // What grows with the zoom is the canvases; the rulers, names and gaps round them keep their size.
  const rs = [...scroller.querySelectorAll('.imgview__canvas, .imgview__tiled canvas')].map((c) => c.getBoundingClientRect());
  const w = Math.max(...rs.map((r) => r.right)) - Math.min(...rs.map((r) => r.left)), hh = Math.max(...rs.map((r) => r.bottom)) - Math.min(...rs.map((r) => r.top));
  zoom = prefs.zoom = Math.max(2, Math.min(48, Math.floor(drawnCell * Math.min((free.w - (all.width - w)) / w, (free.h - (all.height - hh)) / hh))));
  keepPrefs();
  renderCanvas();
  settle();
}
/** What of the view stays round the canvas panned furthest (two fingers on a trackpad or screen, the mouse wheel): it scrolls in this much room. */
const PAN_ROOM = 48;
// The room follows the view's size; the canvas stays where it lies in the view (resizing a panel does not move it).
let roomed = false;
new ResizeObserver(() => {
  const c = scroller.firstElementChild, a = c?.getBoundingClientRect();
  scroller.style.setProperty('--pan-x', `${view.clientWidth - PAN_ROOM}px`);
  scroller.style.setProperty('--pan-y', `${view.clientHeight - PAN_ROOM}px`);
  const n = c?.getBoundingClientRect();
  // The first time, the canvas laid before there was room to pan is laid again.
  if (!roomed) { roomed = true; settle(); } else if (a && n) { scroller.scrollLeft += n.left - a.left; scroller.scrollTop += n.top - a.top; }
}).observe(view);
/** The images the canvas was last laid for, unpanned. */
let settledFor: string | undefined;
/** The part of the view left free between the tools above, the palette below and the view's buttons beside it (72px). */
function freeRoom(): { left: number; top: number; w: number; h: number } {
  const top = toolBox.offsetTop + toolBox.offsetHeight + 12, bottom = view.clientHeight - paletteBox.offsetTop + 12;
  return { left: 72, top, w: view.clientWidth - 144, h: view.clientHeight - top - bottom };
}
/** Lays the canvas unpanned: centred in the free room. */
function settle(): void {
  const c = scroller.firstElementChild?.getBoundingClientRect(), r = scroller.getBoundingClientRect(), free = freeRoom();
  if (!c) return;
  scroller.scrollLeft += c.left - (r.left + free.left + Math.max(0, (free.w - c.width) / 2));
  scroller.scrollTop += c.top - (r.top + free.top + Math.max(0, (free.h - c.height) / 2));
}
/** The character's window stands on the palette's line, or above the palette where that would lie under it. */
const placeFigure = () => {
  figureWin.style.bottom = paletteBox.offsetLeft - paletteBox.offsetWidth / 2 < 12 + FIGURE_W + 8 ? `${view.clientHeight - paletteBox.offsetTop + 8}px` : '';
};
const figureRoom = new ResizeObserver(placeFigure);
figureRoom.observe(view);
figureRoom.observe(paletteBox);
// Space held: a drag pans, whatever the tool. Caught before the canvas sees it.
let spaced = false;
let panning: { id: number; at: P } | null = null;
const holdSpace = (on: boolean) => { spaced = on; view.classList.toggle('imgview--pan', on || !!panning); };
scroller.addEventListener('pointerdown', (e) => {
  if (!spaced || e.button || e.pointerType === 'touch') return;
  e.stopPropagation();
  e.preventDefault();
  scroller.setPointerCapture(e.pointerId);
  panning = { id: e.pointerId, at: [e.clientX, e.clientY] };
}, true);
scroller.addEventListener('pointermove', (e) => {
  if (panning?.id !== e.pointerId) return;
  e.stopPropagation();
  scroller.scrollLeft -= e.clientX - panning.at[0];
  scroller.scrollTop -= e.clientY - panning.at[1];
  panning.at = [e.clientX, e.clientY];
}, true);
for (const type of ['pointerup', 'pointercancel']) scroller.addEventListener(type, (e) => {
  if (panning?.id !== (e as PointerEvent).pointerId) return;
  e.stopPropagation();
  panning = null;
  holdSpace(spaced);
}, true);
// A trackpad pinch comes as scrolling with Ctrl held; two fingers moving without it scroll, which pans.
scroller.addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * 0.01), e.clientX, e.clientY);
}, { passive: false });
// Two fingers pinch and pan: caught before the canvas sees them, the first finger's stroke undone; no finger paints until all are lifted.
const touches = new Map<number, P>();
let pinchDist = 0, pinchMid: P = [0, 0];
const middle = (): P => { const [a, b] = [...touches.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
scroller.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size < 2) return;
  e.stopPropagation();
  if (!pinchDist) undo.revert();
  pinchDist = spread();
  pinchMid = middle();
}, true);
scroller.addEventListener('pointermove', (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (!pinchDist) return;
  e.stopPropagation();
  if (touches.size < 2) return;
  const d = spread(), m = middle();
  scroller.scrollLeft -= m[0] - pinchMid[0];
  scroller.scrollTop -= m[1] - pinchMid[1];
  zoomBy(d / pinchDist, m[0], m[1]);
  pinchDist = d;
  pinchMid = m;
}, true);
for (const type of ['pointerup', 'pointercancel']) scroller.addEventListener(type, (e) => {
  if (!touches.delete((e as PointerEvent).pointerId)) return;
  if (pinchDist) e.stopPropagation();
  if (!touches.size) pinchDist = 0;
}, true);

/**
 * An image's frames side by side to paint, or the frame `only`; `of` is its name tag when it lies among its
 * variants. Pointer and drawing work in the whole strip's pixels, `left` of them off the canvas.
 */
function canvasOf(img: Img, cell: number, of?: string, only?: number): HTMLElement {
  const stride = img.w * img.frames;
  const fs = only === undefined ? [...Array(img.frames).keys()] : [only], left = fs[0] * img.w, vw = fs.length * img.w;
  const wrap = h('div', { class: 'imgview__canvas' });
  const { canvas, ctx } = pixelCanvas(vw, img.h, cell);
  // Each pixel shows a 2×2 checker where it is empty, so an empty pixel reads as one.
  canvas.style.background = `repeating-conic-gradient(${C.track} 0 25%, ${C.paper} 0 50%) 0 0 / ${cell}px ${cell}px`;
  const under = underlayOf(sheetName, img, shownOf(sheetName), prefs.figure?.type?.frame ?? 'm', prefs.hidden);
  const grid = h('canvas', { width: String(Math.round(vw * cell)), height: String(Math.round(img.h * cell)), style: 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none' });
  const g = grid.getContext('2d')!;
  g.fillStyle = '#0000001a';
  if (prefs.grid !== false && cell >= 8) {
    for (let x = 1; x < vw; x++) g.fillRect(x * cell, 0, 1, grid.height);
    for (let y = 1; y < img.h; y++) g.fillRect(0, y * cell, grid.width, 1);
  }
  g.fillStyle = C.ink;
  for (const f of fs) if (f * img.w > left) g.fillRect((f * img.w - left) * cell - 1, 0, 2, grid.height);
  g.lineWidth = Math.max(1, cell / 6);
  for (const l of prefs.under === false ? [] : under?.guides ?? []) for (const f of fs) {
    g.strokeStyle = l.color;
    g.beginPath();
    g.moveTo((f * img.w - left + l.x0 + 0.5) * cell, (l.y0 + 0.5) * cell);
    g.lineTo((f * img.w - left + l.x1 + 0.5) * cell, (l.y1 + 0.5) * cell);
    g.stroke();
  }
  // A limb's bones at each frame, a dot at every joint.
  const bones = prefs.bones !== false ? bonesOf(sheetName, img) : null;
  if (bones) for (const f of fs) for (const b of bones(f)) {
    const x = (v: number) => (f * img.w - left + v + 0.5) * cell, y = (v: number) => (v + 0.5) * cell;
    g.strokeStyle = g.fillStyle = b.color;
    g.beginPath(); g.moveTo(x(b.x0), y(b.y0)); g.lineTo(x(b.x1), y(b.y1)); g.stroke();
    for (const [px, py] of [[b.x0, b.y0], [b.x1, b.y1]]) { g.beginPath(); g.arc(x(px), y(py), Math.max(2, cell / 4), 0, 2 * Math.PI); g.fill(); }
  }
  // What saving crops off (images.ts cropped): dimmed round the painted pixels.
  const painted = !FIXED.has(sheetName) && paintedBox(img);
  if (painted) {
    g.fillStyle = '#26201a40';
    for (const f of fs) {
      const x = (f * img.w - left) * cell, [a, b] = [painted.x0 * cell, (painted.x1 + 1) * cell], [c, d] = [painted.y0 * cell, (painted.y1 + 1) * cell];
      g.fillRect(x, 0, img.w * cell, c);
      g.fillRect(x, d, img.w * cell, img.h * cell - d);
      g.fillRect(x, c, a, d - c);
      g.fillRect(x + b, c, img.w * cell - b, d - c);
    }
  }
  // The guide lines, from the pivot: a row's top edge, a column's left edge.
  const piv = pivotOf(sheetName, img), guides = guidesOf();
  g.fillStyle = GUIDE;
  for (const r of guides.rows) g.fillRect(0, (piv.y + r) * cell - 1, grid.width, 2);
  for (const c of guides.cols) for (const f of fs) g.fillRect((f * img.w - left + piv.x + c) * cell - 1, 0, 2, grid.height);
  // The pivot always, set or not.
  for (const [n, p] of Object.entries({ ...img.points, foot: pivotOf(sheetName, img) })) {
    g.strokeStyle = n === 'foot' ? '#d9412b' : '#2f3b6e';
    g.lineWidth = 2;
    for (const f of fs) g.strokeRect((f * img.w - left + p.x) * cell + 1, p.y * cell + 1, cell - 2, cell - 2);
  }
  if (prefs.mirror) {
    g.fillStyle = '#3a7bd588';
    for (const f of fs) g.fillRect((f * img.w - left + img.w / 2) * cell - 1, 0, 2, grid.height);
  }
  const underlay = () => {
    // With the body hidden, the other layers of the image still show.
    const bare = prefs.under === false;
    if (under?.draw && (!bare || under.layers)) { ctx.globalAlpha = under.alpha ?? 0.3; for (const f of fs) under.draw(ctx, f * img.w - left, f, bare); ctx.globalAlpha = 1; }
  };
  // A layered image's other layer, faded, where the game draws it: behind the body (1) or over it (0); -1 for none.
  const other = layered(sheetName, img) && fs.length === 1 && !prefs.hidden?.includes(fs[0] ? 'front' : 'behind') ? 1 - fs[0] : -1;
  const ghost = (f: number) => {
    ctx.globalAlpha = 0.4;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const i = img.px[y * stride + f * img.w + x];
      if (i) { ctx.fillStyle = hexOfColor(img.palette, img.colors[i] ?? { hex: '#ff00ff' }); ctx.fillRect(x, y, 1, 1); }
    }
    ctx.globalAlpha = 1;
  };
  // The image's own layers hidden in the layers list (a part, a hair frame): not shown, as the others are not.
  const ownHidden = new Set(layersOf(img).filter((l) => l.img.name === img.name && prefs.hidden?.includes(l.id)).map((l) => l.frame));
  const redraw = () => {
    ctx.clearRect(0, 0, vw, img.h);
    if (other === 1) ghost(1);
    if (other !== 0) underlay();
    const v = variantOf(img), [dx, dy] = v ? offsetOf(img, v) : [0, 0];
    /** Every frame of `src` laid on the canvas `ox`, `oy` along, each pixel's colour through `paint`; none of the frames `skip`. */
    const lay = (src: Img, ox: number, oy: number, paint: (hex: string) => string, skip?: Set<number>) => {
      const sw = src.w * src.frames;
      for (const f of fs) if (!skip?.has(f)) for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
        const i = src.px[y * sw + (f % src.frames) * src.w + x], X = x + ox, Y = y + oy;
        if (!i || X < 0 || Y < 0 || X >= img.w || Y >= img.h) continue;
        // Colours show solid while painting them; their alpha shows in the alpha view.
        const hex = hexOfColor(src.palette, src.colors[i] ?? { hex: '#ff00ff' });
        ctx.fillStyle = paint(alphaMode ? hex : hex.slice(0, 7));
        ctx.fillRect(f * img.w - left + X, Y, 1, 1);
      }
    };
    if (alphaMode) { ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, vw, img.h); return lay(img, 0, 0, (hex) => grey(hex.length === 9 ? parseInt(hex.slice(7), 16) : 255), ownHidden); }
    if (flipped && v) return lay(v, dx, dy, (hex) => hex);
    // A mask shows as a tint over its sprite (the underlay), whatever colour it is painted in.
    if (sheetName === SPRITES && isMask(img.name)) { ctx.globalAlpha = 0.6; lay(img, 0, 0, () => MASK_TINT); ctx.globalAlpha = 1; }
    else lay(img, 0, 0, (hex) => hex, ownHidden);
    if (v && prefs.onion !== false) { ctx.globalAlpha = 0.5; lay(v, dx, dy, (hex) => tinted(hex, prefs.tint ?? TINT)); ctx.globalAlpha = 1; }
    // Painting what hangs behind: the body over it, and the hair over the head over that.
    if (other === 0) { underlay(); ghost(0); }
  };
  redraw();
  /** The pixels the brush covers at a pixel, mirrored too: the Draw and Line tools paint a round brush, the others a pixel. */
  const brushAt = ([px, py]: P): P[] => (brushed() ? roundBrush(prefs.size ?? 1) : [[0, 0]]).flatMap(([dx, dy]) => twins([px + dx, py + dy]));
  /** The pixel under the pointer, where the brush is shown. */
  let hover: P | null = null;
  const box = h('canvas', { width: String(Math.round(vw * cell)), height: String(Math.round(img.h * cell)), style: 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none' });
  const bx = box.getContext('2d')!;
  const drawSel = () => {
    bx.clearRect(0, 0, box.width, box.height);
    if (ghostAt && prefs.ghost !== false) {
      bx.fillStyle = '#26201a55';
      const r = canvas.getBoundingClientRect(), k = r.width / vw;
      for (const f of fs) for (const [dx, dy] of brushed() ? roundBrush(prefs.size ?? 1) : [[0, 0]]) {
        if (Math.abs(r.left + (f * img.w - left) * k - ghostAt.x) > 1 && Math.abs(r.top - ghostAt.y) > 1) continue;
        const x = f * img.w + piv.x + ghostAt.at[0] + dx, y = piv.y + ghostAt.at[1] + dy;
        if (x >= f * img.w && x < (f + 1) * img.w && y >= 0 && y < img.h) bx.fillRect((x - left) * cell, y * cell, cell, cell);
      }
    }
    if (hover && brushed()) {
      bx.fillStyle = '#ffffff66';
      for (const [x, y] of brushAt(hover)) if (inside([x, y])) bx.fillRect((x - left) * cell, y * cell, cell, cell);
    }
    for (const b of sel) if (b.of === keyOf(img.name)) for (const [color, dash] of [['#ffffff', 0], ['#000000', 4]] as const) {
      bx.strokeStyle = color;
      bx.lineWidth = 2;
      bx.setLineDash([4, 4]);
      bx.lineDashOffset = dash;
      bx.strokeRect((b.x - left) * cell + 1, b.y * cell + 1, b.w * cell - 2, b.h * cell - 2);
    }
  };
  drawSel();
  const at = (e: PointerEvent): P => { const r = canvas.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * vw) + left, Math.floor((e.clientY - r.top) / r.height * img.h)]; };
  const inside = ([x, y]: P) => x >= left && y >= 0 && x < left + vw && y < img.h;
  /** A pixel and, while mirroring, its twin across the middle of its frame. */
  const twins = ([x, y]: P): P[] => {
    if (!prefs.mirror) return [[x, y]];
    const f0 = Math.floor(x / img.w) * img.w;
    return [[x, y], [f0 + img.w - 1 - (x - f0), y]];
  };
  let target: Img | null = null;
  let v = 0;
  // The tone tool moves each pixel one tone along its palette triple from what it was before the stroke, so going over it again does not step further.
  let step: 1 | -1 = 1;
  const tonedSlot = (t: Img, slot: number) => { const c = slot && toned(t.colors[slot], step); return c ? slotOf(edit(), c) || slot : slot; };
  // Draw with Cmd (Ctrl) held tints: each pixel takes the ink's colour at its own tone, from what it was before the stroke.
  let tint = false;
  /** Dragging with the right button empties pixels, whatever the tool. */
  let erasing = false;
  const tintedSlot = (t: Img, slot: number) => { const c = slot && tintedBy(t.colors[slot], ink); return c ? slotOf(edit(), c) || slot : slot; };
  const set = (t: Img, p: P) => {
    for (const [x, y] of brushAt(p)) if (inside([x, y])) {
      const was = base![y * stride + x];
      t.px[y * stride + x] = erasing ? 0 : alphaMode ? alphaSlot(t, was) : tool === 'tone' ? tonedSlot(t, was) : tint ? tintedSlot(t, was) : inked(t, was, v);
    }
  };
  let from: P | null = null, last: P = [0, 0], base: Uint8Array | null = null;
  /** Dragging with the select tool: a new box from where it started on screen, or the selected pixels from the last pixel they were at. */
  let picking: { grab: P | null; sx: number; sy: number } | null = null;
  const locked = layersOf(img).some((l) => l.on && prefs.hidden?.includes(l.id));
  if (locked) { canvas.style.cursor = 'not-allowed'; canvas.title = L('This layer is hidden, so it cannot be painted', 'Diese Ebene ist ausgeblendet und kann nicht bemalt werden'); }
  canvas.addEventListener('pointerdown', (e) => {
    const p = at(e);
    if (!inside(p)) return;
    erasing = e.button === 2 && !e.altKey;
    // Painting a variant beside the open image opens it (Alt only picks its colour).
    if (img.name !== imageName && !e.altKey) {
      openImage(img.name);
      keepPrefs();
      if (tool === 'settings' && !erasing) return render();
    }
    // A hidden layer is locked: nothing is painted, filled, moved or set on it (Alt still picks a colour).
    if (locked && !e.altKey && (erasing || tool !== 'settings')) return;
    if (tool === 'select' && !e.altKey && !erasing) {
      canvas.setPointerCapture(e.pointerId);
      from = p;
      if (here().some((b) => b.of === keyOf(img.name) && p[0] >= b.x && p[1] >= b.y && p[0] < b.x + b.w && p[1] < b.y + b.h)) {
        if (!floating && !lift()) return;
        picking = { grab: p, sx: e.clientX, sy: e.clientY };
        redrawShown();
      } else {
        unselect();
        select([{ x: p[0], y: p[1], w: 1, h: 1, of: keyOf(img.name) }]);
        picking = { grab: null, sx: e.clientX, sy: e.clientY };
        for (const d of ghostDraws) d();
      }
      return;
    }
    // Alt-click picks the colour under the pointer, with any tool.
    if (e.altKey) {
      const c = img.colors[img.px[p[1] * stride + p[0]]];
      if (alphaMode) alphaInk = img.px[p[1] * stride + p[0]] && c ? alphaOf(c) : 0;
      else if (img.px[p[1] * stride + p[0]] && c) { ink = withAlpha(c, 255); clear = false; } else clear = true;
      render();
      return;
    }
    if (tool === 'settings' && !erasing) return;
    // Painting an engine image makes the game's copy, in the sheet's colours; the ink gets a slot there.
    target = own() ?? null;
    if (!target) return;
    if (erasing) land();
    else if (tool === 'point') { target.points[pointName] = { x: p[0] % img.w, y: p[1] }; return changed(); }
    tint = !alphaMode && tool === 'draw' && (e.metaKey || e.ctrlKey) && !clear;
    if (erasing || alphaMode) { /* each pixel's slot follows from its own colour (alphaSlot) */ }
    else if (tool === 'tone') step = darken !== e.shiftKey ? -1 : 1;
    else {
      v = clear ? 0 : slotOf(edit(), ink);
      if (!clear && !v) return;
    }
    if (tool === 'fill' && !erasing) {
      const t = target;
      for (const q of twins(p)) {
        const was = t.px[q[1] * stride + q[0]], nv = alphaMode ? alphaSlot(t, was) : inked(t, was, v);
        const f0 = Math.floor(q[0] / img.w) * img.w;
        if (was === nv) continue;
        const todo: P[] = [q];
        while (todo.length) {
          const [x, y] = todo.pop()!;
          if (x < f0 || x >= f0 + img.w || y < 0 || y >= img.h || t.px[y * stride + x] !== was) continue;
          t.px[y * stride + x] = nv;
          todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
      }
      return changed();
    }
    canvas.setPointerCapture(e.pointerId);
    from = last = p;
    base = target.px.slice();
    set(target, p);
    paintPreview(target.name);
    img = target;
    redraw();
  });
  ghostDraws.add(drawSel);
  // Seen by a drag of the select tool from any canvas; the image it shows looked up again, as lifting may have made the game's copy.
  shownCanvases.push({ name: img.name, left, vw, h: img.h, canvas, redraw: () => { img = shownOf(sheetName)[img.name] ?? img; redraw(); drawSel(); } });
  const showGhost = (g: typeof ghostAt) => { ghostAt = g; for (const d of ghostDraws) d(); };
  canvas.addEventListener('pointerleave', () => { hover = null; showGhost(null); });
  canvas.addEventListener('pointermove', (e) => {
    const pt = at(e), f = Math.floor(pt[0] / img.w);
    if (brushed()) hover = pt;
    const r = canvas.getBoundingClientRect();
    showGhost({ at: [pt[0] - f * img.w - piv.x, pt[1] - piv.y], x: r.left + (f * img.w - left) * r.width / vw, y: r.top });
    // Stopped, the preview shows the frame under the pointer.
    if (!playing && f !== frame) showFrame(f);
    if (picking && from) {
      const p = at(e), g = picking.grab;
      if (g && floating) {
        // All the selected boxes move together, in every variant.
        if (p[0] === g[0] && p[1] === g[1]) return;
        for (const b of here()) Object.assign(b, { x: b.x + p[0] - g[0], y: b.y + p[1] - g[1] });
        picking.grab = p;
        relay();
        redrawShown();
      } else {
        // A box over every canvas the drag runs across, the part of it each one covers.
        const [x0, x1, y0, y1] = [Math.min(picking.sx, e.clientX), Math.max(picking.sx, e.clientX), Math.min(picking.sy, e.clientY), Math.max(picking.sy, e.clientY)];
        select(shownCanvases.flatMap((v) => {
          const r = v.canvas.getBoundingClientRect();
          if (r.right <= x0 || r.left > x1 || r.bottom <= y0 || r.top > y1) return [];
          const px = (cx: number, cy: number): P => [Math.max(v.left, Math.min(v.left + v.vw - 1, Math.floor((cx - r.left) / r.width * v.vw) + v.left)),
            Math.max(0, Math.min(v.h - 1, Math.floor((cy - r.top) / r.height * v.h)))];
          const [a, c] = [px(x0, y0), px(x1, y1)];
          return [{ of: keyOf(v.name), x: a[0], y: a[1], w: c[0] - a[0] + 1, h: c[1] - a[1] + 1 }];
        }));
        for (const d of ghostDraws) d();
      }
      return;
    }
    if (!from || !target || !base) return;
    const p = at(e);
    if (erasing || tool === 'draw' || tool === 'tone') { for (const q of lineCells(last, p)) set(target, q); last = p; }
    else { target.px.set(base); for (const q of tool === 'line' ? lineCells(from, p) : boxCells(from, p, tool === 'ellipse')) set(target, q); }
    redraw();
    paintPreview(target.name);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (picking) {
      const moved = !!picking.grab;
      // A click without a drag lets go of the selection.
      if (!moved && sel.length === 1 && sel[0].w === 1 && sel[0].h === 1 && from && at(e)[0] === from[0] && at(e)[1] === from[1]) select([]);
      picking = null;
      from = null;
      if (moved) changed(); else render();
      return;
    }
    if (from) { from = null; changed(); }
  });
  canvas.style.touchAction = 'none';
  wrap.append(canvas, grid, box);
  // Each frame named by the state it shows, where the frames are states (a face's eyes, brows, mouths).
  const names = frameNames(img);
  if (names) wrap.style.marginBottom = '34px';
  if (names) for (const f of fs) wrap.append(h('span', { class: 'imgview__frame', style: `left:calc(${((f * img.w - left) / vw) * 100}% + 3px);max-width:calc(${(img.w / vw) * 100}% - 6px)` }, names[f] ?? String(f)));
  return of === undefined ? wrap : h('div', { class: 'imgview__pane' }, wrap, Object.assign(h('button', { class: 'imgview__tag', 'data-image': img.name, title: L('Show this view on the character', 'Diese Ansicht an der Figur zeigen') }, of),
    { onclick: () => preview(shownOf(sheetName)[img.name] ?? img) }));
}
/** What each frame of an image shows, where its frames are states: the faces sheet's eyes, lashes, brows and mouths (base.ts). */
function frameNames(img: Img): readonly string[] | null {
  if (sheetName !== 'faces') return null;
  const kind = img.name.split('-')[0];
  return kind === 'eyes' ? EYE_STATES : kind === 'brows' ? BROW_STATES : kind === 'mouths' ? MOODS : kind === 'lashes' ? LASH_STATES : kind === 'talk' ? TALKS : null;
}
const MASK_TINT = '#e0332e';
/** The layer painted, of a layered image. */
let layer = 0;

// ---- the floating panels ----

const TONES = ['light', 'base', 'shade'] as const;
const toneName = (key: string, tone: (typeof TONES)[number]) => key + (tone === 'shade' ? '-' : tone === 'light' ? '+' : '');
/** The palette's name for a colour value (the first with it): sheets name colours by aliases the palette does not show. */
function paletteNameOf(hex: string): string | undefined {
  const pal = edit().palette;
  return ['white', 'black', ...TRIPLE_KEYS.flatMap((k) => [`${k}+`, k, `${k}-`])].find((n) => colorOfName(pal, n)?.toLowerCase() === hex.toLowerCase());
}
/** The ink's swatch in the palette, found by its value. */
const inkId = () => (clear ? 'clear' : paletteNameOf(hexOfColor(edit().palette, ink)) ?? ink.name ?? `#${ink.hex.toLowerCase()}`);
/** Takes an ink (null: transparent); a tool that does not paint turns back to drawing. */
export function pickInk(c: SheetColor | null): void {
  clear = !c;
  if (c) ink = c;
  if (tool === 'point' || tool === 'settings' || tool === 'tone') tool = 'draw';
  render();
}

/**
 * The palette, floating over the top of the canvas: the game palette's 64 (engine/core/palette.ts) in three rows, light, base
 * and shade: transparent, white and black first, then a column per triple. Every sheet shows the same palette, a character's the shadow colour too.
 */
export function palette(): Node {
  const e = edit();
  if (alphaMode) return swatchGrid(L('Alpha', 'Alpha'), ALPHAS.map((a) => ({ id: String(a), color: grey(a), words: `${Math.round(a / 2.55)}%` })), () => String(alphaInk), (id) => {
    alphaInk = +id;
    if (tool === 'point' || tool === 'settings' || tool === 'tone') tool = 'draw';
    render();
  }, 8, 7);
  const opt = (n: string): Option => ({ id: n, color: colorOfName(e.palette, n) ?? undefined, words: n });
  const CLEAR: Option = { id: 'clear', color: 'transparent', words: L('Transparent (E)', 'Transparent (E)') };
  const pick = (id: string) => pickInk(id === 'clear' ? null : { hex: colorOfName(e.palette, id) ?? '#ff00ff', name: id });
  const rows = [[CLEAR, ...TRIPLE_KEYS.map((k) => opt(`${k}+`))], [opt('white'), ...TRIPLE_KEYS.map((k) => opt(k))], [opt('black'), ...TRIPLE_KEYS.map((k) => opt(`${k}-`))]];
  // The colour of a cast shadow, on the sheets of a character's body and what it wears, and for brows and glasses.
  if ([SPRITES, CLOTHES, 'hair'].includes(sheetName) || (sheetName === 'faces' && /^(brows|glasses)-/.test(imageName))) rows.forEach((row, n) => row.push(n ? { id: `gap${n}` } : { ...opt('role.shadow'), words: L('Shadow: darkens what lies under it', 'Schatten: dunkelt ab, was darunter liegt') }));
  return swatchGrid(L('Colours', 'Farben'), rows.flat(), inkId, pick, rows[0].length, 7);
}

/** One tone lighter (+1) or darker (-1) of the ink's palette colour. */
function stepTone(step: 1 | -1): void {
  const c = !clear && toned(ink, step);
  if (c) pickInk(c);
}
/** A colour's name in the palette: its own first, as ramps share colours (skinB's base is wood's highlight), else by its value. */
const paletteName = (c: SheetColor) => (c.name && colorOfName(edit().palette, c.name) ? c.name : undefined) ?? paletteNameOf(hexOfColor(edit().palette, c).slice(0, 7));
/** A colour tinted with the ink: the ink's palette triple at the colour's own tone; null unless both lie in a triple (not white, black or free). */
function tintedBy(c: SheetColor, ink: SheetColor): SheetColor | null {
  const [a, b] = [paletteName(c), paletteName(ink)].map((n) => (n ? splitName(n) : null));
  if (!a || !b || !(TRIPLE_KEYS as readonly string[]).includes(a.key) || !(TRIPLE_KEYS as readonly string[]).includes(b.key)) return null;
  const n = toneName(b.key, a.tone), hex = colorOfName(edit().palette, n);
  return hex ? withAlpha({ hex, name: n }, alphaOf(c)) : null;
}
/** A colour one tone lighter (1) or darker (-1) in its palette triple; itself at the triple's end; null for colours without one (white, black, free colours). */
function toned(c: SheetColor, step: 1 | -1): SheetColor | null {
  const name = paletteName(c);
  if (!name) return null;
  const { key, tone } = splitName(name);
  const n = toneName(key, TONES[Math.max(0, Math.min(2, TONES.indexOf(tone) - step))]);
  const hex = colorOfName(edit().palette, n);
  return hex ? withAlpha({ hex, name: n }, alphaOf(c)) : null;
}
/** Where the pointer is over a pane, from its frame's pivot, and that frame's place on screen: marked in the frames of its row and column (they line up). */
let ghostAt: { at: P; x: number; y: number } | null = null;
const ghostDraws = new Set<() => void>();
const TINT = '#3a7bd5';
/** While the flip key (\) is held, the canvas shows the variant in place of the image. */
let flipped = false;

let tileSeed = 1;
/**
 * The image repeated as a texture is, beside the canvas and as tall: 4 across and stacked (twice when it is a wall's height,
 * else 4 times), each copy a frame by a hash of where it lies, as textures.ts picks variants. The dice deals them again.
 */
export function tiled(img: Img): Node {
  const across = 4, down = img.h >= 32 ? 2 : 4;
  const { canvas, ctx } = pixelCanvas(img.w * across, img.h * down, cellSize([img]) / down);
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    const f = img.frames > 1 ? Math.floor(h01(tileSeed, i, j) * img.frames) : 0;
    ctx.drawImage(thumb(img, 1, f), i * img.w, j * img.h);
  }
  return h('div', { class: 'imgview__tiled' }, canvas,
    img.frames > 1 ? pixelButton(L('Other variants', 'Andere Varianten'), { icon: 'dice' }, () => { tileSeed++; render(); }) : '');
}

// ---- the inspector ----

/** The kinds a sheet's images are, by their name's first part, which the game reads them by (base.ts faces, hair-sheet.ts, items.ts). */
const KINDS: Record<string, string[]> = { faces: [...FACE_KINDS], hair: ['hair', 'beard'], wear: ['sprite'], [CLOTHES]: ['top', 'bottom', 'shoes', 'hat'] };
/** Renames the open image's sprite: all its views and clips, each keeping its own end (`glasses-round-4` for `glasses-classic-4`). */
function rename(to: string) {
  to = to.trim().toLowerCase();
  const img = current();
  if (!img || owner()) return;
  // A name without its kind keeps the image's (`sunglasses` stays glasses: `glasses-sunglasses`), or the game no longer finds it.
  const kinds = KINDS[sheetName], kind = img.name.split('-')[0];
  if (kinds?.includes(kind) && !kinds.includes(to.split('-')[0])) to = `${kind}-${to}`;
  const { base, ends, members } = spriteOf(img.name), targets = namesUnder(to, ends);
  if (to === base) return;
  // A cloth set stays its slot and one word (garments.ts partOf).
  if (sheetName === CLOTHES && partOf(img.name) && to.split('-').length !== 2) return void (toast(L('A cloth set is named by its slot and one word: top-jacket', 'Ein Kleidungsset heißt nach seinem Platz und einem Wort: top-jacke')), render());
  if (!targets.every((t) => NAME.test(t) && (!shownOf(sheetName)[t] || members.includes(t)))) return void (toast(L('Names are lower case letters, digits, “-” and “.”, and unique in their sheet', 'Namen sind Kleinbuchstaben, Ziffern, „-“ und „.“, eindeutig im Blatt')), render());
  // The open image's place first: renaming below changes the images themselves (`own` gives the sheet's own image).
  const open = members.indexOf(img.name), mine = members.map((m) => own(shownOf(sheetName)[m])!);
  for (const m of members) delete edit().images[m];
  mine.forEach((i, k) => { i.name = targets[k]; edit().images[targets[k]] = i; });
  setImage(targets[open]);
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
  unselect();
  changed();
}
const usedSlots = (e: Edit) => new Set(Object.values(e.images).flatMap((i) => [...new Set(i.px)]));

/** What the chosen tool does with the image: the image's settings, the points to set, mirroring for the painting tools. */
function toolOptions(img: Img): Node[] {
  if (tool === 'settings') return settingsOptions(img);
  if (tool === 'point') {
    const names = [...new Set(['foot', 'fx', 'grip', ...Object.keys(img.points)])];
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
  if (tool === 'select') {
    const ps = here(), b = ps.find((p) => p.of === keyOf(imageName)) ?? ps[0];
    // Each a button of its own, greyed while it cannot act: most need a box, Paste something copied.
    const act = (words: [string, string], tip: [string, string], icon: string, run: () => void, off = !b) =>
      Object.assign(pixelButton(L(...tip), { icon, words: L(...words) }, run), { disabled: off });
    return [
      field({ words: L('Box', 'Feld') }, words(b ? `${b.x}, ${b.y}  ${b.w}×${b.h}${ps.length > 1 ? `  (${ps.length})` : ''}` : '—')),
      h('div', { class: 'urow', style: 'flex-wrap: wrap' },
        act(['Copy', 'Kopieren'], ['Copy (⌘C)', 'Kopieren (⌘C)'], 'copy', () => { copySel(); toClipboard(); }),
        act(['Cut', 'Ausschneiden'], ['Cut (⌘X)', 'Ausschneiden (⌘X)'], 'scissors', () => { copySel(); toClipboard(); fillSel(0); }),
        act(['Paste', 'Einfügen'], ['Paste (⌘V)', 'Einfügen (⌘V)'], 'plus', fromClipboard),
        act(['Clear', 'Leeren'], ['Clear (Delete)', 'Leeren (Entf)'], 'trash', () => fillSel(0)),
        act(['Fill', 'Füllen'], ['Fill with the colour', 'Mit der Farbe füllen'], 'bucket', () => fillSel(clear ? 0 : slotOf(edit(), ink))),
        act(['Flip', 'Spiegeln'], ['Flip left to right', 'Links und rechts tauschen'], 'flip', () => flipSel(true)),
        act(['Flip', 'Spiegeln'], ['Flip top to bottom', 'Oben und unten tauschen'], 'flipv', () => flipSel(false)),
        act(['Let go', 'Loslassen'], ['Let go (Esc)', 'Loslassen (Esc)'], 'close', deselect)),
      h('p', { class: 'opts__tip' }, L('Drag a box, across views too, then drag inside it to move its pixels, or use the arrow keys. ⌘A selects the whole image, ⌘D duplicates. A paste lands at the box, across images too; views copied together go into the same views.', 'Ein Feld aufziehen, auch über mehrere Ansichten, dann darin ziehen oder die Pfeiltasten nehmen, um seine Pixel zu verschieben. ⌘A wählt das ganze Bild, ⌘D verdoppelt. Eingefügt wird am Feld, auch in anderen Bildern; zusammen kopierte Ansichten in dieselben Ansichten.')),
    ];
  }
  return [
    ...(tool === 'tone' ? [
      field({ words: L('Make', 'Machen') }, h('span', { class: 'urow' },
        pixelButton(L('Brighten', 'Aufhellen'), { icon: 'sun', pressed: !darken }, () => { darken = false; render(); }),
        pixelButton(L('Darken', 'Abdunkeln'), { icon: 'moon', pressed: darken }, () => { darken = true; render(); }))),
      h('p', { class: 'opts__tip' }, L('Paint over pixels to move them one tone along their colour. Shift does the other.', 'Über Pixel malen, um sie einen Ton entlang ihrer Farbe zu verschieben. Mit Umschalt das Gegenteil.')),
    ] : []),
    field({ words: L('Mirror', 'Spiegeln') }, toggle(L('Paint both halves (M)', 'Beide Hälften malen (M)'), { icon: 'mirror', flat: true }, !!prefs.mirror, (on) => { prefs.mirror = on; keepPrefs(); render(); })),
    h('p', { class: 'opts__tip' }, L('Drag with the right button to erase, with any tool. Alt-click picks the colour of a pixel; [ and ] make it darker or lighter. Draw with ⌘ held to tint: pixels take the colour, keeping their brightness.', 'Mit der rechten Taste ziehen radiert, mit jedem Werkzeug. Alt-Klick nimmt die Farbe eines Pixels auf; [ und ] machen sie dunkler oder heller. Mit gehaltenem ⌘ malen färbt: Pixel nehmen die Farbe an und behalten ihre Helligkeit.')),
  ];
}

/** The Settings tool: the image's sheet, size, frames, speed, whether it glows, the sheet's unused colours, and its data. */
function settingsOptions(img: Img): Node[] {
  const e = edit();
  const mine = owner();
  // A tool's image keeps its frames (a prop's views).
  const sized = !GRID[sheetName];
  const rows: Node[] = [
    field({ words: L('Sheet', 'Blatt') }, words(`${sheetWords(sheetName)}${img.from === 'engine' ? L(' (engine)', ' (Engine)') : ''}`)),
    ...(sized ? [fields(
      numberField({ words: 'W' }, img.w, (v) => reshape(v, img.h, img.frames), { min: 1, max: 256, width: 26 }),
      numberField({ words: 'H' }, img.h, (v) => reshape(img.w, v, img.frames), { min: 1, max: 256, width: 26 }),
    )] : []),
    mine ? field({ words: L('Frames', 'Bilder') }, words(String(img.frames)))
      : numberField({ words: L('Frames', 'Bilder') }, img.frames, (v) => reshape(img.w, img.h, v), { min: 1, max: 32, width: 44 }),
    numberField({ words: 'FPS' }, img.fps, (v) => { own()!.fps = v; changed(); }, { min: 0, max: 30, width: 34 }),
    // A glowing image keeps its colours in the dark, as a flame (data `glow`).
    field({ words: L('Glows', 'Leuchtet') }, toggle(L('Keeps its colours at night, casts no shadow', 'Behält nachts seine Farben, wirft keinen Schatten'), { icon: 'sun', flat: true }, img.data.glow === true, (on) => {
      const data = own()!.data;
      if (on) data.glow = true;
      else delete data.glow;
      changed();
    })),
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
  if (mine) rows.push(h('p', { class: 'opts__tip' }, L(`${toolName(mine)} names this image and keeps its frames; paint it here.`, `${toolName(mine)} benennt dieses Bild und bestimmt seine Bilder; hier wird es gemalt.`)));
  const data = Object.entries(img.data).filter(([k]) => k !== 'glow' && k !== 'skirt').map(([k, v]) => typeof v === 'string' || typeof v === 'number'
    ? textField(k, String(v), () => {}, { done: (s) => { own()!.data[k] = typeof v === 'number' && s.trim() !== '' && !isNaN(+s) ? +s : s; changed(); }, width: 80 })
    : field({ words: k }, words(JSON.stringify(v))));
  if (data.length) rows.push(h('span', { class: 'opts__label' }, L('Data', 'Daten')), ...data);
  return rows;
}

function renderInspector(img: Img): void {
  const [, icon, en, de, key] = TOOL_LIST.find(([id]) => id === tool)!;
  layersPanel.replaceChildren(...layerRows(img));
  inspector.replaceChildren(h('div', { class: 'opts__head', title: L(en, de), 'data-key': key }, iconPicture(icon), label(caps(L(en, de)), C.ink, S)), ...toolOptions(img));
}
/** The facings' names, by facing number, for the tags over the paint areas. */
const VIEW_WORDS: [string, string][] = [['Front right', 'Vorne rechts'], ['Front left', 'Vorne links'], ['Back left', 'Hinten links'], ['Back right', 'Hinten rechts'], ['Front', 'Vorne'], ['Left', 'Links'], ['Back', 'Hinten'], ['Right', 'Rechts']];
/** A layer's name in the layers list. */
const LAYER_WORDS: Record<string, [string, string]> = { head: ['Head', 'Kopf'], tail: ['Tail', 'Zipfel'], hand: ['Hand', 'Hand'], foot: ['Foot', 'Fuß'], boot: ['Shaft', 'Schaft'], torso: ['Torso', 'Rumpf'], upperArm: ['Upper arm', 'Oberarm'], forearm: ['Forearm', 'Unterarm'], waist: ['Waist', 'Bund'], skirt: ['Below the hips', 'Unter der Hüfte'], hat: ['Hat', 'Hut'], thigh: ['Thigh', 'Oberschenkel'], shin: ['Shin', 'Unterschenkel'], front: ['Front', 'Vorne'], behind: ['Behind', 'Hinten'] };
/** A layer's name at length, where the short one leaves it unclear. */
const LAYER_TITLES: Record<string, [string, string]> = { front: ['Over the head', 'Über dem Kopf'], behind: ['Behind the body', 'Hinter dem Körper'] };
/**
 * An image's layers, front first as the game lays them in the open view (body-sprites.ts partsFrontFirst): a garment's parts (each
 * its own image, in the view open; a waist in the figure's frame) or a hairstyle's two frames. None for other images.
 */
function layersOf(img: Img): { id: string; img: Img; frame: number; on: boolean }[] {
  const part = sheetName === CLOTHES ? partOf(img.name) : null;
  if (part) return partsFrontFirst(setParts(part.set), figureOptions().type, Number(img.name.slice(-1)) as Facing).map((id) => ({ id, img: shownOf(sheetName)[partSibling(img.name, id, prefs.figure?.type?.frame ?? 'm')!], frame: 0, on: id === part.part })).filter((l) => l.img);
  // A skeleton's pieces (`thigh-skeleton-4`): each its own image, in the view open.
  const bone = sheetName === SPRITES ? img.name.match(/^([a-zA-Z]+)-skeleton-(\d)$/) : null;
  if (bone) return partsFrontFirst(SKELETON_PIECES, { ...figureOptions().type, build: SKELETON }, Number(bone[2]) as Facing).map((id) => ({ id, img: shownOf(sheetName)[`${id}-skeleton-${bone[2]}`], frame: 0, on: id === bone[1] })).filter((l) => l.img);
  if (layered(sheetName, img)) return ['front', 'behind'].map((id, frame) => ({ id, img, frame, on: frame === layer }));
  // A beard or a hairstyle with nothing behind the body: itself, one layer, so it can be hidden to see the body alone.
  return sheetName === 'hair' ? [{ id: 'front', img, frame: 0, on: true }] : [];
}
/** Paints into an image's n-th layer (keys 1, 2, 3…): opens that part, or that frame of a hairstyle. */
function pickLayer(n: number): boolean {
  const l = current() && layersOf(current()!)[n];
  if (!l) return false;
  openImage(l.img.name);
  layer = l.frame;
  keepPrefs();
  render();
  return true;
}
/**
 * The layers list: each layer's eye (shown on the canvas and the character, or not), name and picture, the one painted lit; the
 * body under them last. An image without layers lists only what it is drawn over (and its guides), where it has that.
 */
function layerRows(img: Img): Node[] {
  const ls = layersOf(img), hidden = new Set(prefs.hidden ?? []);
  const under = !ls.length && underlayOf(sheetName, img, shownOf(sheetName), prefs.figure?.type?.frame ?? 'm', prefs.hidden);
  if (!ls.length && !under) return [words(L('This image has no layers', 'Dieses Bild hat keine Ebenen'))];
  const show = (id: string) => (on: boolean) => { prefs.hidden = on ? [...hidden].filter((x) => x !== id) : [...hidden, id]; keepPrefs(); render(); };
  // An eye as a bare icon, open or closed, that shows or hides its layer.
  const eye = (title: string, on: boolean, set: (on: boolean) => void) =>
    Object.assign(h('button', { class: 'imgview__eye', title, 'aria-label': title, 'aria-pressed': String(on) }, iconPicture(on ? 'eye' : 'eyeClosed')), { onclick: (e: MouseEvent) => { e.stopPropagation(); set(!on); } });
  return [h('div', { class: 'imgview__layers' },
    ...ls.map((l, i) => {
      const t = cropped(l.img), pic = thumb(t, Math.max(1, Math.floor(60 / Math.max(t.w, t.h))), l.frame);
      const name = l.img.frames === 1 && sheetName === 'hair' ? (l.img.name.startsWith('beard-') ? L('Beard', 'Bart') : L('Hair', 'Haar')) : L(...(LAYER_WORDS[l.id] ?? [l.id, l.id]));
      // The whole row picks the layer, lit while it is the one painted; the eye only shows or hides it.
      const row = h('div', { class: `imgview__layer${l.on ? ' imgview__layer--on' : ''}`, role: 'button', tabindex: '0', 'aria-pressed': String(l.on), title: LAYER_TITLES[l.id] ? L(...LAYER_TITLES[l.id]) : name },
        eye(L(`Show ${name}`, `${name} zeigen`), !hidden.has(l.id), show(l.id)),
        h('div', { style: 'width:60px;height:60px;flex-shrink:0;display:flex;align-items:center;justify-content:center' }, pic),
        words(name));
      return Object.assign(row, { onclick: () => pickLayer(i), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickLayer(i); } } });
    }),
    h('div', { class: 'imgview__layer imgview__layer--fixed' },
      eye(L('Show what it is drawn over, and its guides', 'Zeigen, was darunter liegt, und Hilfslinien'), prefs.under !== false, (on) => { prefs.under = on; keepPrefs(); render(); }),
      h('div', { style: 'width:60px;flex-shrink:0' }), words(ls.length ? L('Body', 'Körper') : L('Underneath', 'Darunter'))))];
}

/**
 * Compare: a variant of the open image (its name with one part swapped) laid over the canvas tinted, in a window beside it, and
 * in place of it while the flip key (\) is held. The tint, the onion skin and the window are chosen here too.
 */
function compareTools(img: Img): Node | false {
  const all = variants(img.name, Object.keys(shownOf(sheetName)));
  if (!all.size) return false;
  const on = variantOf(img);
  const pick = (c: typeof prefs.compare) => { prefs.compare = c; keepPrefs(); render(); };
  return opener(L('Compare with a variant (hold \\ to flip to it)', 'Mit einer Variante vergleichen (\\ halten zum Umschalten)'), { icon: 'eye', pressed: !!on }, (close) => h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
    pixelButton(L('None', 'Keine'), { words: L('None', 'Keine'), lit: !on, flat: true }, () => { pick(null); close(); }),
    ...[...all].map(([at, names]) => h('div', { class: 'urow' }, ...names.map((n) => {
      const value = n.split('-')[at];
      return pixelButton(n, { words: value, lit: on?.name === n, flat: true }, () => { pick({ at, value }); close(); });
    }))),
    h('div', { class: 'urow' },
      toggle(L('Onion skin: the variant over the canvas, tinted', 'Zwiebelhaut: die Variante getönt über der Leinwand'), { icon: 'layers' }, prefs.onion !== false, (v) => { prefs.onion = v; keepPrefs(); render(); }),
      colorPicker(L('Tint of the onion skin', 'Tönung der Zwiebelhaut'), () => prefs.tint ?? TINT, (hex) => { prefs.tint = hex; keepPrefs(); renderCanvas(); }),
      toggle(L('The variant in a window', 'Die Variante in einem Fenster'), { icon: 'inspector' }, (prefs.window?.open ?? true), (v) => { prefs.window = { ...(prefs.window ?? { x: 12, y: 160 }), open: v }; keepPrefs(); render(); }))));
}

/** Beside: what is painted with the open image: one frame (None), all its frames, or its variants by one name part (weights, directions). */
function besideTools(img: Img): Node {
  // A kind this image has none of shows as Frames, the default.
  const has = (k: Beside) => besideAt(img.name, k) !== undefined;
  const on = prefs.beside === 'none' || (prefs.beside && prefs.beside in BESIDE && has(prefs.beside as Beside)) ? prefs.beside : null;
  const kind = (k: Beside) => (has(k) ? k : undefined);
  return opener(L('What lies beside it to paint', 'Was daneben gemalt wird'), { icon: 'sidebar', pressed: on !== null }, (close) => {
    // Every option always shows; one this image does not have is greyed.
    const option = (v: typeof on | undefined, words: string, tip: string) =>
      Object.assign(pixelButton(tip, { words, lit: v !== undefined && on === v, flat: true }, () => { prefs.beside = v; keepPrefs(); close(); render(); }), { disabled: v === undefined });
    return h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
      option('none', L('None', 'Keins'), L('Only the frame shown in the preview', 'Nur das Bild der Vorschau')),
      option(img.frames > 1 && !layered(sheetName, img) ? null : undefined, L('Frames', 'Bilder'), L('All its frames', 'Alle seine Bilder')),
      option(kind('weight'), L('Weight', 'Gewicht'), L('Every weight', 'Jedes Gewicht')),
      option(kind('direction'), L('Direction', 'Richtung'), L('Every direction', 'Jede Richtung')));
  });
}
const GUIDE = '#00a2ffcc';
const guidesOf = (): Guides => prefs.guides?.[sheetName] ?? { rows: [], cols: [] };
/**
 * The panes with a ruler at their top and left, numbered in pixels from each image's pivot. As in Photoshop, a drag from the
 * top ruler places a horizontal guide line through every pane and one from the left ruler a vertical line; a line's mark on
 * the other ruler is dragged to move it, and a line let go outside the canvas is taken away.
 */
function ruled(panes: HTMLElement, shown: { img: Img; el: HTMLElement }[], cell: number): HTMLElement {
  const topBar = h('canvas', { class: 'imgview__ruler imgview__ruler--top' }), left = h('canvas', { class: 'imgview__ruler imgview__ruler--left' });
  const line = h('div', { class: 'imgview__guide', hidden: '' });
  const out = h('div', { class: 'imgview__ruled' }, h('div'), topBar, left, panes, line);
  const canvasOf = (el: HTMLElement) => (el.querySelector('.imgview__canvas') ?? el) as HTMLElement;
  const box = (el: Element) => el.getBoundingClientRect();
  /** Where a row's top edge or a column's left edge of a pane lies, in the page's pixels. */
  const yOf = (p: { img: Img; el: HTMLElement }, r: number) => box(canvasOf(p.el)).top + (pivotOf(sheetName, p.img).y + r) * cell;
  const xOf = (p: { img: Img; el: HTMLElement }, c: number) => box(canvasOf(p.el)).left + (pivotOf(sheetName, p.img).x + c) * cell;
  const draw = () => {
    const g = guidesOf();
    for (const [bar, across] of [[topBar, true], [left, false]] as const) {
      const r = box(bar), ctx = bar.getContext('2d')!;
      bar.width = r.width; bar.height = r.height;
      ctx.fillStyle = '#f2e6c9'; ctx.fillRect(0, 0, r.width, r.height);
      ctx.fillStyle = '#261c1c'; ctx.font = '9px monospace'; ctx.textBaseline = 'top';
      // The pixel scale: each pane's own from its pivot, along the top and down the left (lined-up panes share theirs).
      // Along the top, every frame shown of each pane has its own.
      const scales = shown.flatMap((p) => {
        const piv = pivotOf(sheetName, p.img), step = p.img.w * cell, frames = Math.max(1, Math.round(box(canvasOf(p.el)).width / step));
        return across ? Array.from({ length: frames }, (_, f) => ({ at: (c: number) => xOf(p, c) + f * step - r.left, from: -piv.x, to: p.img.w - piv.x }))
          : [{ at: (n: number) => yOf(p, n) - r.top, from: -piv.y, to: p.img.h - piv.y }];
      });
      for (const sc of scales) for (let n = sc.from; n <= sc.to; n++) {
        // Every tenth pixel numbered, its tick across the whole ruler; the others all one short tick.
        const at = Math.round(sc.at(n)), big = n % 10 === 0, len = big ? (across ? r.height : r.width) : 3;
        if (across) ctx.fillRect(at, r.height - len, 1, len); else ctx.fillRect(r.width - len, at, len, 1);
        if (!big) continue;
        if (across) ctx.fillText(String(n), at + 2, 1);
        else { ctx.save(); ctx.translate(1, at + 2); ctx.rotate(Math.PI / 2); ctx.fillText(String(n), 0, -9); ctx.restore(); }
      }
      // The thick lines between frames and variants, as on the canvas, carried across the ruler.
      ctx.fillStyle = '#261c1c';
      const first = box(canvasOf(shown[0].el));
      for (const p of shown) {
        const c = box(canvasOf(p.el)), step = p.img.w * cell;
        if (across) for (let x = c.left; x < c.right - 1; x += step) { if (x > first.left + 1) ctx.fillRect(Math.round(x - r.left) - 1, 0, 2, r.height); }
        else if (c.top > first.top + 1) ctx.fillRect(0, Math.round(c.top - r.top) - 1, r.width, 2);
      }
      // The marks of the lines one moves from this ruler: vertical lines on the top one, horizontal on the left.
      ctx.fillStyle = '#00a2ff';
      if (across) for (const c of g.cols) for (const sc of scales) ctx.fillRect(Math.round(sc.at(c)) - 1, 0, 2, r.height);
      else for (const n of g.rows) for (const p of shown) ctx.fillRect(0, Math.round(yOf(p, n) - r.top) - 1, r.width, 2);
    }
  };
  requestAnimationFrame(draw);
  const at = (ev: PointerEvent, axis: 'rows' | 'cols') => {
    if (axis === 'rows') {
      const pane = shown.find((p) => ev.clientY < box(canvasOf(p.el)).bottom) ?? shown[shown.length - 1];
      return { n: Math.round((ev.clientY - box(canvasOf(pane.el)).top) / cell) - pivotOf(sheetName, pane.img).y, pane };
    }
    const pane = shown.find((p) => ev.clientX < box(canvasOf(p.el)).right) ?? shown[shown.length - 1];
    return { n: Math.round((ev.clientX - box(canvasOf(pane.el)).left) / cell) - pivotOf(sheetName, pane.img).x, pane };
  };
  /** A press on a ruler: on a mark it takes that line, anywhere else it starts a new line of the ruler's own kind. */
  const drag = (bar: HTMLElement, made: 'rows' | 'cols', marked: 'rows' | 'cols') => bar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const g = guidesOf(), hit = at(e, marked).n, axis = g[marked].includes(hit) ? marked : made;
    const list = axis === marked ? g[axis].filter((n) => n !== hit) : g[axis];
    let n = at(e, axis).n;
    const within = (ev: PointerEvent, el: Element, by: number) => { const r = box(el); return ev.clientX >= r.left - by && ev.clientX <= r.right + by && ev.clientY >= r.top - by && ev.clientY <= r.bottom + by; };
    const kept = (ev: PointerEvent) => within(ev, panes, 24) || within(ev, bar, 0);
    const show = (ev: PointerEvent) => {
      const a = at(ev, axis), o = box(out);
      n = a.n;
      line.hidden = false;
      line.classList.toggle('imgview__guide--off', !kept(ev));
      line.style.cssText = axis === 'rows' ? `left:0;right:0;top:${yOf(a.pane, n) - o.top - 1}px;height:2px` : `top:0;bottom:0;left:${xOf(a.pane, n) - o.left - 1}px;width:2px`;
    };
    bar.setPointerCapture(e.pointerId);
    show(e);
    const up = (ev: PointerEvent) => {
      bar.removeEventListener('pointermove', show);
      bar.removeEventListener('pointerup', up);
      line.hidden = true;
      // A press on the ruler that never reached the canvas places nothing.
      const placed = kept(ev) && !(axis === made && within(ev, bar, 0));
      prefs.guides = { ...prefs.guides, [sheetName]: { ...g, [axis]: placed ? [...new Set([...list, n])].sort((a, b) => a - b) : list } };
      keepPrefs();
      renderCanvas();
    };
    bar.addEventListener('pointermove', show);
    bar.addEventListener('pointerup', up);
  });
  drag(topBar, 'rows', 'cols');
  drag(left, 'cols', 'rows');
  return out;
}

let renderCanvas = () => {};
/** The image the library was last drawn for, and its drawing put off while painting. */
let listedFor = '', listSoon = 0;
export function render(painted = false): void {
  if (!current()) setImage(Object.keys(shownOf(sheetName)).sort()[0] ?? '');
  // A limb sprite the rig replaces opens as its rig piece.
  const piece = pieceFor(sheetName, imageName);
  if (piece) { openImage(piece); keepPrefs(); }
  // The selection belongs to the Select tool: another tool lets go of it.
  if (tool !== 'select') unselect();
  undo.look();
  renderBar();
  // The library is drawn while it shows, and again when its tab opens.
  // After a stroke its picture follows once the painting pauses, so the next stroke does not wait for it.
  clearTimeout(listSoon);
  const drawList = () => { if ((prefs.side ?? 'assets') === 'assets') list.redraw(); };
  if (painted && listedFor === keyOf(imageName)) listSoon = window.setTimeout(drawList, 250); else drawList();
  listedFor = keyOf(imageName);
  const img = current();
  if (!img) {
    inspector.replaceChildren(words(L('No image', 'Kein Bild')));
    scroller.replaceChildren(words(L('This sheet has no images yet', 'Dieses Blatt hat noch keine Bilder')));
    return;
  }
  // The ink stays while this sheet can paint it (a palette colour it does not hold yet joins it on the first stroke).
  const paintable = !ink.hex ? false : ink.name ? colorOfName(edit().palette, ink.name) !== null : edit().colors.some((c, i) => i && sameColor(c, ink));
  if (!paintable) ink = { ...(img.colors[1] ?? { hex: '#000000' }) };
  renderInspector(img);
  renderCanvas = () => {
    ghostDraws.clear();
    shownCanvases.length = 0;
    // In rows (directions) each row holds every clip of that direction, idle first.
    const rows = byRows(), groups = rows ? besides(current()!).map(withClips) : [besides(current()!)], lined = lineUp(groups.flat());
    let k = 0;
    const grid = groups.map((g) => g.map(() => lined[k++]));
    const all = lined, open = current()!, cell = cellSize(all);
    drawnCell = cell;
    // One frame each (variants, or None): the paused preview's, else the first.
    const only = (i: Img) => (layered(sheetName, i) ? layer : oneFrame(all) ? (playing ? 0 : frame % i.frames) : undefined);
    // Variants are one size with their pivots in one place (lineUp), so a guide line runs straight through them all.
    // Directions of one image (`thigh-slim-0` … `-7`) are tagged by the view they show, others by name.
    const stem = (n: string) => n.replace(/-[0-7]$/, ''), byView = all.every((i) => /-[0-7]$/.test(i.name) && stem(i.name) === stem(all[0].name));
    const byFace = sheetName === 'faces' && byView;
    const tagOf = (i: Img) => (byView ? L(...VIEW_WORDS[Number(i.name.slice(-1))]) : i.name);
    // A face's views by direction: a grid of the views across and the states (its frames) down, a frame per cell, the views tagged
    // over the first row and the states named at the left.
    const states = rows && byFace ? frameNames(open) : null;
    if (states) {
      const cells = states.flatMap((_, f) => all.map((i) => ({ img: i, el: canvasOf(i, cell, f ? undefined : tagOf(i), f) })));
      const panes = h('div', { class: 'imgview__facegrid', style: `grid-template-columns:auto repeat(${all.length}, auto)` },
        ...states.flatMap((st, f) => [h('span', { class: 'imgview__state' }, st), ...cells.slice(f * all.length, (f + 1) * all.length).map((c) => c.el)]));
      scroller.replaceChildren(h('div', { class: 'imgview__pair' }, ruled(panes, cells, cell)));
      const these = all.map((i) => i.name).sort().join();
      if (settledFor !== these) { settledFor = these; settle(); }
      return;
    }
    const shown = all.map((i) => ({ img: i, el: all.length > 1 ? canvasOf(i, cell, tagOf(i), only(i)) : canvasOf(open, cell, undefined, only(open)) }));
    const el = (i: Img) => shown.find((p) => p.img === i)!.el;
    const panes = all.length < 2 ? shown[0].el : rows ? h('div', { class: 'imgview__strip imgview__strip--rows' }, ...grid.map((g) => h('div', { class: 'imgview__row' }, ...g.map(el))))
      : h('div', { class: 'imgview__strip' }, ...shown.map((p) => p.el));
    scroller.replaceChildren(h('div', { class: 'imgview__pair' }, ruled(panes, shown, cell), prefs.tiled ? tiled(open) : ''));
    // Newly opened images start unpanned; painting on, or picking another of those shown, keeps the pan.
    const these = all.map((i) => i.name).sort().join();
    if (settledFor !== these) { settledFor = these; settle(); }
  };
  renderCanvas();
  paletteSlot.replaceChildren(palette());
  gizmo.el.hidden = !brushed();
  gizmo.draw();
  toolSlot.replaceChildren(...TOOL_LIST.map(([id, icon, en, de, key]) => pixelButton(L(en, de), { icon, flat: true, key, pressed: tool === id }, () => { tool = id; render(); })));
  preview(img);
  viewSlot.replaceChildren(viewTools(
    toggle(L('Grid', 'Raster'), { icon: 'grid' }, prefs.grid !== false, (on) => { prefs.grid = on; keepPrefs(); render(); }),
    toggle(L('Paint the alpha channel, in greys', 'Den Alphakanal malen, in Grautönen'), { icon: 'alpha' }, alphaMode, (on) => { alphaMode = on; render(); }),
    hasFigure && toggle(L('Preview on the character', 'Vorschau an der Figur'), { icon: 'person' }, prefs.figureWin !== false, (on) => { prefs.figureWin = on; keepPrefs(); render(); }),
    toggle(L('Mark the pointer\'s spot in its row and column', 'Die Stelle des Zeigers in Zeile und Spalte markieren'), { icon: 'pointer' }, prefs.ghost !== false, (on) => { prefs.ghost = on; keepPrefs(); render(); }),
    toggle(L('Preview repeated, as a texture', 'Vorschau wiederholt, als Textur'), { icon: 'wall' }, !!prefs.tiled, (on) => { prefs.tiled = on; keepPrefs(); render(); }),
    sheetName === SPRITES && isLimb(img.name) && toggle(L('Mask: paint or erase which pixels lie behind the body', 'Maske: malen oder löschen, welche Pixel hinter dem Körper liegen'), { icon: 'lower' }, isMask(img.name),
      (on) => { openImage(maskTwin(img.name, on)); keepPrefs(); render(); }),
    besideTools(img),
    !FIXED.has(sheetName) && opener(L('Empty room round the image to paint into', 'Leerer Rand um das Bild zum Hineinmalen'), { icon: 'trim' }, () =>
      numberField({ words: L('Room', 'Rand') }, roomOf(), (v) => { prefs.room = v; keepPrefs(); unselect(); makeRoom(); render(); }, { min: 0, max: 8, width: 34 })),
    compareTools(img),
    !!bonesOf(sheetName, img) && toggle(L("The limb's joints and bones", 'Gelenke und Knochen der Gliedmaße'), { icon: 'body' }, prefs.bones !== false, (on) => { prefs.bones = on; keepPrefs(); render(); }),
  ));
}
addEventListener('keyup', (e) => { if (e.key === '\\' && flipped) { flipped = false; renderCanvas(); } });
// Cmd/Ctrl+C, X, V as the browser's clipboard events (the keys are left to it): they carry the system clipboard, and an app's
// Edit menu (Electron, the Claude app's browser) sends them too.
const typing = (e: Event) => !!(e.target as HTMLElement).closest?.('input, textarea');
addEventListener('copy', (e) => { if (!typing(e) && here().length) { e.preventDefault(); copySel(); e.clipboardData?.setData('text/plain', clipText()); } });
addEventListener('cut', (e) => { if (!typing(e) && here().length) { e.preventDefault(); copySel(); e.clipboardData?.setData('text/plain', clipText()); fillSel(0); } });
addEventListener('paste', (e) => {
  if (typing(e)) return;
  if (takeCopy(e.clipboardData?.getData('text/plain') ?? '')) { e.preventDefault(); paste(); }
});
// The right button erases (canvasOf), so it opens no menu here, nor where such a drag ends outside.
let rightUp = -Infinity;
addEventListener('pointerup', (e) => { if (e.button === 2 && scroller.contains(e.target as Node)) rightUp = performance.now(); }, true);
addEventListener('contextmenu', (e) => { if (view.contains(e.target as Node) || performance.now() - rightUp < 200) e.preventDefault(); });
/** Whether the open image's layer is hidden, which locks it. */
const lockedNow = () => layersOf(current()!).some((l) => l.on && prefs.hidden?.includes(l.id));
const ARROWS: Record<string, P> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
// Space and, with a selection, the arrows: caught first, as buttons and the turning character (turnView) take them too.
addEventListener('keydown', (e) => {
  if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.umodal, .upop')) return;
  if (e.key === ' ' && (spaced || view.matches(':hover'))) { e.preventDefault(); e.stopPropagation(); if (!spaced) holdSpace(true); return; }
  const by = ARROWS[e.key];
  if (!by || !here().length) return;
  e.preventDefault();
  e.stopPropagation();
  if (!lockedNow()) nudge(...by, e.repeat);
}, true);
addEventListener('keyup', (e) => {
  if (e.key === ' ' && spaced) { e.preventDefault(); holdSpace(false); }
  if (ARROWS[e.key]) nudged();
}, true);
addEventListener('blur', () => { holdSpace(false); nudged(); });
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, textarea')) return;
  if (e.key === '\\') { if (!flipped && current() && variantOf(current()!)) { flipped = true; renderCanvas(); } return; }
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); (e.shiftKey ? undo.redo : undo.undo)(); return; }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (k === 'a' || k === 'd')) {
    e.preventDefault();
    if (!current() || lockedNow()) return;
    if (k === 'a') selectAll(); else duplicateSel();
    return;
  }
  if (here().length && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); fillSel(0); return; }
  if (here().length && e.key === 'Escape') { deselect(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = TOOL_LIST.find(([, , , , key]) => key.toLowerCase() === k);
  if (t) { tool = t[0]; render(); }
  else if (k === 'e') pickInk(null);
  else if (k === 'm') { prefs.mirror = !prefs.mirror; keepPrefs(); render(); }
  else if (/^[1-9]$/.test(e.key) && pickLayer(Number(e.key) - 1)) return;
  else if (e.key === '0') zoomToFit();
  else if (e.key === '+' || e.key === '=') zoomStep(1.25);
  else if (e.key === '-') zoomStep(1 / 1.25);
  else if (e.key === '[') stepTone(-1);
  else if (e.key === ']') stepTone(1);
  else if (e.key === ',') stepFrame(-1);
  else if (e.key === '.') stepFrame(1);
});
Object.assign(page, { render, preview, pickInk, selectTool: () => { tool = 'select'; } } satisfies typeof page);
render();
