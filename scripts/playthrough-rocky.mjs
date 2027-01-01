// Plays the whole second island (the rocky one) in a real browser, from the wreck's pot to sailing off with the smuggler, the
// way scripts/playthrough.mjs plays the tutorial (see there for SEED, STOP_AFTER, TRACE and how it runs). It opens the island by its
// address, so that is checked too, and walks everywhere a player walks: into both caves, up the ramps and out to the cove.
//
//   npm run playthrough:rocky
//   FROM=9 npm run playthrough:rocky     from quest 9 on, as `?quest=9` opens the island (the quests before it are skipped)
import { S, T, begin, clearAround, count, dist, fail, finish, idle, log, page, pickUp, questIs, settle, sleepThrough, step as play, tapAt, tidy, craft, toBlanket, until, wait } from './playing.mjs';

const FROM = Number(process.env.FROM) || 1;
/** A step of the story, but for one before the quest to start from. */
const step = (name, f) => (Number(name.match(/\d+/)[0]) < FROM ? null : play(name, f));
const thought = () => page.$eval('.bubble', (b) => (b.hidden ? '' : b.getAttribute('aria-label'))).catch(() => '');
const FISH = ['fish', 'wrasse', 'snapper'];
/** What the story needs again and again: never thrown away when the bag is tidied. */
const KEEP = ['pot', 'lantern', 'shovel', 'hammer', 'silk', 'compass', 'key', 'map'];

