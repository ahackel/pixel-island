// The game's story in the scene, if the game tells of one (story-hook.ts): what stands at the markers at the quest chosen,
// the slider to choose it, and what of the game uses a marker.
import { confirmDialog, pixelButton, section, slider } from '../../ui/components.ts';
import type { Marker } from '../../engine/world/scene.ts';
import type { Thing, World } from '../../engine/world/world.ts';
import { h } from '../../shared/shell.ts';
import { redraw, sceneNow, slug, world } from './store.ts';
import { prefs, savePrefs } from './prefs.ts';
import type { SceneStory, StoryUse } from './story-hook.ts';
import { type Key, t } from './i18n.ts';

const game = Object.values(import.meta.glob('/src/content/scene-editor.ts', { eager: true, import: 'default' }))[0] as SceneStory | undefined;

/** The story the edited scene is part of; null without one. */
export const storyHere = () => game?.story(slug(sceneNow().name)) ?? null;
type Story = NonNullable<ReturnType<typeof storyHere>>;
const stepOf = (s: Story) => Math.min(prefs.storyStep[s.id] ?? 0, s.steps.length - 1);

/** What the story has standing at the markers now, each with its marker; in Play, while it is switched off and in a scene lying on the desk only what always stands there. */
export function storyThings(ms: number, w: World = world): { marker: Marker; thing: Thing }[] {
  const s = w === world && prefs.mode === 'edit' && prefs.story ? storyHere() : null;
  return game?.things(w, slug(w.scene.name), s && stepOf(s), ms) ?? [];
}

/** The quest shown, floating at the top of the view: a slider over the story's quests, a button to each side, and its name. */
export const storySlot = h('div', { class: 'story' });
export function showStory(): void {
  const s = prefs.mode === 'edit' && prefs.story ? storyHere() : null;
  storySlot.hidden = !s;
  if (!s) return void storySlot.replaceChildren();
  const last = s.steps.length - 1;
  const name = h('span', { class: 'story__name' });
  const before = pixelButton(t('story.before'), { icon: 'left' }, () => { go(stepOf(s) - 1); showStory(); });
  const after = pixelButton(t('story.after'), { icon: 'right' }, () => { go(stepOf(s) + 1); showStory(); });
  const say = () => {
    const n = stepOf(s);
    name.textContent = `${n + 1} ${s.steps[n].name}`;
    name.title = s.steps[n].words;
    before.disabled = n === 0;
    after.disabled = n === last;
  };
  const go = (n: number) => {
    const to = Math.max(0, Math.min(last, n));
    if (to === stepOf(s)) return;
    prefs.storyStep[s.id] = to;
    say();
    redraw();
  };
  // Let go, the knob goes to the quest it is nearest to.
  const track = slider(t('story.step'), last ? stepOf(s) / last : 0, (v) => go(Math.round(v * last)), 36, undefined, () => { savePrefs(); showStory(); });
  for (const b of [before, after]) b.addEventListener('click', savePrefs);
  say();
  storySlot.replaceChildren(h('div', { class: 'urow' }, before, track, after), name);
}

/** What of the game names a marker of the edited scene. */
const usesOf = (marker: string): StoryUse[] => game?.uses(slug(sceneNow().name), marker) ?? [];
/** The uses by their headings, in order. */
function grouped(uses: StoryUse[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const u of uses) out.set(u.group, [...(out.get(u.group) ?? []), u.words]);
  return out;
}
/** The headings folded or unfolded by hand; else a long list starts folded. */
const folded = new Map<string, boolean>();
const LONG = 8;
/** What uses the markers picked, for the inspector: a heading for each kind of thing; for several markers, all of theirs. */
export function usesPanel(markers: string[]): Node[] {
  if (!markers.length || !storyHere()) return [];
  const all = grouped(markers.flatMap(usesOf));
  if (!all.size) return [h('p', { class: 'opts__tip' }, t('story.unused'))];
  return [...all].map(([group, words]) => {
    const lines = [...new Set(words)];
    return section({ words: `${group} ${lines.length}` }, lines.map((w) => h('p', { class: 'story-use' }, w)), folded.get(group) ?? lines.length <= LONG, (open) => folded.set(group, open));
  });
}

/** Whether markers may be renamed or deleted: at once if the game names none of them, else as answered, told what uses them. */
export async function mayLose(markers: string[], question: Key): Promise<boolean> {
  const used = markers.filter((m) => usesOf(m).length);
  if (!used.length) return true;
  const uses = [...grouped(used.flatMap(usesOf))].map(([group, words]) => `${group} ${new Set(words).size}`).join(', ');
  return confirmDialog(t(question, { names: used.join(', '), uses }));
}
