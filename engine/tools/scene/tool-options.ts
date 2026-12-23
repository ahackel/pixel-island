// The inspector: the options of the tool at work, with the pictures to pick from.
import { wallThumb } from '../walls/picture.ts';
import { caps, choice, field, fields, iconPicture, numberField, type Option, searchField, sidePanel, tileGrid } from '../../ui/components.ts';
import { label as pixelLabel } from '../../shared/pixel-ui.ts';
import { C, S } from '../../ui/theme.ts';
import { FLORA } from '../../engine/flora/flora-catalog.ts';
import { MAX_LEVEL, MIN_LEVEL } from '../../engine/world/terrain.ts';
import { DECOR } from '../../engine/world/decor.ts';
import { type WallKind, wallKinds } from '../../engine/world/building/walls.ts';
import { isHidden, propKinds, propPicture } from '../../engine/world/prop.ts';
import { pictureCache, trimmed } from '../../shared/pixels.ts';
import { AUTHORED } from '../../engine/core/poses.ts';
import { plantName } from '../flora/i18n.ts';
import { h } from '../../shared/shell.ts';
import { paintsFor } from './ground.ts';
import { markerOptions, selectionOptions } from './thing-options.ts';
import { link, settingsOptions } from './settings.ts';
import { animalChoices, objectChoices, personChoices } from './place.ts';
import { selected } from './selection.ts';
import { page, sceneNow, toolNow, toolsHere } from './store.ts';
import { type Edges, EDGES, GROUND, prefs, savePrefs, type Tool, TOOL_ICONS, type WayPick, WAYS } from './prefs.ts';
import { animalThumb, decorThumb, itemThumb, personThumb, thumb } from './thumbs.ts';
import { type Key, t } from './i18n.ts';

/** The inspector: the tool's options while editing, and what the selected object lets you change. */
export const inspector = sidePanel('right', 'pixel-scene-inspector', 384);
export const inspect = () => inspector.body.replaceChildren(...(prefs.mode === 'edit' ? [h('div', { class: 'opts__body' }, ...editOptions())] : []));

/** Pictures to pick from: plants, decorations or animals. */
function picks<T extends { id: string; name: string; picture: HTMLElement }>(label: string, list: T[], current: string, choose: (id: string) => void): HTMLElement {
  const grid = tileGrid(list.map((c) => ({ id: c.id, picture: c.picture, words: c.name })), current, choose, true);
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', label);
  return grid;
}

const propThumbs = pictureCache('plant__picture', 400);
/** What the modifier keys do with a tool, for its tip. */
function keyTips(tool: Tool): string[] {
  const out: string[] = [];
  if (tool === 'ground' || tool === 'level' || tool === 'paint') out.push(t(`keys.${tool}`));
  return out;
}

/** The props tool's library: one search box over every prop, then pictures to pick from. */
function propLibrary(): Node[] {
  const grid = h('div');
  const fill = () => {
    const q = prefs.propQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = propKinds().filter((k) => !isHidden(k.id) && q.every((w) => [k.name, k.source, ...k.tags, ...k.features, k.locked ? 'locked' : ''].join(' ').toLowerCase().includes(w)));
    grid.replaceChildren(picks(t('props'), list.slice(0, 80).map((k) => ({
      id: k.id, name: k.name,
      picture: propThumbs.of(`${k.id}|${k.art ? k.art.views[0].join('').length : ''}|${k.locked}`, () => {
        const p = propPicture(k, 0, 0, 0);
        return p ? trimmed(p, p.w, p.h, 40) : h('canvas');
      }),
    })), prefs.prop, (prop) => page.set({ prop })), list.length ? '' : h('p', { class: 'opts__tip' }, t('props.none')));
  };
  fill();
  return [searchField(t('props.search'), (query) => { prefs.propQuery = query; savePrefs(); fill(); }, prefs.propQuery), grid, link('../props/', t('props.edit'))];
}

