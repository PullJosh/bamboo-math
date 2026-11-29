import type { Selection } from "@math-libraries/input";
import type { Range } from "./input-source.js";
import type {
  Bead,
  PathStep,
  Position,
  SlotArrayItem,
  Strand,
} from "@math-libraries/strands";

// Contents, selections and ranges written out as text, the way the fixtures
// write them, for describing scenarios and their steps.

/** Writes a selection the way the fixtures' helpers build it. */
export function formatSelection(selection: Selection): string {
  const { anchor, head } = selection;
  if (samePosition(anchor, head)) {
    return `caret(${formatArgs(head)})`;
  }
  return `select(at(${formatArgs(anchor)}), at(${formatArgs(head)}))`;
}

/** Writes a range the way the fixtures' helpers build it. */
export function formatRange(range: Range): string {
  const path = formatSteps(range.path);
  if (range.kind === "strand") {
    const { start, end, direction } = range;
    return `range(${[start, end, `"${direction}"`, ...path].join(", ")})`;
  }
  const { horizontal, vertical } = range.direction;
  const direction = [
    horizontal && `horizontal: "${horizontal}"`,
    vertical && `vertical: "${vertical}"`,
  ].filter(Boolean);
  const slots = formatSteps(
    range.slots.map((address) => ({ bead: range.bead, ...address })),
  );
  return `slotRange(${[`{ ${direction.join(", ")} }`, `[${slots.join(", ")}]`, ...path].join(", ")})`;
}

/** A position's gap and path steps, as the fixtures' helpers take them. */
function formatArgs(position: Position): string {
  return [position.gap, ...formatSteps(position.path)].join(", ");
}

function formatSteps(path: readonly PathStep[]): string[] {
  return path.map((s) =>
    "row" in s
      ? `inCell(${s.bead}, "${s.array}", ${s.row}, ${s.col}, "${s.slot}")`
      : "item" in s
        ? `inItem(${s.bead}, "${s.array}", ${s.item}, "${s.slot}")`
        : `inSlot(${s.bead}, "${s.slot}")`,
  );
}

export function sameSelection(a: Selection, b: Selection): boolean {
  return samePosition(a.anchor, b.anchor) && samePosition(a.head, b.head);
}

function samePosition(a: Position, b: Position): boolean {
  return a.gap === b.gap && samePath(a.path, b.path);
}

function samePath(a: readonly PathStep[], b: readonly PathStep[]): boolean {
  return a.length === b.length && a.every((step, i) => sameKeys(step, b[i]));
}

/** Whether two path steps, or two slot addresses, name the same thing. */
function sameKeys(a: object, b: object): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(
    (k) =>
      (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k],
  );
}

/** Writes a step's selection, and its range when there is one to check. */
export function formatStep(selection: Selection, range?: Range): string {
  const written = formatSelection(selection);
  return range ? `${written}, ${formatRange(range)}` : written;
}

/**
 * Writes contents out on one line: a char as its value, and any other bead
 * as its bead type's name and its present slots, as in
 * `fraction{numerator: 2x, denominator: y}`.
 */
export function formatContents(strand: Strand): string {
  return strand.map(formatBead).join("");
}

function formatBead(bead: Bead): string {
  if (bead.type === "char") return String(bead.properties.value);
  const slots = Object.entries(bead.slots)
    .filter(([, contents]) => contents !== null)
    .map(([name, contents]) => `${name}: ${formatSlotContents(contents)}`);
  return `${bead.type}{${slots.join(", ")}}`;
}

/** A slot's strand, or a slot array's items, or one item or row of them. */
function formatSlotContents(contents: unknown): string {
  if (!Array.isArray(contents)) {
    const slots = Object.entries(contents as SlotArrayItem)
      .filter(([, strand]) => strand)
      .map(([name, strand]) => `${name}: ${formatContents(strand!)}`);
    return `{${slots.join(", ")}}`;
  }
  const strand = contents.length > 0 && "type" in contents[0];
  if (strand) return formatContents(contents as Strand);
  return `[${contents.map(formatSlotContents).join(", ")}]`;
}
