import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compactJson, versionOf } from '../shared/json.ts';

test('what fits a line is written on one, the rest an entry a line', () => {
  assert.equal(compactJson({ a: 1, b: [2, 3], c: {}, d: [] }), '{ "a": 1, "b": [2, 3], "c": {}, "d": [] }\n');
  const long = { name: 'x'.repeat(100), at: { i: 1, j: 2 } };
  assert.equal(compactJson(long), `{\n "name": "${'x'.repeat(100)}",\n "at": { "i": 1, "j": 2 }\n}\n`);
});

test('no line is longer than it has to be, and everything reads back the same', () => {
  const data = { rows: Array.from({ length: 40 }, (_, i) => ({ id: `row-${i}`, at: [i / 3, 1 - i], to: null, on: true })), numbers: Array.from({ length: 100 }, (_, i) => i), text: 'a "quoted"\nline ö' };
  const text = compactJson(data);
  assert.deepEqual(JSON.parse(text), data);
  assert.ok(text.split('\n').every((l) => l.length <= 120));
  assert.equal(text.split('\n').filter((l) => /^ {2}\d/.test(l)).length, Math.ceil(100 / 24));
});

test('one changed number changes one line', () => {
  const list = Array.from({ length: 200 }, (_, i) => i);
  const a = compactJson(list).split('\n'), b = compactJson(list.map((n) => (n === 50 ? 12345 : n))).split('\n');
  assert.equal(a.length, b.length);
  assert.equal(a.filter((l, i) => l !== b[i]).length, 1);
});

test('what JSON drops is dropped', () => assert.equal(compactJson({ a: undefined, b: NaN }), '{ "b": null }\n'));

test('a version depends on the content, not on the layout', () => {
  const data = { a: [1, 2, { b: 'c' }] };
  assert.equal(versionOf(JSON.parse(JSON.stringify(data, null, 4))), versionOf(JSON.parse(compactJson(data))));
  assert.notEqual(versionOf(data), versionOf({ a: [1, 2, { b: 'd' }] }));
});
