import type { BeadType } from "./bead-type.js";
import type { LayoutNode, SlotArrayItem } from "./layout.js";
import type { Bead, Strand } from "./strand.js";

/**
 * One step of a caret's path: a bead's index in its strand and one of its
 * slots. A slot in a slot array is named by the array, the item (its row and
 * column in a grid) and the slot's name within the template.
 */
export type CaretStep =
  | { bead: number; slot: string }
  | { bead: number; array: string; item: number; slot: string }
  | { bead: number; array: string; row: number; col: number; slot: string };

/**
 * The position where the user is editing in caret editing. Plain data: a path
 * from the root strand to the caret's strand, and a gap in that strand, from
 * 0 (before the first bead) to the strand's length (after the last).
 */
export interface Caret {
  path: CaretStep[];
  gap: number;
}

/** An input's contents and its caret. */
export interface InputState {
  root: Strand;
  caret: Caret;
}

/** The keys that move the caret, named as in `KeyboardEvent.key`. */
export type CaretKey =
  "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

/** Editing options chosen by the input author. */
export interface InputOptions {}

export interface InputConfig {
  /** The input's bead types. Beads refer to them by name. */
  beadTypes: readonly BeadType[];
  options?: InputOptions;
}

/**
 * Moves the caret in response to a key. Contents are returned unchanged.
 * Throws if the caret doesn't point into the contents, or if it meets a bead
 * whose type isn't among the given bead types.
 */
export function moveCaret(
  state: InputState,
  key: CaretKey,
  config: InputConfig,
): InputState {
  switch (key) {
    case "ArrowLeft":
      return moveHorizontally(state, -1, config);
    case "ArrowRight":
      return moveHorizontally(state, 1, config);
    default:
      return state;
  }
}

function moveHorizontally(
  state: InputState,
  direction: 1 | -1,
  config: InputConfig,
): InputState {
  const { root, caret } = state;
  const strand = strandAt(root, caret.path);
  // The bead the caret would move past, if any.
  const next = strand[direction === 1 ? caret.gap : caret.gap - 1];
  if (!next) {
    // At an edge of the strand. Leaving a slot isn't handled yet.
    return state;
  }
  const type = beadType(next, config);
  if (hasPresentSlot(type.layout, next.slots)) {
    // Entering a slot isn't handled yet.
    return state;
  }
  return { root, caret: { path: caret.path, gap: caret.gap + direction } };
}

function beadType(bead: Bead, config: InputConfig): BeadType {
  const type = config.beadTypes.find((t) => t.name === bead.type);
  if (!type) throw new Error(`Unknown bead type "${bead.type}".`);
  return type;
}

/** The strand a caret path leads to. */
function strandAt(root: Strand, path: readonly CaretStep[]): Strand {
  let strand = root;
  for (const step of path) {
    const bead = strand[step.bead];
    if (!bead) {
      throw new Error(`The caret's path has no bead at index ${step.bead}.`);
    }
    const inner = slotStrand(bead, step);
    if (!inner) {
      throw new Error(`The caret's path leads to a missing slot.`);
    }
    strand = inner;
  }
  return strand;
}

function slotStrand(bead: Bead, step: CaretStep): Strand | null | undefined {
  if (!("array" in step)) return bead.slots[step.slot] as Strand | null;
  const items = bead.slots[step.array] as
    SlotArrayItem[] | SlotArrayItem[][] | undefined;
  const item =
    "item" in step
      ? (items as SlotArrayItem[] | undefined)?.[step.item]
      : (items as SlotArrayItem[][] | undefined)?.[step.row]?.[step.col];
  return item?.[step.slot];
}

/** Whether a bead with the given layout and slots has any present slot. */
function hasPresentSlot(
  layout: LayoutNode,
  slots: Record<string, unknown>,
): boolean {
  switch (layout.kind) {
    case "slot":
      return slots[layout.name] != null;
    case "row":
    case "col":
      return layout.children.some((child) => hasPresentSlot(child, slots));
    case "rowArray":
    case "colArray":
      return (slots[layout.name] as SlotArrayItem[]).some((item) =>
        hasPresentSlot(layout.template, item),
      );
    case "grid":
      return (slots[layout.name] as SlotArrayItem[][]).some((r) =>
        r.some((item) => hasPresentSlot(layout.template, item)),
      );
  }
}
