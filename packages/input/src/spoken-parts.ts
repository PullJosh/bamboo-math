import type { NavigationConfig, ReadingConfig } from "./config.js";
import {
  type LayoutNode,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@math-libraries/strands";
import { findArray } from "./strand-helpers.js";
import { beadType } from "./nav-tree.js";
import {
  arrayItemName,
  readAloud,
  slotName,
  type ReadAloudOptions,
  type BeadReader,
  type RunReader,
  type Verbosity,
} from "./reading.js";

// The parts that default announcements and the review readings both say:
// part of a strand read aloud, and a slot's name.

/**
 * The beads from `start` to `end` of a strand read aloud, as whole-expression
 * reading reads them. Run readers see the whole strand, so a minus is
 * "negative" or "minus" by what comes before it, but only take runs that end
 * within the beads read.
 */
export function readPart(
  strand: Strand,
  start: number,
  end: number,
  config: ReadingConfig,
  options: ReadAloudOptions,
): string {
  const slice = strand.slice(start, end);
  const runReaders = config.runReaders.map((r) =>
    within(r, strand, slice, start),
  );
  return readAloud(slice, { ...config, runReaders }, options);
}

/**
 * The parts of a slot's name, as announcements say them: its name
 * ("numerator", superbrief "num"); in a slot array its item ("case 2"), or
 * its row and column in a grid, then its name if the item has several slots.
 */
export function slotLabel(
  bead: Bead,
  address: SlotAddress,
  reader: BeadReader,
  config: NavigationConfig,
  verbosity: Verbosity,
): string[] {
  const name = slotName(reader, address.slot, verbosity);
  if (!("array" in address)) return [name];
  const layout = beadType(bead, config).layout;
  const several = slotCount(findArray(layout, address.array)!.template) > 1;
  const item =
    "item" in address
      ? [`${arrayItemName(reader, address.array)} ${address.item + 1}`]
      : [`row ${address.row + 1}`, `column ${address.col + 1}`];
  return several ? [...item, name] : item;
}

/**
 * A run reader that reads within a whole strand: given `slice`, the part of
 * it from `offset`, it reads at the same place in the whole strand, taking
 * only runs that end within the slice. The strands inside the slice's beads
 * are read as they are.
 */
function within(
  runReader: RunReader,
  strand: Strand,
  slice: Strand,
  offset: number,
): RunReader {
  return {
    read(read, start, context) {
      if (read !== slice) return runReader.read(read, start, context);
      const run = runReader.read(strand, offset + start, context);
      return run && start + run.length <= slice.length ? run : undefined;
    },
  };
}

/** How many slots a layout node holds, counting a slot array's template once. */
export function slotCount(node: LayoutNode): number {
  switch (node.kind) {
    case "slot":
      return 1;
    case "row":
    case "col":
      return node.children.reduce((n, child) => n + slotCount(child), 0);
    default:
      return slotCount(node.template);
  }
}
