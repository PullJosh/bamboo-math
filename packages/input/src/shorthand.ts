import type { BeadType } from "./bead-type.js";

/**
 * A run of beads that, as soon as the user finishes typing it, is replaced
 * with something else. Not yet implemented: an input's shorthands are
 * accepted but never fire.
 */
export interface Shorthand {
  /** Unique among the input's shorthands. */
  name: string;
  /** The bead types the shorthand may create. */
  beadTypes: readonly BeadType[];
}
