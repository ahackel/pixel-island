// JSON schemas of the content written by hand (quests, items, recipes, interactions, spots, dialogues, texts), so a code editor completes
// the names, explains the fields and marks mistakes while typing. They are made from the lists the game itself checks
// against, so they cannot disagree with it; what a schema cannot say (an order, a rule never reached) stays with `npm test`.
// scripts/schemas.ts writes them to schemas/; .vscode/settings.json says which file each is for.
import loca from './content/loca.json' with { type: 'json' };
import { RECIPES, BAG_ITEMS, GROUPS, LOOSE } from './crafts.ts';
import characters from './content/characters.json' with { type: 'json' };
import sheet from './content/images/items.json' with { type: 'json' };
import { FACES, GESTURES } from './dialogue.ts';
import { ALLOWED, FLAG, HANDLERS, KINDS, LOCA_ID, MAX_NEAR, type Where } from './effects.ts';
import { CONDITIONS, FLAGGED, FROM, HAS, HELD, PAWS, QUEST, RULES, TARGETS } from './interactions.ts';
import { BUNDLES, SCENE_OF, type Bundle } from './islands.ts';
import { BOULDERS } from './spots.ts';
import { EXTRA_ICONS, knownGoals, reportedGoals } from './quests.ts';

/** The people of the story, by the names spots and dialogues use (people.ts). */
const PEOPLE_IDS = characters.filter((c) => 'story' in c).map((c) => c.id);

type Schema = Record<string, unknown>;

const oneOf = (names: Iterable<string>, description?: string): Schema => ({ enum: [...new Set(names)].sort(), ...(description && { description }) });
const object = (properties: Record<string, Schema>, required: string[] = [], more: Schema = {}): Schema => ({ type: 'object', properties, required, additionalProperties: false, ...more });
const list = (items: Schema, minItems = 1): Schema => ({ type: 'array', items, minItems });
/** One of a kind, or a list of them. */
const some = (one: Schema, description: string): Schema => ({ description, anyOf: [one, list(one)] });
const file = (title: string, schema: Schema): Schema => ({ $schema: 'http://json-schema.org/draft-07/schema#', title, ...schema });

interface Names { texts: string[]; goals: string[]; markers: string[]; quests?: string[]; spots?: string[]; dialogues?: string[] }

/** The effects a list may hold where it stands: each an object with one key. */
function effects(where: Where, { texts, goals, markers, dialogues }: Names): Schema {
  const near: Schema = { type: 'number', minimum: 1, maximum: MAX_NEAR, description: 'Within so many metres of the survivor. Not together with "at".' };
  const at = oneOf(markers, "A marker of the island's scene (set in the scene editor): the first on it, the rest close round it. Not together with \"near\".");
  /** An object with one of `near` and `at`, or neither. */
  const placed = (key: string, value: Schema): Schema => object({ [key]: value, near, at }, [key], { not: { required: ['near', 'at'] } });
  const things = list(oneOf(['crate', ...LOOSE]));
  const stones: Schema = { type: 'integer', minimum: 1, maximum: 10 };
  const values: Record<string, Schema> = {
    think: oneOf(texts, 'A thought: the id of a text.'),
    reach: oneOf(goals, 'A quest goal reached.'),
    give: oneOf(BAG_ITEMS, 'A thing into the bag.'),
    take: oneOf([...BAG_ITEMS, ...GROUPS], 'The first thing called so, an item or a group such as fish, out of the bag.'),
    call: oneOf(HANDLERS, 'What only the game can do, by name (a function in the game code).'),
    room: { const: true, description: 'Stop here, saying so, if the bag has no room for what is given.' },
    weather: oneOf(KINDS, 'The weather that lasts from now.'),
    washUp: { description: 'Things the sea leaves on the beach.', anyOf: [things, placed('items', things)] },
    stones: { description: 'Stones laid on the beach; from then on there is always one to find.', anyOf: [stones, placed('n', stones)] },
    strike: { const: true, description: 'Lightning waits to strike a palm.' },
    flag: { type: 'string', description: 'Something that is so from now on, by a name of your choice, for "flag:" conditions. "day.…" is forgotten in the morning; $ is the marker of the spot acted on.' },
    talk: oneOf(dialogues ?? [], "A dialogue of the island's dialogues.json."),
    tell: oneOf(texts, 'A story thought, which holds the game still: the id of a text.'),
    note: oneOf(RECIPES.map((r) => r.makes), 'How it is made goes into the notebook.'),
    scare: { const: true, description: 'The survivor lets go of what is in hand and runs back a few steps.' },
    end: { const: true, description: "The island's story is over." },
  };
  return list(object(Object.fromEntries(ALLOWED[where].map((key) => [key, values[key]])), [], { minProperties: 1, maxProperties: 1 }));
}

