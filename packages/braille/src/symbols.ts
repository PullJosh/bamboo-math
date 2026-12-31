import type { Reader } from "@bamboo-math/parse";
import type { FormatReadContext, Strand } from "@bamboo-math/strands";
import type { BrailleToken } from "./tokens.js";

/**
 * A `BrailleReader` is how a parsing rule for Nemeth or UEB braille looks at
 * the text. When you write a rule with `defineNemethPiece` or `defineUebPiece`,
 * its `parse` function is given one.
 *
 * It moves through the text one braille cell at a time. `peek()` looks at the
 * next cell without moving, and `consume()` moves past it. Each cell is a
 * {@link BrailleToken}. {@link areNext} and {@link take} do the same for
 * several cells at once, which is usually more convenient.
 *
 * This is the general `Reader` from `@bamboo-math/parse`, set up for braille,
 * and that page describes everything it can do.
 */
export type BrailleReader = Reader<BrailleToken, Strand, FormatReadContext>;

/**
 * Checks whether certain braille cells come next in the text, without moving
 * past them. Use it in a parsing rule for Nemeth or UEB, when you need to look
 * ahead before deciding what to do. To move past the cells when they match, use
 * {@link take}.
 *
 * @param reader The reader your parsing rule was given.
 * @param cells The cells to look for, in Braille ASCII with small letters.
 *   Braille ASCII spells each cell as a keyboard character, so `"?"` is ⠹.
 * @param offset How many cells to skip before looking. The default, 0, starts
 *   at the next cell.
 */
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

/**
 * Moves past certain braille cells if they come next in the text, and returns
 * whether they did. If they don't, it returns `false` and stays where it is.
 * It's the usual way for a parsing rule for Nemeth or UEB to find the cells
 * that start or end a piece of notation.
 *
 * @param reader The reader your parsing rule was given.
 * @param cells The cells to look for, in Braille ASCII with small letters.
 *   Braille ASCII spells each cell as a keyboard character, so `"?"` is ⠹.
 *
 * @example
 * ```ts
 * import { take } from "@bamboo-math/braille";
 * import { parseNemethSlot, type NemethParselet } from "@bamboo-math/nemeth";
 * import { defineLeafParselet } from "@bamboo-math/parse";
 *
 * // Reads `"x+1<:]`, which is x+1 with a bar over it, as only x+1.
 * const ignoreBar: NemethParselet = defineLeafParselet({
 *   parse(reader) {
 *     if (!take(reader, '"')) return undefined;
 *     const body = parseNemethSlot(reader);
 *     return take(reader, "<:]") ? body : undefined;
 *   },
 * });
 * ```
 */
export function take(reader: BrailleReader, cells: string): boolean {
  if (!areNext(reader, cells)) return false;
  for (let i = 0; i < cells.length; i++) reader.consume();
  return true;
}

/**
 * A `BrailleSymbols` looks up how characters are written in a braille code, in
 * both directions: the cells for a character, and the character for some cells.
 * Make one from a table with {@link brailleSymbols}. It's for building a
 * braille format of your own, since the Nemeth and UEB formats already have
 * theirs.
 *
 * Cells are in Braille ASCII, which spells each one as a keyboard character,
 * such as `?` for ⠹.
 */
export interface BrailleSymbols {
  /**
   * Returns the cells for a character, or `undefined` if the table doesn't have
   * it.
   *
   * @param character The character to look up, such as `"±"`.
   */
  cellsOf(character: string): string | undefined;
  /**
   * Finds which character the next cells in the text stand for, and returns it
   * with its cells. It doesn't move past them: pass the `cells` to {@link take}
   * for that. It returns `undefined` if they aren't in the table.
   *
   * The longest match wins, so if `+` and `+-` are both in the table, the cells
   * `+-` are one symbol. If several characters have the same cells, you get the
   * one that's first in the table.
   *
   * @param reader The reader your parsing rule was given.
   * @param offset How many cells to skip before looking. Defaults to 0, the
   *   next cell.
   */
  next(
    reader: BrailleReader,
    offset?: number,
  ): { character: string; cells: string } | undefined;
  /**
   * Checks whether two symbols would be misread if they were written side by
   * side. For example, if ± is `+-`, then `+` followed by `-` would look like
   * ±. When this returns `true`, put something between them.
   *
   * More exactly, it says whether the joined cells start with a symbol that's
   * longer than `before`.
   *
   * @param before The cells of the first symbol.
   * @param after The cells of what comes right after it.
   */
  runTogether(before: string, after: string): boolean;
}

/**
 * Builds a two-way lookup from a table of characters and their braille cells.
 * Use it when you're building a braille format of your own, to find the cells
 * for a character when writing and the character for some cells when reading.
 *
 * @param table The characters, each with its cells in lowercase Braille ASCII,
 *   which spells each cell as a keyboard character. Several characters can have
 *   the same cells. Those cells are then read as the first one listed.
 *
 * @example
 * ```ts
 * import { brailleSymbols } from "@bamboo-math/braille";
 *
 * const symbols = brailleSymbols({ "+": "+", "−": "-", "±": "+-" });
 *
 * symbols.cellsOf("±"); // → "+-"
 * symbols.runTogether("+", "-"); // → true, since they'd be read as ±
 * ```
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
