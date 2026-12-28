// The sea chart, opened from the menu: every island drawn small from its own scene, with how its game stands; a tap
// sails there. An island is a page of its own (voyage.ts), so going there is following a link.
import { hexOfOcean, mapOf } from './chart-map.ts';
import { C, caps, pixelButton, S } from '@pixel/shared/game-ui.ts';
import { label, pixelCanvas } from '@pixel/shared/pixel-ui.ts';
import { wrap } from '@pixel/shared/pixel-font.ts';
import { t } from './i18n.ts';
import { finishedIslands, ISLANDS, pathTo, savedDay } from './voyage.ts';

export interface ChartHooks {
  /** The island the game is on, by its id; null while a scene is only tried out. */
  here: string | null;
  /** Whether leaving now loses the day under way. */
  loses(): boolean;
  /** Stay on this island after all. */
  stay(): void;
  back(): void;
}

/** What the address keeps from island to island. */
export const kept = (): string => (new URLSearchParams(location.search).has('cheats') ? '?cheats' : '');

export function chartView(h: ChartHooks): { el: HTMLElement; show(): void } {
  const box = Object.assign(document.createElement('div'), { className: 'chart', hidden: true });
  box.style.background = hexOfOcean;
  function show(): void {
    const done = finishedIslands();
    const cards = Object.assign(document.createElement('div'), { className: 'islands' });
    for (const island of ISLANDS) {
      const here = island.id === h.here;
      const day = savedDay(island.id);
      const stands = here ? 'map.here' : done.includes(island.id) ? 'map.done' : day ? 'map.day' : 'map.new';
      const words = t(stands, { n: day ?? 1 });
      const card = Object.assign(document.createElement('a'), { className: `island${here ? ' here' : ''}`, href: pathTo(island.slug, location.pathname) + kept() });
      card.setAttribute('aria-label', `${t(island.name)}: ${words}`);
      card.dataset.island = island.id;
      card.addEventListener('click', (e) => {
        if (!here) return;
        e.preventDefault();
        box.hidden = true;
        h.stay();
      });
      const { rows, colors } = mapOf(island.slug);
      const { canvas, ctx } = pixelCanvas(rows[0].length, rows.length, S);
      rows.forEach((row, y) => row.forEach((c, x) => {
        if (c < 0) return;
        ctx.fillStyle = colors[c];
        ctx.fillRect(x, y, 1, 1);
      }));
      card.append(canvas, label(caps(t(island.name)), C.paper, S), label(caps(words), here ? C.lit : C.moon, S));
      cards.append(card);
    }
    box.replaceChildren(
      label(caps(t('map.title')), C.paper, S * 2),
      cards,
      ...(h.loses() ? wrap(t('map.loses'), Math.min(200, Math.floor((innerWidth - 24) / S))).map((line) => label(line, C.paper, S)) : []),
      pixelButton(t('back'), { words: t('back') }, () => { box.hidden = true; h.back(); }),
    );
    box.hidden = false;
  }
  return { el: box, show };
}
