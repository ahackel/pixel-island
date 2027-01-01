// The story chart, opened from the cheats: every island's quests as pictures joined by lines, in the order of the story, the
// one under way orange. A tap starts a tryout at that quest (`?quest=<id>`), so the saved game is left alone.
import { C, caps, pixelButton, S } from '@pixel/shared/game-ui.ts';
import { drawRows, label, panel, pixelCanvas } from '@pixel/shared/pixel-ui.ts';
import { wrap } from '@pixel/shared/pixel-font.ts';
import { kept } from './chart.ts';
import { hexOfOcean } from './chart-map.ts';
import { t } from './i18n.ts';
import { BUNDLES } from './islands.ts';
import { questPicture } from './pictures.ts';
import type { QuestIcon } from './quests.ts';
import { chartOf } from './story-view.ts';
import { islandOf, pathTo } from './voyage.ts';

/** From one quest to the next along the story, and from one branch to the one below, in screen pixels. */
const COL = 114, ROW = 132;
/** A quest's card, in the interface's pixels. */
const CARD = { w: 25, h: 28 };
/** The size of the small words: a pixel of them in screen pixels. */
const SMALL = S / 2;

/** `here`: the quest under way; `tryout`: whether it is one, with the saved game to go back to. */
export interface StoryHooks { here(): { story: string; quest: number }; tryout(): boolean; closed(): void }

/** The address of a tryout at a quest of an island's story. */
export const questLink = (story: string, quest: string): string => `${pathTo(islandOf(story)!.slug, location.pathname)}${kept() || '?'}${kept() && '&'}quest=${quest}`;

export function storyChart(h: StoryHooks): { el: HTMLElement; show(): void; close(): void } {
  const box = Object.assign(document.createElement('div'), { className: 'storychart', hidden: true, tabIndex: -1 });
  box.style.background = hexOfOcean;
  const el = (className: string, ...of: Node[]) => { const d = Object.assign(document.createElement('div'), { className }); d.append(...of); return d; };
  const link = (className: string, href: string, ...of: Node[]) => {
    const a = Object.assign(document.createElement('a'), { className, href });
    a.append(...of);
    return a;
  };
  function close(): void { box.hidden = true; h.closed(); }

  /** A card's ground, its picture and its name. */
  function card(icon: QuestIcon, name: string, here: boolean): HTMLElement[] {
    const { canvas: ground, ctx } = pixelCanvas(CARD.w, CARD.h + 1, S);
    panel(ctx, 0, 0, CARD.w, CARD.h, here ? C.lit : C.paper, C.shadow);
    const { rows, colors } = questPicture(icon);
    const picture = pixelCanvas(rows[0].length, rows.length, S);
    drawRows(picture.ctx, rows, 0, 0, colors);
    return [ground, el('picture', picture.canvas), ...wrap(caps(name), (CARD.w * S) / SMALL - 4).map((l) => label(l, C.ink, SMALL))];
  }

  function track({ id, quests }: (typeof BUNDLES)[number]): HTMLElement {
    const now = h.here();
    // The story is one line so far: each quest comes after the one before it.
    const after = quests.map((_, n) => (n ? [n - 1] : []));
    const at = chartOf(after);
    const w = COL * (1 + Math.max(...at.map((p) => p.col))), high = ROW * (1 + Math.max(...at.map((p) => p.row)));
    const mid = (n: number) => ({ x: at[n].col * COL + COL / 2, y: at[n].row * ROW + (CARD.h * S) / 2 });
    const lines = after.flatMap((from, n) => from.map((k) => { const a = mid(k), b = mid(n); return `M${a.x} ${a.y}H${(a.x + b.x) / 2}V${b.y}H${b.x}`; })).join('');
    const line = el('track');
    line.style.cssText = `width:${w}px;height:${high}px`;
    line.innerHTML = `<svg width="${w}" height="${high}" aria-hidden="true"><path d="${lines}" fill="none" stroke="${C.moon}" stroke-width="${S}"/></svg>`;
    quests.forEach((q, n) => {
      const name = t(`title.${q.id}`), here = now.story === id && now.quest === n;
      const node = link(`quest${here ? ' here' : ''}`, questLink(id, q.id), ...card(q.icon, name, here));
      node.style.cssText = `left:${at[n].col * COL}px;top:${at[n].row * ROW}px;width:${COL}px;height:${(CARD.h + 1) * S}px`;
      node.title = q.id;
      node.setAttribute('aria-label', name);
      if (here) node.setAttribute('aria-current', 'step');
      line.append(node);
    });
    return el('island', label(caps(t(islandOf(id)!.name)), C.paper, S), el('scroll', line));
  }
  function show(): void {
    const x = pixelButton('Close', { icon: 'close' }, close);
    x.classList.add('close');
    box.replaceChildren(x, ...BUNDLES.map(track), ...(h.tryout() ? [link('back', pathTo(islandOf(h.here().story)!.slug, location.pathname) + kept(), label('BACK TO MY SAVED GAME', C.lit, S))] : []));
    box.hidden = false;
    for (const a of box.querySelectorAll<HTMLElement>('.here')) { const s = a.closest('.scroll')!; s.scrollLeft = a.offsetLeft - (s.clientWidth - COL) / 2; }
    box.focus();
  }
  box.addEventListener('keydown', (e) => e.key === 'Escape' && close());
  return { el: box, show, close };
}