/** The spot called `id`, or a failure: what the story says is there is not. */
async function spotOf(id) {
  for (let n = 0; n < 5; n++) {
    const spot = (await S()).spots.find((x) => x.id === id);
    if (spot) return spot;
    // What comes of something just done is there a frame later.
    await wait(100);
  }
  const s = await S();
  return fail(`no spot "${id}" in ${s.scene}; there are ${s.spots.map((x) => x.id).join(', ')}`);
}
/** The night before a quest, unless it is the one started from. */
const night = async (what, id) => { if (!(await S()).quest.done && (await S()).quest.id === id) return; await sleepThrough(what); await questIs(id)('after the night'); };
/** Takes `hand` (null: empty hands), taps the spot and walks there, until `done(state)`; things lying in front of it are moved away. */
async function use(id, hand, what, done, up = 4) {
  await until('nothing being told', (s) => !s.telling, 1000).catch(() => {});
  for (let tries = 0; tries < 4; tries++) {
    const spot = await spotOf(id);
    if (hand && !(await S()).bag.includes(hand)) await fail(`${what}: no ${hand} in the bag`);
    await T('hold', hand);
    await tapAt(spot, up);
    await until(`${what}: the walk to end`, (s) => !s.walking, 60000);
    await wait(300);
    if (done(await S())) return;
    const s = await S();
    log(`   ${what}: not yet; survivor ${s.at.i},${s.at.j}, spot ${spot.i},${spot.j}, hand ${s.hand}, bag ${s.bag.join(',')}, thought: ${await thought()}`);
    await settle();
    if (done(await S())) return;
    await clearAround(spot, 1.2);
  }
  await fail(`${what}: it did not happen`);
}
/** Talks to whoever stands at the spot, with `hand` out, choosing the replies `picks` (else the first), to the end. */
async function talkTo(id, hand = null, picks = []) {
  await use(id, hand, `talking at ${id}`, (s) => !!s.told, 14);
  const keys = [];
  for (let n = 0; n < 20; n++) {
    const { told } = await S();
    if (!told) break;
    keys.push(told.key);
    await T('goOn', told.replies ? (picks.shift() ?? 0) : undefined);
    await wait(150);
  }
  if ((await S()).told) await fail(`the talk at ${id} never ends: ${keys.join(' > ')}`);
  log(`   talked: ${keys.join(' > ')}`);
  await settle();
}
const flag = (f) => (s) => s.flags.includes(f);
const has = (item) => (s) => s.bag.includes(item);
const next = (id) => until(`the quest "${id}"`, (s) => s.quest.id === id, 8000);
/** Walks to a place by tapping it. */
async function walkTo(to, what, near = 1.5) {
  await T('hold', null);
  for (let n = 0; n < 4; n++) {
    await tapAt(to);
    // What is told on the way (the dog heard, say) stops the walk until it is read.
    await until(`${what}: the walk to end`, (s) => !s.walking || s.telling, 60000);
    await settle();
    if (dist((await S()).at, to) < near) return;
  }
  const s = await S();
  await fail(`${what}: ended at ${s.at.i},${s.at.j}, not at ${to.i},${to.j}; thought: ${await thought()}`);
}
/** The daylight at each cave's open side. */
const EXIT = { 'dog-cave': { i: 9, j: 19.4 }, 'smuggler-cave': { i: 34.4, j: 10.5 } };
/** Through a way (a cave's mouth or exit, a ladder, a hole) by tapping it. */
async function through(way, scene, up = 0) {
  const to = way === 'exit' ? EXIT[(await S()).scene] : await T('marker', way);
  if (!to) await fail(`no way "${way}" in ${(await S()).scene}`);
  for (let n = 0; n < 3 && (await S()).scene !== scene; n++) {
    await T('hold', null);
    await tapAt(to, up);
    await until(`${way}: the walk to end`, (s) => !s.walking && !s.warping, 60000);
    await wait(900);
    await settle();
  }
  const s = await S();
  if (s.scene !== scene) await fail(`${way} should lead to ${scene}; still in ${s.scene} at ${s.at.i},${s.at.j}; thought: ${await thought()}`);
}
/** A fish or a crab caught by hand or spear: it will not wait, so the survivor is stood beside it (as in the tutorial's script). */
async function hunt(what, list, items) {
  const missed = {};
  for (let n = 0; n < 60; n++) {
    const s = await S();
    if (s.bag.some((b) => items.includes(b))) return;
    const key = (x) => `${x.i},${x.j}`;
    const c = [...s[list]].sort((a, b) => dist(a, s.at) - dist(b, s.at)).find((x) => (missed[key(x)] ?? 0) < 3);
    if (!c) { await wait(1000); continue; }
    missed[key(c)] = (missed[key(c)] ?? 0) + 1;
    await T('hold', s.bag.includes('spear') ? 'spear' : null);
    await T('place', c.i + 0.6, c.j); await tapAt(c, 0, 0.8); await wait(600); await settle();
  }
  await fail(`no ${what} caught`);
}
/** A spear in the bag, made if there is none. */
async function spear() {
  if ((await S()).bag.includes('spear')) return;
  await pickUp('wood'); await pickUp('stone'); await craft(['wood', 'stone'], 'spear');
}
const aFish = async () => (await S()).bag.find((b) => FISH.includes(b));
const back = async () => { const s = await S(); await T('place', s.blanket.i + 1.2, s.blanket.j); };
/** The dog, sent to a spot, until what it brings is in the bag. */
async function fetch(id, item) {
  const spot = await spotOf(id);
  await walkTo({ i: spot.i, j: spot.j + 1.2 }, `walking up to ${id}`, 2.5);
  await until('the dog at hand', (s) => s.dog?.here && !s.dog.busy);
  await T('fetch', id);
  await until(`the dog to fetch the ${item}`, has(item), 20000);
  await settle();
}
const fill = () => T('fill');

await begin('playthrough:rocky', FROM > 1 ? `rocky-island?quest=${FROM}` : 'rocky-island');

await step('quest 1, wreck: the pot from the wreck', async () => {
  await questIs('wreck')('start');
  if ((await S()).story !== 'rocky') await fail('the address /rocky-island did not open the rocky island');
  await pickUp('pot');
  await next('meal');
  await settle();
});

