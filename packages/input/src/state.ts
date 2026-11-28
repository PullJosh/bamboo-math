import { caretAt } from "./edit.js";
import type { Selection } from "./selection.js";
import type { Strand } from "@math-libraries/strands";

/**
 * AI-GENERATED DESCRIPTION: An input's contents and selection at one moment,
 * as plain data.
 *
 * The edit helpers take any state that has these two, and return a state of
 * the same type.
 */
export interface Snapshot {
  /** AI-GENERATED DESCRIPTION: The contents: the input's root strand. */
  root: Strand;
  /** AI-GENERATED DESCRIPTION: The selection. */
  selection: Selection;
}

/**
 * AI-GENERATED DESCRIPTION: What one undo takes back: the contents and
 * selection from before the step.
 */
export interface UndoStep extends Snapshot {
  /**
   * AI-GENERATED DESCRIPTION: Present while the step is a run of typing that
   * hasn't ended: the contents and selection the typing has left so far.
   * Typing on from exactly there joins this step. Any other handled key
   * press ends the run and removes it.
   */
  typed?: Snapshot;
  /**
   * AI-GENERATED DESCRIPTION: `true` when the step's edit was a paste, so
   * undo and redo can announce it as one.
   */
  pasted?: true;
}

/**
 * AI-GENERATED DESCRIPTION: An input's undo history, as plain data. There's
 * no limit on its length.
 */
export interface History {
  /** AI-GENERATED DESCRIPTION: The steps undo can take back, latest last. */
  undo: readonly UndoStep[];
  /**
   * AI-GENERATED DESCRIPTION: The steps redo can bring back, the most recently
   * undone last.
   */
  redo: readonly UndoStep[];
}

/**
 * AI-GENERATED DESCRIPTION: Everything about an input that edits change: its
 * contents, selection and undo history, as plain data.
 */
export interface InputState extends Snapshot {
  /** AI-GENERATED DESCRIPTION: The undo history. */
  history: History;
}

/**
 * AI-GENERATED DESCRIPTION: Makes a state with `root` as its contents, the
 * caret at the start, and an empty undo history.
 */
export function createState(root: Strand): InputState {
  return {
    root,
    selection: caretAt({ path: [], gap: 0 }),
    history: { undo: [], redo: [] },
  };
}
