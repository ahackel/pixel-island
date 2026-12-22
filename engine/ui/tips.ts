// Tooltips of the tool pages: at once under the pointer (or the keyboard's focus) instead of after the browser's second, with
// the control's shortcut. Any element with a `title` has one; `data-key` holds its shortcut, "Ctrl+Z".
import { currentLang } from '../shared/lang.ts';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MAC_KEYS: Record<string, string> = { Ctrl: '⌘', Shift: '⇧', Alt: '⌥' };
const DE_KEYS: Record<string, string> = { Ctrl: 'Strg', Shift: 'Umschalt', Delete: 'Entf', PageUp: 'Bild auf', PageDown: 'Bild ab', Space: 'Leertaste', click: 'Klick', drag: 'Ziehen', '1–9': '1–9' };
const EN_KEYS: Record<string, string> = { PageUp: 'Page up', PageDown: 'Page down' };
/** A shortcut as this keyboard and language write it: "Ctrl+Z" is ⌘Z on a Mac, Strg+Z in German. */
export function keyWords(keys: string): string {
  const words = keys.split('+').map((k) => (MAC && MAC_KEYS[k]) || (currentLang() === 'de' ? DE_KEYS : EN_KEYS)[k] || k);
  return words.join(MAC ? ' ' : '+');
}

let ready = false;
/** Sets them up, once a page. */
export function tooltips(): void {
  if (ready) return;
  ready = true;
  const tip = Object.assign(document.createElement('div'), { className: 'utip', hidden: true });
  tip.setAttribute('aria-hidden', 'true'); // the control's own label says it
  /** The element told about, its words, and where the last press was: no tip comes up there again until the pointer has left. */
  let of: HTMLElement | null = null, words = '', pressed: { x: number; y: number } | null = null;

  const hide = () => {
    tip.hidden = true;
    // Back to the page as it was, unless it has got new words meanwhile.
    if (of && !of.title) of.title = words;
    of = null;
  };
  const place = () => {
    const a = of!.getBoundingClientRect(), t = tip.getBoundingClientRect();
    const below = a.bottom + 6 + t.height <= innerHeight - 4;
    tip.style.left = `${Math.max(4, Math.min(a.left + a.width / 2 - t.width / 2, innerWidth - 4 - t.width))}px`;
    tip.style.top = `${below ? a.bottom + 6 : Math.max(4, a.top - 6 - t.height)}px`;
  };
  const show = (target: EventTarget | null) => {
    const next = target instanceof Element ? target.closest<HTMLElement>('[title]:not([title=""])') : null;
    // Still inside the one told about, unless something with words of its own lies in it.
    if (of?.isConnected && target instanceof Node && of.contains(target) && (!next || next.contains(of))) return;
    hide();
    if (!next) return;
    of = next;
    words = next.title;
    next.title = ''; // the browser's own would come on top
    tip.replaceChildren(words);
    if (next.dataset.key) tip.append(Object.assign(document.createElement('kbd'), { textContent: keyWords(next.dataset.key) }));
    if (!tip.isConnected || tip !== document.body.lastChild) document.body.append(tip); // above a popup opened since
    tip.hidden = false;
    place();
  };
  const over = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.buttons) return;
    if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 12) return;
    pressed = null;
    if (of?.title) { const now = of; hide(); show(now); } // the control has new words
    else show(e.target);
  };
  addEventListener('pointerover', over);
  addEventListener('pointermove', over);
  document.documentElement.addEventListener('pointerleave', hide);
  addEventListener('pointerdown', (e) => { pressed = { x: e.clientX, y: e.clientY }; hide(); }, true);
  addEventListener('keydown', hide, true);
  addEventListener('scroll', hide, true);
  addEventListener('focusin', (e) => { if (e.target instanceof HTMLElement && e.target.matches(':focus-visible') && !e.target.matches('input, textarea')) show(e.target); });
  addEventListener('focusout', hide);
}