await step('quest 2, meal: a fire struck with flint, a fish, a soup', async () => {
  await pickUp('flint'); await pickUp('wood');
  await craft(['wood', 'flint'], 'fire');
  await T('hold', 'fire');
  const s = await S();
  // The nearest wood, lit where it lies.
  const wood = s.lying.filter((l) => l.item === 'wood').sort((a, b) => dist(a, s.at) - dist(b, s.at))[0];
  if (!wood) await fail('no wood to light');
  await tapAt(wood, 2); await idle('lighting the fire');
  await until('a campfire', (x) => x.fires.length > 0, 8000);
  await tidy(['pot']);
  await spear();
  await hunt('fish', 'fish', FISH);
  await back();
  await craft([await aFish()], 'fishSoup', (await S()).fires[0]);
  // The pot stays over the fire: taken off again, for the kitchen.
  const [fire] = (await S()).fires;
  if (!fire.pot || (await S()).bag.includes('pot')) await fail('the pot does not hang over the fire');
  await T('place', fire.i, fire.j + 1); await wait(200);
  await page.click('.actions [aria-label="Take the pot"]');
  await until('the pot back in the bag', (x) => x.bag.includes('pot') && !x.fires[0].pot);
  await next('smuggler');
});

await step('quests 3 and 4, smuggler and soup: the smuggler behind the rocks, and his bowl of soup', async () => {
  // From his cave he walks to the fire.
  const fire = (await S()).fires.at(-1), far = (s) => dist(s.spots.find((x) => x.id === 'smugglerBeach'), fire);
  if (far(await S()) < 5) await fail('the smuggler was at the fire at once');
  // (He stands still while something is told.)
  for (let n = 0; n < 20 && far(await S()) >= 1.6; n++) { await settle(); await wait(1000); }
  await until('the smuggler at the fire', (s) => far(s) < 1.6, 1000);
  await talkTo('smugglerBeach', null, [1]);
  await next('soup');
  await talkTo('smugglerBeach');
  await talkTo('smugglerBeach', 'fishSoup');
  await until('the lantern', has('lantern'));
  await until('the soup quest done', (s) => s.quest.done || s.quest.id !== 'soup');
});

await step('quest 5, shelter: the hut', async () => {
  await night('the first night', 'shelter');
  await talkTo('smugglerBeach');
  await tidy(['pot', 'lantern']);
  await pickUp('hammer');
  // The wood comes in two loads.
  for (let load = 0; load < 2; load++) {
    for (let n = 0; n < 2; n++) await pickUp('wood');
    await toBlanket('walking to the hut');
    for (let n = 0; n < 2; n++) { await T('build', 'hut'); await wait(300); }
  }
  if ((await S()).builds.find((b) => b.kind === 'hut')?.stage !== 4) await fail('the four walls were not built');
  for (let load = 0; load < 2; load++) {
    for (let tries = 0; tries < 12 && count(await S(), 'leaf') < 2; tries++) {
      const s = await S();
      const palms = s.palms.filter((p) => !p.felled && !p.struck).sort((a, b) => dist(a, s.at) - dist(b, s.at));
      await T('hold', null); await tapAt(palms[tries % palms.length], 26); await idle('picking a palm leaf');
    }
    await toBlanket('walking back to the hut');
    for (let n = 0; n < 2; n++) { await T('build', 'hut'); await wait(300); }
  }
  await next('kitchen');
  await settle();
});

await step('quest 6, kitchen: stones, wood, a fire and the pot', async () => {
  await fill();
  await talkTo('smugglerBeach');
  await pickUp('stone');
  await use('kitchen0', 'stone', 'the ring of stones', flag('kitchen1'));
  await settle(); await pickUp('wood');
  await use('kitchen1', 'wood', 'the wood', flag('kitchen2'));
  await settle(); await tidy(['pot', 'lantern', 'hammer']); await pickUp('wood');
  // A light: the second flint, or the campfire from the first day while it burns.
  if ((await S()).lying.some((l) => l.item === 'flint')) { await pickUp('flint'); await craft(['wood', 'flint'], 'fire'); } else {
    await T('hold', 'wood'); await tapAt((await S()).fires[0], 4); await idle('a torch from the campfire');
  }
  await use('kitchen2', 'fire', 'the kitchen fire', flag('kitchen3'));
  await settle();
  await use('kitchen3', 'pot', 'the pot over it', flag('kitchen4'));
  await until('the kitchen quest done', (s) => s.quest.done && s.quest.id === 'kitchen');
  await settle();
});

await step('quest 7, spiders: the webs in the cove burnt', async () => {
  await night('the second night', 'spiders');
  await tidy(KEEP);
  await talkTo('smugglerCove', null, [1]);
  for (const web of ['web1', 'web2', 'web3']) { await use(web, 'lantern', web, flag(`burnt.${web}`)); await settle(); }
  await talkTo('smugglerCove');
  await until('the silk', has('silk'));
  await until('the spiders quest done', (s) => s.quest.done);
});