const hint = (names: Names): Record<string, Schema> => {
  const one = conditions(names, ['dark']), some = { anyOf: [one, list(one)] };
  return { when: { ...some, description: 'What must hold.' }, unless: { ...some, description: 'What must not hold.' }, say: oneOf(names.texts, 'The id of a text.') };
};
const quests = (names: Names): Schema => list(object({
  id: { type: 'string', description: 'A name of its own in this story.' },
  goal: oneOf(names.goals, 'What the quest waits for: something the game or an interaction reports.'),
  count: { type: 'integer', minimum: 1, maximum: 20, description: 'How many times the goal must happen (1 if left out).' },
  now: { type: 'boolean', description: 'Starts as soon as the quest before is done, not the next morning.' },
  night: { type: 'boolean', description: 'Starts in the night after the quest before is done: it wakes the survivor.' },
  start: { ...effects('start', names), description: 'What happens as it starts, in this order.' },
  skip: { ...effects('start', names), description: 'What the survivor has once it is over, for a game that begins later (?quest=N).' },
  already: { ...conditions(names, []), description: 'What makes it done already, however it came about: a quest whose goal was missed is not stuck.' },
  icon: oneOf([...BAG_ITEMS, ...EXTRA_ICONS], 'The picture in the corner.'),
  sees: oneOf(names.spots ?? [], 'The spots it is about, by `who` or id: the survivor glances at one near by when nothing happens for a while.'),
  thought: oneOf(names.texts, 'Said when it starts, and again at a tap on its icon: the id of a text.'),
  hints: { ...list(object(hint(names), ['say'])), description: 'What to do next, said to a player who is stuck: the first that fits, so the furthest step comes first.' },
}, ['id', 'goal', 'icon', 'thought']));

/** A condition: one of the names there are, or a flag's. */
const conditions = (names: Names, game: readonly string[] = CONDITIONS): Schema => ({
  anyOf: [oneOf([...game, ...[...BAG_ITEMS, ...GROUPS].map((n) => HAS + n), ...(names.quests ?? []).flatMap((q) => [QUEST + q, FROM + q])]), { type: 'string', pattern: `^${FLAGGED}${FLAG.source.slice(1)}` }],
});

function interactions(names: Names): Schema {
  const condition = conditions(names);
  return list(object({
    on: oneOf(TARGETS, 'The thing in the world acted on.'),
    ...(names.spots && { who: oneOf(names.spots, 'Which spot, by its id or its "who"; for "spot" and "near".') }),
    hand: some(oneOf([...HELD, ...PAWS]), 'What the hand holds: an item, a list of them, or empty; or the dog: sent there (dog), or sniffing near it (sniff). Left out: any hand.'),
    when: some(condition, 'What must hold.'),
    unless: some(condition, 'What must not hold.'),
    do: { ...effects('rule', names), description: 'What happens, in this order. The first rule that fits wins.' },
  }, ['on', 'do']));
}

const spots = (names: Names, markers: string[]): Schema => list(object({
  id: { type: 'string', description: 'A name of its own on this island.' },
  who: { type: 'string', description: 'What rules call it, when several are the same kind of thing.' },
  scene: { type: 'string', description: "The scene it is in; the island's own if left out." },
  at: oneOf(markers, 'The marker it stands at.'),
  look: oneOf([...Object.keys(sheet.meta.images), ...BOULDERS], 'Its picture, an image of the items sheet or a boulder. Without look, person or animal it does not show: only the dog smells it.'),
  person: oneOf(PEOPLE_IDS, 'Someone of the story (characters.json) standing there.'),
  animal: { type: 'string', description: "An animal of the engine's presets." },
  when: some(conditions(names, []), 'It is there while these hold.'),
  unless: some(conditions(names, []), 'It is not there while one of these holds.'),
  comes: { ...object({ from: oneOf(markers, 'The marker they start at.'), when: conditions(names, []) }, ['from', 'when']), description: 'Someone who comes walking from another marker while this holds.' },
  byFire: { type: 'boolean', description: 'Someone who keeps to the last campfire lit, and stands at the marker only without one.' },
  r: { type: 'number', exclusiveMinimum: 0, maximum: 3, description: 'How far round it nobody can walk, in metres.' },
  stand: { type: 'number', exclusiveMinimum: 0, maximum: 4, description: 'How far from it the survivor stops to act on it.' },
  inside: { type: 'boolean', description: 'The dog is out of sight while it is there.' },
}, ['id', 'at']));