function editOptions(): Node[] {
  const tool = toolNow();
  const ground = GROUND.includes(tool);
  // What the tool does, and its keys, as the tooltip of its name; the Ground tool's modes under its own name.
  const named: Tool = ground ? 'ground' : tool;
  const out: Node[] = [h('div', { class: 'opts__head', title: [t(`tip.${tool}` as Key), ...keyTips(tool)].join('\n') }, iconPicture(TOOL_ICONS[named]), pixelLabel(caps(t(`tool.${named}` as Key)), C.ink, S))];
  // One block of fields, so their labels are as wide as each other's.
  const rows: Node[] = [];
  if (ground) {
    const modes = GROUND.filter((m) => toolsHere().includes(m)).map((m) => ({ id: m, icon: TOOL_ICONS[m], words: t(m === 'ground' ? 'tool.height' : (`tool.${m}` as Key)) }));
    // The modes in a row of their own, the inspector's full width.
    out.push(choice(t('ground.mode'), modes, () => tool, (m) => page.set({ tool: m as Tool, groundMode: m as Tool }), 'buttons'));
  }
  if (tool === 'paint') {
    const grounds = paintsFor(sceneNow());
    if (!grounds.includes(prefs.paint)) prefs.paint = grounds[0];
    rows.push(field({ words: t('paint') }, choice(t('paint'), grounds.map((n) => ({ id: String(n), words: t(`paint.${n}` as Key) })), () => String(prefs.paint), (n) => page.set({ paint: Number(n) }), 'list')));
  }
  if (tool === 'walls') {
    const kinds = wallKinds();
    if (!kinds.some((k) => k.id === prefs.wall)) prefs.wall = kinds[0].id;
    const name = (k: WallKind) => (k.builtin ? t(`wall.${k.id}` as Key) : k.name);
    out.push(picks(t('wall'), kinds.map((k) => ({ id: k.id, name: name(k), picture: wallThumb(k) })), prefs.wall, (id) => page.set({ wall: id })));
  }
  if (tool === 'ways') {
    rows.push(field({ words: t('way') }, choice(t('way'), WAYS.map((p) => ({ id: p.id, icon: p.icon, words: t(`way.${p.id}` as Key) })), () => prefs.way, (id) => page.set({ way: id as WayPick }), 'buttons')));
  }
  if (tool === 'edges') rows.push(field({ words: t('edges') }, choice(t('edges'), EDGES.map((p) => ({ id: p.id, icon: p.icon, words: t(`edges.${p.id}` as Key) })), () => prefs.edges, (id) => page.set({ edges: id as Edges }), 'buttons')));
  if (tool === 'level') {
    const heights = [{ id: 'start', words: t('level.start') }, ...Array.from({ length: MAX_LEVEL - MIN_LEVEL + 1 }, (_, k) => ({ id: String(MIN_LEVEL + k), words: String(MIN_LEVEL + k) }))];
    rows.push(field({ words: t('level.flat') }, choice(t('level.flat'), heights, () => (prefs.levelTo === null ? 'start' : String(prefs.levelTo)), (id) => page.set({ levelTo: id === 'start' ? null : Number(id) }), 'list')));
  }
  if (rows.length) out.push(fields(...rows));
  // The Ground tool's modes are new to one tool, so each says what it does.
  if (ground) out.push(h('p', { class: 'opts__tip' }, [t(`tip.${tool}` as Key), ...keyTips(tool)].join(' ')));
  if (tool === 'edges') out.push(h('p', { class: 'opts__tip' }, t(`tip.edges.${prefs.edges}` as Key)));
  if (tool === 'ways') out.push(h('p', { class: 'opts__tip' }, t(`tip.way.${prefs.way}` as Key)));
  if (tool === 'prop') out.push(...propLibrary());
  if (tool === 'plant') out.push(picks(t('plants'), FLORA.map((e) => ({ id: e.id, name: plantName(e.id, e.label), picture: thumb(e.id) })), prefs.plant, (plant) => page.set({ plant })));
  if (tool === 'decor') out.push(picks(t('decor'), DECOR.map((d) => ({ id: d.id, name: t(`decor.${d.id}` as Key), picture: decorThumb(d.id) })), prefs.decor, (decor) => page.set({ decor })));
  if (tool === 'item') {
    out.push(picks(t('items'), objectChoices().map((c) => ({ id: c.id, name: c.name, picture: itemThumb(c.id, c.prop) })), prefs.item, (item) => page.set({ item })));
    out.push(link('../objects/', t('object.edit')));
  }
  if (tool === 'marker') out.push(...markerOptions());
  if (tool === 'move' && selected) out.push(...selectionOptions(selected));
  if (tool === 'settings') out.push(...settingsOptions());
  if (tool === 'animal') {
    const choices = animalChoices();
    const current = choices.some((c) => c.id === prefs.animal) ? prefs.animal : choices[0].id;
    out.push(picks(t('animals'), choices.map((c) => ({ id: c.id, name: c.name, picture: animalThumb(c.animal) })), current, (animal) => page.set({ animal })));
    out.push(link('../animals/', t('animal.edit')));
  }
  if (tool === 'person') {
    const choices = personChoices();
    const current = choices.some((c) => c.id === prefs.person) ? prefs.person : '';
    out.push(picks(t('character'), choices.map((c) => ({ id: c.id, name: c.name, picture: personThumb(c.state) })), current, (person) => page.set({ person })));
    out.push(poseOptions());
    out.push(link('../wardrobe/', t('character.edit')));
  }
  return out;
}

/** Alive and roaming, or held in one frame of a clip, as a prop. */
function poseOptions(): HTMLElement {
  const poses: Option[] = [{ id: '', words: t('pose.alive') }, ...Object.entries(AUTHORED).map(([id, clip]) => ({ id, words: clip.name }))];
  const frames = AUTHORED[prefs.pose]?.frames.length ?? 0;
  return fields(
    field({ words: t('pose') }, choice(t('pose'), poses, () => prefs.pose, (pose) => page.set({ pose, poseFrame: 0 }), 'list')),
    ...(frames < 2 ? [] : [field({ words: t('pose.frame') }, numberField({ words: '#', tip: t('pose.frame') }, prefs.poseFrame, (n) => { prefs.poseFrame = n; savePrefs(); }, { min: 0, max: frames - 1, width: 30 }))]),
  );
}
