// The shared icon library: the 9 by 9 pictures of the `icons` sheet (ui/images/icons.png, in the game palette), drawn
// and edited in the image editor (tools/images). A game's own `icons` sheet (src/content/images/) adds to it and
// overrides by name. `ICONS` gives them as rows of letters (PAINT in theme.ts), which `drawRows` paints.
import engineIcons from './images/icons.png?sheet';
import { colorOfName, names, sheet } from '../engine/core/images.ts';
import { PAINT } from './theme.ts';

/** The letter of each colour; a palette colour PAINT does not have yet gets a letter of its own, added to PAINT. */
const LETTER: Record<string, string> = Object.fromEntries(Object.entries(PAINT).map(([ch, hex]) => [hex, ch]));
function letterOf(hex: string): string {
  if (!LETTER[hex]) { const ch = String.fromCharCode(0x100 + Object.keys(LETTER).length); LETTER[hex] = ch; PAINT[ch] = hex; }
  return LETTER[hex];
}

/** The icons sheet: the engine's, the game's laid over. */
export const iconSheet = () => sheet('icons', engineIcons);

/** Every icon by name as letter rows: the engine's, then the game's laid over. */
export const ICONS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.values(iconSheet().images).map((img) => [img.name, names(img).map((row) => row.map((n) => { const hex = n && colorOfName('game', n); return hex ? letterOf(hex) : '.'; }).join(''))]),
);
/** An icon's name. */
export type Icon = string;

/** An icon's rows; the question-mark box for a name that is not there. */
export const iconRows = (name: string): readonly string[] => ICONS[name] ?? ICONS.missing;
