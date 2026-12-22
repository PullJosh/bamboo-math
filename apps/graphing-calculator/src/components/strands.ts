// Building rows' contents from text, for the rows and numbers sliders write.
import { bead, char, type Bead } from "@bamboo-math/strands";

/** Chars for each character of `text`. */
export const chars = (text: string): Bead[] =>
  [...text].map((value) => bead(char, { value }));
