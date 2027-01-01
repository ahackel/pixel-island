// Plays the whole tutorial (the first island) in a real browser, from the first coconut to setting sail on the raft, through
// the game's own handlers (the dev server's test hook, `window.__test`, set at the end of src/main.ts), and fails with the
// game's state where it gets stuck. It checks what the unit tests cannot: that main.ts reports each goal, that every
// step of the story can be done with what the story gives, and that the ending is reached.
//
//   npm run playthrough            (needs Playwright with a Chromium; it starts the dev server itself)
//
// It runs on a fake clock (Playwright's `page.clock`) that the script advances itself, with drawing turned off, so the game's
// rules run as fast as the machine can step them instead of in real time: the whole tutorial takes well under a minute.
//
// It is deterministic: the game plays with a fixed seed (`?seed=`; what is left to chance in play), the page's own
// Math.random is seeded too (looks only: sparks, idle fidgets), and the clock is stopped before the page loads, so not
// a frame runs on real time. The same code plays the same game every run, step for step (each step logs a fingerprint
// of the game's state to compare), so one run after a change is enough.
//
//   SEED=7 npm run playthrough        another fixed seed (the default is 1); a failure says which seed to play again
//   SEED=random npm run playthrough   a new seed (printed); `npm run playthrough:hunt` plays many at once, to find bugs
//   TRACE=file, TRACE_WAITS=file      the state after each step, or a fingerprint at every clock step and hook call: to
//                                     find where two runs of one seed part, if they ever do again
// A few things are done by hand instead of by walking, because they will not wait: a fish and a crab are reached by
// standing next to them (`place`), and hunger and energy are topped up now and then (`fill`), as the FULL cheat does.
// Everything else is a tap, a bag action, sleeping or building, as the player does it.
import { T, S, wait, fail, until, settle, idle, lying, dist, count, tapAt, pickUp, clearAround, tidy, tapSlot, craft, pressSeen, thought, toBlanket, rest, step, questIs, page, log, begin, finish } from './playing.mjs';

await begin('playthrough', 'tutorial');

await step('quest 1, eat: a coconut from the ground', async () => {
  await questIs('eat')('start');
  // Doing nothing, the player is told how to begin; and again at a second press on the quest's picture.
  await wait(21000);
  const hinted = async () => (await S()).told?.key === 'hint.coconut';
  if (!(await hinted())) await fail('no hint for a player who does nothing');
  await settle();
  await page.evaluate(() => document.querySelector('.quest').click());
  if (!(await thought())) await fail('nothing said at a press on the quest');
  await page.evaluate(() => document.querySelector('.quest').click());
  if (!(await hinted())) await fail('no hint at a second press on the quest');
  await settle();
  await pickUp('coconut');
  // By taps alone: in hand, then eaten.
  await T('hold', null);
  await tapSlot('Coconut');
  await pressSeen('Eat');
  await until('the eat quest done and the fish quest started at once', (s) => s.quest.id === 'fish');
  await settle();
});

await step('quest 2, fish: a spear from wood and a stone, a fish speared', async () => {
  await pickUp('wood'); await pickUp('stone');
  await craft(['wood', 'stone'], 'spear');
  await T('hold', 'spear');
  for (let n = 0; n < 12; n++) {
    const s = await S();
    if (s.quest.id !== 'fish') break;
    const f = [...s.fish].sort((a, b) => dist(a, s.at) - dist(b, s.at))[0];
    if (!f) { await wait(500); continue; }
    await T('place', f.i + 0.6, f.j); await tapAt(f, 0, 0.8); await wait(700); await settle();
  }
  await until('a fish in the bag and the crab quest started', (s) => s.quest.id === 'crab');
  await settle();
});

await step('quest 3, crab: a rest until dark, a crab caught with the spear by night', async () => {
  // By day, with no wind, none come.
  if ((await S()).crabs.length) await fail('crabs by day without a wind');
  await rest('dark', 'the rest until dark');
  const dark = await questIs('crab')('after the rest');
  if (dark.day !== 1 || dark.time < 630 || dark.time > 700) await fail(`rested until dark, but it is day ${dark.day}, ${dark.time}`);
  await T('hold', 'spear');
  const tries = [];
  const missed = {};
  for (let n = 0; n < 60; n++) {
    const s = await S();
    if (s.quest.id !== 'crab') break;
    // A crab that will not be caught after a few tries (hiding, say) is left for another.
    const key = (x) => `${x.i},${x.j}`;
    const c = s.crabs.find((x) => (missed[key(x)] ?? 0) < 3);
    if (!c) { await wait(1000); continue; }
    missed[key(c)] = (missed[key(c)] ?? 0) + 1;
    await T('place', c.i + 0.6, c.j); await tapAt(c, 0, 0.8); await wait(600); await settle();
    const after = await S();
    tries.push(`crab at ${c.i},${c.j}: survivor ${after.at.i},${after.at.j}, bag ${after.bag.join(',')}, crabs ${after.crabs.map((x) => `${x.i},${x.j}`).join(' ')}`);
  }
  if ((await S()).quest.id === 'crab') log(`   crab tries:\n     ${tries.slice(-8).join('\n     ')}`);
  await until('the crab quest done and the sleep quest started', (s) => s.quest.id === 'sleep');
  await settle();
});

