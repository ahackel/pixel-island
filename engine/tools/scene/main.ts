// The page: its bar, what floats over the scene, and the parts put together.
import './style.css';
import { pixelButton, toggle } from '../../ui/components.ts';
import { download } from '../../engine/character/character.ts';
import { type Emote, EMOTES } from '../../engine/world/actor.ts';
import { refreshLinks, settingsOf } from '../../engine/world/scene.ts';
import { ocean } from '../../engine/world/ocean.ts';
import { h, nameTag, type Shortcut, topBar } from '../../shared/shell.ts';
import { currentLang } from '../../shared/lang.ts';
import { select } from './selection.ts';
import { deleteScene, importScene, openInGame, renameScene, sceneDialog } from './settings.ts';
import { cutSlot, showCut } from './cut.ts';
import { showStory, storyHere, storySlot } from './story.ts';
import { inspect, inspector } from './tool-options.ts';
import { rotate } from './input.ts';
import { dock, dockBox, gizmo, showGizmo, toolbar } from './dock.ts';
import { setAway, setHover } from './aim.ts';
import { fpsLine, frame } from './draw.ts';
import { sceneList, side } from './scene-list.ts';
import { askedAt, fileText, page, redraw, saver, sceneChanged, sceneNow, syncUndo, undoButtons, world } from './store.ts';
import { prefs, type Prefs, savePrefs } from './prefs.ts';
import { canvas, centerOn, fitCanvas, setZoom, stepZoom, viewport } from './view.ts';
import { actor, characterLook, drop, emote, held, herd, readRoster, startPlay, stopPlay } from './play.ts';
import { DESK, isDark, overlay } from './desk-view.ts';
import { openScenes, placeOnDesk, redo, undo } from './open.ts';
import { type Key, t } from './i18n.ts';

const barSlot = h('div', { style: 'display: contents' });
/** The scene's name in the bar: type to rename. */
const name = nameTag();
name.onRename((n) => { renameScene(n); render(); });
/** What the character can do in Play, as buttons floating over the scene: the emotes, or putting down what it holds. */
const actions = h('div', { class: 'actions' });
const EMOTE_ICONS: Record<Emote, string> = { wave: 'hand', use: 'hammer' };
const EMOTE_KEYS: Record<Emote, string> = { wave: 'E', use: 'F' };
function showActions(): void {
  actions.hidden = prefs.mode !== 'play';
  actions.replaceChildren(...(held
    ? [pixelButton(t('drop'), { icon: 'down', lit: true }, drop)]
    : EMOTES.map((e) => pixelButton(`${t(`emote.${e}` as Key)} (${EMOTE_KEYS[e]})`, { icon: EMOTE_ICONS[e] }, () => emote(e)))));
}
/** Switches the cave's even light, built in `mount` (hidden outside a cave). */
let brightToggle: HTMLElement | null = null;
/** Shows what the game's story puts at the markers (hidden in a scene of no story). */
let storyToggle: HTMLElement | null = null;

/** The options panel again, as the selection changed. */
function showOptions(): void {
  inspect();
}
/** The shortcuts of the mode, for the list. */
function sceneKeys(): Shortcut[] {
  const lines = (keys: string) => t(keys as Key).split('\n').map((l) => { const at = l.indexOf(': '); return { keys: l.slice(0, at), words: l.slice(at + 2) }; });
  return lines(prefs.mode === 'edit' ? 'shortcuts.edit' : 'shortcuts.play');
}

function set(change: Partial<Prefs>): void {
  const entering = change.mode === 'play' && prefs.mode !== 'play';
  Object.assign(prefs, change);
  select(null);
  savePrefs();
  if (entering) startPlay();
  if (prefs.mode === 'edit') {
    stopPlay();
  }
  setHover(null);
  setAway(null);
  redraw();
  render();
}

