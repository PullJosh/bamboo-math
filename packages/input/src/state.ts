import type { Selection } from "./selection.js";
import type { Strand } from "./strand.js";

/** An input's contents and its selection. Plain data. */
export interface InputState {
  root: Strand;
  selection: Selection;
}

/** A state holding `root`, with the caret at the start of the root strand. */
export function createState(root: Strand): InputState {
  const start = { path: [], gap: 0 };
  return { root, selection: { anchor: start, head: { ...start, path: [] } } };
}
