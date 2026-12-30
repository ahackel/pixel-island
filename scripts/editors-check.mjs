// Opens every editor in a real browser and fails when one shows an error, writes to the project just by being opened, lets
// Ctrl+S reach the browser, or has a control cut off by its panel or the window, in English and German, on a wide and a
// narrow window, in every tab of its panels. In one of them it also changes a thing and takes it back, and expects each to be
// saved by itself.
//
//   npm run check:editors:browser            (needs Playwright with a Chromium; it starts the dev server itself)
//   ONLY=scene,body npm run check:editors:browser
//
// Nothing is ever written: saving is answered here instead of by the dev server.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { TOOLS } from '../engine/shared/tools.ts';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('This check needs Playwright (npm i -D playwright, or NODE_PATH to a global one).'); process.exit(2); }
const { createServer } = await import('vite');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'silent', server: { port: 8361, strictPort: false } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();

const VIEWS = [{ lang: 'en', width: 1440 }, { lang: 'de', width: 1440 }, { lang: 'en', width: 1100 }, { lang: 'de', width: 1100 }, { lang: 'en', width: 1280, height: 800 }];
/** At once: more pages than this only wait for each other. */
const AT_ONCE = 4;
/** Known and harmless: the browser's note that a resize is drawn a frame later. */
const HARMLESS = /ResizeObserver loop/;

/** The controls cut off to the right or left by the nearest box that hides or scrolls sideways, or by the window. In the page. */
const cutOff = () => {
  const out = new Set();
  for (const e of document.querySelectorAll('button, input, select, textarea, .unumber, .uslider, .ubar, .uchooser, .ugroup')) {
    const box = e.getBoundingClientRect();
    if (!box.width || !box.height || !e.checkVisibility({ visibilityProperty: true })) continue;
    let left = 0, right = innerWidth;
    for (let a = e.parentElement; a; a = a.parentElement) {
      if (!/hidden|auto|scroll|clip/.test(getComputedStyle(a).overflowX)) continue;
      const b = a.getBoundingClientRect();
      [left, right] = [Math.max(left, b.left), Math.min(right, b.right)];
    }
    const over = Math.max(box.right - right, left - box.left);
    // Labels and pins lying in a scene are cut by its edge like everything in it.
    if (over > 3 && !e.closest('.desk-label, .desk-pin')) out.add(`${e.title || e.ariaLabel || e.className} (${Math.round(over)}px)`);
  }
  // The buttons floating over a view cover neither each other nor the tools.
  const floating = [...document.querySelectorAll('.uview > *, .uturn, .zoom > *, .toolwrap, .brushgizmo, .story .urow > *')].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => [e, e.getBoundingClientRect()]);
  floating.forEach(([a, p], n) => floating.slice(n + 1).forEach(([b, q]) => {
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) out.add(`${a.title || a.ariaLabel || a.className} under ${b.title || b.ariaLabel || b.className}`);
  }));
  return [...out];
};

