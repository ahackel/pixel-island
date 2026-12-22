import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { contentSave } from '../dev/content-plugin.ts';
import { compactJson, versionOf } from '../shared/json.ts';
import { encodePng } from '../shared/png.ts';
import { imgFromRows, pack } from '../engine/core/images.ts';

/** The save endpoint on a folder of its own, a git repo whose last commit has `walls.json`. */
async function project(run: (o: { dir: string; ask: (method: string, name: string, o?: { body?: unknown; base?: string; headers?: Record<string, string> }) => Promise<{ status: number; body: any }>; told: any[] }) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pixel-save-'));
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, stdio: 'ignore' });
  mkdirSync(path.join(dir, 'images'));
  writeFileSync(path.join(dir, 'walls.json'), compactJson({ mine: [1] }));
  git('init'); git('add', '.'); git('commit', '-m', 'start');
  const told: any[] = [];
  let handler: any;
  const plugin = contentSave({ dir }) as any;
  plugin.configureServer({ middlewares: { use: (_: string, fn: any) => { handler = fn; } }, ws: { send: (_: string, data: any) => told.push(data) } });
  const server = createServer((req, res) => handler(req, res)).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await run({ dir, told, ask: async (method, name, { body, base, headers } = {}) => {
      const r = await fetch(`${url}/${name}`, { method, headers: { 'x-pixel-save': 'tab', ...(base && { 'x-pixel-base': base }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await r.text();
      return { status: r.status, body: r.ok ? JSON.parse(text) : text };
    } });
  } finally {
    server.close();
    rmSync(dir, { recursive: true });
  }
}
const read = (dir: string, name: string) => JSON.parse(readFileSync(path.join(dir, name), 'utf8'));

test('a file is written over the version it is based on, and never over another', () => project(async ({ dir, ask, told }) => {
  const first = await ask('POST', 'walls.json', { body: { mine: [2] }, base: versionOf({ mine: [1] }) });
  assert.equal(first.status, 200);
  assert.equal(first.body.version, versionOf({ mine: [2] }));
  assert.deepEqual(told, [{ name: 'walls.json', version: first.body.version, tab: 'tab' }]);
  // A second page that loaded the file before that.
  const late = await ask('POST', 'walls.json', { body: { mine: [3] }, base: versionOf({ mine: [1] }) });
  assert.equal(late.status, 409);
  assert.deepEqual(read(dir, 'walls.json'), { mine: [2] });
  assert.equal((await ask('DELETE', 'walls.json', { base: versionOf({ mine: [1] }) })).status, 409);
  assert.equal((await ask('POST', 'walls.json', { body: { mine: [3] } })).status, 409, 'without a version nothing is written');
  // On purpose.
  assert.equal((await ask('POST', 'walls.json', { body: { mine: [3] }, base: '*' })).status, 200);
  assert.deepEqual(read(dir, 'walls.json'), { mine: [3] });
}));

test('a new file is only made where there is none', () => project(async ({ dir, ask }) => {
  const made = await ask('POST', 'scenes/cove.json', { body: { a: 1 }, base: 'new' });
  assert.equal(made.status, 200);
  assert.equal((await ask('POST', 'scenes/cove.json', { body: { a: 2 }, base: 'new' })).status, 409);
  assert.equal((await ask('DELETE', 'scenes/cove.json', { base: made.body.version })).body.version, 'new');
  assert.equal(existsSync(path.join(dir, 'scenes/cove.json')), false);
}));

test('only pages of this server can save', () => project(async ({ dir, ask }) => {
  const base = versionOf({ mine: [1] });
  assert.equal((await ask('POST', 'walls.json', { body: {}, base, headers: { origin: 'https://example.com' } })).status, 403);
  assert.equal((await ask('POST', 'walls.json', { body: {}, base, headers: { origin: 'null' } })).status, 403);
  assert.equal((await ask('POST', 'walls.json', { body: {}, base, headers: { 'x-pixel-save': '' } })).status, 403);
  assert.deepEqual(read(dir, 'walls.json'), { mine: [1] });
}));

test('only content files can be named', () => project(async ({ ask }) => {
  for (const name of ['..%2Fpackage.json', '%2Fetc%2Fx.json', '.git%2Fx.json', 'walls.ts', 'images/icons.json', '']) assert.equal((await ask('POST', name, { body: {}, base: 'new' })).status, 400, name);
}));

test('a sheet is saved with its atlas or not at all', () => project(async ({ dir, ask }) => {
  const packed = pack('faces', 'game', [imgFromRows('dot', 'game', [['aa', 'a.']], { a: '#ff0000' })]);
  const png = Buffer.from(encodePng(packed, (b) => new Uint8Array(deflateSync(b)))).toString('base64');
  const wrong = structuredClone(packed.atlas);
  wrong.meta.size.w++;
  assert.equal((await ask('POST', 'images/faces', { body: { png, atlas: wrong }, base: 'new' })).status, 400);
  assert.equal((await ask('POST', 'images/faces', { body: { png: 'AAAA', atlas: packed.atlas }, base: 'new' })).status, 400);
  assert.equal(existsSync(path.join(dir, 'images/faces.png')), false);
  assert.equal((await ask('POST', 'images/faces', { body: { png, atlas: packed.atlas }, base: 'new' })).status, 200);
  assert.deepEqual(read(dir, 'images/faces.json'), packed.atlas);
  assert.equal((await ask('POST', 'images/faces', { body: { png, atlas: packed.atlas }, base: 'new' })).status, 409);
}));

test('a file goes back to the last commit', () => project(async ({ dir, ask }) => {
  assert.deepEqual((await ask('GET', 'walls.json')).body, { committed: true, changed: false });
  await ask('POST', 'walls.json', { body: { mine: [9] }, base: '*' });
  assert.deepEqual((await ask('GET', 'walls.json')).body, { committed: true, changed: true });
  assert.equal((await ask('POST', 'walls.json?revert')).status, 200);
  assert.deepEqual(read(dir, 'walls.json'), { mine: [1] });
  await ask('POST', 'props.json', { body: {}, base: 'new' });
  assert.deepEqual((await ask('GET', 'props.json')).body, { committed: false, changed: true });
  assert.equal((await ask('POST', 'props.json?revert')).status, 404);
  assert.deepEqual((await ask('GET', 'images/none')).body, { committed: false, changed: false });
}));
