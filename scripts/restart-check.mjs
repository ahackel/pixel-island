// Checks how a game starts and starts over, in a browser: `?quest=N` opens at that quest and leaves the saved game alone, and a
// new game begun in the cave starts on the island, with the cave as it was made. Needs Playwright, like the playthroughs.
//
//   npm run check:restart
import { S, T, begin, fail, finish, idle, page, press, settle, step, until, wait } from './playing.mjs';

const intoCave = async () => {
  const mouth = await T('marker', 'caveMouth');
  await T('place', mouth.i, mouth.j);
  await until('the cave', (s) => s.scene === 'dog-cave');
};
/** Takes the torch off the cave's wall. */
const takeTorch = async (when) => {
  await T('tap', 5.3, 8.2, 13);
  await idle('the torch');
  if (!(await S()).bag.includes('fire')) await fail(`no torch to take off the cave's wall ${when}`);
};

await begin('check:restart', 'rocky-island?quest=9');
await step('1, the quest asked for', async () => {
  const s = await S();
  if (s.quest.id !== 'cave') await fail(`?quest=9 opened at "${s.quest.id}"`);
  if (await page.evaluate(() => localStorage.getItem('pixel-island-save-rocky'))) await fail('?quest=9 wrote the saved game');
});
await step('2, a new game from the cave', async () => {
  await intoCave();
  await takeTorch('at first');
  await press('Menu');
  await wait(300);
  await press('New game');
  await wait(1200);
  await press('Start');
  await until('the new survivor', (s) => s.present && !s.sleeping && s.telling, 30000);
  await settle();
  const s = await S();
  if (s.scene !== 'rocky-island' || s.quest.id !== 'wreck') await fail(`the new game started in "${s.scene}" at "${s.quest.id}"`);
  await intoCave();
  await takeTorch('in the new game');
});
await finish(2, 'A game starts and starts over as it should, no errors.');
