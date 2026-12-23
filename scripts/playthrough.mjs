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
import { T, S, wait, fail, until, settle, idle, lying, dist, count, tapAt, pickUp, clearAround, tidy, slotOf, tie, toBlanket, sleepThrough, step, questIs, page, log, begin, finish } from './playing.mjs';

await begin('playthrough', 'tutorial');

await step('quest 1, eat: a coconut from the ground', async () => {
  await questIs('eat')('start');
  await pickUp('coconut');
  await T('eat', await slotOf('coconut'));
  await until('the eat quest done and the sleep quest started at once', (s) => s.quest.id === 'sleep');
  await settle();
});

await step('quest 2, sleep: a night on the blanket', async () => {
  await sleepThrough('the first night');
  await until('the fish quest', (s) => s.quest.id === 'fish');
});

await step('quest 3, fish: a spear from a stick and a stone, a fish speared', async () => {
  await pickUp('wood'); await pickUp('stone');
  await tie('wood', 'stone', 'spear');
  await T('hold', 'spear');
  for (let n = 0; n < 12; n++) {
    const s = await S();
    if (s.quest.done) break;
    const f = [...s.fish].sort((a, b) => dist(a, s.at) - dist(b, s.at))[0];
    if (!f) { await wait(500); continue; }
    await T('place', f.i + 0.6, f.j); await tapAt(f, 0, 0.8); await wait(700); await settle();
  }
  await until('a fish in the bag and the quest done', (s) => s.quest.done && s.quest.id === 'fish');
});

await step('quest 4, crab: a windy day, a crab caught with the spear', async () => {
  await sleepThrough('the second night');
  await questIs('crab')('after the night');
  await T('hold', 'spear');
  const tries = [];
  const missed = {};
  for (let n = 0; n < 60; n++) {
    const s = await S();
    if (s.quest.done) break;
    // A crab that will not be caught after a few tries (hiding, say) is left for another.
    const key = (x) => `${x.i},${x.j}`;
    const c = s.crabs.find((x) => (missed[key(x)] ?? 0) < 3);
    if (!c) { await wait(1000); continue; }
    missed[key(c)] = (missed[key(c)] ?? 0) + 1;
    await T('place', c.i + 0.6, c.j); await tapAt(c, 0, 0.8); await wait(600); await settle();
    const after = await S();
    tries.push(`crab at ${c.i},${c.j}: survivor ${after.at.i},${after.at.j}, bag ${after.bag.join(',')}, crabs ${after.crabs.map((x) => `${x.i},${x.j}`).join(' ')}`);
  }
  if (!(await S()).quest.done) log(`   crab tries:\n     ${tries.slice(-8).join('\n     ')}`);
  await until('the crab quest done', (s) => s.quest.done && s.quest.id === 'crab');
});

await step('quest 5, crate: smashed with a stone', async () => {
  await sleepThrough('the third night');
  await tidy();
  const s0 = await questIs('crate')('after the night');
  if (!s0.crates.some((c) => c.item === 'crate')) await fail('no crate washed up');
  await pickUp('stone'); await T('hold', 'stone');
  // A thing lying beside the crate takes the tap (loose things come first): put such things out of the way, then tap it higher up.
  await clearAround((await S()).crates.find((c) => c.item === 'crate'));
  for (const up of [8, 13, 16, 10, 15]) {
    const s = await S();
    if (s.quest.done) break;
    const crate = s.crates.find((c) => c.item === 'crate');
    if (!crate) break;
    await T('hold', 'stone');
    await tapAt(crate, up);
    await idle('smashing the crate');
    const after = await S();
    log(`   crate tap up ${up}: survivor ${s.at.i},${s.at.j} -> ${after.at.i},${after.at.j}, bag ${after.bag.join(',')}, hand ${after.hand}, crates ${after.crates.length}, thought: ${await page.$eval('.bubble', (b) => (b.hidden ? '' : b.getAttribute('aria-label'))).catch(() => '')}`);
  }
  await until('the crate smashed and the quest done', (s) => s.quest.done && s.quest.id === 'crate', 8000);
});

await step('quest 6, hut: four driftwood, the hammer, four palm leaves, built round the blanket', async () => {
  await sleepThrough('the fourth night');
  await questIs('hut')('after the night');
  await tidy();
  await pickUp('hammer');
  for (let n = 0; n < 4; n++) await pickUp('drift');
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

await step('quest 7, storm: woken by it in the night, a storm night slept in the hut', async () => {
  await T('fill');
  // To the blanket first, as each night: sleep is only to be had on it.
  await toBlanket('walking to the blanket in the hut');
  await T('sleep');
  await until('the first sleep', (s) => s.sleeping, 6000);
  await until('the storm waking the survivor', (s) => !s.sleeping, 40000);
  await settle();
  await questIs('storm')('woken in the night');
  await sleepThrough('the storm night');
  await until('the storm quest done, or the next one started', (s) => s.quest.id !== 'storm' || s.quest.done);
});

await step('quest 8, fire: lightning on a palm, a torch from the stump, a campfire by the hut', async () => {
  let s = await S();
  if (s.quest.id !== 'fire') { await sleepThrough('the night after the storm'); }
  await questIs('fire')('after the storm');
  await tidy();
  // Out of the hut, to pick up a stick: the bolt comes as the survivor steps out.
  await pickUp('wood');
  await until('the lightning to strike a palm', (x) => x.struck !== null, 30000);
  await settle();
  await pickUp('drift');
  // The driftwood goes down just outside the hut's east wall (inside it, walls are in the way), near enough to count as the hut's.
  s = await S();
  await T('place', s.hut.i + 1.9, s.hut.j + 0.2);
  await T('drop', s.bag.indexOf('drift'), s.hut.i + 2.5, s.hut.j + 0.3);
  const byTheHut = (x) => lying(x, 'drift').filter((l) => dist(l, x.hut) <= 2.9 && l.i - x.hut.i > 1.3);
  await until('the driftwood to land by the hut', (x) => byTheHut(x).length > 0, 8000);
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

await step('quest 9, axe: a stick, a stone and a vine tied together, four logs cut', async () => {
  await sleepThrough('the night after the fire');
  await questIs('axe')('after the night');
  await tidy();
  await pickUp('wood'); await pickUp('stone'); await pickUp('vine');
  await tie('vine', 'stone', 'axe');
  await T('hold', 'axe');
  for (let n = 0; n < 6; n++) {
    const s = await S();
    if (s.quest.done) break;
    const palm = s.palms.filter((p) => p.tall && !p.felled && !p.struck).sort((a, b) => dist(a, s.at) - dist(b, s.at))[0];
    if (!palm) await fail('no tall palm left to cut for the logs');
    await tapAt(palm, 26); await idle('cutting a palm');
    const after = await S();
    log(`   cut try ${n + 1}: palm ${palm.k} at ${palm.i},${palm.j}; survivor ${s.at.i},${s.at.j} -> ${after.at.i},${after.at.j}; bag ${after.bag.join(',')}; logs lying ${lying(after, 'log').length}; felled ${after.felled.join(',')}; thought: ${await page.$eval('.bubble', (b) => (b.hidden ? '' : b.getAttribute('aria-label'))).catch(() => '')}`);
  }
  await until('four logs cut and the quest done', (s) => s.quest.done && s.quest.id === 'axe');
});

await step('quest 10, raft: four logs, rope, a stick and the sailcloth lashed on the beach, and set sail', async () => {
  await sleepThrough('the night before the raft');
  await questIs('raft')('after the night');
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
