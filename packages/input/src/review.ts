import type { Context } from "@math-libraries/structs";
import type { ReadingConfig } from "./config.js";
import {
  strandAt,
  type SlotAddress,
  type Bead,
  type Strand,
  type StructsParseResult,
} from "@math-libraries/strands";
import { findArray, samePosition, slotStrand } from "./strand-helpers.js";
import { beadType } from "./nav-tree.js";
import type { Verbosity } from "./preferences.js";
import { readAloud, readerOf } from "./reading.js";
import { rangeOf } from "./range.js";
import { readPart, slotCount, slotLabel } from "./spoken-parts.js";
import type { InputState } from "./state.js";

/**
 * AI-GENERATED DESCRIPTION: Options for the review readings:
 * {@link readAll}, {@link whereAmI}, {@link readCurrentSlot} and
 * {@link readSelection}. They're the same as {@link ReadAloudOptions}.
 */
export interface ReviewOptions {
  /** AI-GENERATED DESCRIPTION: How much the reading says. */
  verbosity: Verbosity;
  /**
   * AI-GENERATED DESCRIPTION: Returns the parse result of the contents, for
   * readers that need it. It's called only if one asks. Defaults to no parse
   * result.
   */
  parsed?: () => StructsParseResult | undefined;
  /**
   * AI-GENERATED DESCRIPTION: The structs context the contents are parsed
   * with, which decides which names are read as functions. Defaults to none.
   */
  structsContext?: Context;
}

// The review readings are plain functions of the state (#76), so code on the
// page can read the same things the review commands do.
/**
 * AI-GENERATED DESCRIPTION: Reads the whole contents aloud, as the read all
 * command does.
 */
export function readAll(
  state: Pick<InputState, "root">,
  config: ReadingConfig,
  options: ReviewOptions,
): string {
  return readAloud(state.root, config, options);
}

/**
 * AI-GENERATED DESCRIPTION: Says where the head of the selection is, as the
 * where am I command does: the slots it's in from the outside in, then the
 * beads beside it.
 *
 * In the fraction 1/2^x, with the caret just after the x, it says
 * "fraction, denominator; superscript; after x" when verbose, "denominator;
 * superscript; after x" when brief, and "den; sup; after x" when
 * superbrief. Only the verbose reading names the outermost bead. At the start
 * of a slot it says "start of superscript", and in an empty slot
 * "superscript, blank". In the root strand it says "between 2 and x",
 * "start", "end" or "blank".
 */
export function whereAmI(
  state: Pick<InputState, "root" | "selection">,
  config: ReadingConfig,
  options: ReviewOptions,
): string {
  const { head } = state.selection;
  const parts: string[] = [];
  let strand = state.root;
  for (const [i, step] of head.path.entries()) {
    const bead = strand[step.bead]!;
    const reader = readerOf(bead.type, config);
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
 * AI-GENERATED DESCRIPTION: Reads the slot the selection is in, as the read
 * slot command does: the slot's name, then its contents.
 *
 * For example "denominator, 2 Superscript x", or "row 1, column 2, b" in a
 * grid. In the root strand it reads everything, as {@link readAll} does. When
 * the selection is a slot range, it reads the whole bead whose slots are
 * selected.
 */
export function readCurrentSlot(
  state: Pick<InputState, "root" | "selection">,
  config: ReadingConfig,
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
 * AI-GENERATED DESCRIPTION: Reads what the selection covers, as the read
 * selection command does.
 *
 * A caret reads "nothing selected" and a strand range reads its contents. A
 * slot range reads slot by slot, naming each first: "numerator, x;
 * denominator, 2". A block of grid cells reads row by row, such as "2 by 2
 * block, row 1: a, b; row 2: c, d" when brief.
 */
export function readSelection(
  state: Pick<InputState, "root" | "selection">,
  config: ReadingConfig,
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
  config: ReadingConfig,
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
  config: ReadingConfig,
  options: ReviewOptions,
): string {
  const reader = readerOf(bead.type, config);
  const label = slotLabel(bead, address, reader, config, options.verbosity);
  const strand = slotStrand(bead, address) as Strand;
  return [...label, readAloud(strand, config, options)].join(", ");
}
