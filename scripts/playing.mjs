// What the playthroughs share (scripts/playthrough.mjs, scripts/playthrough-rocky.mjs): the dev server and the browser, the fake
// clock, the calls into the game's test hook (`window.__test`, set at the end of src/main.ts), and what a player does over and
// over: picking up, tying, tidying the bag, sleeping. How it runs, and SEED, TRACE and the rest: scripts/playthrough.mjs.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('The playthrough needs Playwright (npm i -D playwright, or NODE_PATH to a global one).'); process.exit(2); }
const { createServer } = await import('vite');
const SEED = process.env.SEED === 'random' ? Math.floor(Math.random() * 1e9) : Number(process.env.SEED ?? 1);
if (!Number.isInteger(SEED) || SEED < 0 || SEED > 999999999) { console.error(`SEED must be a whole number up to 999999999, or "random" (got ${process.env.SEED}).`); process.exit(2); }

/** The npm script being played, for the message of a failure. */
let script = 'playthrough';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 8351, strictPort: false } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
export const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
// The page's Math.random from the seed too (mulberry32), before any of its scripts run.
await page.addInitScript((seed) => {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}, SEED ^ 0x1b873593);
export const errors = [];
page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

/** A call into the page that fails, rather than waits for ever, if the game has frozen. */
const within = (promise, ms, what) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what}: the page stopped answering (the game froze?)`)), ms))]);
export const T = async (fn, ...args) => {
  const out = await within(page.evaluate(([f, a]) => window.__test[f](...a), [fn, args]), 15000, fn);
  if (fn !== 'state') await traceWait(`${fn} ${JSON.stringify(args)}`);
  return out;
};
export const S = () => T('state');
export const realWait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Lets `ms` of the game's time go by (the fake clock runs the game's timers and frames up to then). */
/** TRACE_WAITS=file: every clock step and hook call with the frame count and a fingerprint of the state, to find the very moment two runs part. */
const traceWait = async (line) => {
  if (!process.env.TRACE_WAITS) return;
  const s = await page.evaluate(() => window.__test?.state() ?? null);
  (await import('node:fs')).appendFileSync(process.env.TRACE_WAITS, `${line} frames ${s?.frames} state ${s ? fingerprint(s) : '-'}\n`);
};
export const wait = async (ms) => {
  await traceWait(`wait ${ms}`);
  return within(page.clock.runFor(ms), 60000, 'the clock');
};
const t0 = Date.now();
export const log = (msg) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(3)}s] ${msg}`);

export async function fail(msg) {
  // One for each island, as they may be played at once.
  const picture = `${script.replace(':', '-')}-failure.png`;
  let state = '(no state)';
  try {
    const { beach, ...rest } = await S();
    state = JSON.stringify(rest);
    await T('draw', true);
    await wait(200);
    await page.screenshot({ path: path.join(root, picture) });
  } catch { /* the page is gone */ }
  console.error(`\nFAILED (seed ${SEED}): ${msg}\n${state}\n${errors.length ? `\nBrowser errors:\n${errors.join('\n')}` : ''}\n(screenshot: ${picture}; play it again with SEED=${SEED} npm run ${script})`);
  await Promise.race([Promise.allSettled([browser.close(), server.close()]), realWait(5000)]);
  process.exit(1);
}

/** Lets the game's time go by, a little at a time, until `cond(state)`; fails with `what` if `ms` of game time pass first. */
export async function until(what, cond, ms = 20000) {
  for (let waited = 0; ; waited += 100) {
    const s = await S();
    if (cond(s)) return s;
    if (waited >= ms) await fail(`timed out waiting for ${what} (${ms / 1000} s of the game's time)`);
    await wait(100);
  }
}
/** Puts away every thought in the story box (the game stands still while one is up), until two seconds go by with none. */
export async function settle() {
  let quiet = 0;
  for (let n = 0; n < 80 && quiet < 8; n++) {
    const s = await S();
    if (s.telling) { quiet = 0; await T('dismiss'); await wait(100); } else { quiet++; await wait(250); }
  }
}
export const idle = async (what) => {
  // What is told on the way holds the walk still: it is read first.
  for (let s; (s = await until(`${what}: the walk to end`, (s) => s.telling || (!s.walking && !s.sleeping))).walking || s.sleeping; ) await settle();
  await settle();
  return S();
};
export const lying = (s, item) => s.lying.filter((l) => l.item === item);
export const dist = (a, b) => Math.hypot(a.i - b.i, a.j - b.j);
export const count = (s, item) => s.bag.filter((i) => i === item).length;
/**
 * Taps `spot`, `up` pixels over the ground, as the player would: first, if the survivor's body covers that point on the
 * screen (a tap there would sit them down), they step to an open spot nearby from where it can be walked to, as a player
 * would tap a part of it that shows. `within`: how far from it they may stand (for a fish or a crab, in reach).
 */
