import type { InputConfig } from "../config.js";
import { defineKeyHandler } from "../key-handler.js";
import type { LayoutNode, SlotArrayItem } from "../layout.js";
import type { PathStep, Position } from "../position.js";
import type { Strand } from "../strand.js";

/**
 * What a walk through the contents in reading order passes: the start of each
 * present slot, and the caret.
 */
type Mark = { kind: "slot"; path: PathStep[] } | { kind: "caret" };

/**
 * Lists the starts of the present slots in the strand at `path`, and in the
 * beads nested in it, in reading order, with the caret where it falls.
 */
function walk(
  strand: Strand,
  path: PathStep[],
  caret: Position,
  config: InputConfig,
): Mark[] {
  const marks: Mark[] = [];
  const caretHere = samePath(path, caret.path);
  for (const [index, bead] of strand.entries()) {
    if (caretHere && caret.gap === index) marks.push({ kind: "caret" });
    const type = config.beadTypes.find((t) => t.name === bead.type);
    if (!type) throw new Error(`Unknown bead type "${bead.type}".`);
    for (const [step, inner] of slotsOf(type.layout, bead.slots, index)) {
      const slotPath = [...path, step];
      marks.push({ kind: "slot", path: slotPath });
      marks.push(...walk(inner, slotPath, caret, config));
    }
  }
  if (caretHere && caret.gap === strand.length) marks.push({ kind: "caret" });
  return marks;
}

/**
 * The present slots of the bead at `index` with the given layout and slots,
 * in reading order, each as a path step into it and its strand.
 */
function slotsOf(
  layout: LayoutNode,
  slots: Record<string, unknown>,
  index: number,
  step: (slot: string) => PathStep = (slot) => ({ bead: index, slot }),
): [PathStep, Strand][] {
  switch (layout.kind) {
    case "slot": {
      const strand = slots[layout.name] as Strand | null | undefined;
      return strand ? [[step(layout.name), strand]] : [];
    }
    case "row":
    case "col":
      return layout.children.flatMap((child) =>
        slotsOf(child, slots, index, step),
      );
    case "rowArray":
    case "colArray": {
      const { name: array, template } = layout;
      const items = slots[array] as SlotArrayItem[];
      return items.flatMap((item, i) =>
        slotsOf(template, item, index, (slot) => ({
          bead: index,
          array,
          item: i,
          slot,
        })),
      );
    }
    case "grid": {
      const { name: array, template } = layout;
      const rows = slots[array] as SlotArrayItem[][];
      return rows.flatMap((cells, row) =>
        cells.flatMap((cell, col) =>
          slotsOf(template, cell, index, (slot) => ({
            bead: index,
            array,
            row,
            col,
            slot,
          })),
        ),
      );
    }
  }
}

function samePath(a: readonly PathStep[], b: readonly PathStep[]): boolean {
  return (
    a.length === b.length &&
    a.every((step, i) => JSON.stringify(step) === JSON.stringify(b[i]))
  );
}

/** Whether the slot at `path` holds `position`, however deeply. */
function holds(path: readonly PathStep[], position: Position): boolean {
  return samePath(path, position.path.slice(0, path.length));
}

/**
 * Tab moves the caret to the start of the next slot in reading order, and
 * Shift+Tab to the start of the previous one, skipping the slots the caret is
 * in. With no slot that way, the press is ignored, so the browser moves focus
 * out of the input and keyboard users are never trapped in it.
 */
export const tabKeyHandler = defineKeyHandler({
  name: "tab",
  keys: ["Tab", "Shift+Tab"],
  beadTypes: [],
  undo: "none",
  handle: (press, state, { config }) => {
    const { head } = state.selection;
    const marks = walk(state.root, [], head, config);
    const at = marks.findIndex((mark) => mark.kind === "caret");
    const candidates = press.shift
      ? marks.slice(0, at).reverse()
      : marks.slice(at + 1);
    const target = candidates.find(
      (mark) => mark.kind === "slot" && !holds(mark.path, head),
    );
    if (target?.kind !== "slot") return undefined;
    const position = { path: target.path, gap: 0 };
    return {
      ...state,
      selection: { anchor: position, head: { ...position } },
    };
  },
});