function render(): void {
  name.set(sceneNow().name, t('scene.first'));
  const other = prefs.mode === 'edit' ? 'play' : 'edit';
  const { bar, undo: u, redo: r, pops } = topBar({
    sidebar: true,
    inspector: true,
    tool: 'scene',
    about: [t('hint.edit'), t('hint.play')],
    name: name.el,
    more: [
      { label: t('scene.new'), icon: 'plus', run: () => sceneDialog() },
      { label: t('scene.export'), icon: 'download', run: () => download(`${sceneNow().name}.json`, fileText(sceneNow())) },
      { label: t('scene.import'), icon: 'upload', run: () => void importScene() },
      { label: t('scene.delete'), icon: 'trash', run: deleteScene, danger: true },
    ],
    status: h('span', { class: 'bar__status' }),
    undo,
    redo,
    // One button: it shows where it takes you, Play while editing and Edit while playing.
    // Alt-click on Play opens the scene in the game instead.
    extra: pixelButton(t(`mode.${other}`), { icon: other === 'play' ? 'play' : 'pencil', flat: true, lit: true }, (e) => (e.altKey && other === 'play' ? void openInGame() : set({ mode: other }))),
    saver,
    relabel: mount,
    keys: sceneKeys(),
  });
  barSlot.replaceChildren(bar, ...pops);
  sceneList.redraw();
  const editing = prefs.mode === 'edit';
  undoButtons(u, r);
  u!.hidden = r!.hidden = !editing;
  syncUndo();
  dockBox.hidden = !editing;
  dock.replaceChildren(...(editing ? toolbar() : []));
  inspector.panel.style.display = editing ? '' : 'none';
  inspect();
  showActions();
  if (brightToggle) brightToggle.hidden = !editing || !isDark(sceneNow());
  if (storyToggle) storyToggle.hidden = !editing || !storyHere();
  showCut();
  showStory();
  showGizmo();
  // While editing, the scene lies on the desk; in Play it is seen as in the game, with open sea (or a cave's dark) round it.
  world.alone = editing;
  viewport.style.background = editing ? DESK : settingsOf(sceneNow()).outside === 'void' ? '#000' : ocean.deep;
  redraw();
  fpsLine.hidden = !prefs.fps;
}

function mount(): void {
  document.documentElement.lang = currentLang();
  document.title = t('title');
  canvas.setAttribute('aria-label', t('view'));
  brightToggle = toggle(t('bright'), { icon: 'sun' }, prefs.bright, (bright) => set({ bright }));
  storyToggle = toggle(t('zoom.story'), { icon: 'person' }, prefs.story, (story) => set({ story }));
  viewport.replaceChildren(
    canvas,
    overlay.el,
    dockBox,
    gizmo,
    cutSlot,
    storySlot,
    h('div', { class: 'zoom' },
      pixelButton(t('zoom.in'), { icon: 'zoomin' }, () => stepZoom(1)),
      pixelButton(t('zoom.out'), { icon: 'zoomout' }, () => stepZoom(-1)),
      pixelButton(t('rotate.left'), { icon: 'turnleft' }, () => rotate(-1)),
      pixelButton(t('rotate.right'), { icon: 'turnright' }, () => rotate(1)),
      brightToggle,
      toggle(t('zoom.grid'), { icon: 'grid' }, prefs.grid, (grid) => set({ grid })),
      toggle(t('zoom.water'), { icon: 'water' }, prefs.water, (water) => set({ water })),
      toggle(t('zoom.colliders'), { icon: 'collider' }, prefs.colliders, (colliders) => set({ colliders })),
      toggle(t('zoom.markers'), { icon: 'pin' }, prefs.markers, (markers) => set({ markers })),
      storyToggle,
      toggle(t('zoom.fps'), { icon: 'gauge' }, prefs.fps, (fps) => set({ fps })),
      fpsLine,
    ),
    actions,
  );
  document.getElementById('scene')!.replaceChildren(
    h('div', { class: 'editor' },
      barSlot,
      h('div', { class: 'uworkspace' }, side.panel, viewport, inspector.panel),
    ),
  );
  render();
}

Object.assign(page, { render, showOptions, showCut, showActions, showList: () => sceneList.redraw(), set } satisfies typeof page);

// Every open scene has its place on the desk (scenes from before the desk get one).
for (const s of openScenes()) placeOnDesk(s);
mount();
// Characters saved in the wardrobe in another tab show up when coming back.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  // Animals and characters edited in their own tools change in the scene, too.
  if (refreshLinks(world.scene)) {
    herd?.poses.forEach((pose, k) => { pose.hops = world.scene.animals[k].animal.hops; });
    sceneChanged();
  }
  if (prefs.mode !== 'edit') {
    readRoster();
    actor?.setLook(characterLook());
  }
});
new ResizeObserver(fitCanvas).observe(viewport);
// The view's buttons keep clear of the tools, however many rows those take.
new ResizeObserver(() => viewport.style.setProperty('--dock', `${dockBox.offsetHeight}px`)).observe(dockBox);
setZoom(Math.max(2, Math.min(5, Math.floor(window.innerWidth / 360))));
centerOn(world.toView(askedAt ?? sceneNow().spawn));
if (prefs.mode === 'play') {
  startPlay();
  render();
}
requestAnimationFrame(frame);
document.body.dataset.ready = '1';