await step('quest 4, sleep: a night on the blanket', async () => {
  await rest('morning', 'the first night');
  const s = await until('the crate quest', (x) => x.quest.id === 'crate');
  if (s.day !== 2 || s.time > 60) await fail(`slept until the morning, but it is day ${s.day}, ${s.time}`);
});

await step('quest 5, crate: smashed with a stone', async () => {
  await tidy();
  const s0 = await questIs('crate')('on the second day');
  if (!s0.crates.some((c) => c.item === 'crate')) await fail('no crate washed up');
  await pickUp('stone'); await T('hold', 'stone');
  // A thing lying beside the crate takes the tap (loose things come first): put such things out of the way, then tap it higher up.
  await clearAround((await S()).crates.find((c) => c.item === 'crate'));
  for (const up of [8, 13, 16, 10, 15]) {
    const s = await S();
    if (s.quest.id !== 'crate') break;
    const crate = s.crates.find((c) => c.item === 'crate');
    if (!crate) break;
    await T('hold', 'stone');
    await tapAt(crate, up);
    await idle('smashing the crate');
    const after = await S();
    log(`   crate tap up ${up}: survivor ${s.at.i},${s.at.j} -> ${after.at.i},${after.at.j}, bag ${after.bag.join(',')}, hand ${after.hand}, crates ${after.crates.length}, thought: ${await page.$eval('.bubble', (b) => (b.hidden ? '' : b.getAttribute('aria-label'))).catch(() => '')}`);
  }
  await until('the crate smashed and the hut quest started', (s) => s.quest.id === 'hut', 8000);
  await settle();
});

await step('quest 6, hut: four wood, the hammer, four palm leaves, built round the blanket', async () => {
  await questIs('hut')('the same day');
  await tidy();
  await pickUp('hammer');
  for (let n = 0; n < 4; n++) await pickUp('wood');
  await toBlanket('walking to the hut');
  for (let n = 0; n < 4; n++) { await T('build', 'hut'); await wait(300); }
  if ((await S()).builds.find((b) => b.kind === 'hut')?.stage !== 4) await fail('the four walls were not built');
  for (let tries = 0; tries < 12 && count(await S(), 'leaf') < 4; tries++) {
    const s = await S();
    const palms = s.palms.filter((p) => !p.felled && !p.struck).sort((a, b) => dist(a, s.at) - dist(b, s.at));
    const palm = palms[tries % palms.length];
    await T('hold', null); await tapAt(palm, 26); await idle('picking a palm leaf');
    const now = await S();
    log(`   leaf try ${tries + 1}: palm ${palm.k} at ${palm.i},${palm.j}, survivor at ${now.at.i},${now.at.j}, bag ${now.bag.join(',')}`);
  }
  if (count(await S(), 'leaf') < 4) await fail('did not get four palm leaves');
  await toBlanket('walking back to the hut');
  for (let n = 0; n < 4; n++) { await T('build', 'hut'); await wait(300); }
  await until('the hut finished and the quest done', (s) => s.quest.done && s.quest.id === 'hut');
});

await step('quest 7, storm: it breaks once it is dark, and is waited out under the roof', async () => {
  await T('fill');
  // Awake: nobody has to sleep for it.
  await toBlanket('walking into the hut');
  await T('clock', 628);
  await until('the storm at nightfall', (s) => s.quest.id === 'storm', 6000);
  // They speak of it once the rain is falling and they have looked up at it.
  await until('the storm to be spoken of', (s) => s.telling, 15000);
  await settle();
  await until('the lightning to strike a palm', (s) => s.struck !== null && s.quest.id === 'storm', 5000);
  await until('the storm over and the fire quest begun the same night', (s) => s.quest.id === 'fire' && s.day === 2, 30000);
});

await step('quest 8, fire: a torch from the burning stump, a campfire by the hut', async () => {
  let s = await questIs('fire')('after the storm');
  await settle();
  await tidy();
  await pickUp('wood');
  await pickUp('wood');
  // One piece goes down just outside the hut's east wall (inside it, walls are in the way), near enough to count as the hut's.
  s = await S();
  await T('place', s.hut.i + 1.9, s.hut.j + 0.2);
  await T('hold', null);
  // The button is there only with the bag open.
  await pressSeen('Bag');
  await tapSlot('Wood');
  await pressSeen('Put down');
  await pressSeen('Bag');
  const byTheHut = (x) => lying(x, 'wood').filter((l) => dist(l, x.hut) <= 2.9 && l.i - x.hut.i > 1.3);
  await until('the wood to land by the hut', (x) => byTheHut(x).length > 0, 8000);
  s = await S();
  const stump = s.palms.find((p) => p.struck);
  await T('hold', 'wood');
  await tapAt(stump, 11); await idle('lighting a torch at the stump');
  await until('a torch in hand', (x) => x.hand === 'fire' || x.bag.includes('fire'), 8000);
  await T('hold', 'fire');
  s = await S();
  const wood = byTheHut(s)[0];
  await tapAt(wood, 2); await idle('lighting the campfire');
  await until('the campfire lit and the quest done', (x) => x.fires.length > 0 && x.quest.done, 8000);
});

