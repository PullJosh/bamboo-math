import type { NavigationConfig } from "./config.js";
import {
  fillSlots,
  type ArrayTemplate,
  type ColArrayNode,
  type GridNode,
  type LayoutNode,
  type RowArrayNode,
  type SlotArrayItem,
  type TemplateNode,
} from "./layout.js";
import { beadType } from "./nav-tree.js";
import { strandAt, type PathStep } from "./position.js";
import type { InputState } from "./state.js";
import type { Bead, Strand } from "./strand.js";

/**
 * Which way to grow a slot array. `"item"` adds an item to a row or column
 * slot array; `"row"` and `"col"` add a row or a column to a grid.
 */
export type SlotArrayGrowth = "item" | "row" | "col";

/**
 * Adds an empty item to a slot array, after the item holding the slot that
 * `slotPath` leads to, and puts the caret at the start of the new item: in its
 * first slot, or for a new grid column, in its cell in the same row. Returns
 * `undefined` if the slot isn't in a slot array that grows that way, or if
 * the slot array is already at its maximum.
 */
export function addSlotArrayItem(
  state: InputState,
  slotPath: readonly PathStep[],
  growth: SlotArrayGrowth,
  config: NavigationConfig,
): InputState | undefined {
  const step = slotPath.at(-1);
  if (!step || !("array" in step)) return undefined;
  const beadPath = slotPath.slice(0, -1);
  const target = strandAt(state.root, beadPath)[step.bead];
  if (!target) return undefined;
  const array = findArray(beadType(target, config).layout, step.array);
  if (!array) return undefined;
  const contents = target.slots[step.array];
  const blank = () => fillSlots(array.template, {}) as SlotArrayItem;
  const first = firstSlot(array.template);

  let slots: SlotContents;
  let newStep: PathStep;
  if (array.kind === "grid" && "row" in step) {
    const rows = contents as SlotArrayItem[][];
    if (growth === "row") {
      if (array.maxRows !== null && rows.length >= array.maxRows) {
        return undefined;
      }
      const at = step.row + 1;
      slots = [...rows.slice(0, at), rows[0]!.map(blank), ...rows.slice(at)];
      newStep = { ...step, row: at, col: 0, slot: first };
    } else if (growth === "col") {
      if (array.maxCols !== null && rows[0]!.length >= array.maxCols) {
        return undefined;
      }
      const at = step.col + 1;
      slots = rows.map((r) => [...r.slice(0, at), blank(), ...r.slice(at)]);
      newStep = { ...step, col: at, slot: first };
    } else {
      return undefined;
    }
  } else if (array.kind !== "grid" && "item" in step && growth === "item") {
    const items = contents as SlotArrayItem[];
    if (array.max !== null && items.length >= array.max) return undefined;
    const at = step.item + 1;
    slots = [...items.slice(0, at), blank(), ...items.slice(at)];
    newStep = { ...step, item: at, slot: first };
  } else {
    return undefined;
  }

  const updated: Bead = {
    ...target,
    slots: { ...target.slots, [step.array]: slots },
  };
  const position = { path: [...beadPath, newStep], gap: 0 };
  return {
    ...state,
    root: replaceBead(state.root, beadPath, step.bead, updated),
    selection: { anchor: position, head: { ...position } },
  };
}

type SlotContents = Bead["slots"][string];

/** The slot array with the given name in a layout. */
function findArray(
  node: LayoutNode,
  name: string,
): RowArrayNode | ColArrayNode | GridNode | undefined {
  switch (node.kind) {
    case "slot":
      return undefined;
    case "row":
    case "col":
      for (const child of node.children) {
        const found = findArray(child, name);
        if (found) return found;
      }
      return undefined;
    default:
      return node.name === name ? node : undefined;
  }
}

/** The name of a template's first slot in reading order. */
function firstSlot(node: ArrayTemplate | TemplateNode): string {
  if (node.kind === "slot") return node.name;
  return firstSlot(node.children[0]!);
}

/** The root with the bead at `index`, in the strand at `path`, replaced. */
function replaceBead(
  strand: Strand,
  path: readonly PathStep[],
  index: number,
  replacement: Bead,
): Strand {
  if (path.length === 0) {
    return strand.map((b, i) => (i === index ? replacement : b));
  }
  const [step, ...rest] = path as [PathStep, ...PathStep[]];
  const outer = strand[step.bead]!;
  const inner = replaceBead(innerStrand(outer, step), rest, index, replacement);
  return strand.map((b, i) =>
    i === step.bead ? withSlot(outer, step, inner) : b,
  );
}

function innerStrand(bead: Bead, step: PathStep): Strand {
  return strandAt([bead], [{ ...step, bead: 0 }]);
}

/** A copy of the bead with the slot `step` names holding `strand`. */
function withSlot(bead: Bead, step: PathStep, strand: Strand): Bead {
  if (!("array" in step)) {
    return { ...bead, slots: { ...bead.slots, [step.slot]: strand } };
  }
  const setIn = (item: SlotArrayItem) => ({ ...item, [step.slot]: strand });
  const contents =
    "item" in step
      ? (bead.slots[step.array] as SlotArrayItem[]).map((item, i) =>
          i === step.item ? setIn(item) : item,
        )
      : (bead.slots[step.array] as SlotArrayItem[][]).map((r, i) =>
          i === step.row
            ? r.map((item, j) => (j === step.col ? setIn(item) : item))
            : r,
        );
  return { ...bead, slots: { ...bead.slots, [step.array]: contents } };
}
