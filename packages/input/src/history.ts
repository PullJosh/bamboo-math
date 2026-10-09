import type { UndoSetting } from "./key-handler.js";
import { samePosition } from "./position.js";
import type { Selection } from "./selection.js";
import type { History, InputState, Snapshot } from "./state.js";
import type { Strand } from "./strand.js";

/**
 * The history after an edit from `before` to `after`, recorded according to
 * the edit's undo setting. An edit that records nothing still ends a run of
 * typing, so that typing after a move, an undo or a redo starts a new undo
 * step even when it lands back where the typing left off.
 */
export function record(
  before: InputState,
  after: InputState,
  undo: UndoSetting,
): History {
  if (undo === "none") return endTyping(after.history);
  const { history } = before;
  const typed = snapshotOf(after);
  const last = history.undo.at(-1);
  if (
    undo === "merge-typing" &&
    last?.typed &&
    sameSnapshot(last.typed, before)
  ) {
    // Typing on from exactly where the last run of typing left off.
    return {
      undo: [...history.undo.slice(0, -1), { ...last, typed }],
      redo: [],
    };
  }
  const step = {
    ...snapshotOf(before),
    ...(undo === "merge-typing" && { typed }),
  };
  return { undo: [...history.undo, step], redo: [] };
}

/**
 * The history with its run of typing ended: the latest undo step no longer
 * holds where typing left off, so nothing merges into it.
 */
function endTyping(history: History): History {
  const last = history.undo.at(-1);
  if (!last?.typed) return history;
  const { typed: _typed, ...step } = last;
  return { ...history, undo: [...history.undo.slice(0, -1), step] };
}

/**
 * Whether `root` is, by identity, contents the history recorded, which an
 * undo or redo brings back.
 */
export function isInHistory(root: Strand, history: History): boolean {
  return [...history.undo, ...history.redo].some(
    (step) => step.root === root || step.typed?.root === root,
  );
}

function snapshotOf({ root, selection }: Snapshot): Snapshot {
  return { root, selection };
}

/**
 * Whether two snapshots are the same. Contents are compared by identity,
 * since an edit that changes them makes new ones, and selections by value.
 */
function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
  return a.root === b.root && sameSelection(a.selection, b.selection);
}

function sameSelection(a: Selection, b: Selection): boolean {
  return samePosition(a.anchor, b.anchor) && samePosition(a.head, b.head);
}
