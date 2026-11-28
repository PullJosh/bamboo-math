// Building rows' contents from text, for the starting rows and the rows and
// numbers sliders write.
import { bead, char, subsup, type Bead } from "@math-libraries/strands";

/** Chars for each character of `text`. */
export const chars = (text: string): Bead[] =>
  [...text].map((value) => bead(char, { value }));

/** A superscript holding `text`. */
export const sup = (text: string): Bead =>
  bead(subsup, {}, { sup: chars(text) });
