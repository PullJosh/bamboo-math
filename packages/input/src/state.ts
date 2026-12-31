import { caretAt } from "./edit.js";
import type { Selection } from "./selection.js";
import type { Strand } from "@bamboo-math/strands";

/** The math and the selection at one moment, as plain data. */
export interface Snapshot {
  /**
   * The math, as a strand: a list of typed characters and structures such as
   * fractions. It's called the root because structures hold smaller strands
   * inside it, such as a numerator.
   */
  root: Strand;
  /** Where the caret is, or what's selected. */
  selection: Selection;
}

/**
 * The math and selection as they were before one edit, which undo brings back.
 */
export interface UndoStep extends Snapshot {
  /**
   * Present while the user is still typing, so that a run of typing is undone
   * together. It holds what the typing has left so far. If the user types on
   * from exactly there, it joins this step.
   */
  typed?: Snapshot;
  /**
   * `true` when the edit was a paste, so that undoing it can be announced as
   * one.
   */
  pasted?: true;
}

/**
 * The edits that undo and redo can go through, as plain data. There's no limit
 * on how many are kept.
 */
export interface History {
  /** The steps undo can take back, with the latest last. */
  undo: readonly UndoStep[];
  /** The steps redo can bring back, with the most recently undone last. */
  redo: readonly UndoStep[];
}

/**
 * An `InputState` holds everything about a math input that editing changes: the
 * math, the selection and the undo history. You get it from an input's
 * {@link Input.state}, and listeners added with {@link Input.on} receive it.
 *
 * It's plain data. An edit never changes a state, but makes a new one, so you
 * can keep an old one to compare with or go back to. To save only the math, use
 * its `root`.
 *
 * You rarely make one yourself. When you do, such as for a test, use
 * {@link createState}.
 */
export interface InputState extends Snapshot {
  /** The edits that undo and redo can go through. */
  history: History;
}

/**
 * Makes the state of a math input that hasn't been edited yet, holding the math
 * you give it. The caret is at the start, and there's nothing to undo.
 *
 * Use it to try out key presses and edits without an input on a page, with
 * {@link handleKeyPress} and {@link act}, such as in a test. To put math in an
 * actual input, pass it to {@link createInput} as `value` instead, or set
 * {@link Input.value}.
 *
 * @param root - The math, as a strand: a list of typed characters and
 *   structures. Pass `[]` for an empty input.
 *
 * @example
 * ```ts
 * import { createState } from "@bamboo-math/input";
 * import { chars } from "@bamboo-math/strands";
 *
 * const empty = createState([]);
 * const withMath = createState(chars("x+1"));
 * ```
 */
export function createState(root: Strand): InputState {
  return {
    root,
    selection: caretAt({ path: [], gap: 0 }),
    history: { undo: [], redo: [] },
  };
}
