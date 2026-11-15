import type { NavigationConfig } from "../../config.js";
import { caretAt } from "../../edit.js";
import { defineKeyHandler } from "../../key-handler.js";
import { movingSection } from "../../shortcuts.js";
import {
  samePath,
  type PathStep,
  type Position,
  type Strand,
} from "@math-libraries/strands";
import { presentSlots } from "../../structure-edits.js";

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
  config: NavigationConfig,
): Mark[] {
  const marks: Mark[] = [];
  const caretHere = samePath(path, caret.path);
  for (const [index, bead] of strand.entries()) {
    if (caretHere && caret.gap === index) marks.push({ kind: "caret" });
    for (const slot of presentSlots(bead, config)) {
      const slotPath = [...path, { bead: index, ...slot.address } as PathStep];
      marks.push({ kind: "slot", path: slotPath });
      marks.push(...walk(slot.strand, slotPath, caret, config));
    }
  }
  if (caretHere && caret.gap === strand.length) marks.push({ kind: "caret" });
  return marks;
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
  help: { name: "Next or previous slot", section: movingSection },
  keys: ["Tab", "Shift+Tab"],
  handle: (press, tx) => {
    const { head } = tx.state.selection;
    const marks = walk(tx.state.root, [], head, tx.config);
    const at = marks.findIndex((mark) => mark.kind === "caret");
    const candidates = press.shift
      ? marks.slice(0, at).reverse()
      : marks.slice(at + 1);
    const target = candidates.find(
      (mark) => mark.kind === "slot" && !holds(mark.path, head),
    );
    if (target?.kind === "slot")
      tx.select(caretAt({ path: target.path, gap: 0 }));
  },
});