await step('quest 8, crab stew: a net, a crab, a coconut', async () => {
  await night('the third night', 'crabStew');
  await tidy(KEEP);
  await talkTo('smugglerCove');
  await pickUp('wood');
  await craft(['wood', 'silk'], 'net');
  await use('netPlace', 'net', 'setting the net', flag('netSet'));
  await settle();
  // The net is full in the morning; this story sleeps on it.
  await sleepThrough('the night of the net');
  await use('netFull', null, 'the crab in the net', has('crab'));
  await settle();
  await pickUp('coconut');
  await craft(['crab', 'coconut'], 'crabStew', await spotOf('kitchen4'));
  await settle();
  await talkTo('smugglerCove', 'crabStew');
  await until('the crab stew quest done', (s) => s.quest.done && s.quest.id === 'crabStew');
});

await step('quests 9 and 10, cave and dog: the web before the cave, the cage, a friend', async () => {
  await night('the fourth night', 'cave');
  await tidy(KEEP);
  // Something for the dog to eat: a fish soup from the kitchen.
  await spear(); await hunt('fish', 'fish', FISH); await back();
  await craft([await aFish()], 'fishSoup', await spotOf('kitchen4'));
  await settle(); await tidy([...KEEP, 'fishSoup']);
  if (!(await S()).bag.includes('hammer')) await pickUp('stone');
  await use('caveWeb', 'lantern', 'the web before the cave', flag('burnt.caveWeb'));
  await settle();
  await through('caveMouth', 'dog-cave', 6);
  await T('hold', 'lantern');
  // Straight for the cage, as a player does: the dog is found on the way there, before the cage can be opened.
  const cage = await spotOf('cage');
  await T('hold', null);
  await tapAt(cage, cage.up);
  await next('dog');
  await settle();
  await use('cage', (await S()).bag.includes('hammer') ? 'hammer' : 'stone', 'opening the cage', flag('cageOpen'));
  await settle();
  await use('stray', 'fishSoup', 'feeding the dog', flag('dogFree'));
  await next('compass');
  await settle();
  await until('the dog following', (s) => s.dog?.here, 5000);
});

await step('quest 11, compass: the dog in the gap', async () => {
  await fill();
  if ((await S()).scene !== 'dog-cave') await through('caveMouth', 'dog-cave', 6);
  await use('skull', null, 'the skull', has('skull')); await settle();
  await fetch('gap', 'compass');
  await through('exit', 'rocky-island');
  if (!(await S()).dog) await fail('the dog did not come along');
  await back();
  await talkTo('smugglerCove', 'skull');
  await talkTo('smugglerCove');
  await talkTo('smugglerCove', 'compass');
  await until('the shovel', has('shovel'));
  await next('treasure');
});

await step('quest 12, treasure: sniffed out by the dog, dug up', async () => {
  for (const n of [3, 2]) {
    const dig = await T('marker', `dig${n}`);
    await walkTo(dig, `walking to dig${n}`, 2);
    await until('the dog at hand', (s) => s.dog?.here && !s.dog.busy);
    await T('sniff');
    await until(`dig${n} found`, flag(`found.dig${n}`));
    await settle();
    await use(`mark${n}`, 'shovel', `digging at dig${n}`, flag(`dug.dig${n}`));
    await settle();
  }
  await until('the treasure quest done', (s) => s.quest.done && s.quest.id === 'treasure');
});

await step('quest 13, omelette: the rockfall in the cave dug away, up the ladder, an egg from the plateau', async () => {
  await night('the fifth night', 'omelette');
  await tidy(KEEP);
  await talkTo('smugglerCove');
  await through('caveMouth', 'dog-cave', 6);
  await use('heap', 'shovel', 'the heap', flag('heapDug')); await settle();
  await through('ladder1', 'rocky-island', 4);
  await use('nest1', null, 'an egg', has('egg')); await settle();
  await through('hole1', 'dog-cave');
  await through('exit', 'rocky-island');
  await craft(['egg'], 'omelette', await spotOf('kitchen4')); await settle();
  await talkTo('smugglerCove', 'omelette');
  await next('mushroomStew');
});

