// The inspector's fields for what is selected, and the list of markers.
import { choice, colorField, field, fields, iconPicture, nameList, numberField, type Option, pixelButton, slider as pixelSlider } from '../../ui/components.ts';
import { label as pixelLabel } from '../../shared/pixel-ui.ts';
import { C, S } from '../../ui/theme.ts';
import { FLORA } from '../../engine/flora/flora-catalog.ts';
import { LINKING, openFrames, type PlacedItem } from '../../engine/world/props.ts';
import { LOOT } from '../../engine/world/loot.ts';
import { type Marker, MARKER_NAME, readSceneFile, SEEDS } from '../../engine/world/scene.ts';
import { propKind, variantsOf } from '../../engine/world/prop.ts';
import { AUTHORED } from '../../engine/core/poses.ts';
import { plantName } from '../flora/i18n.ts';
import { h } from '../../shared/shell.ts';
import { currentLang } from '../../shared/lang.ts';
import { edit, pickedMarkers, pickMarkers, select, type Selected, selected } from './selection.ts';
import { moveTo, turnItem } from './things.ts';
import { addMarker, PIN_COLORS, pinColors, START } from './markers.ts';
import { objectChoices } from './place.ts';
import { mayLose, usesPanel } from './story.ts';
import { library, page, projectCanon, projectScenes, redraw, remember, sceneChanged, sceneNow, slug, world } from './store.ts';
import { say } from './view.ts';
import { type Key, t } from './i18n.ts';

/** The scenes a way can lead to: the editor's own and the project's, by file name, with what each holds that a way can arrive at. */
function linkTargets(): Map<string, PlacedItem[]> {
  const out = new Map<string, PlacedItem[]>();
  for (const p of projectScenes) { try { out.set(p.name, readSceneFile(p.text).items.filter((o) => LINKING.includes(o.item))); } catch { /* a broken file leads nowhere */ } }
  for (const sc of library.scenes) out.set(slug(sc.name), (sc === sceneNow() ? world.scene : sc).items.filter((o) => LINKING.includes(o.item)));
  return out;
}

/** For a hole or ladder: the scene it leads to and the way there it arrives at, and a note when the other end does not lead back. */
function linkFields(it: PlacedItem): Node {
  const targets = linkTargets();
  const here = slug(sceneNow().name);
  const target = it.to && targets.get(it.to.scene);
  const there = target?.find((o) => o.id === it.to?.id);
  const set = (to: PlacedItem['to']) => { remember(); if (to) it.to = to; else delete it.to; sceneChanged(); page.showOptions(); };
  const scenes: Option[] = [{ id: '', words: t('link.none') }, ...[...targets.keys()].filter((n) => n !== here || (targets.get(n)?.length ?? 0) > 1).map((n) => ({ id: n, words: n }))];
  const label = (o: PlacedItem) => `${t(`link.${o.item}` as Key)} ${o.id} (${Math.floor(o.i)}, ${Math.floor(o.j)})`;
  const ways: Option[] = (target ?? []).filter((o) => o !== it).map((o) => ({ id: o.id!, words: label(o) }));
  // The game reads only the scenes saved in the project, not unsaved ones.
  const note = !it.to ? '' : !target || !projectCanon.has(it.to.scene) ? t('link.gone') : !there ? t('link.nowhere') : there.to?.scene === here && there.to.id === it.id ? '' : t('link.noreturn');
  return h('div', {},
    fields(
      field({ words: t('link.scene') }, choice(t('link.scene'), scenes, () => it.to?.scene ?? '', (n) => set(n ? { scene: n, id: targets.get(n)?.find((o) => o !== it)?.id ?? '' } : undefined), 'list')),
      ...(it.to && target ? [field({ words: t('link.way') }, choice(t('link.way'), ways, () => it.to?.id ?? null, (id) => set({ scene: it.to!.scene, id }), 'list'))] : []),
    ),
    ...(note ? [h('span', { class: 'opts__label' }, note)] : []),
  );
}

