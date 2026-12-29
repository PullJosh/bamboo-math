import {
  bead,
  chars,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  product,
  radical,
  subsup,
  sum,
  system,
  type Bead,
  type FormatOptions,
  type Strand,
} from "@bamboo-math/strands";

// Beads for the tests, written briefly.

export type Part = string | Bead;

export const strand = (...parts: Part[]): Strand =>
  parts.flatMap((part) => (typeof part === "string" ? chars(part) : [part]));

const slot = (part: Part | Strand | undefined): Strand | null =>
  part === undefined
    ? null
    : typeof part === "string" || !Array.isArray(part)
      ? strand(part as Part)
      : (part as Strand);

type Slot = Part | Strand;

export const frac = (numerator: Slot, denominator: Slot) =>
  bead(
    fraction,
    {},
    { numerator: slot(numerator)!, denominator: slot(denominator)! },
  );
export const sup = (a: Slot) => bead(subsup, {}, { sup: slot(a) });
export const sub = (a: Slot) => bead(subsup, {}, { sub: slot(a) });
export const both = (a: Slot, b: Slot) =>
  bead(subsup, {}, { sub: slot(a), sup: slot(b) });
export const root = (radicand: Slot, index?: Slot) =>
  bead(radical, {}, { radicand: slot(radicand)!, index: slot(index) });
const limits = (lower?: Slot, upper?: Slot) => ({
  lower: slot(lower),
  upper: slot(upper),
});
export const sums = (lower?: Slot, upper?: Slot) =>
  bead(sum, {}, limits(lower, upper));
export const prod = (lower?: Slot, upper?: Slot) =>
  bead(product, {}, limits(lower, upper));
export const int = (lower?: Slot, upper?: Slot) =>
  bead(integral, {}, limits(lower, upper));
export const lim = (lower?: Slot, upper?: Slot) =>
  bead(limit, {}, limits(lower, upper));
export const grid = (...rows: Slot[][]) =>
  bead(
    matrix,
    {},
    { cells: rows.map((row) => row.map((entry) => ({ entry: slot(entry)! }))) },
  );
export const equations = (...lines: Slot[]) =>
  bead(
    system,
    {},
    { equations: lines.map((line) => ({ equation: slot(line)! })) },
  );
export const cases = (
  separator: "," | ";" | "space" | "if",
  rows: [Slot, Slot][],
  otherwise?: Slot,
) =>
  bead(
    piecewise,
    { separator },
    {
      cases: rows.map(([value, condition]) => ({
        value: slot(value)!,
        condition: slot(condition)!,
      })),
      otherwise: slot(otherwise),
    },
  );

export const options: FormatOptions = {
  names: {
    functions: ["sin", "cos", "tan", "log", "ln", "max", "arcsin", "arc"],
    symbols: ["cost"],
  },
};