await step('quest 9, axe: a night awake, then wood, a stone and a vine made into an axe at the stump, four logs cut', async () => {
  // The night's own things: a fish, half asleep, grilled over the fire; and a memory by the fire.
  await T('fill');
  if (!(await S()).bag.includes('spear')) await pickUp('spear');
  await T('hold', 'spear');
  const caught = (x) => ['fish', 'wrasse', 'snapper'].find((f) => x.bag.includes(f));
  for (let n = 0; n < 12 && !caught(await S()); n++) {
    const s = await S();
    const f = [...s.fish].sort((a, b) => dist(a, s.at) - dist(b, s.at))[0];
    await T('place', f.i + 0.6, f.j); await tapAt(f, 0, 0.8); await wait(700);
  }
  let night = await S();
  if (!caught(night)) await fail('no fish to be had at night');
  const fire = night.fires[0];
  await T('place', fire.i + 1.2, fire.j + 0.6);
  await T('hold', caught(night));
  await tapAt(fire, 5); await idle('grilling the fish');
  await until('a grilled fish', (x) => x.bag.includes('grilledFish'), 5000);
  await T('hold', null);
  await tapAt(fire, 5); await idle('sitting down by the fire');
  for (let n = 0; n < 40 && !(await thought()).startsWith('We sat on deck'); n++) {
    // A hint on the way (what could be grilled) holds the game until it is read.
    if ((await S()).telling) await T('dismiss');
    await wait(1000);
  }
  if (!(await thought()).startsWith('We sat on deck')) await fail(`no memory by the fire, but "${await thought()}"`);
  // Awake through the night: the morning comes all the same, and leaves the survivor where they are.
  await T('fill');
  const before = await S();
  await T('clock', 897);
  const s0 = await until('the dawn', (x) => x.day === 3, 8000);
  if (dist(before.at, s0.at) > 0.1) await fail('the dawn moved the survivor');
  await settle();
  await questIs('axe')('after a night awake');
  await tidy();
  await pickUp('wood'); await pickUp('stone'); await pickUp('vine');
  await craft(['wood', 'stone', 'vine'], 'axe');
  await T('hold', 'axe');
  for (let n = 0; n < 6; n++) {
    const s = await S();
    if (s.quest.id !== 'axe') break;
    const palm = s.palms.filter((p) => p.tall && !p.felled && !p.struck).sort((a, b) => dist(a, s.at) - dist(b, s.at))[0];
    if (!palm) await fail('no tall palm left to cut for the logs');
    await tapAt(palm, 26); await idle('cutting a palm');
    const after = await S();
    log(`   cut try ${n + 1}: palm ${palm.k} at ${palm.i},${palm.j}; survivor ${s.at.i},${s.at.j} -> ${after.at.i},${after.at.j}; bag ${after.bag.join(',')}; logs lying ${lying(after, 'log').length}; felled ${after.felled.join(',')}; thought: ${await page.$eval('.bubble', (b) => (b.hidden ? '' : b.getAttribute('aria-label'))).catch(() => '')}`);
  }
  await until('four logs cut and the raft quest started', (s) => s.quest.id === 'raft');
  await settle();
  // A quest done is saved, with the time of day.
  const kept = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pixel-island-save')).map((k) => JSON.parse(localStorage.getItem(k))).find((g) => g?.story === 'tutorial'));
  if (kept?.quest.quest !== 9 || !(kept.time > 0)) await fail(`the game was not saved at the raft quest: ${JSON.stringify(kept?.quest)}, ${kept?.time}`);
});

await step('quest 10, raft: four logs, rope, wood and the sailcloth lashed on the beach, and set sail', async () => {
  await questIs('raft')('the same day');
  await tidy();
  await T('hold', null);
  for (let n = 0; n < 4; n++) await pickUp('log');
  await pickUp('rope');
  // The first stage, on a beach spot clear of the palms (the game says which, by building or not).
  let s = await S();
  let built = false;
  for (const b of [...s.beach].sort((a, c) => dist(c, s.hut) - dist(a, s.hut))) {
    await T('place', b.i, b.j);
    if ((await S()).canBuild.raft) { await T('build', 'raft'); built = true; break; }
  }
  if (!built) await fail('no beach spot to lay the raft on');
  await T('build', 'raft');
  await pickUp('wood'); await pickUp('cloth');
  const r = (await S()).builds.find((x) => x.kind === 'raft');
  await T('place', r.i + 0.3, r.j + 0.3);
  await T('build', 'raft');
  s = await S();
  if (s.builds.find((x) => x.kind === 'raft')?.stage !== 3) await fail('the raft was not finished');
  await until('the raft ready to sail', (x) => x.canSail, 6000);
  await T('sail');
  await until('the end of the demo', (x) => x.ended, 8000);
});

await finish(10, 'The whole tutorial was played: from the first coconut to setting sail, no errors.');