/** For a selected object: turning it, and for a chest what lies in it. */
function itemOptions(it: PlacedItem): Node[] {
  const out: Node[] = [h('div', { class: 'urow' },
    pixelButton(`${t('turn.left')} (Q)`, { icon: 'turnleft' }, () => turnItem(it, -1)),
    pixelButton(`${t('turn.right')} (R)`, { icon: 'turnright' }, () => turnItem(it, 1)),
  )];
  if (LINKING.includes(it.item)) out.push(linkFields(it));
  if (!openFrames(it.item)) return out;
  const lang = currentLang() === 'de' ? 'de' : 'en';
  out.push(h('span', { class: 'opts__label' }, t('chest.loot')), h('div', { class: 'urow' }, ...LOOT.map((l) => {
    const has = it.loot?.includes(l.id) ?? false;
    return pixelButton(l[lang], { words: l[lang], pressed: has }, () => {
      remember();
      it.loot = has ? it.loot!.filter((x) => x !== l.id) : [...(it.loot ?? []), l.id];
      if (!it.loot.length) delete it.loot;
      sceneChanged();
      page.showOptions();
    });
  })));
  return out;
}

const KIND_ICON = { plant: 'palm', decor: 'shell', animal: 'paw', person: 'person', item: 'box', prop: 'tool', spawn: 'flag', marker: 'pin' } as const;

/** What the Move tool shows of the selected thing: what it is, then every property it has. */
export function selectionOptions(sel: Selected): Node[] {
  const o = sel.obj as any;
  const title = {
    plant: () => plantName(o.plant, FLORA.find((e) => e.id === o.plant)?.label ?? o.plant),
    decor: () => t(`decor.${o.decor}` as Key),
    animal: () => o.name as string,
    person: () => o.name as string,
    item: () => objectChoices().find((c) => c.id === o.item)?.name ?? o.item,
    prop: () => propKind(o.kind)?.name ?? o.kind,
    spawn: () => t('tool.spawn'),
    marker: () => (o as Marker).name,
  }[sel.kind]();
  const num = (face: { icon?: string; words?: string }, tip: string, value: number, change: (n: number) => void, min: number, max: number, step = 1) =>
    numberField({ ...face, tip }, value, change, { min, max, step, width: 28 });
  const half = (v: number) => Math.round(v * 2) / 2;
  /** A slider over whole steps 0 to `max`, with the number beside it. */
  const steps = (label: string, value: number, max: number, change: (n: number) => void) =>
    pixelSlider(label, value / max, (v) => { const n = Math.round(v * max); if (n !== value) { value = n; change(n); } }, 56, (v) => String(Math.round(v * max)));
  const out: Node[] = [
    h('div', { class: 'opts__head' }, iconPicture(KIND_ICON[sel.kind]), pixelLabel(title, C.ink, S, true)),
    h('span', { class: 'opts__label' }, t(`tool.${sel.kind}` as Key)),
  ];
  const rows: Node[] = [field({ words: t('sel.position') }, h('div', { class: 'urow' },
    num({ words: 'X' }, t('sel.x'), half(o.i), (n) => moveTo(sel, n, o.j), 0, world.map.w, 0.5),
    num({ words: 'Y' }, t('sel.y'), half(o.j), (n) => moveTo(sel, o.i, n), 0, world.map.h, 0.5)))];
  const turn = (max: number, key: 'turn' | 'facing') => rows.push(field({ words: t('sel.turn') }, steps(t('sel.turn'), o[key], max, (n) => edit(() => (o[key] = n)))));
  if (sel.kind === 'plant' || sel.kind === 'prop') turn(7, 'turn');
  if (sel.kind === 'person') turn(3, 'turn');
  if (sel.kind === 'animal') turn(7, 'facing');
  const variants = sel.kind === 'plant' ? SEEDS : sel.kind === 'prop' ? variantsOf(propKind(o.kind)!) : 1;
  if (variants > 1) rows.push(field({ words: t('sel.variant') }, steps(t('sel.variant'), o.seed, variants - 1, (n) => edit(() => (o.seed = n)))));
  // Foliage keeps the size it grew to; other props can be scaled.
  if (sel.kind === 'prop' && propKind(o.kind)?.place !== 'plant') rows.push(field({ words: t('sel.size') }, num({ icon: 'zoomin' }, t('sel.size'), Math.round(o.size * 100), (n) => edit(() => (o.size = n / 100)), 50, 200, 5)));
  if (sel.kind === 'person') {
    const poses: Option[] = [{ id: '', words: t('pose.alive') }, ...Object.entries(AUTHORED).map(([id, clip]) => ({ id, words: clip.name }))];
    const frames = AUTHORED[o.pose?.clip]?.frames.length ?? 0;
    rows.push(field({ words: t('pose') }, choice(t('pose'), poses, () => o.pose?.clip ?? '', (clip) => { edit(() => (clip ? (o.pose = { clip, frame: 0 }) : delete o.pose)); page.showOptions(); }, 'list')));
    if (frames > 1) rows.push(field({ words: t('pose.frame') }, steps(t('pose.frame'), o.pose.frame, frames - 1, (n) => edit(() => (o.pose.frame = n)))));
  }
  out.push(fields(...rows));
  if (sel.kind === 'item') out.push(...itemOptions(o as PlacedItem));
  if (sel.kind === 'marker') out.push(...usesPanel([o.name]));
  return out;
}