export async function tapAt(spot, up = 0, within = 2.8) {
  if (await T('covers', spot.i, spot.j, up)) {
    const s = await S();
    const offsets = [];
    for (const r of [within * 0.6, within]) for (let a = 0; a < 8; a++) offsets.push([r * Math.cos((a * Math.PI) / 4 + 0.4), r * Math.sin((a * Math.PI) / 4 + 0.4)]);
    for (const [di, dj] of offsets) {
      if (!(await T('free', spot.i + di, spot.j + dj, spot))) continue;
      await T('place', spot.i + di, spot.j + dj);
      if (!(await T('covers', spot.i, spot.j, up))) break;
      await T('place', s.at.i, s.at.j);
    }
  }
  await T('tap', spot.i, spot.j, up);
}
/** Taps the nearest `item` lying on the ground (not any that `skip` says no to) until it is in the bag. */
export async function pickUp(item, skip = () => false) {
  const seen = [];
  for (let tries = 0; tries < 5; tries++) {
    const s = await S();
    // A thing lying close to others may be taken in their place (a tap takes the first thing in reach), so lone ones first.
    const lone = (l) => !s.lying.some((o) => o !== l && dist(o, l) < 1.3);
    const spots = lying(s, item).filter((l) => !skip(l)).sort((a, b) => Number(lone(b)) - Number(lone(a)) || dist(a, s.at) - dist(b, s.at));
    if (!spots.length) await fail(`no ${item} lying anywhere to pick up`);
    const before = count(s, item);
    const had = [...s.bag];
    if (tries > 0 && !lone(spots[Math.min(tries, spots.length - 1)])) await clearAround(spots[Math.min(tries, spots.length - 1)], 1.2, spots[Math.min(tries, spots.length - 1)]);
    await T('hold', null);
    await tapAt(spots[Math.min(tries, spots.length - 1)]);
    await idle(`picking up ${item}`);
    if (count(await S(), item) > before) return;
    const now = await S();
    const by = s.lying.filter((l) => dist(l, spots[Math.min(tries, spots.length - 1)]) < 1.2).map((l) => `${l.item}@${l.i},${l.j}`).join(' ');
    // Whatever a tap took in its place (a neighbour in reach) goes out onto the sand again, out of the way.
    const taken = [...now.bag];
    for (const it of had) { const k = taken.indexOf(it); if (k >= 0) taken.splice(k, 1); }
    await dump(taken);
    const target = spots[Math.min(tries, spots.length - 1)];
    seen.push(`tapped ${item} at ${target.i},${target.j}; survivor at ${now.at.i},${now.at.j}; bag ${now.bag.join(',')}; lying within 1.2 m before: ${by}; crates ${now.crates.map((c) => `${c.item}@${c.i},${c.j}`).join(' ')}; thought: ${await page.$eval('.bubble', (b) => (b.hidden ? '' : b.getAttribute('aria-label'))).catch(() => '')}`);
  }
  await fail(`could not pick up ${item}; after each try the bag and thought were:\n  ${seen.join('\n  ')}`);
}
let dumps = 0;
/** Drags things out of the bag onto the sand far from the work (the beach corner furthest from the hut), so they do not lie where they would take the taps meant for other things; and back. */
export async function dump(items) {
  if (!items.length) return;
  const s = await S();
  // Each dump to another spot of the far beach, so the things do not lie in one pile (a tap takes the first in reach).
  const far = [...s.beach].sort((a, b) => dist(b, s.hut) - dist(a, s.hut)).slice(0, 40);
  // Never where something lies already, or a later tap there takes either.
  const clear = far.filter((b) => !s.lying.some((l) => dist(l, { i: b.i + 0.8, j: b.j + 0.4 }) < 1.6));
  const corner = (clear.length ? clear : far)[(dumps++ * 3) % (clear.length || far.length)];
  await T('place', corner.i, corner.j);
  let spread = 0;
  for (const item of items) {
    const k = (await S()).bag.indexOf(item);
    if (k >= 0) { await T('hold', null); await T('drop', k, corner.i + 0.8 + spread, corner.j + 0.4 - spread); spread += 0.9; await wait(1500); }
  }
  await T('place', s.at.i, s.at.j);
}
/** Picks up whatever lies within `r` metres of a spot (but `keep`) and puts it out of the way, so a tap on that spot takes what it was meant for. */
export async function clearAround(spot, r = 1.4, keep = null) {
  for (let n = 0; n < 8; n++) {
    const s = await S();
    // `keep`: the thing a tap is meant for, which stays where it lies.
    const near = s.lying.filter((l) => dist(l, spot) < r && !(keep && dist(l, keep) < 0.02));
    if (!near.length) return;
    const had = [...s.bag];
    await T('hold', null);
    await tapAt(near[0]);
    await idle('clearing the way');
    const now = await S();
    const taken = [...now.bag];
    for (const it of had) { const k = taken.indexOf(it); if (k >= 0) taken.splice(k, 1); }
    if (!taken.length) return;
    await dump(taken);
  }
}
/** Makes room in the bag as the player does: eats what is food (dragged onto the survivor), drags the rest out onto the sand (so nothing in it is in the way of what comes). */
export async function tidy(keep = []) {
  await T('hold', null);
  const food = ['coconut', 'fish', 'wrasse', 'snapper', 'crab', 'fishSoup'];
  for (let n = 0; n < 12; n++) {
    const k = (await S()).bag.findIndex((it) => food.includes(it) && !keep.includes(it));
    if (k < 0) break;
    await T('eat', k); await wait(100);
  }
  await dump((await S()).bag.filter((it) => !keep.includes(it)));
}
export const slotOf = async (item) => (await S()).bag.indexOf(item);
/** Makes something at the tree stump, or at `pot` (the kitchen or a campfire) of the kinds of things named, as the player does: a tap on it, each thing tapped in the bag, Craft or Cook, and out by the arrow; then back to where the survivor was. */
export async function craft(things, makes, pot) {
  const s = await S(), at = pot ?? s.spots.find((x) => x.id === 'treeStump');
  if (!at) await fail('no tree stump here');
  await T('hold', null);
  await T('place', at.i + (pot ? 0 : 0.95), at.j + (pot ? 1 : 0));
  await wait(200);
  const click = async (at, what) => { if (!await page.evaluate((q) => { const b = document.querySelector(q), seen = !!b?.checkVisibility(); if (seen) b.click(); return seen; }, at)) await fail(`${what} does not show`); await wait(100); };
  await tapAt(at, at.up ?? 4);
  await idle('walking up to it');
  for (const t of things) await click(`.bag [data-item="${t}"]`, `${t} in the bag`);
  await click(`.tray [aria-label="${pot ? 'Cook' : 'Craft'}"]`, "the tray's button");
  await until(`the ${makes} in the bag`, (x) => x.bag.includes(makes));
  // A quest done by it has shut the bag, and with it the crafting.
  if (await page.evaluate(() => !document.querySelector('.bag').classList.contains('shut'))) await click('.leave', 'the way out');
  await settle();
  await T('place', s.at.i, s.at.j);
}
/** Walks to the blanket (the hut's middle): a thing lying near it may take the tap, so such things are cleared away and it is tapped again. */
export async function toBlanket(what) {
  for (let tries = 0; tries < 4; tries++) {
    const s = await S();
    await T('hold', null);
    await tapAt(s.blanket); await idle(what);
    const now = await S();
    // (The walk ends on the blanket, a metre or so from its middle.)
    if (dist(now.at, now.blanket) < 1.6) return;
    log(`   ${what}: ended at ${now.at.i},${now.at.j}, not at the blanket; bag ${now.bag.join(',')}`);
    await clearAround(now.blanket, 1.6);
  }
  await fail(`${what}: could not get to the blanket`);
}
/** Walks to the blanket (the hut's middle) and sleeps; through any wake-up in the night, until the morning. */
export async function sleepThrough(what) {
  await T('fill');
  const s = await S();
  // The fish and the crab are reached from the water's edge: back onto the sand first.
  await T('place', s.blanket.i + 1.2, s.blanket.j);
  await toBlanket(`${what}: walking to the blanket`);
  await T('sleep');
  await until(`${what}: falling asleep`, (x) => x.sleeping, 6000);
  await until(`${what}: waking`, (x) => !x.sleeping, 40000);
  await settle();
}
/** Lies down on the blanket and picks how long to rest in the box, as the player does: `dark`, `bit` or `morning`; until the survivor is up again. */
export async function rest(how, what) {
  const s = await S();
  // From the water's edge, back onto the sand first.
  await T('place', s.blanket.i + 1.2, s.blanket.j);
  await toBlanket(`${what}: walking to the blanket`);
  await T('ask');
  const { told } = await until(`${what}: the question how long`, (x) => x.told?.key.startsWith('rest.'), 3000);
  await wait(800);
  const n = { dark: 0, bit: 0, morning: told.replies - 2 }[how];
  await T('goOn', n);
  await until(`${what}: falling asleep`, (x) => x.sleeping, 6000);
  await until(`${what}: waking`, (x) => !x.sleeping, 40000);
  await settle();
}
/** A short hash of the game's state, to compare two runs step by step (FNV-1a over its JSON). */
export function fingerprint(s) {
  let h = 2166136261;
  for (const ch of JSON.stringify(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const STOP_AFTER = Number(process.env.STOP_AFTER) || Infinity;
let steps = 0;
export const step = async (name, f) => {
  if (steps >= STOP_AFTER) return;
  steps++;
  log(`… ${name}`);
  await f();
  const s = await S();
  log(`✓ ${name} (quest ${s.quest.n + 1} "${s.quest.id}"${s.quest.done ? ', done' : ''}, day ${s.day}; state ${fingerprint(s)})`);
  // TRACE=file: the whole state after each step, one line each, to tell where two runs part.
  if (process.env.TRACE) (await import('node:fs')).appendFileSync(process.env.TRACE, `${name}\t${JSON.stringify(s)}\n`);
};
export const questIs = (id) => async (what) => { const s = await S(); if (s.quest.id !== id) await fail(`${what}: expected quest "${id}", found "${s.quest.id}"`); return s; };

process.on('unhandledRejection', (e) => fail(String(e?.message ?? e)));
process.on('uncaughtException', (e) => fail(String(e?.message ?? e)));

// Clicked from inside the page: Playwright's own click waits for animation frames to see the button stand still, and
// those would let the game run on real time, a few frames more or less each run.
export const press = (label) => within(page.evaluate((l) => { const b = document.querySelector(`button[aria-label="${l}"]`); if (!b) throw new Error(`no ${l} button`); b.click(); }, label), 15000, label);

/** Taps the bag's slot of the thing called `name` (its English name). */
export const tapSlot = (name) => within(page.evaluate((n) => { const b = [...document.querySelectorAll('.bag button')].find((x) => x.title === n || x.title.startsWith(`${n} ×`)); if (!b) throw new Error(`no ${n} in the bag`); b.click(); }, name), 15000, name);
/** Presses a button the player can see, waiting a moment for it to show. */
export async function pressSeen(label) {
  await wait(200);
  if (!await page.evaluate((l) => !!document.querySelector(`button[aria-label="${l}"]`)?.checkVisibility(), label)) await fail(`the ${label} button does not show`);
  await press(label);
}
/** What the survivor's passing thought says, or ''. */
export const thought = () => page.evaluate(() => { const b = document.querySelector('.bubble'); return b.hidden ? '' : b.getAttribute('aria-label'); });

/** Opens the game at `address` (a slug, a query, or both) and makes a player: until the survivor wakes on the beach. `name`: the npm script. */
export async function begin(name, address = '') {
  script = name;
  // The game's time is ours from before the page loads: it passes only as the script lets it (a fixed date, the clock
  // stopped), so not one frame runs on real time; and from the first step on nothing is drawn.
  const T0 = Date.UTC(2026, 0, 1, 8);
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  log(`seed ${SEED}`);
  await page.goto(`${url}${address}${address.includes('?') ? '&' : '?'}seed=${SEED}`, { waitUntil: 'load' });
  await within(page.waitForFunction(() => window.__test, null, { polling: 50 }), 30000, 'the test hook');
  await T('draw', false);
  // Frames come on a grid of 16 ms that the page's load time shifts a little each run: on until a frame has just run, so
  // every wait from here starts at the same point of the grid, and covers the same frames.
  const framesNow = async () => (await S()).frames;
  for (let f = await framesNow(), n = 0; n < 40 && (await framesNow()) === f; n++) await page.clock.runFor(1);
  await wait(1500);
  // A game asked for at a quest has begun already.
  if (address.includes('quest=')) await until('the quest asked for', (s) => s.present && s.telling);
  else await newSurvivor();
  await settle();
}

/** From the menu: a new game, with a survivor made for it. */
export async function newSurvivor() {
  await press('New game');
  await wait(1200);
  await press('Start');
  await page.fill('input[aria-label="Name"]', 'Robin');
  await press('Yes');
  await until('the survivor to wake on the beach', (s) => s.present && !s.sleeping && s.telling, 30000);
}

/** The end of a playthrough of `all` steps: fails on any error the game logged, else says `done` and exits. */
export async function finish(all, done) {
  if (errors.length) await fail(`the game logged errors:\n${errors.join('\n')}`);
  log(steps >= all ? done : `Stopped after ${steps} steps (STOP_AFTER), no errors.`);
  // Closing the dev server can hang for a minute on its open sockets: a few seconds, then out.
  await Promise.race([Promise.allSettled([browser.close(), server.close()]), realWait(3000)]);
  process.exit(0);
}
