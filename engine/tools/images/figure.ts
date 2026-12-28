// The open image seen on a character and played: the preview windows and who the character is.
import { L } from '../../shared/lang.ts';
import { label, pixelCanvas } from '../../shared/pixel-ui.ts';
import { h } from '../../shared/shell.ts';
import { CLIP_IDS, CLIPS, type ClipId } from '../../engine/animals/animal.ts';
import { AUTHORED } from '../../engine/core/poses.ts';
import { ACCENT_KEY, BOOT_ANKLE, CLOTHES, PART_KEY, partOf, partSibling, setSlot, SLEEVE_SHORT } from '../../engine/character/garments.ts';
import { CLOTH_KEYS } from '../../engine/character/catalog.ts';
import { type BodyType, DEFAULT_TYPE } from '../../engine/character/body-sprites.ts';
import { HAIR_COLORS } from '../../engine/character/character.ts';
import { cropped, type Img } from '../../engine/core/images.ts';
import { caps, choice, field, fields, pixelButton, turnView } from '../../ui/components.ts';
import { C, S } from '../../ui/theme.ts';
import { PALETTE, type PaletteKey, SKIN_KEYS } from '../../engine/core/palette.ts';
import { BODY_WINDOW, BUILDS, type Facing, turnFacing } from '../../engine/core/puppet.ts';
import { EYE_COLORS, NOSES } from '../../engine/character/base.ts';
import { FIXED, imageName, keepPrefs, openImage, page, prefs, rigged, sheetName, shownOf } from './sheets.ts';
import { figureCanvas, OVERHEAD, thumb, words } from './pictures.ts';
import { animalClip, imageInClip } from './animal-figure.ts';
import { isClip, partWhere, variants } from './names.ts';
import { variantOf } from './sprites.ts';
import { bonesOf, figureOf, type FigureOptions } from './underlay.ts';

/** The variant over the canvas, in a box that can be dragged and folded: the whole character for a body part, else the image. */
export const win = h('div', { class: 'ubox imgview__win' });
/** The character the open sprite is seen on, in a window at the view's lower left. */
export const figureWin = h('div', { class: 'imgview__win imgview__figwin' });
export const figurePanel = h('div', { class: 'opts__body' });

