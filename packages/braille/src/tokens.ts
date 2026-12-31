import type { FormatToken } from "@bamboo-math/strands";
import { toBrailleAscii, toUnicodeBraille } from "./cells.js";

/**
 * A `BrailleToken` is one braille cell of a text, with its position in the
 * text. You get them from {@link tokenizeBraille}, and from the reader when you
 * write your own parsing rules for Nemeth or UEB braille.
 */
export interface BrailleToken extends FormatToken {
  /**
   * The cell in Braille ASCII, which spells each cell as a keyboard character,
   * such as `"?"` for ⠹. It's the same whichever way the cell was written in
   * the text, and letters are always small.
   *
   * A run of spaces and line breaks is a single token, with the value `" "`. A
   * cell with dot 7 or 8, or a character that isn't braille, has itself as its
   * value.
   */
  readonly value: string;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * Splits a text into its braille cells. `nemeth()` and `ueb()` already do this
 * to the text you give them, so you only need it when you're building a braille
 * format of your own.
 *
 * The text can be Unicode braille such as `⠹`, Braille ASCII such as `?`, which
 * spells cells with keyboard characters, or a mix. Each token's `value` is
 * Braille ASCII either way. It never throws: a character that isn't braille
 * becomes a token too.
 *
 * @param text The braille to split.
 *
 * @example
 * ```ts
 * import { tokenizeBraille } from "@bamboo-math/braille";
 *
 * tokenizeBraille("⠹1").map(({ value }) => value); // → ["?", "1"]
 * ```
 */
export function tokenizeBraille(text: string): BrailleToken[] {
  const tokens: BrailleToken[] = [];
  for (const { segment, index } of graphemes.segment(text)) {
    const end = index + segment.length;
    const value = /^\s+$/.test(segment)
      ? " "
      : toBrailleAscii(toUnicodeBraille(segment));
    const last = tokens.at(-1);
    if (value === " " && last?.value === " ") {
      tokens[tokens.length - 1] = { ...last, end };
    } else {
      tokens.push({ value, start: index, end });
    }
  }
  return tokens;
}
