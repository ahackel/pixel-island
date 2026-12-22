// The pages of the dev tools. This list is the only place a page is entered: the header's switcher, the start page, the site
// build (vite.config.ts) and the game's browser check all read it. `icon` is a name of the pixel icon library (the icons sheet).
import { currentLang } from './lang.ts';

const PAGES = [
  { id: 'home', icon: 'home', en: 'Home', de: 'Start' },
  { id: 'wardrobe', icon: 'clothes', en: 'Wardrobe', de: 'Garderobe', does: ['Dress up a castaway.', 'Zieh eine Figur an.'] },
  { id: 'parts', icon: 'scissors', en: 'Parts', de: 'Teile', does: ['Touch up hats, hair and clothes.', 'Bessere Hüte, Haare und Kleidung nach.'] },
  { id: 'body', icon: 'body', en: 'Body workshop', de: 'Körperwerkstatt', does: ['Try ways of generating the bare body.', 'Probiere Wege, den nackten Körper zu erzeugen.'] },
  { id: 'animals', icon: 'paw', en: 'Animals', de: 'Tiere', does: ['Make your own animal.', 'Mach dein eigenes Tier.'] },
  { id: 'props', icon: 'tool', en: 'Props', de: 'Requisiten', does: ['Find any prop, freeze it, polish its pixels.', 'Finde jede Requisite, friere sie ein, poliere ihre Pixel.'] },
  { id: 'objects', icon: 'chair', en: 'Objects', de: 'Objekte', does: ['Build furniture and cars.', 'Baue Möbel und Autos.'] },
  { id: 'flora', icon: 'sprout', en: 'Flora', de: 'Flora', does: ['Grow palms and cacti.', 'Lass Palmen wachsen.'] },
  { id: 'walls', icon: 'wall', en: 'Walls', de: 'Wände', does: ['Walls for huts, painted over by hand.', 'Wände für Hütten, von Hand übermalt.'] },
  { id: 'particles', icon: 'sparks', en: 'Particles', de: 'Partikel', does: ['Sparks and the glow round a fire.', 'Funken und der Schein eines Feuers.'] },
  { id: 'scene', icon: 'mountain', en: 'Scene', de: 'Szene', does: ['Shape an island.', 'Forme eine Insel.'] },
  { id: 'images', icon: 'pencil', en: 'Images', de: 'Bilder', does: ['Paint icons, items, clothes and faces.', 'Male Symbole, Dinge, Kleidung und Gesichter.'] },
  { id: 'ui', icon: 'grid', en: 'Interface', de: 'Oberfläche' },
] as const;

export type ToolId = (typeof PAGES)[number]['id'];
/** A page of the tools. `does` is its line on the start page, English and German; a page without one has no card there. */
export interface Tool { id: ToolId; icon: string; en: string; de: string; does?: readonly [en: string, de: string] }
export const TOOLS: readonly Tool[] = PAGES;

const pageOf = (id: ToolId): Tool => TOOLS.find((t) => t.id === id)!;
/** A page's name in the chosen language. */
export const toolName = (id: ToolId): string => pageOf(id)[currentLang()];
export const toolIcon = (id: ToolId): string => pageOf(id).icon;

/** Where a page is, written from this page's own address (so a missing trailing slash or a game serving the tools under /engine does not matter). */
export function toolHref(id: ToolId): string {
  const path = location.pathname;
  const at = path.indexOf('/tools/');
  const root = at >= 0 ? path.slice(0, at + 1) : path.replace(/[^/]*$/, '');
  return id === 'home' ? root : `${root}tools/${id}/`;
}

/** Every page for the header's switcher. */
export const toolLinks = (): { id: ToolId; icon: string; name: string; href: string }[] =>
  TOOLS.map((t) => ({ id: t.id, icon: t.icon, name: toolName(t.id), href: toolHref(t.id) }));
