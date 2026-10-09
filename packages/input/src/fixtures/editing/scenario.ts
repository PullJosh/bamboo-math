import type { InputOptions } from "../../config.js";
import type { KeyPress } from "../../key-press.js";
import type { Selection } from "../../selection.js";
import type { Strand } from "../../strand.js";

/** A key press and the contents and selection it should lead to. */
export interface EditingStep {
  press: KeyPress;
  /** The contents after the press. Omitted when the press leaves them alone. */
  root?: Strand;
  selection: Selection;
}

/**
 * An edit to check: contents, a starting selection, and a chain of key
 * presses, each with the contents and selection it should lead to. Every
 * press must be handled. Run as a test through `handleKeyPress` with the
 * built-in key handlers, and in the playground as a demo to follow by hand.
 */
export interface EditingScenario {
  /** Unique: the groups and name joined. */
  id: string;
  /** The enclosing groups, outermost first. */
  groups: string[];
  name: string;
  /** The starting contents written out, for reading without a renderer. */
  expression: string;
  root: Strand;
  options?: InputOptions;
  start: Selection;
  steps: EditingStep[];
}

/** An editing scenario as written, before its id is worked out. */
export type EditingDraft = Omit<EditingScenario, "id" | "groups"> & {
  groups?: string[];
};

/** Puts drafts in a group, outside any groups they're already in. */
export function editingGroup(
  name: string,
  drafts: EditingDraft[],
): EditingDraft[] {
  return drafts.map((d) => ({ ...d, groups: [name, ...(d.groups ?? [])] }));
}

/**
 * A step: a key press, written as just its key when no modifiers are held,
 * and what it should lead to.
 */
export function press(
  key: string | KeyPress,
  expected: { root?: Strand; selection: Selection },
): EditingStep {
  return { press: typeof key === "string" ? { key } : key, ...expected };
}
