import type { Reader } from "@bamboo-math/parse";
import type { FormatReadContext, Strand } from "@bamboo-math/strands";
import type { BrailleToken } from "./tokens.js";

/** What a braille parselet reads its cells through. */
export type BrailleReader = Reader<BrailleToken, Strand, FormatReadContext>;

/** Whether the next cells, from `offset` ahead, are the Braille ASCII `cells`. */
export function areNext(
  reader: BrailleReader,
  cells: string,
  offset = 0,
): boolean {
  for (let i = 0; i < cells.length; i++) {
    if (reader.peek(offset + i)?.value !== cells[i]) return false;
  }
  return true;
}

/** Takes the Braille ASCII `cells` if they're next, and says whether it did. */
export function take(reader: BrailleReader, cells: string): boolean {
  if (!areNext(reader, cells)) return false;
  for (let i = 0; i < cells.length; i++) reader.consume();
  return true;
}

/** Finds the symbols a braille code writes with fixed cells. */
export interface BrailleSymbols {
  /** The Braille ASCII of a character, if the code has a symbol for it. */
  cellsOf(character: string): string | undefined;
  /**
   * The longest symbol the next cells are, from `offset` ahead. Of characters
   * with the same cells, it's the first in the table.
   */
  next(
    reader: BrailleReader,
    offset?: number,
  ): { character: string; cells: string } | undefined;
  /**
   * Whether `before` and `after`, written one right after the other, would
   * start with some longer symbol than `before`, as `+` and `-` are ±.
   */
  runTogether(before: string, after: string): boolean;
}

/**
 * Makes a {@link BrailleSymbols} from a table of characters and the Braille
 * ASCII of each.
 */
export function brailleSymbols(
  table: Readonly<Record<string, string>>,
): BrailleSymbols {
  const characters = new Map<string, string>();
  for (const [character, cells] of Object.entries(table)) {
    if (!characters.has(cells)) characters.set(cells, character);
  }
  const longest = Math.max(...[...characters.keys()].map((c) => c.length));
  return {
    cellsOf: (character) =>
      Object.hasOwn(table, character) ? table[character] : undefined,
    next(reader, offset = 0) {
      let cells = "";
      let found: { character: string; cells: string } | undefined;
      for (let i = 0; i < longest; i++) {
        const value = reader.peek(offset + i)?.value;
        if (value?.length !== 1) break;
        cells += value;
        const character = characters.get(cells);
        if (character !== undefined) found = { character, cells };
      }
      return found;
    },
    runTogether(before, after) {
      const both = before + after;
      for (let end = before.length + 1; end <= both.length; end++) {
        if (characters.has(both.slice(0, end))) return true;
      }
      return false;
    },
  };
}
