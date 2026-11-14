import { samePosition } from "@math-libraries/strands";
import type { Selection } from "./selection.js";
import type { History, InputState, Snapshot } from "./state.js";

/**
 * How a change to the contents is recorded in the undo history:
 *
 * - `"own-step"`: the change is an undo step of its own.
 * - `"merge-typing"`: the change is typing. It merges into the latest undo
 *   step if that step was typing too and nothing has changed since, as when
 *   another character is typed straight after; otherwise it starts a new
 *   undo step.
 * - `"paste"`: the change is a paste, an undo step of its own that undo and
 *   redo name as one.
 *
 * Internal: a transaction works out which from the actions it took.
 */
export type StepKind = "merge-typing" | "own-step" | "paste";

/**
 * The history after a change to the contents from `before` to `after`,
 * recorded as `kind`. Any change that is recorded clears what there was to
 * redo.
 */
export function record(
  before: InputState,
  after: InputState,
  kind: StepKind,
): History {
  const { history } = before;
  const typed = snapshotOf(after);
  const last = history.undo.at(-1);
  if (
    kind === "merge-typing" &&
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
    ...(kind === "merge-typing" && { typed }),
    ...(kind === "paste" && { pasted: true as const }),
  };
  return { undo: [...history.undo, step], redo: [] };
}

/**
 * The history with its run of typing ended: the latest undo step no longer
 * holds where typing left off, so nothing merges into it. A transaction that
 * records nothing still ends a run of typing, so that typing after a move, an
 * undo or a redo starts a new undo step even when it lands back where the
 * typing left off.
 */
export function endTyping(history: History): History {
  const last = history.undo.at(-1);
  if (!last?.typed) return history;
  const { typed: _typed, ...step } = last;
  return { ...history, undo: [...history.undo.slice(0, -1), step] };
}

/**
 * Brings back the contents and selection of the latest step on one stack of
 * the history, keeping the state it leaves on the other stack, so that undo
 * and redo take each other back. The state as it was, with nothing to bring
 * back.
 */
export function travel(state: InputState, from: keyof History): InputState {
  const { undo, redo } = state.history;
  const [source, target] = from === "undo" ? [undo, redo] : [redo, undo];
  const step = source.at(-1);
  if (!step) return state;
  const taken = source.slice(0, -1);
  // The step left on the other stack keeps whether its edit was a paste.
  const kept = [
    ...target,
    {
      root: state.root,
      selection: state.selection,
      ...(step.pasted && { pasted: true as const }),
    },
  ];
  return {
    root: step.root,
    selection: step.selection,
    history:
      from === "undo"
        ? { undo: taken, redo: kept }
        : { undo: kept, redo: taken },
  };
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
