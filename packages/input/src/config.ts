import type { BeadType } from "./bead-type.js";

/**
 * Editing options chosen by the input author. They apply to every bead type
 * in the input.
 */
export interface InputOptions {
  /**
   * Whether Left and Right move through the children of columns: Right past
   * the end of a child moves to the next present child below, and Left past
   * the start to the next present child above. Otherwise, Left and Right past
   * either edge of a column's child leave the column. Off by default.
   */
  leftRightThroughColumns?: boolean;
  /**
   * Whether Up and Down that no column takes move to the start and end of
   * the root strand. Otherwise, they leave the caret where it is. Off by
   * default.
   */
  upDownToEdges?: boolean;
}

export interface InputConfig {
  /** The input's bead types. Beads refer to them by name. */
  beadTypes: readonly BeadType[];
  options?: InputOptions;
}
