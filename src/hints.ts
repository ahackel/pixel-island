// The next small step of the quest under way, for a player who is stuck: said when nothing has come of it for a while, and at
// a second tap on the quest's picture. A quest's own hints are data (quests.json); what a build still needs is worked out from it.
import { BUILDS, finished, lacking, type BuildKind } from './crafts.ts';
import type { Quest } from './quests.ts';
import type { Game } from './save.ts';
import { holdsNow } from './spots.ts';

/** The builds a quest's goal waits for. */
const BUILT: Record<string, BuildKind> = { hut: 'hut', sail: 'raft' };
type State = Pick<Game, 'bag' | 'flags' | 'quest' | 'builds'>;
const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

/** The text id of what to do next, or null when there is nothing to say. `dark`: it is night. */
export function hintNow(g: State, quests: readonly Quest[], dark: boolean): string | null {
  const q = quests[g.quest.quest];
  if (!q || g.quest.done) return null;
  const kind = BUILT[q.goal];
  if (kind) {
    const b = g.builds.find((o) => o.kind === kind);
    if (finished(b)) return kind === 'raft' ? 'hint.sail' : null;
    const lacks = lacking(kind, b?.stage ?? 0, g.bag);
    if (!lacks.length) return kind === 'hut' ? 'think.toSite' : 'think.toBeach';
    return kind === 'hut' ? `lack.${lacks.includes('hammer') ? 'hammer' : lacks[0]}` : `lack.raft.${lacks[0]}`;
  }
  const is = (c: string) => (c === 'dark' ? dark : !!holdsNow(c as Parameters<typeof holdsNow>[0], g, quests));
  return q.hints?.find((h) => list(h.when).every(is) && !list(h.unless).some(is))?.say ?? null;
}

/** How far the quest is, where it takes several of the same: done and wanted (logs cut, stages built); null for a quest of one step. */
export function stepsOf(g: Pick<Game, 'quest' | 'builds'>, quests: readonly Quest[]): [done: number, of: number] | null {
  const q = quests[g.quest.quest];
  if (!q || g.quest.done) return null;
  const kind = BUILT[q.goal];
  if (kind) return [g.builds.find((b) => b.kind === kind)?.stage ?? 0, BUILDS[kind].stages.length];
  return (q.count ?? 1) > 1 ? [g.quest.count, q.count!] : null;
}
