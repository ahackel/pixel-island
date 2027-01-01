import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textWidth } from '@pixel/shared/pixel-font.ts';
import loca from './content/loca.json' with { type: 'json' };
import sheet from './content/images/items.json' with { type: 'json' };
import characters from './content/characters.json' with { type: 'json' };
import { existsSync, readFileSync } from 'node:fs';
import { checkDialogue } from './dialogue.ts';
import { BOULDERS, checkSpots } from './spots.ts';
import { bundle, BUNDLES, bundleOf, TUTORIAL, isStory, questsOf, ROCKY, SCENE_OF } from './islands.ts';
import { checkRules, RULES, type Rule } from './interactions.ts';
import { checkContent, knownGoals, reportedGoals } from './quests.ts';
import { LOOSE } from './crafts.ts';
import { STONES_OUT, WOOD_LYING } from './shore.ts';

/** The people of the story, by the names spots and dialogues use (people.ts). */
const PEOPLE_IDS = characters.filter((c) => 'story' in c).map((c) => c.id);
/** Every text a bundle's content may name: the game's, and its own. */
const textsOf = (b: (typeof BUNDLES)[number]) => ({ ...loca, ...b.loca });
const ALL_QUESTS = BUNDLES.flatMap((b) => b.quests);
/** The names of the markers of a scene, as the scene editor saved it; null for one there is not. */
const sceneMarkers = (scene: string): string[] | null => {
  const file = new URL(`./content/scenes/${scene}.json`, import.meta.url);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).scene.markers ?? []).map((m: { name: string }) => m.name) : null;
};
const markersOf = (id: string): string[] => sceneMarkers(SCENE_OF[id])!;
const looks = { images: [...Object.keys(sheet.meta.images), ...BOULDERS], people: PEOPLE_IDS, animals: ['dog'] };
/** What an island's rules may name. */
const named = (b: (typeof BUNDLES)[number]) => ({ spots: b.spots.flatMap((s) => [s.id, ...(s.who ? [s.who] : [])]), dialogues: Object.keys(b.dialogues), quests: b.quests.map((q) => q.id) });

test('every island\'s quests are valid, and every goal they wait for is reported by the game or by a rule that island has', () => {
  for (const b of BUNDLES) assert.deepEqual(checkContent(b.quests, textsOf(b), ['crate', ...LOOSE], reportedGoals(b.rules, b.dialogues), markersOf(b.id)), [], b.id);
});

test('every island\'s rules are valid', () => {
  for (const b of BUNDLES) assert.deepEqual(checkRules(b.rules, textsOf(b), knownGoals(ALL_QUESTS), named(b)), [], b.id);
});

test('every island\'s spots stand at markers there are, and look like something there is', () => {
  for (const b of BUNDLES) assert.deepEqual(checkSpots(b.spots, SCENE_OF[b.id], sceneMarkers, b.quests.map((q) => q.id), looks), [], b.id);
});

test('every island\'s dialogues are well formed, with effects checked like any other, and each is opened by a rule', () => {
  for (const b of BUNDLES) {
    const known = { loca: textsOf(b), goals: knownGoals(ALL_QUESTS), items: [] };
    for (const [id, d] of Object.entries(b.dialogues)) assert.deepEqual(checkDialogue(id, d, known, looks.people), []);
    const opened = new Set(b.rules.flatMap((r) => r.do.flatMap((e) => ('talk' in e ? [e.talk] : []))));
    assert.deepEqual(Object.keys(b.dialogues).filter((id) => !opened.has(id)), []);
  }
});

test('nothing written for an island is left over: every text is named, every spot has a rule, every flag asked for is set', () => {
  for (const b of BUNDLES) {
    const used = JSON.stringify([b.quests, b.quests.map((q) => `title.${q.id}`), b.rules, b.dialogues, b.extra]);
    assert.deepEqual(Object.keys(b.loca).filter((id) => !used.includes(`"${id}"`)), [], b.id);
    assert.deepEqual((b.extra.jokes ?? []).flat().filter((id) => !b.loca[id]), [], b.id);
    const whos = new Set(b.rules.map((r) => r.who));
    assert.deepEqual(b.spots.filter((s) => !whos.has(s.id) && !whos.has(s.who)).map((s) => s.id), [], b.id);
    const set = b.rules.flatMap((r) => r.do.flatMap((e) => ('flag' in e ? [e.flag] : [])));
    const asked = [...b.rules, ...b.spots].flatMap((x) => [x.when, x.unless].flat()).flatMap((c) => (c?.startsWith('flag:') ? [c.slice(5)] : []));
    assert.deepEqual(asked.filter((f) => !set.some((s) => s === f || (s.endsWith('.$') && f.startsWith(s.slice(0, -1))))), [], b.id);
  }
});

