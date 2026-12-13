import type { Node } from "@math-libraries/structs";
import { bead } from "../../bead-type.js";
import { fraction, subsup } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { Strand } from "../../strand.js";
import type { StructsWriteHelpers, StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { atomBindingPower } from "../write-shared.js";

/** `strand` with `order` as a superscript, unless it's 1. */
const toOrder = (strand: Strand, order: number): Strand =>
  order === 1
    ? strand
    : [...strand, bead(subsup, {}, { sup: chars(String(order)) })];

/**
 * The denominator of a derivative's fraction: a `d` and a variable for each
 * differentiation, runs of one variable as a power, as in `dx²` and `∂x∂y`.
 */
function denominator(
  variables: readonly Node[],
  d: string,
  w: StructsWriteHelpers,
): Strand {
  const runs: { variable: Node; count: number }[] = [];
  for (const variable of variables) {
    const last = runs.at(-1);
    if (
      last &&
      last.variable.kind === "symbol" &&
      variable.kind === "symbol" &&
      last.variable.name === variable.name &&
      last.variable.subscript === variable.subscript
    ) {
      last.count++;
    } else {
      runs.push({ variable, count: 1 });
    }
  }
  return runs.flatMap(({ variable, count }) =>
    toOrder([...chars(d), ...w.slot(variable)], count),
  );
}

/**
 * A derivative, as its style records: `y′` with primes, `dy/dx` as a
 * fraction, both only of a symbol, and otherwise as an operator before its
 * body, `d/dx x³`, bracketing a body looser than a product. A partial
 * derivative is written with `∂`. A dot over a variable, as in `ẏ`, isn't
 * written yet, so it's written as an operator.
 *
 * No built-in parselet reads a derivative yet: the fraction reads back as
 * a quotient, and a prime isn't read.
 */
export const derivativeWriter: StructsWriter = {
  bindingPower: (node, w) =>
    node.kind === "derivative" && writtenOn(node, w)
      ? atomBindingPower
      : bindingPowers.product,
  write(node, w) {
    if (node.kind !== "derivative") return undefined;
    const order = node.variables.length;
    const d = node.style?.partial ? "∂" : "d";
    const notation = writtenOn(node, w) ? node.style?.notation : undefined;
    if (notation === "prime") {
      return [...w.slot(node.body), ...chars("′".repeat(order))];
    }
    const top = toOrder(chars(d), order);
    const bottom = denominator(node.variables, d, w);
    if (notation === "fraction") {
      return [
        bead(
          fraction,
          {},
          { numerator: [...top, ...w.slot(node.body)], denominator: bottom },
        ),
      ];
    }
    return [
      bead(fraction, {}, { numerator: top, denominator: bottom }),
      ...w.inline(node.body, bindingPowers.product),
    ];
  },
};

/**
 * Whether a derivative is written on its body, as `y′` and `dy/dx` are,
 * which its style asks for and only a symbol body allows.
 */
function writtenOn(node: Node, w: StructsWriteHelpers): boolean {
  if (node.kind !== "derivative") return false;
  const notation = node.style?.notation;
  if (notation !== "prime" && notation !== "fraction") return false;
  return (
    node.body.kind === "symbol" &&
    w.bindingPowerOf(node.body) === atomBindingPower
  );
}

/**
 * The derivative of a function, its name with primes, as `f″`, or with its
 * order in parentheses as a superscript, as `f⁽⁴⁾`, as its style records. A
 * dot, as in `ḟ`, isn't written yet, so it's written with primes. Called,
 * it's `f′(x)`, which the call's writer writes.
 *
 * No built-in parselet reads a prime yet.
 */
export const functionDerivativeWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "functionDerivative") return undefined;
    const fn = w.inline(node.function, atomBindingPower);
    if (node.style?.notation === "parenthesizedOrder") {
      return [...fn, bead(subsup, {}, { sup: chars(`(${node.order})`) })];
    }
    return [...fn, ...chars("′".repeat(node.order))];
  },
};
