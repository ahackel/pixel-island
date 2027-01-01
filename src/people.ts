// The characters the game itself knows, by the names spots and dialogues use: the survivor a new player starts from, and the
// people met on the islands. They are the `story` ones of content/characters.json, dressed in the wardrobe editor.
import { cleanState, type State } from '@pixel/engine/character/character.ts';
import characters from './content/characters.json' with { type: 'json' };

export const PEOPLE: Record<string, State> = Object.fromEntries(characters.filter((c) => 'story' in c).map((c) => [c.id, cleanState(c.state)]));
