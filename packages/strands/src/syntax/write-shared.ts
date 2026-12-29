import {
  logBase,
  spellRational,
  type Bracket,
  type Node,
} from "@bamboo-math/structs";
import { bead } from "../bead-type.js";
import { fraction } from "../bead-types.js";
import { chars } from "../chars.js";
import type { Bead, Strand } from "../strand.js";
import type { StructsWriteHelpers } from "../write-strand.js";
import { bindingPowers } from "./shared.js";

// Plain helpers the built-in writers share. Each is code a writer's author
// could write for themselves (root ADR 0004's copy test).

/**
 * How tightly a written negative binds: between a sum and a product, so it
 * starts a product (`−2x`) but is bracketed after one (`2(−3)`). Parsing
 * gives a leading minus a higher binding power, for what it takes as its
 * operand, which is a different question.
 */
export const negativeBindingPower =
  (bindingPowers.sum + bindingPowers.product) / 2;

/** How tightly an atom binds: tightest, so it's never bracketed. */
export const atomBindingPower = Infinity;

/** The characters each bracket of a tuple opens and closes with. */
const bracketText: Record<Bracket, [string, string]> = {
  round: ["(", ")"],
  square: ["[", "]"],
  // Braces would read back as a set.
  curly: ["(", ")"],
};

/** `strand` in `bracket`, parentheses unless given. */
export const bracketed = (
  strand: Strand,
  bracket: Bracket = "round",
): Strand => {
  const [open, close] = bracketText[bracket];
  return [...chars(open), ...strand, ...chars(close)];
};

/** `strands` with a char between each two. */
export function joined(strands: readonly Strand[], separator: string): Strand {
  return strands.flatMap((strand, i) =>
    i === 0 ? strand : [...chars(separator), ...strand],
  );
}

/**
 * Whether a call is written without parentheses, as `sin x`: when its style
 * asks and its one argument is written as an atom, which the name reads up
 * to. Its argument would otherwise run on past where it ends.
 */
export const isBareCall = (node: Node, w: StructsWriteHelpers): boolean =>
  node.kind === "call" &&
  node.style?.parentheses === false &&
  (node.args.length === 1 || logBase(node) !== undefined) &&
  w.bindingPowerOf(node.args[0]!) === atomBindingPower;

/**
 * Whether a factor can follow another with nothing between them: it starts
 * with a letter, a bracket, a root, a sign such as an integral or a sigma, or
 * the brace of cases, as `π`, `(x + 1)` and `√2` do, not a digit or a
 * fraction, which would run into the number before it.
 */
export function startsWithLetterOrBracket(strand: Strand): boolean {
  const [first] = strand;
  if (!first) return false;
  if (
    ["radical", "integral", "sum", "product", "piecewise"].includes(first.type)
  )
    return true;
  if (first.type !== "char") return false;
  const value = (first.properties as { value: string }).value;
  return /^[\p{L}([|]$/u.test(value);
}

/**
 * Whether what's written after `node` would be read as part of it: a limit
 * or a sum in sigma notation takes the whole product after it, and so does
 * a product or a negative that ends in one. So it's bracketed before another
 * factor, as in `(∑ n)·m`.
 */
export function readsOn(node: Node): boolean {
  if (
    node.kind === "limit" ||
    node.kind === "summation" ||
    node.kind === "product"
  )
    return true;
  if (node.kind !== "apply" || node.style?.grouped) return false;
  const last = node.args.at(-1);
  const ends =
    node.operator === "multiply" ||
    node.operator === "negate" ||
    (node.operator === "divide" && node.style?.notation === "obelus");
  return ends && last !== undefined && readsOn(last);
}

/** A fraction bead of two strands of digits, as a number's fraction is. */
export const digitFraction = (numerator: string, denominator: string): Bead =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

/**
 * How tightly a number binds as written: like a negative when it's written
 * with a minus in front, as −3 is but (−1)/2, with its minus on the
 * numerator, isn't.
 */
export function numberBindingPower(node: Node): number {
  if (node.kind !== "rational") return atomBindingPower;
  const spelling = spellRational(node);
  const minusInFront =
    spelling.negative &&
    !(spelling.notation === "fraction" && spelling.signOnNumerator);
  return minusInFront ? negativeBindingPower : atomBindingPower;
}