test('every quest that begins later in the story brings only what the story can have given by then', () => {
  for (const b of BUNDLES) {
    const set = new Set(b.rules.flatMap((r) => r.do.flatMap((e) => ('flag' in e ? [e.flag.replace(/\$$/, '')] : []))));
    for (const e of b.quests.flatMap((q) => q.skip ?? [])) if ('flag' in e) assert.ok([...set].some((f) => (f.endsWith('.') ? e.flag.startsWith(f) : e.flag === f)), e.flag);
  }
});

test('islands have different ids, and what one island\'s texts name is not another\'s or the game\'s', () => {
  assert.equal(new Set(BUNDLES.map((b) => b.id)).size, BUNDLES.length);
  const ids = [...Object.keys(loca), ...BUNDLES.flatMap((b) => Object.keys(b.loca))];
  assert.equal(new Set(ids).size, ids.length, 'a text id is in two places');
});

test('an island\'s own rules come before the shared ones, so it can override, and the shared ones follow', () => {
  const own: Rule = { on: 'crate', do: [{ think: 'think.crate' }] };
  const b = bundle('x', [], [own]);
  assert.equal(b.rules[0], own);
  assert.deepEqual(b.rules.slice(1), RULES);
  assert.deepEqual(TUTORIAL.rules.slice(-RULES.length), RULES);
});

test("a story id names its bundle, and one nobody knows is the tutorial's, as in a save from before there were bundles or from when it was called first", () => {
  assert.equal(bundleOf('rocky'), ROCKY);
  assert.equal(bundleOf('first'), TUTORIAL);
  assert.equal(bundleOf(undefined), TUTORIAL);
  assert.equal(bundleOf('atlantis'), TUTORIAL);
  assert.ok(isStory('rocky') && isStory('tutorial') && !isStory('first') && !isStory('atlantis') && !isStory(3));
  assert.equal(questsOf({ story: 'rocky' }), ROCKY.quests);
  assert.equal(questsOf({ story: 'nowhere' }), TUTORIAL.quests);
});

test("the rocky island begins with the pot washing up and ends sailing off, and its quests are not the tutorial's", () => {
  assert.equal(ROCKY.quests[0].goal, 'got:pot');
  assert.equal(ROCKY.quests.at(-1)!.goal, 'sailed');
  assert.ok(!TUTORIAL.quests.some((q) => ROCKY.quests.some((r) => r.id === q.id)));
});

test('every story has a scene, and a marker a quest lays things at must be in it', () => {
  for (const b of BUNDLES) assert.ok(SCENE_OF[b.id], b.id);
  const lines = checkContent([{ id: 'a', goal: 'eat', icon: 'coconut', thought: 'quest.eat', start: [{ washUp: { items: ['crate'], at: 'nowhere' } }, { stones: { n: 2, at: 'stones' } }] }], loca, ['crate'], reportedGoals(RULES), ['stones']);
  assert.deepEqual(lines, ['quest 1, effect 1: no marker "nowhere" in the island\'s scene']);
});

test('every island\'s scene has markers for the morning\'s gifts, as many as can lie about at once', () => {
  const count = (names: string[], kind: string) => names.filter((n) => new RegExp(`^${kind}\\d+$`).test(n)).length;
  for (const b of BUNDLES) {
    const names = markersOf(b.id);
    assert.ok(count(names, 'wood') >= WOOD_LYING && count(names, 'stone') >= STONES_OUT && count(names, 'coconut') >= 2, b.id);
  }
});

test("an island whose story builds the hut has a hut marker in its scene, where it stands", () => {
  for (const b of BUNDLES) if (b.quests.some((q) => q.goal === 'hut')) assert.ok(markersOf(b.id).includes('hut'), b.id);
});

test('no word of a text is too long for the story box on a phone held upright', () => {
  // 390 pixels wide, less the edges, at 4 to a letter pixel, less the face and the edges of the box (talk.ts).
  const room = Math.floor((390 - 24) / 4) - 39;
  for (const b of BUNDLES) for (const [id, e] of Object.entries(textsOf(b))) for (const words of Object.values(e)) for (const w of words.split(/\s+/)) assert.ok(textWidth(w.toUpperCase()) <= room, `${id}: "${w}"`);
});
