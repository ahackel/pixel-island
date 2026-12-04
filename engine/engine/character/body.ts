// The bare body painted by hand (docs/painted-parts.md, step 2): per build and frame, a torso front and back and the head
// in every drawn view, kept in the project's parts.json like a wardrobe item's edits under `body-<build>-<frame>`. Painted in
// any skin colour; worn, each pixel keeps its tone and takes the character's skin.
import { BODY_WINDOW, drawCharacter, layoutOf, PART_COLORS, TORSO_FRAME, type Facing, type Item, type Look, type OwnView, type Stamp, type View } from '../core/puppet.ts';
import { STAND } from '../core/poses.ts';
import { cellForHex } from '../core/stamp.ts';
import type { Entry } from './catalog.ts';
import { baseLook, viewsFor } from './base.ts';
import { editedItem, isEdited } from './parts.ts';

export const bodyId = (look: Pick<Look, 'build' | 'frame'>) => `body-${look.build?.id ?? 'slim'}-${look.frame ?? 'm'}`;

/** The bare body as the rules draw it, as an item the parts editor paints over: the torso block frozen, the head stamps. */
export function ruleBody(look: Look): Item {
  const bare: Look = { ...look, body: undefined, items: [] };
  const torso = (view: View): Stamp => {
    const facing: Facing = view === 'S' ? 4 : view === 'N' ? 6 : view === 'E' ? 7 : view;
    const parts = drawCharacter(bare, STAND, facing, { parts: true });
    const real = drawCharacter(bare, STAND, facing);
    const t = layoutOf(STAND, view).torso;
    return Array.from({ length: TORSO_FRAME.h }, (_, r) => Array.from({ length: TORSO_FRAME.w }, (_, c) => {
      const x = t.x + BODY_WINDOW.x + c - TORSO_FRAME.ax, y = t.top + BODY_WINDOW.y + r - TORSO_FRAME.ay;
      return parts.get(x, y) === PART_COLORS.torso ? cellForHex(real.get(x, y)) : null;
    }));
  };
  // The straight views' torsos ride in `views` beside their heads, as `behind` does for hair.
  const views = Object.fromEntries((['S', 'N', 'E'] as const).map((v) => [v, { head: look.views?.[v]?.head ?? [[]], behind: torso(v) }]));
  return { name: 'Body', slot: 'top', head: look.head, views, torso: { front: torso(0), back: torso(3) } };
}

/** The look with a painted body laid on: torso, head and its views, every skin pixel in the look's own skin. */
export function withBody(look: Look, body: Item, reskin = true): Look {
  const skin = (s: Stamp): Stamp => !reskin ? s : s.map((row) => row.map((c) => (c && c.key.startsWith('skin') ? { ...c, key: look.skin } : c)));
  const pair = (p: Item['head']) => p && { front: skin(p.front), back: skin(p.back) };
  const views = Object.fromEntries(Object.entries(look.views ?? {}).map(([v, own]) => [v, { ...own, head: skin(body.views?.[v as OwnView]?.head ?? own.head) }]));
  const straight = Object.fromEntries((['S', 'N', 'E'] as const).flatMap((v) => (body.views?.[v]?.behind ? [[v, skin(body.views[v]!.behind!)]] : [])));
  return { ...look, body: body.torso && { ...pair(body.torso)!, ...straight }, head: pair(body.head) ?? look.head, views };
}

// shortcut: kept until the page reloads, so parts saved meanwhile show on the next visit; the parts editor lays its own working copy on.
const painted = new Map<string, Item>();
/** The look with the project's painted body for its build and frame, if one was painted; skeletons stay bones. */
export function paintedBody(look: Look): Look {
  const id = bodyId(look);
  if (look.skeleton || !isEdited(id)) return look;
  // Skinned once per skin, so drawing caches keyed by stamp keep working.
  const key = `${id} ${look.skin}`;
  if (!painted.has(key)) {
    const p = withBody(look, editedItem(id, ruleBody(look)));
    painted.set(key, { name: 'Body', slot: 'top', torso: p.body, head: p.head, views: Object.fromEntries((['S', 'N', 'E'] as const).map((v) => [v, { head: p.views?.[v]?.head ?? [[]], behind: p.body?.[v] }])) });
  }
  return withBody(look, painted.get(key)!, false);
}

/** The body as a parts-editor entry, for a look of that build and frame. */
export const bodyEntry = (look: Look): Entry => ({
  id: bodyId(look), label: `Body (${look.build?.id ?? 'slim'}, ${look.frame ?? 'm'})`, slot: 'top', format: 'paint', island: false,
  item: editedItem(bodyId(look), ruleBody(look)), original: ruleBody(look), colors: [look.skin],
});

let entries: Entry[] | undefined;
/** The bodies the parts editor paints: the slim build, both frames. */
export const bodyEntries = () => (entries ??= (['m', 'f'] as const).map((frame) => bodyEntry({ ...baseLook('skinC'), views: viewsFor('skinC'), frame })));
