// Talk with someone, as data (content/islands/<island>/dialogues.json): a graph of nodes, each saying one text, then offering two
// or three replies, going on to another node, or ending; a node's `do` is effects (effects.ts), done as the talk goes on
// from it. Plain rules, no page or engine code; the box it is shown in is talk.ts's.
import type { Mood } from '@pixel/engine/character/base.ts';
import type { Gesture } from '@pixel/engine/world/actor.ts';
import { checkEffects, type Effect, type Known } from './effects.ts';

/** The faces and gestures a node may ask for, named here again as only types come from the engine (schemas.ts runs without it). */
export const FACES = ['neutral', 'smile', 'happy', 'laughing', 'sad', 'angry', 'surprised', 'smirk', 'grin', 'gritted', 'shifty', 'closed'] as const satisfies readonly Mood[];
export const GESTURES = ['nod', 'shake', 'tremble', 'startle', 'chuckle', 'droop'] as const satisfies readonly Gesture[];

export interface Reply { text: string; go: string }
export interface DialogueNode {
  /** A text id. */
  say: string;
  /** The survivor says it, not the one talked with. */
  me?: boolean;
  /** The mood on the face of the one talked with while this is said; their own without. */
  face?: Mood;
  /** What their head does as they say it. */
  gesture?: Gesture;
  /** One of these three. */
  replies?: Reply[];
  go?: string;
  end?: true;
  do?: Effect[];
}
export interface Dialogue {
  /** Who is talked with (people.ts). */
  with: string;
  start: string;
  nodes: Record<string, DialogueNode>;
}
export type Dialogues = Readonly<Record<string, Dialogue>>;

/** The most letters of a reply that fit beside each other on a phone (a button's words do not wrap). */
export const REPLY_MAX = 22;

/** Every effect a dialogue may do. */
export const effectsIn = (d: Dialogue | undefined): Effect[] => Object.values(d?.nodes ?? {}).flatMap((n) => n.do ?? []);

/** What is wrong with a dialogue, as lines; empty when it is fine. */
export function checkDialogue(id: string, d: Dialogue, known: Known, people: readonly string[]): string[] {
  const out: string[] = [];
  const ids = Object.keys(d.nodes);
  if (!people.includes(d.with)) out.push(`${id}: with "${d.with}", whom nobody knows`);
  if (!ids.includes(d.start)) out.push(`${id}: starts at "${d.start}", which is no node`);
  const reached = new Set<string>();
  const visit = (n: string) => {
    if (reached.has(n) || !d.nodes[n]) return;
    reached.add(n);
    const node = d.nodes[n];
    [...(node.replies?.map((r) => r.go) ?? []), ...(node.go ? [node.go] : [])].forEach(visit);
  };
  visit(d.start);
  for (const [n, node] of Object.entries(d.nodes)) {
    const w = `${id}, node "${n}"`;
    if (!(node.say in known.loca)) out.push(`${w}: unknown text "${node.say}"`);
    if (!reached.has(n)) out.push(`${w}: can never be reached`);
    const exits = (node.replies?.length ? 1 : 0) + (node.go ? 1 : 0) + (node.end ? 1 : 0);
    if (exits !== 1) out.push(`${w}: needs exactly one of replies, go, end`);
    if (node.replies && (node.replies.length < 2 || node.replies.length > 3)) out.push(`${w}: offers 2 or 3 replies`);
    for (const r of node.replies ?? []) {
      if (!(r.text in known.loca)) out.push(`${w}: unknown reply text "${r.text}"`);
      else for (const words of Object.values((known.loca as Record<string, Record<string, string>>)[r.text])) if (words.length > REPLY_MAX) out.push(`${w}: the reply "${words}" is longer than ${REPLY_MAX} letters, too wide for a phone`);
      if (!ids.includes(r.go)) out.push(`${w}: a reply goes to "${r.go}", which is no node`);
    }
    if (node.go && !ids.includes(node.go)) out.push(`${w}: goes to "${node.go}", which is no node`);
    if (node.do) out.push(...checkEffects(node.do, 'rule', w, known));
  }
  return out;
}
