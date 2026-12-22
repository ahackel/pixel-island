// JSON schemas of the content written by hand (quests, items, recipes, interactions, texts), so a code editor completes
// the names, explains the fields and marks mistakes while typing. They are made from the lists the game itself checks
// against, so they cannot disagree with it; what a schema cannot say (an order, a rule never reached) stays with `npm test`.
// scripts/schemas.ts writes them to schemas/; .vscode/settings.json says which file each is for.
import loca from './content/loca.json' with { type: 'json' };
import { BAG_ITEMS, GROUPS, LOOSE } from './crafts.ts';
import { ALLOWED, HANDLERS, KINDS, LOCA_ID, MAX_NEAR, type Where } from './effects.ts';
import { CONDITIONS, HAS, HELD, RULES, TARGETS } from './interactions.ts';
import { BUNDLES, type Bundle } from './islands.ts';
import { EXTRA_ICONS, knownGoals, reportedGoals } from './quests.ts';

type Schema = Record<string, unknown>;

const oneOf = (names: Iterable<string>, description?: string): Schema => ({ enum: [...new Set(names)].sort(), ...(description && { description }) });
const object = (properties: Record<string, Schema>, required: string[] = [], more: Schema = {}): Schema => ({ type: 'object', properties, required, additionalProperties: false, ...more });
const list = (items: Schema, minItems = 1): Schema => ({ type: 'array', items, minItems });
/** One of a kind, or a list of them. */
const some = (one: Schema, description: string): Schema => ({ description, anyOf: [one, list(one)] });
const file = (title: string, schema: Schema): Schema => ({ $schema: 'http://json-schema.org/draft-07/schema#', title, ...schema });

interface Names { texts: string[]; goals: string[]; markers: string[] }

/** The effects a list may hold where it stands: each an object with one key. */
function effects(where: Where, { texts, goals, markers }: Names): Schema {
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
    room: { const: true, description: 'Stop here, saying so, if the bag is full.' },
    weather: oneOf(KINDS, 'The weather that lasts from now.'),
    washUp: { description: 'Things the sea leaves on the beach.', anyOf: [things, placed('items', things)] },
    stones: { description: 'Stones laid on the beach; from then on there is always one to find.', anyOf: [stones, placed('n', stones)] },
    strike: { const: true, description: 'Lightning waits to strike a palm.' },
  };
  return list(object(Object.fromEntries(ALLOWED[where].map((key) => [key, values[key]])), [], { minProperties: 1, maxProperties: 1 }));
}

const quests = (names: Names): Schema => list(object({
  id: { type: 'string', description: 'A name of its own in this story.' },
  goal: oneOf(names.goals, 'What the quest waits for: something the game or an interaction reports.'),
  count: { type: 'integer', minimum: 1, maximum: 20, description: 'How many times the goal must happen (1 if left out).' },
  now: { type: 'boolean', description: 'Starts as soon as the quest before is done, not the next morning.' },
  night: { type: 'boolean', description: 'Starts in the night after the quest before is done: it wakes the survivor.' },
  start: { ...effects('start', names), description: 'What happens as it starts, in this order.' },
  icon: oneOf([...BAG_ITEMS, ...EXTRA_ICONS], 'The picture in the corner.'),
  thought: oneOf(names.texts, 'Said when it starts, and again at a tap on its icon: the id of a text.'),
}, ['id', 'goal', 'icon', 'thought']));

function interactions(names: Names): Schema {
  const condition = oneOf([...CONDITIONS, ...[...BAG_ITEMS, ...GROUPS].map((n) => HAS + n)]);
  return list(object({
    on: oneOf(TARGETS, 'The thing in the world acted on.'),
    hand: some(oneOf(HELD), 'What the hand holds: an item, a list of them, or empty. Left out: anything.'),
    when: some(condition, 'What must hold.'),
    unless: some(condition, 'What must not hold.'),
    do: { ...effects('rule', names), description: 'What happens, in this order. The first rule that fits wins.' },
  }, ['on', 'do']));
}

function items(texts: string[]): Schema {
  return {
    type: 'object',
    propertyNames: { pattern: '^[A-Za-z][A-Za-z0-9]*$' },
    additionalProperties: object({
      loose: { type: 'boolean', description: 'It washes up and lies on the ground to be picked up. Needs the text "think.<item>".' },
      group: { type: 'string', description: 'A kind it belongs to, such as fish.' },
      food: object({
        fills: { type: 'number', exclusiveMinimum: 0, maximum: 1, description: 'How much hunger it stills, up to 1.' },
        label: oneOf(texts, 'What its bag slot says: the id of a text.'),
        yum: oneOf(texts, 'The thought on eating it: the id of a text.'),
      }, ['fills', 'label', 'yum']),
    }),
  };
}

const recipes = (texts: string[]): Schema => list(object({
  needs: { ...list(oneOf(BAG_ITEMS), 2), description: 'What it takes from the bag.' },
  makes: oneOf(BAG_ITEMS),
  thought: oneOf(texts, 'Said when it is made: the id of a text.'),
}, ['needs', 'makes', 'thought']));

const TEXTS: Schema = {
  type: 'object',
  propertyNames: { pattern: LOCA_ID.source },
  additionalProperties: object({ en: { type: 'string', description: 'English.' }, de: { type: 'string', description: 'German.' } }, ['en', 'de']),
};

/** Every schema, by its file name in schemas/. `markers`: the names of the markers in the scene a story is played on. */
export function schemas(markers: (story: string) => string[]): Record<string, Schema> {
  const texts = Object.keys(loca);
  const all: Names = { texts, goals: knownGoals(BUNDLES.flatMap((b) => b.quests)), markers: [] };
  const story = (b: Bundle): Names => ({ texts: [...texts, ...Object.keys(b.loca)], goals: reportedGoals(b.rules), markers: markers(b.id) });
  return {
    'items.schema.json': file('What can be in the bag', items(texts)),
    'recipes.schema.json': file('What ties together in the bag', recipes(texts)),
    'interactions.schema.json': file('What a hand does to a thing', interactions({ ...all, goals: [...all.goals, ...reportedGoals(RULES)] })),
    'texts.schema.json': file('Texts in both languages', TEXTS),
    ...Object.fromEntries(BUNDLES.map((b) => [`quests-${b.id}.schema.json`, file(`The quests of the ${b.id} story`, quests(story(b)))])),
  };
}