export let playing = true;
/** The preview's frame, kept across images so a view opened from the row shows the same frame. */
export let frame = 0;
let timer = 0;
/** How many frames the preview plays: the image's, or the clip's under a body part. */
let frames = 1;
/** Shows a frame of the paused preview. */
export function showFrame(f: number): void {
  frame = f;
  showFigure();
}
/** Pauses and shows the frame `by` before or after the preview's. */
export function stepFrame(by: number): void {
  if (frames < 2) return;
  playing = false;
  frame = (frame + by + frames) % frames;
  page.render();
}
/** Screen pixels a pixel of the character in its window. */
const FIGURE_SCALE = 8;
/** How wide the character's window is. */
export const FIGURE_W = BODY_WINDOW.w * FIGURE_SCALE;
/** Who the character is, as chosen in the left panel's preview. */
export const figureOptions = (): FigureOptions => ({ type: { ...DEFAULT_TYPE, ...prefs.figure?.type }, skin: prefs.figure?.skin ?? 'skinB', hair: prefs.figure?.hair ?? 'hairBrown', clip: prefs.figure?.clip, cloth: prefs.figure?.cloth, accent: prefs.figure?.accent, length: prefs.figure?.length, eyes: prefs.figure?.eyes, hidden: prefs.hidden });
function setFigure(change: NonNullable<typeof prefs.figure>): void {
  prefs.figure = { ...prefs.figure, ...change, type: { ...prefs.figure?.type, ...change.type } };
  // A waist painted for one frame follows to the other's.
  const part = sheetName === CLOTHES ? partOf(imageName) : null, frame = change.type?.frame;
  if (part && frame && /-[mf]-\d$/.test(imageName)) openImage(partSibling(imageName, part.part, frame)!);
  keepPrefs();
  page.render();
}
/** The choices of who the character is: skin and hair colour, build, frame, head and nose. */
function figureControls(): Node[] {
  if (sheetName === 'animals') return [fields(...clipField())];
  const o = figureOptions();
  const pick = <K extends keyof BodyType>(k: K, words: string, options: { id: string; words: string }[]) =>
    field({ words }, choice(words, options, () => o.type[k], (id) => setFigure({ type: { [k]: id } }), 'list'));
  return [
    choice(L('Skin', 'Haut'), SKIN_KEYS.map((k) => ({ id: k, color: PALETTE[k].base })), () => o.skin, (k) => setFigure({ skin: k as PaletteKey }), 'colors'),
    choice(L('Hair colour', 'Haarfarbe'), HAIR_COLORS.map((k) => ({ id: k, color: PALETTE[k].base })), () => o.hair, (k) => setFigure({ hair: k as PaletteKey }), 'colors'),
    // A face: its eyes in a colour of the character screen's (ink by default).
    ...(sheetName === 'faces' ? [choice(L('Eye colour', 'Augenfarbe'), (['ink', ...EYE_COLORS.filter((c) => c)] as PaletteKey[]).map((k) => ({ id: k, color: PALETTE[k].base })),
      () => o.eyes ?? 'ink', (k) => setFigure({ eyes: k as PaletteKey }), 'colors')] : []),
    // A garment set: worn in a colour of the character screen's, and as long as asked.
    ...(sheetName === CLOTHES && partOf(imageName) ? [
      choice(L('Garment colour', 'Kleiderfarbe'), [PART_KEY as PaletteKey, ...CLOTH_KEYS.filter((k) => k !== PART_KEY)].map((k) => ({ id: k, color: PALETTE[k].base })), () => o.cloth ?? PART_KEY, (k) => setFigure({ cloth: k as PaletteKey }), 'colors'),
      // The trim, painted in its own colour (garments.ts ACCENT_KEY), shown in it by default so it stands out.
      choice(L('Accent colour', 'Akzentfarbe'), [ACCENT_KEY as PaletteKey, ...CLOTH_KEYS.filter((k) => k !== ACCENT_KEY)].map((k) => ({ id: k, color: PALETTE[k].base })), () => o.accent ?? ACCENT_KEY, (k) => setFigure({ accent: k as PaletteKey }), 'colors'),
      ...(() => {
        const slot = setSlot(partOf(imageName)!.set), top = slot === 'top';
        const words = top ? L('Sleeves', 'Ärmel') : slot === 'shoes' ? L('Height', 'Höhe') : L('Length', 'Länge');
        if (slot === 'hat') return [];
        const lengths = slot === 'shoes' ? [{ id: '0', words: L('Shoe', 'Schuh') }, { id: String(BOOT_ANKLE), words: L('Ankle', 'Knöchel') }, { id: '1', words: L('Knee', 'Knie') }] : top ? [{ id: '0', words: L('None', 'Keine') }, { id: String(SLEEVE_SHORT), words: L('Short', 'Kurz') }, { id: '1', words: L('Long', 'Lang') }]
          : [{ id: '0.3', words: L('Short', 'Kurz') }, { id: '0.6', words: L('Medium', 'Mittel') }, { id: '1', words: L('Long', 'Lang') }];
        return [fields(field({ words }, choice(words, lengths, () => String(o.length ?? 1), (id) => setFigure({ length: Number(id) }), 'list')))];
      })(),
    ] : []),
    fields(
      field({ words: L('Gender', 'Geschlecht') }, choice(L('Gender', 'Geschlecht'), [{ id: 'm', icon: 'male' }, { id: 'f', icon: 'female' }], () => o.type.frame, (id) => setFigure({ type: { frame: id as 'm' | 'f' } }), 'buttons')),
      pick('build', L('Build', 'Statur'), BUILDS.map((b) => ({ id: b.id, words: ({ thin: L('Very slim', 'Sehr schlank'), slim: L('Slim', 'Schlank'), sturdy: L('Sturdy', 'Kräftig') } as Record<string, string>)[b.id] ?? b.label }))),
      pick('nose', L('Nose', 'Nase'), NOSES.map((id) => ({ id, words: { small: L('Small', 'Klein'), long: L('Long', 'Lang'), thick: L('Thick', 'Dick') }[id] }))),
      ...clipField(),
    ),
  ];
}
/** For a sprite painted per clip (`legs-sturdy-0-walk`), which clip's image is open (the library lists only one of them), and play or stop. */
function clipField(): Node[] {
  const all = variants(imageName, Object.keys(shownOf(sheetName))), at = partWhere(imageName, all, isClip);
  const play = frames > 1 ? pixelButton(playing ? L('Stop', 'Anhalten') : L('Play', 'Abspielen'), { icon: playing ? 'pause' : 'play' }, () => { playing = !playing; page.render(); }) : '';
  // An animal's sprite in any clip; one drawn from other images opens the one it uses.
  const seen = sheetName === 'animals' && animalClip(imageName, shownOf(sheetName), prefs.figure?.clip);
  if (seen) {
    const words = L('Animation', 'Animation');
    const pick = choice(words, CLIP_IDS.map((id) => ({ id, words: CLIPS[id].name })), () => seen,
      (id) => { frame = 0; openImage(imageInClip(imageName, shownOf(sheetName), id as ClipId)); setFigure({ clip: id }); }, 'list');
    return [h('div', { class: 'ufield' }, h('div', { style: 'justify-self:start' }, play), pick)];
  }
  // A rig piece or garment moves in any clip: the one chosen, standing clips only.
  if (rigged(sheetName, imageName)) {
    const words = L('Animation', 'Animation'), clips = Object.keys(AUTHORED).filter((k) => !AUTHORED[k].frames[0].lie);
    const pick = choice(words, clips.map((id) => ({ id, words: AUTHORED[id].name })), () => (prefs.figure?.clip && clips.includes(prefs.figure.clip) ? prefs.figure.clip : 'walk'),
      (id) => { frame = 0; setFigure({ clip: id }); }, 'list');
    return [play ? h('div', { class: 'ufield' }, h('div', { style: 'justify-self:start' }, play), pick) : field({ words }, pick)];
  }
  if (at === undefined) return play ? [field({ words: L('Animation', 'Animation') }, play)] : [];
  const swap = (v: string) => imageName.split('-').map((p, i) => (i === at ? v : p)).join('-');
  const clips = [imageName, ...all.get(at)!].map((n) => n.split('-')[at]).sort();
  const words = L('Animation', 'Animation');
  const pick = choice(words, clips.map((id) => ({ id, words: AUTHORED[Object.keys(AUTHORED).find((k) => k.toLowerCase() === id)!].name })),
    () => imageName.split('-')[at], (id) => { openImage(swap(id)); keepPrefs(); page.render(); }, 'list');
  // Play or stop stands in the name's place: the panel is too narrow for name, clip and button side by side.
  return [play ? h('div', { class: 'ufield' }, h('div', { style: 'justify-self:start' }, play), pick) : field({ words }, pick)];
}
/**
 * The character the open sprite is seen on, under the canvas: turned by a sideways drag, its arrows or the arrow keys; a click
 * (not a drag) opens the image painted for the facing shown.
 */