const dialogues = (names: Names): Schema => ({
  type: 'object',
  additionalProperties: object({
    with: oneOf(PEOPLE_IDS, 'Who is talked with (characters.json).'),
    start: { type: 'string', description: 'The node it begins at.' },
    nodes: {
      type: 'object',
      additionalProperties: object({
        say: oneOf(names.texts, 'What is said: the id of a text.'),
        me: { type: 'boolean', description: 'The survivor says it.' },
        face: oneOf(FACES, 'The mood on the face of the one talked with while this is said.'),
        gesture: oneOf(GESTURES, 'What their head does as they say it.'),
        replies: { ...list(object({ text: oneOf(names.texts), go: { type: 'string', description: 'The node it goes to.' } }, ['text', 'go']), 2), description: 'Two or three answers to pick from. A node has replies, go or end.' },
        go: { type: 'string', description: 'The node that comes next.' },
        end: { const: true, description: 'The talk is over.' },
        do: { ...effects('rule', names), description: 'What happens as the talk goes on from here.' },
      }, ['say']),
    },
  }, ['with', 'start', 'nodes']),
});

const ISLANDS: Schema = list(object({
  id: { type: 'string', description: "Its story's id (src/islands.ts)." },
  slug: { type: 'string', description: 'Its name in the address, and the file name of its scene.' },
  name: { type: 'string', description: 'Its name on the chart: the id of a text.' },
  x: { type: 'number', description: 'Where its middle lies on the sea chart, in the sheet\'s pixels from the left.' },
  y: { type: 'number', description: 'The same from the top.' },
}, ['id', 'slug', 'name', 'x', 'y']));

function items(texts: string[]): Schema {
  return {
    type: 'object',
    propertyNames: { pattern: '^[A-Za-z][A-Za-z0-9]*$' },
    additionalProperties: object({
      loose: { type: 'boolean', description: 'It washes up and lies on the ground to be picked up. Needs the text "think.<item>".' },
      bait: { type: 'boolean', description: 'Gulls steal it when it is left lying out.' },
      group: { type: 'string', description: 'A kind it belongs to, such as fish.' },
      food: object({
        fills: { type: 'number', exclusiveMinimum: 0, maximum: 1, description: 'How much hunger it stills, up to 1.' },
        yum: oneOf(texts, 'The thought on eating it: the id of a text.'),
      }, ['fills', 'yum']),
    }),
  };
}

const recipes = (texts: string[]): Schema => list(object({
  at: { const: 'pot', description: 'Cooked in the pot over a fire; else it is made at the tree stump.' },
  needs: { ...list(oneOf(BAG_ITEMS), 1), description: 'What it takes from the bag: two things or more, for the pot one is enough. "fish" is any fish.' },
  makes: oneOf(BAG_ITEMS),
  thought: oneOf(texts, 'Said when it is made: the id of a text.'),
}, ['needs', 'makes', 'thought']));

const TEXTS: Schema = {
  type: 'object',
  propertyNames: { pattern: LOCA_ID.source },
  additionalProperties: object({ en: { type: 'string', description: 'English.' }, de: { type: 'string', description: 'German.' } }, ['en', 'de']),
};

/** Every schema, by its file name in schemas/. `markers`: the names of the markers in a scene. */
export function schemas(markers: (scene: string) => string[]): Record<string, Schema> {
  const texts = Object.keys(loca);
  const all: Names = { texts, goals: knownGoals(BUNDLES.flatMap((b) => b.quests)), markers: [] };
  const story = (b: Bundle): Names => ({ texts: [...texts, ...Object.keys(b.loca)], goals: reportedGoals(b.rules, b.dialogues), markers: markers(SCENE_OF[b.id]), quests: b.quests.map((q) => q.id), spots: b.spots.flatMap((s) => [s.id, ...(s.who ? [s.who] : [])]), dialogues: Object.keys(b.dialogues) });
  return {
    'items.schema.json': file('What can be in the bag', items(texts)),
    'recipes.schema.json': file('What is made at the tree stump and in the pot', recipes(texts)),
    'interactions.schema.json': file('What a hand does to a thing', interactions({ ...all, goals: [...all.goals, ...reportedGoals(RULES)] })),
    'texts.schema.json': file('Texts in both languages', TEXTS),
    'islands.schema.json': file('The islands on the sea chart', ISLANDS),
    ...Object.fromEntries(BUNDLES.filter((b) => b.spots.length).flatMap((b) => {
      const names = story(b), scenes = [...new Set(b.spots.map((s) => s.scene ?? SCENE_OF[b.id]))];
      return [
        [`interactions-${b.id}.schema.json`, file(`What a hand does to a thing on the ${b.id} island`, interactions({ ...names, goals: [...names.goals, ...all.goals] }))],
        [`spots-${b.id}.schema.json`, file(`What stands at the markers of the ${b.id} island`, spots(names, scenes.flatMap(markers)))],
        [`dialogues-${b.id}.schema.json`, file(`Who says what on the ${b.id} island`, dialogues(names))],
      ];
    })),
    ...Object.fromEntries(BUNDLES.map((b) => [`quests-${b.id}.schema.json`, file(`The quests of the ${b.id} story`, quests(story(b)))])),
  };
}
