import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { made } from '../scripts/schemas.ts';
import { BUNDLES } from './islands.ts';

const at = (path: string) => new URL(`../${path}`, import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(at(path), 'utf8'));

/** What is wrong with a value by a schema, as lines: only the words src/schemas.ts uses, and any other fails. */
function wrong(s: any, v: any, path = '$'): string[] {
  const out: string[] = [];
  const no = (why: string) => void out.push(`${path}: ${why}`);
  const isObject = !!v && typeof v === 'object' && !Array.isArray(v);
  for (const [word, x] of Object.entries<any>(s)) {
    if (['$schema', 'title', 'description'].includes(word)) continue;
    else if (word === 'type') { if (!(x === 'array' ? Array.isArray(v) : x === 'object' ? isObject : x === 'integer' ? Number.isInteger(v) : typeof v === x)) no(`not of type ${x}`); }
    else if (word === 'pattern') { if (!new RegExp(x).test(v)) no(`does not look like ${x}`); }
    else if (word === 'enum') { if (!x.includes(v)) no(`"${v}" is not one of the known names`); }
    else if (word === 'const') { if (v !== x) no(`not ${x}`); }
    else if (word === 'minimum') { if (v < x) no('too small'); }
    else if (word === 'exclusiveMinimum') { if (v <= x) no('too small'); }
    else if (word === 'maximum') { if (v > x) no('too big'); }
    else if (word === 'minItems') { if (v?.length < x) no('too few'); }
    else if (word === 'items') { if (Array.isArray(v)) v.forEach((e, i) => out.push(...wrong(x, e, `${path}[${i}]`))); }
    else if (word === 'required') { for (const k of x) if (!isObject || !(k in v)) no(`needs ${k}`); }
    else if (word === 'properties') { if (isObject) for (const k of Object.keys(v)) if (k in x) out.push(...wrong(x[k], v[k], `${path}.${k}`)); }
    else if (word === 'additionalProperties') { if (isObject) for (const k of Object.keys(v)) if (!(k in (s.properties ?? {}))) { if (x === false) no(`unknown field ${k}`); else out.push(...wrong(x, v[k], `${path}.${k}`)); } }
    else if (word === 'propertyNames') { if (isObject) for (const k of Object.keys(v)) if (!new RegExp(x.pattern).test(k)) no(`bad name ${k}`); }
    else if (word === 'minProperties') { if (isObject && Object.keys(v).length < x) no('empty'); }
    else if (word === 'maxProperties') { if (isObject && Object.keys(v).length > x) no('more than one key'); }
    else if (word === 'anyOf') { if (!x.some((one: any) => !wrong(one, v).length)) no('fits none of the forms'); }
    else if (word === 'not') { if (!wrong(x, v).length) no('has what may not go together'); }
    else assert.fail(`the test does not know the schema word ${word}`);
  }
  return out;
}

const schemaOf = (file: string) => (read('.vscode/settings.json')['json.schemas'] as { fileMatch: string[]; url: string }[]).find((s) => s.fileMatch.includes(`/${file}`))?.url.replace('./', '');

test('the schemas in schemas/ are those the game makes now (npm run schemas writes them)', () => {
  assert.deepEqual(readdirSync(at('schemas')).sort(), Object.keys(made()).sort());
  for (const [name, text] of Object.entries(made())) assert.equal(readFileSync(at(`schemas/${name}`), 'utf8'), text, `${name} is out of date: npm run schemas`);
});

test('the content fits its schemas, and every file written by hand has one', () => {
  const files = ['items', 'recipes', 'interactions', 'loca', 'islands'].map((f) => `src/content/${f}.json`);
  for (const b of BUNDLES) files.push(...readdirSync(at(`src/content/islands/${b.id}`)).map((f) => `src/content/islands/${b.id}/${f}`));
  for (const f of files) {
    const schema = schemaOf(f);
    assert.ok(schema, `${f} has no schema in .vscode/settings.json`);
    assert.deepEqual(wrong(read(schema), read(f)), [], f);
  }
});

test('mistakes in content are marked', () => {
  const quest = { id: 'a', goal: 'eat', icon: 'coconut', thought: 'quest.eat' };
  const quests = (q: object) => wrong(read('schemas/quests-tutorial.schema.json'), [{ ...quest, ...q }]).length;
  assert.equal(quests({}), 0);
  for (const bad of [{ goal: 'dance' }, { count: 0 }, { icon: 'dragon' }, { thought: 'nope' }, { coutn: 2 }, { start: [{ reach: 'eat' }] }, { start: [{ weather: 'rain', strike: true }] },
    { start: [{ stones: { n: 2, at: 'nowhere' } }] }, { start: [{ stones: { n: 2, at: 'stones', near: 3 } }] }]) assert.ok(quests(bad), JSON.stringify(bad));
  assert.ok(wrong(read('schemas/interactions.schema.json'), [{ on: 'crate', hand: 'sword', do: [{ think: 'think.crate' }] }]).length);
  const rule = { on: 'spot', who: 'web', do: [{ think: 'i2.web' }] };
  const rules = (r: object) => wrong(read('schemas/interactions-rocky.schema.json'), [{ ...rule, ...r }]).length;
  assert.equal(rules({ when: ['flag:burnt.$', 'quest:dog', 'has:fire'] }), 0);
  for (const bad of [{ who: 'dragon' }, { when: 'quest:nap' }, { when: 'flag:' }, { do: [{ talk: 'nobody' }] }]) assert.ok(rules(bad), JSON.stringify(bad));
  assert.ok(wrong(read('schemas/texts.schema.json'), { a: { en: 'only English' } }).length, 'a text needs both languages');
});