const figureStage = h('div', { class: 'imgview__figure' });
// The picture is redrawn every frame inside this.
const figureHolder = h('div', { style: 'position:relative;line-height:0' });
let figureFacing: { of: string; facing: Facing } | null = null;
let showFigure = () => {};
let figureOpens: string | undefined;
/** Whether the open image is seen on a character (its preview window can be shown). */
export let hasFigure = false;
// Turned by a drag or the arrow keys; no arrow buttons, so the window keeps out of the way.
turnView(figureStage, (step) => {
  if (!figureFacing) return;
  figureFacing.facing = turnFacing(figureFacing.facing, step);
  showFigure();
}, { left: L('Turn left', 'Nach links drehen'), right: L('Turn right', 'Nach rechts drehen') });
let figureDown = 0;
figureStage.addEventListener('pointerdown', (e) => { figureDown = e.clientX; });
figureStage.addEventListener('click', (e) => {
  if (Math.abs(e.clientX - figureDown) > 4 || (e.target as HTMLElement).closest('button') || !figureOpens) return;
  openImage(figureOpens);
  keepPrefs();
  page.render();
});
/** Plays an image in the left panel's character and in the variant window. */
export function preview(img: Img): void {
  const tight = FIXED.has(sheetName) ? img : cropped(img);
  const scale = Math.max(2, Math.min(8, Math.floor(96 / Math.max(tight.w, tight.h))));
  const fig = figureOf(sheetName, img, shownOf(sheetName), figureOptions());
  hasFigure = !!fig;
  frames = Math.max(img.frames, fig?.frames ?? 1);
  frame %= frames;
  // The figure starts in the open image's facing and keeps a turn while that image stays open.
  if (fig && figureFacing?.of !== img.name) { figureFacing = { of: img.name, facing: fig.facing }; }
  const show = () => {
    figureWin.hidden = !fig || prefs.figureWin === false;
    // The controls are built while their tab shows (main.ts showSide draws them as it opens).
    const controls = prefs.side === 'figure';
    if (!fig) return void (controls && figurePanel.replaceChildren(words(L('This image is not worn by a character', 'Dieses Bild trägt keine Figur'))));
    if (controls) figurePanel.replaceChildren(...figureControls());
    figureWin.replaceChildren(figureStage);
    showFigure = () => {
      const f = figureFacing!.facing;
      const { canvas } = figureCanvas(fig, f, frame, FIGURE_SCALE, fig.picture(f, frame));
      const name = fig.nameOf(f), k = FIGURE_SCALE;
      // In the open image's own facing, a frame round where a body part lies, just outside its pixels.
      const b = f === fig.facing && fig.box?.(frame);
      const mark = b ? h('div', { style: `position:absolute;pointer-events:none;outline:1px solid ${C.ink};left:${b.x * k}px;top:${(b.y + OVERHEAD) * k}px;width:${b.w * k}px;height:${b.h * k}px` }) : '';
      figureOpens = name !== imageName ? name : undefined;
      // The paint area of the view the character shows has its tag lit.
      for (const t of document.querySelectorAll<HTMLElement>('.imgview__tag')) t.classList.toggle('imgview__tag--shown', t.dataset.image === name);
      canvas.style.cursor = figureOpens ? 'pointer' : 'ew-resize';
      canvas.title = L('Drag sideways to turn; click to paint the view shown', 'Seitwärts ziehen zum Drehen; klicken, um die gezeigte Ansicht zu malen');
      // The limbs' bones over the figure while the paint area shows the open image's.
      const bones = prefs.bones !== false && bonesOf(sheetName, img) ? fig.bones?.(f, frame) ?? [] : [];
      const over = bones.length ? pixelCanvas(BODY_WINDOW.w * k, BODY_WINDOW.h * k, 1) : null;
      if (over) {
        over.canvas.style.cssText += `;position:absolute;left:0;top:${OVERHEAD * k}px;pointer-events:none`;
        const g = over.ctx;
        g.lineWidth = 2;
        for (const b of bones) {
          g.strokeStyle = g.fillStyle = b.color;
          g.beginPath(); g.moveTo(b.x0 * k, b.y0 * k); g.lineTo(b.x1 * k, b.y1 * k); g.stroke();
          for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y1]]) { g.beginPath(); g.arc(x * k, y * k, Math.max(1.5, k / 4), 0, 2 * Math.PI); g.fill(); }
        }
      }
      figureHolder.replaceChildren(canvas, over?.canvas ?? '', mark);
      if (figureHolder.parentNode !== figureStage) figureStage.replaceChildren(figureHolder);
    };
    showFigure();
  };
  const showWindow = () => {
    const v = variantOf(img), w = prefs.window ?? { x: 12, y: 160, open: true };
    win.hidden = !v;
    if (!v) return;
    const r = figureOf(sheetName, v, shownOf(sheetName), figureOptions());
    const canvas = r ? figureCanvas(r, r.facing, frame % r.frames, 3).canvas : thumb(v, scale, frame % v.frames);
    canvas.title = L('Alt-click picks a colour', 'Alt-Klick nimmt eine Farbe');
    canvas.addEventListener('pointerdown', (e) => {
      if (!e.altKey) return;
      const [x, y] = [e.offsetX / canvas.clientWidth * canvas.width, e.offsetY / canvas.clientHeight * canvas.height].map(Math.floor);
      const [r0, g0, b0, a] = canvas.getContext('2d')!.getImageData(x, y, 1, 1).data;
      if (a) page.pickInk({ hex: `#${[r0, g0, b0].map((n) => n.toString(16).padStart(2, '0')).join('')}` });
    });
    const grip = h('div', { class: 'imgview__grip' }, label(caps(v.name), C.ink, S),
      pixelButton(w.open ? L('Fold', 'Einklappen') : L('Unfold', 'Ausklappen'), { icon: w.open ? 'up' : 'down', flat: true }, () => { prefs.window = { ...w, open: !w.open }; keepPrefs(); showWindow(); }));
    grip.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      const x0 = e.clientX - w.x, y0 = e.clientY - w.y;
      grip.setPointerCapture(e.pointerId);
      grip.onpointermove = (m) => { w.x = m.clientX - x0; w.y = m.clientY - y0; win.style.left = `${w.x}px`; win.style.top = `${w.y}px`; };
      grip.onpointerup = () => { grip.onpointermove = null; prefs.window = w; keepPrefs(); };
    });
    win.style.left = `${w.x}px`;
    win.style.top = `${w.y}px`;
    win.replaceChildren(grip, w.open ? h('div', { style: 'padding:8px;line-height:0' }, canvas) : '');
  };
  show();
  showWindow();
  clearInterval(timer);
  if (frames > 1 && playing) timer = window.setInterval(() => { frame = (frame + 1) % frames; if (fig && prefs.figureWin !== false) showFigure(); showWindow(); }, 1000 / Math.max(1, (img.fps || 4) * (fig && fig.frames > 1 && fig.rate ? fig.rate / AUTHORED.walk.rate : 1)) / (fig?.steps ?? 1));
}
