// Building an input's contents from text, for the examples to start from.
import { bead, char, subsup, type Bead } from "@bamboo-math/strands";

/** Chars for each character of `text`. */
export const chars = (text: string): Bead[] =>
  [...text].map((value) => bead(char, { value }));

/** A superscript holding `text`. */
export const sup = (text: string): Bead =>
  bead(subsup, {}, { sup: chars(text) });
