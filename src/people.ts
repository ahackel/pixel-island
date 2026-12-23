// The people met on the islands, by the names spots and dialogues use (content/people.json, each a character as the
// character editor saves it).
import { cleanState, type State } from '@pixel/engine/character/character.ts';
import people from './content/people.json' with { type: 'json' };

export const PEOPLE: Record<string, State> = Object.fromEntries(Object.entries(people).map(([id, state]) => [id, cleanState(state)]));
