// Undo history for a tool. No DOM, so tests/history.test.ts can test it.

/** `limit`: how many steps are kept. `view` and `show`: what the tool shows besides its state, see `history`. */
export interface HistoryOptions<V, T = unknown> {
  limit?: number;
  view?: () => V;
  show?: (view: V) => void;
  /** Which press (a drag) is going on, null for none: what is committed during one press is one step (shared/gesture.ts). */
  press?: () => number | null;
  /**
   * For a big state: `read` gives values never changed afterwards (parts that stayed the same may be shared between them), kept
   * as they are instead of as JSON and told apart by this. `write` gets them back and must not change them either.
   */
  same?: (a: T, b: T) => boolean;
}

/**
 * Undo for a tool's state, kept as JSON snapshots (or as given, see `same`). Call `commit()` after every change; it records
 * only real differences, so a tool need not track what changed.
 *
 * What the tool shows (which thing is picked) can be told apart with `view`: a change of it alone is no step, but every
 * step knows the view it was made in, and undo and redo go back there (`show`, called after `write`). A tool calls
 * `commit()` when another thing is picked too, so the next change is known to be made there.
 */
export function history<T, V = undefined>(read: () => T, write: (value: T) => void, options: HistoryOptions<V, T> = {}) {
  const { limit = 100, view, show, press, same } = options;
  type Kept = T | string;
  const take = (): Kept => (same ? read() : JSON.stringify(read()));
  const equal = (a: Kept, b: Kept) => (same ? same(a as T, b as T) : a === b);
  const viewNow = () => JSON.stringify(view?.() ?? null);
  let last = take();
  let lastView = viewNow();
  interface Step { before: Kept; after: Kept; from: string; to: string }
  const back: Step[] = [];
  const ahead: Step[] = [];
  /** The press the last step was made in, while that step is the last. */
  let lastPress: number | null = null;
  const put = (state: Kept, at: string) => {
    last = state;
    lastPress = null;
    lastView = at;
    write(same ? state as T : JSON.parse(state as string));
    show?.(JSON.parse(at));
  };
  return {
    commit(): void {
      const now = take();
      const at = viewNow();
      if (!equal(now, last)) {
        const during = press?.() ?? null;
        const top = back[back.length - 1];
        if (top && during !== null && during === lastPress) {
          Object.assign(top, { after: now, to: at });
          if (equal(top.before, now)) { back.pop(); lastPress = null; } // dragged back to where it was
        } else {
          back.push({ before: last, after: now, from: lastView, to: at });
          if (back.length > limit) back.shift();
          lastPress = during;
        }
        ahead.length = 0;
        last = now;
      }
      lastView = at;
    },
    /** Another thing is shown, nothing was changed: like `commit` then, but quick where the state is big. */
    look: () => void (lastView = viewNow()),
    /** Forget the past, for example after switching to another saved thing. */
    reset(): void {
      last = take();
      lastView = viewNow();
      back.length = ahead.length = 0;
    },
    /** Puts back the last committed state, dropping what changed since (a stroke a pinch turned out to be). */
    revert: () => put(last, lastView),
    undo(): void {
      const step = back.pop();
      if (!step) return;
      ahead.push(step);
      put(step.before, step.from);
    },
    redo(): void {
      const step = ahead.pop();
      if (!step) return;
      back.push(step);
      put(step.after, step.to);
    },
    canUndo: () => back.length > 0,
    canRedo: () => ahead.length > 0,
  };
}
