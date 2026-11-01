import { char } from "../bead-types.js";
import { bead } from "../bead-type.js";
import type { Bead } from "../strand.js";

/** One char bead for each character of the text. */
export function chars(text: string): Bead[] {
  return [...text].map((value) => bead(char, { value }));
}