await step('quest 14, mushroom stew: mushrooms from the cave', async () => {
  await fill();
  await talkTo('smugglerCove');
  await through('caveMouth', 'dog-cave', 6);
  await use('mush1', null, 'a mushroom', has('mushroom')); await settle();
  await through('exit', 'rocky-island');
  await craft(['mushroom'], 'mushroomStew', await spotOf('kitchen4')); await settle();
  await talkTo('smugglerCove', 'mushroomStew', [1]);
  await next('stash');
});

await step('quest 15, stash: the hidden door, the web, the spider, the key, the map', async () => {
  await fill();
  await talkTo('smugglerCove');
  await through('caveMouth', 'dog-cave', 6);
  await walkTo(await T('marker', 'hollow'), 'walking to the hollow wall', 1.6);
  await until('the dog at hand', (s) => s.dog?.here && !s.dog.busy);
  // The door in the middle of its wall edge: tapped once to be found, again to be gone through.
  const throughDoor = async () => {
    for (let n = 0; n < 4 && (await S()).scene !== 'smuggler-cave'; n++) {
      await T('hold', null); await tapAt({ i: 3, j: 9.5 }, 14);
      await until('the walk to the hidden door', (s) => !s.walking && !s.warping);
      await wait(900); await settle();
    }
    if ((await S()).scene !== 'smuggler-cave') await fail(`the hidden door did not lead to the stash; thought: ${await thought()}`);
  };
  await throughDoor();
  // Back through it and in again: the door, open by now, still leads there.
  await T('hold', null); await tapAt({ i: 2, j: 7.5 }, 14);
  await until('the way back through the door', (s) => s.scene === 'dog-cave' && !s.warping, 20000);
  await settle();
  await throughDoor();
  await until('the dog there too', (s) => s.dog?.here, 5000);
  await T('hold', 'lantern');
  await use('spider', 'lantern', 'the spider', flag('spiderGone')); await settle();
  await fetch('keyGap', 'key');
  await use('stashWeb', 'lantern', 'the web in the stash', flag('burnt.stashWeb')); await settle();
  // The locked door, then the chest behind it.
  for (let n = 0; n < 5 && !(await S()).bag.includes('map'); n++) {
    const s = await S();
    await T('hold', s.bag.includes('key') ? 'key' : null);
    if (s.at.j > 5) await tapAt({ i: 18.5, j: 5 }, 14); else await tapAt({ i: 19.6, j: 1.7 }, 4);
    await idle('the locked door and the chest');
  }
  await until('the map', has('map'));
  await next('lookout');
});

await step('quest 16, lookout: out by the smuggler\'s own cave, up through the mountain to the cairn with the map', async () => {
  await fill();
  if ((await S()).scene === 'smuggler-cave') {
    await walkTo(await T('marker', 'bed'), "the smuggler's bed", 2);
    await until('the back way known', flag('backDoor')); await settle();
    await through('exit', 'rocky-island');
    // Known from inside, his cave can be gone into from the camp too.
    await through('smugglerCave', 'smuggler-cave', 6);
    await through('exit', 'rocky-island');
  }
  await through('caveMouth', 'dog-cave', 6);
  await through('ladder1', 'rocky-island', 4);
  await use('cairn', 'map', 'looking out with the map', (s) => s.quest.id === 'sail' || s.quest.done);
  await settle();
  await next('sail');
});

await step('quest 17, sail: off with the smuggler and the dog', async () => {
  await through('hole1', 'dog-cave');
  await through('exit', 'rocky-island');
  await talkTo('smugglerCove', null, [1]);
  if ((await S()).ended) await fail('"later" set sail all the same');
  await talkTo('smugglerCove', null, [0]);
  await until('the end', (s) => s.ended, 8000);
});

await finish(FROM > 1 ? 1 : 15, FROM > 1 ? `The rocky island was played from quest ${FROM} to the end, no errors.` : 'The whole rocky island was played: from the pot in the wreck to sailing off with the smuggler, no errors.');
