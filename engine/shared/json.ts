// How the project's content files are written, and how two versions of one are told apart. No DOM and no Node, so the
// dev server, the scripts and the editors share it.

/** How long a line may get before a value is split over several. */
const WIDTH = 120;
/** Numbers per line in a long list of them: a fixed count, so one changed number changes one line. */
const NUMBERS = 24;

/**
 * JSON for a file people read in diffs: a value that fits a line is written on one, as by hand (`{ "a": 1, "b": [2, 3] }`),
 * anything longer has a line per entry. Reads back the same as JSON.stringify's.
 */
export function compactJson(data: unknown): string {
  const inline = (v: unknown): string => {
    if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
    if (v && typeof v === 'object') {
      const entries = Object.entries(v);
      return entries.length ? `{ ${entries.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
    }
    return JSON.stringify(v);
  };
  /** `lead`: how much stands before the value on its first line (its key). */
  const write = (v: unknown, indent: string, lead: number): string => {
    if (!v || typeof v !== 'object') return JSON.stringify(v);
    const line = inline(v);
    if (indent.length + lead + line.length + 1 <= WIDTH) return line;
    const inner = `${indent} `;
    if (Array.isArray(v)) {
      if (v.every((x) => typeof x === 'number')) {
        const rows = Array.from({ length: Math.ceil(v.length / NUMBERS) }, (_, i) => v.slice(i * NUMBERS, (i + 1) * NUMBERS).join(', '));
        return `[\n${rows.map((r) => inner + r).join(',\n')}\n${indent}]`;
      }
      return `[\n${v.map((x) => inner + write(x, inner, 0)).join(',\n')}\n${indent}]`;
    }
    return `{\n${Object.entries(v).map(([k, x]) => {
      const key = `${JSON.stringify(k)}: `;
      return inner + key + write(x, inner, key.length);
    }).join(',\n')}\n${indent}}`;
  };
  // Through JSON first: what JSON leaves out or changes (undefined, NaN, dates) is settled once.
  return `${write(JSON.parse(JSON.stringify(data)), '', 0)}\n`;
}

/** A short name for the content of a value: the same for the same JSON, however its file is laid out (cyrb53). */
export function versionOf(data: unknown): string {
  const text = JSON.stringify(data) ?? '';
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 2654435761);
    b = Math.imul(b ^ ch, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(16).padStart(8, '0')}${(a >>> 0).toString(16).padStart(8, '0')}`;
}
