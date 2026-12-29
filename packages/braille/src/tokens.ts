import type { FormatToken } from "@bamboo-math/strands";
import { toBrailleAscii, toUnicodeBraille } from "./cells.js";

/** One braille cell, which the braille formats' parselets read. */
export interface BrailleToken extends FormatToken {
  /**
   * The cell as Braille ASCII, whichever way it was written, with small
   * letters. A run of spaces and line breaks is one `" "`. A cell with dot 7 or
   * 8, or a character that isn't braille, is itself.
   */
  readonly value: string;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * Splits braille into its cells, written as Unicode braille, Braille ASCII or
 * both. It never throws.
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
