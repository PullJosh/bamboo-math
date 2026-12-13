import { caretAt } from "./edit.js";
import type { Selection } from "./selection.js";
import type { Strand } from "@math-libraries/strands";

/**
 * An input's contents and selection at one moment,
 * as plain data.
 *
 * The edit helpers take any state that has these two, and return a state of
 * the same type.
 */
export interface Snapshot {
  /** The contents: the input's root strand. */
  root: Strand;
  /** The selection. */
  selection: Selection;
}

/**
 * What one undo takes back: the contents and
 * selection from before the step.
 */
export interface UndoStep extends Snapshot {
  /**
   * Present while the step is a run of typing that
   * hasn't ended: the contents and selection the typing has left so far.
   * Typing on from exactly there joins this step. Any other handled key
   * press ends the run and removes it.
   */
  typed?: Snapshot;
  /**
   * `true` when the step's edit was a paste, so
   * undo and redo can announce it as one.
   */
  pasted?: true;
}

/**
 * An input's undo history, as plain data. There's
 * no limit on its length.
 */
export interface History {
  /** The steps undo can take back, latest last. */
  undo: readonly UndoStep[];
  /**
   * The steps redo can bring back, the most recently
   * undone last.
   */
  redo: readonly UndoStep[];
}

/**
 * Everything about an input that edits change: its
 * contents, selection and undo history, as plain data.
 */
export interface InputState extends Snapshot {
  /** The undo history. */
  history: History;
}

/**
 * Makes a state with `root` as its contents, the
 * caret at the start, and an empty undo history.
 */
export function createState(root: Strand): InputState {
  return {
    root,
    selection: caretAt({ path: [], gap: 0 }),
    history: { undo: [], redo: [] },
  };
}