/** The Marker tool's list, shown in the inspector: updated when a marker is picked in the scene. */
let markerList: ReturnType<typeof nameList> | null = null;
/** What the marker list is searched for, kept while the inspector is built again (after a colour or a name changed). */
let markerQuery = '';
/** The Marker tool: a new marker, a copy of the one picked, and the scene's markers to pick (in step with the scene) and rename. */
export function markerOptions(): Node[] {
  const marker = () => (selected?.kind === 'marker' ? (selected.obj as Marker) : null);
  const markers = () => world.scene.markers ?? [];
  // What the game has at the markers picked, under the list.
  const uses = h('div', { class: 'story-uses' });
  const showUses = () => uses.replaceChildren(...usesPanel(pickedMarkers().map((m) => m.name)));
  showUses();
  markerList = nameList({
    label: t('marker.list'), search: t('marker.search'), empty: t('marker.none'), query: markerQuery, searched: (q) => (markerQuery = q),
    // Each marker's pin, in its colour: a tap on it picks another colour.
    picture: (name) => {
      if (name === START) return iconPicture('flag');
      const m = markers().find((o) => o.name === name)!;
      // A picked marker's colour goes to every marker picked.
      const colour = (c: string) => {
        const picked = pickedMarkers();
        const to = picked.includes(m) ? picked : [m];
        if (to.every((o) => (o.color ?? PIN_COLORS[0]) === c)) return;
        edit(() => { for (const o of to) o.color = c; });
        page.showOptions();
      };
      return colorField(t('marker.color'), PIN_COLORS.map((c) => ({ id: c, color: c })), () => m.color ?? PIN_COLORS[0], colour, undefined, (o) => iconPicture('pin', S, pinColors(o?.color)));
    },
    // The start point heads the list (picked alone; it cannot be renamed, copied or taken away), the markers follow by name, wood2 before wood10.
    names: () => [START, ...markers().map((m) => m.name).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))],
    selected: () => (selected?.kind === 'spawn' ? [START] : pickedMarkers().map((m) => m.name)),
    canRename: (name) => name !== START,
    pick: (names) => {
      if (names[names.length - 1] === START) {
        select({ kind: 'spawn', obj: world.scene.spawn });
        redraw();
      } else pickMarkers(names.flatMap((n) => markers().find((o) => o.name === n) ?? []));
      clone.disabled = !marker();
      markerList?.redraw();
      showUses();
    },
    rename: (from, to) => {
      const m = markers().find((o) => o.name === from);
      if (!m) return;
      if (!MARKER_NAME.test(to)) return say(t('marker.badName'));
      if (to === START || markers().some((o) => o.name === to)) return say(t('marker.taken'));
      const scene = world.scene;
      void mayLose([from], 'marker.renameUsed').then((yes) => {
        if (!yes || world.scene !== scene) return;
        edit(() => (m.name = to));
        page.showOptions();
      });
    },
  });
  const clone = Object.assign(pixelButton(t('marker.clone'), { icon: 'copy' }, () => { const m = marker(); if (m) addMarker(m); }), { disabled: !marker() });
  return [h('div', { class: 'urow' }, pixelButton(t('marker.new'), { icon: 'plus' }, () => addMarker()), clone), markerList, uses];
}