async function check(tool, { lang, width, height = 900 }) {
  const problems = [];
  const context = await browser.newContext({ viewport: { width, height }, locale: lang });
  const page = await context.newPage();
  page.on('pageerror', (e) => HARMLESS.test(e.message) || problems.push(`error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !HARMLESS.test(m.text()) && problems.push(`console: ${m.text()}`));
  await page.route('**/__save/**', (route) => {
    problems.push(`saves without a change: ${route.request().method()} ${new URL(route.request().url()).pathname}`);
    return route.fulfill({ status: 503, body: 'not in this check' });
  });
  try {
    await page.goto(`${base}engine/tools/${tool}/`);
    await page.waitForSelector('.uheader .pbtn', { timeout: 20000 });
    await page.waitForTimeout(700);
    const seen = new Set();
    const look = async (where) => {
      for (const c of await page.evaluate(cutOff)) if (!seen.has(c)) { seen.add(c); problems.push(`cut off${where}: ${c}`); }
    };
    await look('');
    const tabs = page.locator('.utabs__tab:visible');
    for (let i = 0; i < await tabs.count(); i++) {
      const name = await tabs.nth(i).getAttribute('aria-label');
      await tabs.nth(i).click();
      await page.waitForTimeout(120);
      await look(` in the tab ${name}`);
    }
    // As long as a change waits to be saved, and some more.
    await page.waitForTimeout(900);
    const prevented = await page.evaluate(() => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })));
    if (!prevented) problems.push('Ctrl+S opens the browser\'s own save dialog');
  } catch (e) {
    problems.push(`stopped: ${e.message.split('\n')[0]}`);
  }
  await context.close();
  return [...new Set(problems)];
}

/** A change is saved by itself, once, and undo saves the file as it was. Every editor saves through the same code (engine/shared/autosave.ts). */
async function checkSaving() {
  const problems = [], saved = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
  const page = await context.newPage();
  await page.route('**/__save/**', (route) => {
    saved.push({ file: new URL(route.request().url()).pathname, data: route.request().postDataJSON() });
    return route.fulfill({ json: { version: `v${saved.length}` } });
  });
  try {
    await page.goto(`${base}engine/tools/particles/`);
    const name = page.locator('.uheader .name input');
    await name.fill('Changed by the check');
    await name.press('Enter');
    await page.waitForTimeout(1500);
    if (saved.length !== 1 || !saved[0].file.endsWith('/particles.json') || !JSON.stringify(saved[0].data).includes('Changed by the check')) problems.push(`a change was saved ${saved.length} times, expected once`);
    if (await page.textContent('.usave') !== 'Saved') problems.push(`the header says "${await page.textContent('.usave')}" after saving`);
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(1500);
    const before = JSON.parse(readFileSync(path.join(root, 'src/content/particles.json'), 'utf8'));
    if (saved.length !== 2 || JSON.stringify(saved[1].data) !== JSON.stringify(before)) problems.push('undo did not save the file as it was');
  } catch (e) {
    problems.push(`stopped: ${e.message.split('\n')[0]}`);
  }
  await context.close();
  return problems;
}

/** F2 in the game opens the scene editor where the survivor stands, and F2 there goes on with the game where it was left. */
async function checkThereAndBack() {
  const problems = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en' });
  const page = await context.newPage();
  page.on('pageerror', (e) => HARMLESS.test(e.message) || problems.push(`error: ${e.message}`));
  await page.route('**/__save/**', (route) => {
    problems.push(`saves without a change: ${new URL(route.request().url()).pathname}`);
    return route.fulfill({ status: 503, body: 'not in this check' });
  });
  const ready = () => page.waitForFunction(() => window.__test, null, { timeout: 30000 });
  const state = () => page.evaluate(() => window.__test.state());
  try {
    await page.goto(`${base}?cave&seed=1`);
    await ready();
    await page.waitForTimeout(600);
    const left = await state();
    await page.keyboard.press('F2');
    await page.waitForSelector('.uheader .pbtn', { timeout: 20000 });
    const name = await page.locator('.uheader .name input').inputValue();
    if (name !== 'Dog cave') problems.push(`F2 in the cave opens "${name}"`);
    if (new URL(page.url()).search) problems.push('the scene asked for stays in the address');
    await page.waitForTimeout(500);
    await page.keyboard.press('F2');
    await ready();
    const now = await state();
    for (const key of ['seed', 'day', 'scene', 'hand', 'bag', 'at', 'quest', 'present', 'paused', 'lying', 'flags']) {
      if (JSON.stringify(now[key]) !== JSON.stringify(left[key])) problems.push(`back in the game, ${key} is ${JSON.stringify(now[key])}, was ${JSON.stringify(left[key])}`);
    }
    if (now.time < left.time || now.time > left.time + 10) problems.push(`back in the game, the time is ${now.time}, was ${left.time}`);
    if (new URL(page.url()).hash) problems.push('the way back stays in the address');
  } catch (e) {
    problems.push(`stopped: ${e.message.split('\n')[0]}`);
  }
  await context.close();
  return problems;
}

/** The story in the scene editor: its quests stepped through, a person picked where they stand, and a warning before a marker the game uses is renamed or deleted. */
async function checkStory() {
  const problems = [], saved = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
  const page = await context.newPage();
  page.on('pageerror', (e) => HARMLESS.test(e.message) || problems.push(`error: ${e.message}`));
  await page.route('**/__save/**', (route) => {
    saved.push(route.request().postDataJSON());
    return route.fulfill({ json: { version: `v${saved.length}` } });
  });
  const expect = (ok, words) => { if (!ok) problems.push(words); };
  const answer = async (yes) => {
    await page.waitForSelector('.umodal', { timeout: 3000 });
    await page.keyboard.press(yes ? 'Enter' : 'Escape');
    await page.waitForTimeout(200);
  };
  const names = () => page.locator('.unames .uname').evaluateAll((rows) => rows.map((r) => r.title));
  try {
    const { markers } = JSON.parse(readFileSync(path.join(root, 'src/content/scenes/rocky-island.json'), 'utf8')).scene;
    const cove = markers.find((m) => m.name === 'smugglerCove');
    await context.addInitScript(() => localStorage.getItem('pixel-scenes-ui') ?? localStorage.setItem('pixel-scenes-ui', JSON.stringify({ tool: 'marker', storyStep: { rocky: 7 } })));
    await page.goto(`${base}engine/tools/scene/?scene=rocky-island&at=${cove.i},${cove.j}`);
    await page.waitForSelector('.story__name', { timeout: 20000 });
    await page.waitForTimeout(700);
    await page.locator('.story .pbtn').nth(1).click();
    expect(await page.textContent('.story__name') === '9 cave', `the quest after the eighth is "${await page.textContent('.story__name')}"`);
    await page.waitForTimeout(200);
    // The smuggler stands in the middle of the view: a click on them, above their marker's pin, picks it.
    const view = await page.locator('.viewport__canvas').boundingBox();
    await page.mouse.click(view.x + view.width / 2, view.y + view.height / 2 - 40);
    await page.waitForTimeout(200);
    expect(await page.locator('.uname--on').getAttribute('title').catch(() => '') === 'smugglerCove', 'a click on the smuggler does not pick their marker');
    expect(await page.locator('.story-uses .usection').count() >= 3, 'what uses the marker is not listed');
    await page.keyboard.press('Delete');
    await page.waitForSelector('.umodal', { timeout: 3000 });
    await page.keyboard.press('Delete');
    expect(await page.locator('.umodal').count() === 1, 'a key pressed over the question asks it again');
    await answer(false);
    const rename = async (to) => {
      await page.locator('.uname[title="smugglerCove"]').dblclick();
      await page.locator('.unames__list input').fill(to);
      await page.locator('.unames__list input').press('Enter');
    };
    await rename('elsewhere');
    await answer(false);
    expect((await names()).includes('smugglerCove'), 'a marker is changed though the answer was no');
    await page.waitForTimeout(700);
    expect(!saved.length, 'something is saved though nothing changed');
    await rename('elsewhere');
    await answer(true);
    expect((await names()).includes('elsewhere'), 'a marker is not renamed though the answer was yes');
    expect((await page.textContent('.story-uses')).includes('Nothing'), 'a marker under a new name is still said to be used');
    await page.waitForTimeout(1200);
    expect(saved.length === 1 && !JSON.stringify(saved[0]).includes('storyStep'), `the renamed marker was saved ${saved.length} times, expected once`);
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(1200);
    expect((await names()).includes('smugglerCove') && JSON.stringify(saved.at(-1)).includes('smugglerCove'), 'undo does not give the marker its name back');
  } catch (e) {
    problems.push(`stopped: ${e.message.split('\n')[0]}`);
  }
  await context.close();
  return problems;
}

const only = process.env.ONLY?.split(',');
const jobs = TOOLS.filter((t) => t.id !== 'home' && (!only || only.includes(t.id))).flatMap((t) => VIEWS.map((view) => ({ tool: t.id, view })));
if (!jobs.length) { console.error(`ONLY names no editor: ${process.env.ONLY}`); process.exit(2); }
let failed = 0;
const count = jobs.length;
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const problems = await check(job.tool, job.view);
    if (!problems.length) continue;
    failed++;
    console.error(`${job.tool} (${job.view.lang}, ${job.view.width} wide)\n${problems.map((p) => `  ${p}`).join('\n')}`);
  }
}));
if (!only || only.includes('particles')) {
  const problems = await checkSaving();
  if (problems.length) { failed++; console.error(`particles, saving\n${problems.map((p) => `  ${p}`).join('\n')}`); }
}
if (!only || only.includes('scene')) {
  const problems = await checkThereAndBack();
  if (problems.length) { failed++; console.error(`scene, from the game and back\n${problems.map((p) => `  ${p}`).join('\n')}`); }
  const story = await checkStory();
  if (story.length) { failed++; console.error(`scene, the story\n${story.map((p) => `  ${p}`).join('\n')}`); }
}
await browser.close();
await server.close();
console.log(failed ? `${failed} checks failed.` : `Every editor is fine, in ${count} views.`);
process.exit(failed ? 1 : 0);
