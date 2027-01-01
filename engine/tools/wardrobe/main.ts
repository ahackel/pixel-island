// The wardrobe tool: the game's own wardrobe (engine/character/wardrobe.ts) with everything there is and a part for how someone
// is shown, and around it the tools' bar: the characters kept in the project, undo, and a link to the faces in the image editor.
import { confirmDialog, library, pixelButton, sidePanel, type Library } from '../../ui/components.ts';
import { MOODS } from '../../engine/character/base.ts';
import { contentHistory, contentSaver } from '../../engine/core/content.ts';
import { CATALOG, entryById } from '../../engine/character/catalog.ts';
import { characterFile, defaultState, download, lookOf, newId, pickCharacter, pickedCharacter, pickFile, readCharacterFile, ROSTER_KEY, saveRoster, loadRoster, type Saved, type State } from '../../engine/character/character.ts';
import { rollOutfit, SHOP_FILE } from '../../engine/character/outfit.ts';
import type { Group, Part, Thing } from '../../engine/character/parts.ts';
import { CROPS, IDLE, type Playing } from '../../engine/character/pictures.ts';
import { characterWardrobe, type Wardrobe } from '../../engine/character/wardrobe.ts';
import { AUTHORED, STAND } from '../../engine/core/poses.ts';
import { BODY_WINDOW } from '../../engine/core/puppet.ts';
import { drawBody } from '../../engine/character/body-sprites.ts';
import { h, NAMES, nameTag, pick, word } from '../../shared/shell.ts';
import { editorPage, type BarParts } from '../../shared/page.ts';
import { leaveTo } from '../../shared/autosave.ts';
import { LANGS } from '../../shared/lang.ts';
import { fitWhole, paintSprite, pictureCache } from '../../shared/pixels.ts';
import { itemName, missingItemNames, t, type Key } from './i18n.ts';
import { toolHref } from '../../shared/tools.ts';
import './wardrobe.css';

// ------------------------------------------------------------------ state

/** The characters saved in the project (characters.json), shared with the scene editor. */
let roster = loadRoster();
/** Who is in the middle: one of them, or a stranger, whom no file holds until they are changed or named. */
let chosen: Saved | null = roster.find((c) => c.id === pickedCharacter()) ?? roster[0] ?? null;
/** What the chosen one does. Not theirs, so it is neither kept nor undone. */
const playing: Playing = { ...IDLE };
let message = '';
let wardrobe: Wardrobe | null = null;
let shelf: Library | undefined;
const current = () => roster.find((c) => c.id === chosen?.id);

const undo = contentHistory([ROSTER_KEY, SHOP_FILE], () => ({ id: chosen?.id ?? null }), (view) => {
  roster = loadRoster();
  show(view.id);
});

function choose(who: Saved | null): void {
  chosen = who;
  pickCharacter(current()?.id ?? null);
}
/** Shows the roster as it is now, with someone in the middle. */
function show(id: string | null): void {
  choose(roster.find((c) => c.id === id) ?? null);
  wardrobe?.show(roster, id);
  render();
}
/** Keeps the roster after a change made here. */
function store(id: string | null, note = ''): void {
  saveRoster(roster);
  message = note;
  show(id);
  undo.commit();
  page.syncUndo();
}
function add(name: string, state: State, note = ''): void {
  const saved: Saved = { id: newId(), name: name.slice(0, 40), state: structuredClone(state) };
  roster.push(saved);
  store(saved.id, note);
}

// ------------------------------------------------------------------ the characters

function newThing(): void {
  const state = defaultState();
  rollOutfit(state);
  add(pick(NAMES), state);
}
/** Renames the chosen one, or keeps a stranger under that name. */
function renameThing(name: string): void {
  if (!chosen || current()?.name === name) return;
  const named = { ...chosen, name: name.slice(0, 40) };
  roster = current() ? roster.map((c) => (c.id === named.id ? named : c)) : [...roster, named];
  store(named.id);
}
async function deleteThing(): Promise<void> {
  const saved = current();
  if (!saved || saved.story || !(await confirmDialog(t('saved.confirmDelete', { name: saved.name })))) return;
  const at = roster.indexOf(saved);
  roster = roster.filter((c) => c !== saved);
  store((roster[at] ?? roster[at - 1])?.id ?? null);
}
async function importThing(): Promise<void> {
  let saved: Saved;
  try {
    saved = readCharacterFile(await pickFile());
  } catch {
    message = t('saved.badFile');
    return render();
  }
  add(saved.name, saved.state, t('saved.imported', { name: saved.name }));
}

