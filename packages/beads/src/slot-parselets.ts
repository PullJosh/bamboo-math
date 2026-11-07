import {
  defineLeafParselet,
  definePostfixParselet,
} from "@math-libraries/parse";
import {
  divide,
  fraction,
  matrix,
  power,
  root,
  sqrt,
  symbol,
  system,
  type Node,
  type Relation,
} from "@math-libraries/structs";
import {
  fraction as fractionBead,
  integral as integralBead,
  limit as limitBead,
  matrix as matrixBead,
  piecewise as piecewiseBead,
  radical,
  subsup,
  sum as sumBead,
  system as systemBead,
} from "./bead-types.js";
import type { BeadType } from "./bead-type.js";
import {
  consumeBead,
  isPlainInteger,
  scriptBindingPower,
  type StructsParselet,
} from "./parselets.js";

/**
 * A fraction bead of two integers is a rational with fraction style, such as
 * ½. Any other fraction bead, such as x over 2, is a division with fraction
 * style.
 */
export const fractionParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, fractionBead);
    if (consumed === undefined) return undefined;
    const numerator = consumed.parseSlot({ slot: "numerator" });
    const denominator = consumed.parseSlot({ slot: "denominator" });
    if (numerator === undefined || denominator === undefined) return undefined;
    if (
      isPlainInteger(numerator) &&
      isPlainInteger(denominator) &&
      denominator.numerator !== "0"
    ) {
      return fraction(numerator.numerator, denominator.numerator);
    }
    return divide.fraction(numerator, denominator);
  },
});

/**
 * A radical bead with no index is a square root, and with an index a root of
 * that index.
 */
export const radicalParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, radical);
    if (consumed === undefined) return undefined;
    const radicand = consumed.parseSlot({ slot: "radicand" });
    if (radicand === undefined) return undefined;
    if (consumed.bead.slots.index === null) return sqrt(radicand);
    const index = consumed.parseSlot({ slot: "index" });
    return index && root(radicand, index);
  },
});

/**
 * A script bead after a symbol: a subscript becomes the symbol's subscript and
 * a superscript a power, and both together a power of the subscripted symbol.
 * A superscript after anything else is a power too, and a subscript after
 * anything else is `unsupported`.
 */
export const scriptParselet: StructsParselet = definePostfixParselet({
  bindingPower: scriptBindingPower,
  parse(reader, left) {
    const consumed = consumeBead(reader, subsup);
    if (consumed === undefined) return undefined;
    const { sub, sup } = consumed.bead.slots;
    let base = left;
    if (sub !== null) {
      if (
        left.kind !== "symbol" ||
        left.subscript !== undefined ||
        left.style?.grouped !== undefined
      ) {
        return reader.decline("unsupported");
      }
      const subscript = consumed.parseSlot({ slot: "sub" });
      if (subscript === undefined) return undefined;
      base = symbol(left.name, subscript);
    }
    if (sup === null) return sub === null ? undefined : base;
    const exponent = consumed.parseSlot({ slot: "sup" });
    return exponent && power(base, exponent);
  },
});

/** A matrix bead is a matrix of what's in its entries. */
export const matrixParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, matrixBead);
    if (consumed === undefined) return undefined;
    const rows = consumed.bead.slots.cells.map((cells, row) =>
      cells.map((_, col) =>
        consumed.parseSlot({ array: "cells", row, col, slot: "entry" }),
      ),
    );
    const entries = rows.flat();
    if (entries.some((entry) => entry === undefined)) return undefined;
    if (rows.some((row) => row.length !== rows[0]!.length)) return undefined;
    return matrix(rows as Node[][]);
  },
});

/**
 * A system bead is a system of the relations in its lines. A line that isn't
 * a relation, such as `2`, is a `notARelation` issue, for the whole bead.
 */
export const systemParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, systemBead);
    if (consumed === undefined) return undefined;
    const lines = consumed.bead.slots.equations.map((_, item) =>
      consumed.parseSlot({ array: "equations", item, slot: "equation" }),
    );
    if (lines.some((line) => line === undefined)) return undefined;
    const relations = lines.filter(
      (line): line is Relation => line?.kind === "relation",
    );
    if (relations.length < lines.length) return reader.decline("notARelation");
    return system(...relations);
  },
});

/**
 * Makes a parselet that declines a bead of any of `types` as `unsupported`,
 * for bead types structs has no kind for yet.
 */
export function defineUnsupportedBeadParselet(
  ...types: readonly BeadType[]
): StructsParselet {
  return defineLeafParselet({
    parse(reader) {
      if (!types.some((type) => consumeBead(reader, type))) return undefined;
      return reader.decline("unsupported");
    },
  });
}

/**
 * A `sum`, `integral`, `limit` or `piecewise` bead is `unsupported` until
 * structs has kinds for them.
 */
export const unsupportedBeadParselet: StructsParselet =
  defineUnsupportedBeadParselet(
    sumBead,
    integralBead,
    limitBead,
    piecewiseBead,
  );
