import { slotCount, within } from "./announcement.js";
import type { InputReading, NavigationConfig } from "./config.js";
import { findArray } from "./layout.js";
import { beadType } from "./nav-tree.js";
import {
  samePosition,
  slotStrand,
  strandAt,
  type SlotAddress,
} from "./position.js";
import type { Verbosity } from "./preferences.js";
import { readAloud, type BeadReader, type SlotNames } from "./reading.js";
import { rangeOf } from "./range.js";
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
 * the slots it's in from the outside in, then its neighbors. Verbose names
 * the outermost bead too (#76). For 1/(2^x|), verbose "fraction,
 * denominator; superscript; after x", brief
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
    const named =
      options.verbosity === "verbose" && i === 0 ? [reader.name] : [];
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
 * The slot the selection is in, as the read slot command says it: its name,
 * then its contents ("denominator, 2 Superscript x", superbrief "den, …";
 * "row 1, column 2, b" in a grid). In the root strand, everything, as read
 * all says it. With a slot range, the bead whose slots are selected.
 */
export function readCurrentSlot(
  state: Pick<InputState, "root" | "selection">,
  config: NavigationConfig,
  options: ReviewOptions,
): string {
  const range = rangeOf(state.root, state.selection, config);
  if (range.kind === "slots") {
    const strand = strandAt(state.root, range.path);
    return readPart(strand, range.bead, range.bead + 1, config, options);
  }
  const step = range.path.at(-1);
  if (!step) return readAll(state, config, options);
  const bead = strandAt(state.root, range.path.slice(0, -1))[step.bead]!;
  return readSlotOf(bead, step, config, options);
}

/**
 * What the selection covers, as the read selection command says it:
 * "nothing selected" for a caret; a strand range's contents; a slot range
 * slot by slot, each named before its contents ("numerator, x; denominator,
 * 2"); a block of a grid row by row ("2 by 2 block, row 1: a, b; row 2: c,
 * d" in brief).
 */
export function readSelection(
  state: Pick<InputState, "root" | "selection">,
  config: NavigationConfig,
  options: ReviewOptions,
): string {
  const { anchor, head } = state.selection;
  if (samePosition(anchor, head)) return "nothing selected";
  const range = rangeOf(state.root, state.selection, config);
  const strand = strandAt(state.root, range.path);
  if (range.kind === "strand") {
    return readPart(strand, range.start, range.end, config, options);
  }
  const bead = strand[range.bead]!;
  const cells = range.slots.filter(
    (address): address is GridAddress => "row" in address,
  );
  const array =
    cells[0] && findArray(beadType(bead, config).layout, cells[0].array);
  if (cells.length === range.slots.length && slotCount(array!.template) === 1) {
    return readBlock(bead, cells, config, options);
  }
  return range.slots
    .map((address) => readSlotOf(bead, address, config, options))
    .join("; ");
}

type GridAddress = Extract<SlotAddress, { row: number }>;

/** A block of a grid's cells read row by row (see `readSelection`). */
function readBlock(
  bead: Bead,
  cells: readonly GridAddress[],
  config: NavigationConfig,
  options: ReviewOptions,
): string {
  const rows = [...new Set(cells.map((c) => c.row))].sort((a, b) => a - b);
  const cols = [...new Set(cells.map((c) => c.col))].sort((a, b) => a - b);
  const contents = (row: number, col: number) => {
    const address = cells.find((c) => c.row === row && c.col === col)!;
    return readAloud(slotStrand(bead, address) as Strand, config, options);
  };
  const size = `${rows.length} by ${cols.length} block`;
  if (options.verbosity === "verbose") {
    const read = rows.flatMap((row) =>
      cols.map((col) =>
        [
          ...(rows.length > 1 ? [`row ${row + 1}`] : []),
          ...(cols.length > 1 ? [`column ${col + 1}`] : []),
          contents(row, col),
        ].join(", "),
      ),
    );
    return [size, read.join("; ")].join(", ");
  }
  const byRow = rows.map((row) => cols.map((col) => contents(row, col)));
  const body =
    rows.length === 1
      ? byRow[0]!.join(", ")
      : cols.length === 1
        ? rows.map((row, i) => `row ${row + 1}, ${byRow[i]![0]}`).join("; ")
        : rows
            .map((row, i) => `row ${row + 1}: ${byRow[i]!.join(", ")}`)
            .join("; ");
  return options.verbosity === "brief" ? `${size}, ${body}` : body;
}

/**
 * One slot of a bead named, then read: "denominator, 2", superbrief
 * "den, 2".
 */
function readSlotOf(
  bead: Bead,
  address: SlotAddress,
  config: NavigationConfig,
  options: ReviewOptions,
): string {
  const reader = options.readers[bead.type]!;
  const label = slotLabel(bead, address, reader, config, options.verbosity);
  const strand = slotStrand(bead, address) as Strand;
  return [...label, readAloud(strand, config, options)].join(", ");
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
  const slice = strand.slice(start, end);
  return readAloud(slice, config, {
    ...options,
    runReaders: options.runReaders.map((r) => within(r, strand, slice, start)),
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