const thumbs = pictureCache('thumb');
const thumbOf = (source: State) => thumbs.of(JSON.stringify(source), () => {
  const canvas = h('canvas', { class: 'thumb', width: String(BODY_WINDOW.w), height: String(BODY_WINDOW.h) });
  paintSprite(canvas, drawBody(lookOf(source), STAND, 0), BODY_WINDOW);
  return fitWhole(canvas, 52, 4);
});

// ------------------------------------------------------------------ interface

const name = nameTag();
name.onRename((value) => renameThing(value));
// My things at the left, as in every editor.
const shelfSide = sidePanel('left', 'pixel-wardrobe-left', 240);

/** What the header shows. */
function bar(): BarParts {
  const saved = current(), shown = chosen;
  return {
    name: name.el,
    about: [t('lede'), t('foot.items', { count: CATALOG.length }), t('foot.rules')],
    more: [
      { label: t('saved.new'), icon: 'plus', run: newThing },
      { label: saved ? t('saved.copy') : t('saved.keep'), icon: 'copy', run: () => { if (saved) add(t('saved.copyOf', { name: saved.name }), saved.state); else if (shown) renameThing(shown.name); }, disabled: !shown },
      { label: t('saved.export'), icon: 'download', run: () => { if (shown) download(`${shown.name}.json`, characterFile(shown)); }, disabled: !shown },
      { label: t('saved.import'), icon: 'upload', run: () => void importThing() },
      { label: t('saved.delete'), icon: 'trash', run: deleteThing, danger: true, disabled: !saved || saved.story },
    ],
    message,
    // The eyes, mouths and brows are painted in the image editor, on its faces sheet.
    extra: pixelButton(t('shapes'), { icon: 'face', flat: true }, () => void leaveTo(`${toolHref('images')}#faces`)),
  };
}

/** Mood, and how the preview shows them. */
function actingPart(): Part {
  /** One field of `playing`. */
  const shown = <K extends keyof Playing>(key: K, title: Key, values: readonly Playing[K][], nameOf: (v: Playing[K]) => string): Group =>
    ({ name: t(title), things: values.map((v): Thing => ({ id: `${key}-${v}`, name: nameOf(v), act: { [key]: v }, set: () => { playing[key] = v; }, on: () => playing[key] === v })) });
  return {
    id: 'acting', icon: 'eye', name: t('preview'), crop: CROPS.whole, paints: () => [],
    groups: () => [
      { name: t('mood'), crop: CROPS.face, things: MOODS.map((v) => ({ id: `mood-${v}`, name: t(`mood.${v}` as Key), set: (s) => { s.mood = v; }, on: (s) => s.mood === v })) },
      shown('clip', 'action', Object.keys(AUTHORED), (v) => t(`clip.${v}` as Key)),
      { ...shown('look', 'gaze', [-1, 0, 1], (v) => t(`gaze.${v}` as Key)), crop: CROPS.hair },
      { ...shown('aside', 'gaze.aside', [false, true], (v) => t(v ? 'gaze.aside' : 'none')), crop: CROPS.eyes, near: true },
    ],
  };
}

function render(): void {
  page.renderBar();
  shelf?.redraw();
  name.set(current()?.name ?? '', t('saved.none'));
}

/** Builds the page. Called again when the language changes, since every label is rebuilt. */
function layout() {
  wardrobe = characterWardrobe({
    people: roster, chosen: chosen?.id, name: () => pick(NAMES),
    changed: (kept, who) => {
      // Only picked, nothing is written.
      if (JSON.stringify(kept) !== JSON.stringify(roster)) { roster = kept; saveRoster(roster); message = ''; }
      choose(who);
      undo.commit();
      render();
    },
    editor: { parts: [actingPart()], nameOf: (id) => itemName(id, entryById(id)?.label ?? id).replaceAll('\u00AD', ''), playing: () => playing },
  });
  shelf = library({
    key: 'pixel-wardrobe', label: word('search'), empty: word('nothing'), selected: () => current()?.id ?? '',
    items: () => roster.map((c) => ({ id: c.id, picture: thumbOf(c.state), words: c.name })),
    pick: (id) => { message = ''; show(id); undo.commit(); },
  });
  shelfSide.body.replaceChildren(shelf);
  return h('main', { class: 'shell__main wardrobe__main' }, shelfSide.panel, h('div', { class: 'wardrobe__room' }, wardrobe));
}

const page = editorPage({ tool: 'wardrobe', saver: contentSaver([ROSTER_KEY, SHOP_FILE]), undo, bar, layout, render });

if (import.meta.env.DEV) {
  // A new item without a translated name still works; this only points it out while developing.
  for (const l of LANGS) {
    const missing = missingItemNames(CATALOG.map((e) => e.id), l.id);
    if (missing.length) console.warn(`No ${l.name} name for: ${missing.join(', ')}`);
  }
}

page.start();
