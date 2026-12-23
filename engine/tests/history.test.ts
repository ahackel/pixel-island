import { test } from 'node:test';
import assert from 'node:assert/strict';
import { history } from '../shared/history.ts';

test('undo and redo walk the committed states', () => {
  let state = { n: 0 };
  const hist = history(() => state, (v) => (state = v));
  hist.commit();
  assert.equal(hist.canUndo(), false, 'no change, nothing to undo');
  state.n = 1; hist.commit();
  state.n = 2; hist.commit();
  hist.undo(); assert.equal(state.n, 1);
  hist.undo(); assert.equal(state.n, 0);
  hist.undo(); assert.equal(state.n, 0, 'undo past the start does nothing');
  hist.redo(); assert.equal(state.n, 1);
  state.n = 5; hist.commit();
  assert.equal(hist.canRedo(), false, 'a new change drops redo');
  hist.undo(); assert.equal(state.n, 1);
  hist.reset(); assert.equal(hist.canUndo(), false);
});

test('undo goes back to the thing a change was made on', () => {
  let things: Record<string, number> = { a: 0, b: 0 };
  let picked = 'a';
  const hist = history(() => things, (v) => (things = v), { view: () => picked, show: (v) => (picked = v) });
  const pick = (id: string) => { picked = id; hist.commit(); };
  things.a = 1; hist.commit();
  pick('b');
  assert.equal(hist.canUndo(), true, 'picking another keeps the past');
  things.b = 1; hist.commit();
  delete things.b; picked = 'a'; hist.commit(); // deleting picks another
  hist.undo();
  assert.deepEqual([things, picked], [{ a: 1, b: 1 }, 'b'], 'a deleted thing comes back, and is shown');
  hist.undo(); assert.deepEqual([things, picked], [{ a: 1, b: 0 }, 'b']);
  hist.undo(); assert.deepEqual([things, picked], [{ a: 0, b: 0 }, 'a']);
  hist.redo(); assert.deepEqual([things, picked], [{ a: 1, b: 0 }, 'a']);
});

test('a drag is one step, however often its value changes', () => {
  let n = 0;
  let press: number | null = null;
  const hist = history(() => n, (v) => (n = v), { press: () => press });
  const set = (v: number) => { n = v; hist.commit(); };
  set(1);
  press = 1; set(2); set(3); set(4);
  press = 2; set(5);
  press = null; set(6);
  const seen = [];
  while (hist.canUndo()) { hist.undo(); seen.push(n); }
  assert.deepEqual(seen, [5, 4, 1, 0]);
  press = 3; set(1); set(0);
  assert.equal(hist.canUndo(), false, 'dragged back: nothing happened');
});

test('only the last steps are kept', () => {
  let n = 0;
  const hist = history(() => n, (v) => (n = v), { limit: 3 });
  for (n = 1; n < 10; n++) hist.commit();
  n = 9;
  while (hist.canUndo()) hist.undo();
  assert.equal(n, 6);
});

test('a big state is kept as given, its unchanged parts shared', () => {
  let state = { a: { n: 0 }, b: { n: 0 } };
  const hist = history(() => state, (v) => (state = v), { same: (x, y) => x.a === y.a && x.b === y.b });
  const { a, b } = state;
  hist.commit();
  assert.equal(hist.canUndo(), false);
  state = { ...state, b: { n: 1 } }; hist.commit();
  hist.undo();
  assert.ok(state.a === a && state.b === b, 'the very parts come back');
  hist.redo(); assert.equal(state.b.n, 1);
});
