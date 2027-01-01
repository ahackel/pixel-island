import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUNDLES, SCENE_OF } from './islands.ts';
import loca from './content/loca.json' with { type: 'json' };
import { finishedIslands, finishIsland, islandAt, ISLANDS, lastPlayed, pathTo, playing, savedDay, saveKey } from './voyage.ts';

test('every story is an island on the chart, with a name, and its address is its scene', () => {
  assert.deepEqual(ISLANDS.map((i) => i.id), BUNDLES.map((b) => b.id));
  for (const i of ISLANDS) assert.ok(i.name in loca && SCENE_OF[i.id] === i.slug && /^[a-z][a-z-]*$/.test(i.slug), i.id);
});

test('the islands lie apart on the chart, inside its frame', () => {
  for (const [k, a] of ISLANDS.entries()) {
    assert.ok(a.x > 35 && a.x < 237 && a.y > 20 && a.y < 110, a.id);
    for (const b of ISLANDS.slice(k + 1)) assert.ok(Math.abs(a.x - b.x) > 70 || Math.abs(a.y - b.y) > 50, `${a.id} and ${b.id}`);
  }
});

test('the address names an island by its last part, wherever the game is served', () => {
  for (const path of ['/rocky-island', '/rocky-island/', '/pixel-island/rocky-island/', '/pixel-island/rocky-island/index.html']) assert.equal(islandAt(path)?.id, 'rocky', path);
  assert.equal(islandAt('/tutorial')?.id, 'tutorial');
  for (const path of ['/', '/pixel-island/', '/index.html', '/atlantis']) assert.equal(islandAt(path), null, path);
});

test('from any page of the game the way to an island is right', () => {
  for (const from of ['/', '/index.html', '/tutorial', '/tutorial/', '/rocky-island/index.html']) assert.equal(pathTo('rocky-island', from), '/rocky-island/', from);
  for (const from of ['/pixel-island', '/pixel-island/', '/pixel-island/tutorial/']) assert.equal(pathTo('tutorial', from), '/pixel-island/tutorial/', from);
});

test('each island has its own save; the tutorial keeps the one from before there were others', () => {
  assert.equal(saveKey('tutorial'), 'pixel-island-save');
  assert.equal(new Set(ISLANDS.map((i) => saveKey(i.id))).size, ISLANDS.length);
});

test('the last island played and those finished are remembered, and nonsense in storage does no harm', () => {
  const kept = new Map<string, string>();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
  try {
    assert.equal(lastPlayed(), 'tutorial');
    playing('rocky');
    assert.equal(lastPlayed(), 'rocky');
    finishIsland('tutorial');
    finishIsland('tutorial');
    assert.deepEqual(finishedIslands(), ['tutorial']);
    assert.equal(savedDay('rocky'), null);
    kept.set(saveKey('rocky'), '{"day":4}');
    assert.equal(savedDay('rocky'), 4);
    for (const bad of ['{', '3', '{"day":"x"}', 'null']) { kept.set(saveKey('rocky'), bad); assert.equal(savedDay('rocky'), null, bad); }
    playing('atlantis');
    assert.equal(lastPlayed(), 'tutorial');
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete (globalThis as any).localStorage;
  }
});

test('every island has a playthrough, which the checks on GitHub run', () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const scripts = JSON.parse(read('package.json')).scripts as Record<string, string>;
  const matrix = read('.github/workflows/check.yml').match(/island: \[(.*)\]/)?.[1] ?? '';
  for (const { id } of ISLANDS) {
    const [name, file] = id === 'tutorial' ? ['playthrough', 'scripts/playthrough.mjs'] : [`playthrough:${id}`, `scripts/playthrough-${id}.mjs`];
    assert.equal(scripts[name], `node ${file}`, `package.json has no script "${name}" for ${id}`);
    assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${file} is missing`);
    assert.ok(matrix.includes(`'${name}'`), `check.yml does not run ${name}`);
  }
});
