import { caretAt } from "./edit.js";
import type { Selection } from "./selection.js";
import type { Strand } from "@math-libraries/strands";

/** An input's contents and selection at one moment. Plain data. */
export interface Snapshot {
  root: Strand;
  selection: Selection;
}

/**
 * What one undo takes back: the contents and selection from before it. When
 * the undo step is a run of typing that hasn't ended, `typed` holds the
 * contents and selection the typing left, so that typing on from exactly
 * there merges into it. Any other handled key press ends the run, removing
 * `typed`. `pasted` marks a step whose edit was a paste, so that undo and
 * redo can say so.
 */
export interface UndoStep extends Snapshot {
  typed?: Snapshot;
  pasted?: true;
}

/**
 * An input's undo history: undo steps to undo, latest last, and steps to
 * redo, latest undone last. Plain data, and unbounded.
 */
export interface History {
  undo: readonly UndoStep[];
  redo: readonly UndoStep[];
}

/** An input's contents, its selection, and its undo history. Plain data. */
export interface InputState extends Snapshot {
  history: History;
}

/**
 * A state holding `root`, with the caret at the start of the root strand and
 * empty history.
 */
export function createState(root: Strand): InputState {
  return {
    root,
    selection: caretAt({ path: [], gap: 0 }),
    history: { undo: [], redo: [] },
  };
}
