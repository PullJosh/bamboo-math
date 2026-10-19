import { slotCount, within } from "./announcement.js";
import type { InputReading, NavigationConfig } from "./config.js";
import { findArray } from "./layout.js";
import { beadType } from "./nav-tree.js";
import { slotStrand, type SlotAddress } from "./position.js";
import type { Verbosity } from "./preferences.js";
import { readAloud, type BeadReader, type SlotNames } from "./reading.js";
import type { InputState } from "./state.js";
import type { Bead, Strand } from "./strand.js";

// What the review commands read (#76), as plain functions of the state, so
// that code on the page can read the same things, as a "speak" button would.

/** What the review readings read with, and at which verbosity. */
export interface ReviewOptions extends InputReading {
  verbosity: Verbosity;
}

/** The whole contents read aloud, as the read all command says them. */
export function readAll(
  state: Pick<InputState, "root">,
  config: NavigationConfig,
  options: ReviewOptions,
): string {
  return readAloud(state.root, config, options);
}

/**
 * Where the head of the selection is, as the where am I command says it:
 * the slots it's in from the outside in, then its neighbors. For 1/(2^x|),
 * verbose "fraction, denominator; script, superscript; after x", brief
 * "denominator; superscript; after x", superbrief "den; sup; after x". At
 * the start of a slot, "start of superscript"; in an empty one,
 * "superscript, blank"; in the root strand, "between 2 and x", "start",
 * "end" or "blank".
 */
export function whereAmI(
  state: Pick<InputState, "root" | "selection">,
  config: NavigationConfig,
  options: ReviewOptions,
): string {
  const { head } = state.selection;
  const parts: string[] = [];
  let strand = state.root;
  for (const [i, step] of head.path.entries()) {
    const bead = strand[step.bead]!;
    const reader = options.readers[bead.type]!;
    strand = slotStrand(bead, step) as Strand;
    let label = slotLabel(bead, step, reader, config, options.verbosity);
    if (i === head.path.length - 1) {
      if (strand.length === 0) label = [...label, "blank"];
      else if (head.gap === 0) label = [`start of ${label.join(", ")}`];
    }
    const named = options.verbosity === "verbose" ? [reader.name] : [];
    parts.push([...named, ...label].join(", "));
  }
  const { gap } = head;
  const atRoot = head.path.length === 0;
  const read = (start: number) =>
    readPart(strand, start, start + 1, config, options);
  if (strand.length === 0) {
    if (atRoot) parts.push("blank");
  } else if (gap > 0 && gap < strand.length) {
    parts.push(`between ${read(gap - 1)} and ${read(gap)}`);
  } else if (gap === strand.length) {
    parts.push(atRoot ? "end" : `after ${read(gap - 1)}`);
  } else if (atRoot) {
    parts.push("start");
  }
  return parts.join("; ");
}

/**
 * The beads from `start` to `end` of a strand read aloud. Run readers see
 * the whole strand, so a minus is "negative" or "minus" by what comes before
 * it, but only take runs that end within the beads read.
 */
function readPart(
  strand: Strand,
  start: number,
  end: number,
  config: NavigationConfig,
  options: ReviewOptions,
): string {
  return readAloud(strand.slice(start, end), config, {
    ...options,
    runReaders: options.runReaders.map((r) => within(r, strand, start)),
  });
}

/**
 * The parts of a slot's name, as announcements say them: its name
 * ("numerator", superbrief "num"); in a slot array its item ("case 2"), or
 * its row and column in a grid, then its name if the item has several slots.
 */
function slotLabel(
  bead: Bead,
  address: SlotAddress,
  reader: BeadReader,
  config: NavigationConfig,
  verbosity: Verbosity,
): string[] {
  const names = (reader.slots as Record<string, SlotNames>)[address.slot]!;
  const name =
    verbosity === "superbrief" ? (names.short ?? names.name) : names.name;
  if (!("array" in address)) return [name];
  const layout = beadType(bead, config).layout;
  const several = slotCount(findArray(layout, address.array)!.template) > 1;
  const items = reader.arrays as Record<string, { item: string }>;
  const item =
    "item" in address
      ? [`${items[address.array]!.item} ${address.item + 1}`]
      : [`row ${address.row + 1}`, `column ${address.col + 1}`];
  return several ? [...item, name] : item;
}
