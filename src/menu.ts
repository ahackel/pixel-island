// The menu, which is also the pause: the game's name, play on or start over (before the first survivor: make one),
// and the settings: large text, soft lightning, the language. What the buttons do comes in through `MenuHooks`.
import { C, caps, pixelButton, S } from '@pixel/shared/game-ui.ts';
import { label } from '@pixel/shared/pixel-ui.ts';
import { currentLang, LANGS, setLang } from '@pixel/shared/lang.ts';
import { t } from './i18n.ts';
import { prefs, setPref, type Prefs } from './prefs.ts';

/** A pixel button that says its text (a text id). */
export const wordButton = (key: string, on: () => void) => pixelButton(t(key), { words: t(key) }, on);

export interface MenuHooks {
  /** Where the game stands: `loses`, whether leaving loses the day under way; the wardrobe open to pick someone, a survivor on the island, the game ended, played since the page loaded. */
  state(): { editing: boolean; present: boolean; ended: boolean; started: boolean; loses: boolean };
  /** Play on. */
  play(): void;
  /** Back to the wardrobe, which is a new game already. */
  backToEditor(): void;
  /** Start over, as who plays; before anyone does, to the wardrobe. */
  newGame(): void;
  /** The wardrobe, to change who plays; null before anyone does. */
  players: (() => void) | null;
  /** The sea chart, to go to another island. */
  chart(): void;
}

export function menuView(h: MenuHooks): { el: HTMLElement; show(): void } {
  const box = Object.assign(document.createElement('div'), { className: 'menu' });

  /** Buttons beside each other, as far as there is room. */
  function row(...of: HTMLElement[]): HTMLElement {
    const el = Object.assign(document.createElement('div'), { className: 'langs' });
    el.append(...of);
    return el;
  }
  /** A flag for each language, the one in use bright. */
  function flags(): HTMLElement {
    return row(...LANGS.map((l) => {
      const b = pixelButton(l.name, { icon: l.id }, () => {
        if (l.id === currentLang()) return;
        setLang(l.id);
        location.reload();
      });
      if (l.id !== currentLang()) b.classList.add('off');
      return b;
    }));
  }
  /** The game's name, large; its shadow (style.css) falls as far as the buttons', not a large pixel. */
  function titleLabel(words: string): HTMLCanvasElement {
    const c = label(words, C.paper, S * 3);
    c.className = 'title';
    return c;
  }
  function show(): void {
    const { editing, present, ended, loses } = h.state();
    box.replaceChildren(
      titleLabel('PIXEL ISLAND'),
      ...(editing
        ? [wordButton('continue', h.backToEditor)]
        : [
          ...(present && !ended ? [wordButton('continue', h.play)] : []),
          wordButton('newGame', h.newGame),
          ...(h.players ? [wordButton('players', h.players), ...(loses ? [label(caps(t('players.loses')), C.paper, S)] : [])] : []),
        ]),
      wordButton('map.open', h.chart),
      wordButton('settings', showSettings),
    );
  }
  /** A setting that is on or off: its button says which, and a press turns it round. */
  const toggle = (key: keyof Prefs, off: string, on: string) => wordButton(prefs[key] ? on : off, () => { setPref(key, !prefs[key]); showSettings(); });
  /** Settings, in place of the menu: the text's size, the lightning, the language. */
  function showSettings(): void {
    box.replaceChildren(
      label(caps(t('settings')), C.paper, S * 2),
      row(toggle('largeText', 'settings.text', 'settings.textLarge'), toggle('softFlashes', 'settings.flash', 'settings.flashSoft')),
      flags(),
      // The page is built in one language, so a change reloads it, back to the last save: the morning.
      ...(h.state().started ? [label(caps(t('settings.langLoses')), C.paper, S)] : []),
      wordButton('back', show),
    );
  }
  return { el: box, show };
}
