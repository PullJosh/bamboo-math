import {
  integer,
  type Apply,
  type Node,
  type Rational,
} from "@math-libraries/structs";
import {
  keepGrouping,
  negated,
  product,
  styledRational,
  sumOf,
} from "./output.js";
import { isRational, isSum, termsOf, type Term } from "./polynomial.js";
import * as Q from "./q.js";
import { rewriteBottomUp, type OperationOptions } from "./walk.js";

// Arithmetic cleanup: evaluating numbers and dropping trivial parts, such as
// `2·3 → 6`, `x·1 → x`, `x + 0 → x`, and `-(-a) → a`. Each simplification
// rewrites one node, or returns undefined where it doesn't apply.

type Simplification = (node: Node) => Node | undefined;

const isValue = (node: Node, value: bigint) =>
  isRational(node) &&
  node.numerator === String(value) &&
  node.denominator === "1";

const isApply = <O extends string>(
  node: Node,
  operator: O,
): node is Node & Apply<O> =>
  node.kind === "apply" && node.operator === operator;

/** Whether a node is written with a leading minus sign. */
function looksNegative(node: Node): boolean {
  if (isRational(node)) return node.numerator.startsWith("-");
  if (node.kind !== "apply") return false;
  if (node.operator === "negate") return true;
  if (node.operator === "multiply") return looksNegative(node.args[0]!);
  return false;
}

/** A product with `args`, or the one arg itself, or 1 for none. */
const withArgs = (node: Apply, args: readonly Node[]): Node =>
  args.length === 0
    ? integer(1)
    : args.length === 1
      ? args[0]!
      : { ...node, args };

const multiplyByZero: Simplification = (node) =>
  isApply(node, "multiply") && node.args.some((a) => isValue(a, 0n))
    ? integer(0)
    : undefined;

/** The numbers in a product, multiplied in place of the first: `2x·3 → 6x`. */
const multiplyNumbers: Simplification = (node) => {
  if (!isApply(node, "multiply")) return undefined;
  const numbers = node.args.filter(isRational);
  if (numbers.length < 2) return undefined;
  const value = styledRational(
    numbers.map(Q.qOf).reduce(Q.mul, Q.ONE),
    numbers,
  );
  const first = node.args.indexOf(numbers[0]!);
  return withArgs(
    node,
    node.args.flatMap((arg, i): Node[] =>
      i === first ? [value] : isRational(arg) ? [] : [arg],
    ),
  );
};

const multiplyByOne: Simplification = (node) =>
  isApply(node, "multiply") && node.args.some((a) => isValue(a, 1n))
    ? withArgs(
        node,
        node.args.filter((a) => !isValue(a, 1n)),
      )
    : undefined;

const multiplyByNegativeOne: Simplification = (node) => {
  if (!isApply(node, "multiply") || node.args.length < 2) return undefined;
  const index = node.args.findIndex((arg) => isValue(arg, -1n));
  if (index < 0) return undefined;
  const rest = node.args.filter((_, i) => i !== index);
  return negated(product(rest, node.style?.sign));
};

const divideNumbers: Simplification = (node) => {
  if (!isApply(node, "divide")) return undefined;
  const [a, b] = node.args as [Node, Node];
  if (!isRational(a) || !isRational(b) || isValue(b, 0n)) return undefined;
  return styledRational(Q.div(Q.qOf(a), Q.qOf(b)), [a, b]);
};

const evaluatePower: Simplification = (node) => {
  if (!isApply(node, "power")) return undefined;
  const [base, exponent] = node.args as [Node, Node];
  if (!isRational(base) || !isRational(exponent)) return undefined;
  const value = Q.qOf(exponent);
  if (!Q.isInteger(value) || value.n > 64n || value.n < -64n) return undefined;
  const e = Number(value.n);
  // 0^0 and 0 to a negative power have no value.
  if (e <= 0 && isValue(base, 0n)) return undefined;
  return styledRational(Q.pow(Q.qOf(base), e), [base]);
};

const exponentOne: Simplification = (node) =>
  isApply(node, "power") && isValue(node.args[1]!, 1n)
    ? node.args[0]
    : undefined;

const exponentZero: Simplification = (node) =>
  isApply(node, "power") &&
  isValue(node.args[1]!, 0n) &&
  !isValue(node.args[0]!, 0n)
    ? integer(1)
    : undefined;

const doubleNegation: Simplification = (node) => {
  if (!isApply(node, "negate")) return undefined;
  const inner = node.args[0]!;
  if (isApply(inner, "negate")) return inner.args[0];
  if (isRational(inner) && looksNegative(inner)) return negated(inner);
  return undefined;
};

// Sum simplifications rebuild a whole sum from its terms, keeping each
// untouched term's node and the sum's grouping brackets.

const rebuild = (node: Node, terms: readonly Term[]): Node =>
  keepGrouping(sumOf(terms), node);

const signedValue = (term: Term): Q.Q => {
  const value = Q.qOf(term.node as Rational);
  return term.negative ? Q.neg(value) : value;
};

/** The numbers in a sum, added in place of the first: `2 + x + 3 → 5 + x`. */
const addNumbers: Simplification = (node) => {
  if (!isSum(node)) return undefined;
  const terms = termsOf(node);
  const numbers = terms.filter((t) => isRational(t.node));
  if (numbers.length < 2) return undefined;
  const total = styledRational(
    numbers.map(signedValue).reduce(Q.add, Q.ZERO),
    numbers.map((t) => t.node as Rational),
  );
  const negative = looksNegative(total);
  const first = terms.indexOf(numbers[0]!);
  return rebuild(
    node,
    terms.flatMap((t, i): Term[] =>
      i === first
        ? [{ node: negative ? negated(total) : total, negative }]
        : isRational(t.node)
          ? []
          : [t],
    ),
  );
};

const addZero: Simplification = (node) => {
  if (!isSum(node)) return undefined;
  const terms = termsOf(node);
  const kept = terms.filter((t) => !isValue(t.node, 0n));
  return kept.length < terms.length && kept.length > 0
    ? rebuild(node, kept)
    : undefined;
};

/** The sum with the terms `flip` picks written as their opposites, sign flipped. */
function flipSigns(node: Node, flip: (term: Term, index: number) => boolean) {
  if (!isSum(node)) return undefined;
  const terms = termsOf(node);
  if (!terms.some(flip)) return undefined;
  return rebuild(
    node,
    terms.map((t, i) =>
      flip(t, i) ? { node: negated(t.node), negative: !t.negative } : t,
    ),
  );
}

/** `x + -3 → x - 3` */
const addNegative: Simplification = (node) =>
  flipSigns(node, (t, i) => i > 0 && !t.negative && looksNegative(t.node));

/** `x - -3 → x + 3` */
const subtractNegative: Simplification = (node) =>
  flipSigns(node, (t) => t.negative && looksNegative(t.node));

/** Every simplification, in the order they are tried at a node. */
const simplifications: readonly Simplification[] = [
  multiplyByZero,
  multiplyNumbers,
  multiplyByOne,
  multiplyByNegativeOne,
  divideNumbers,
  evaluatePower,
  exponentOne,
  exponentZero,
  doubleNegation,
  addZero,
  addNumbers,
  addNegative,
  subtractNegative,
];

/** `node` with every simplification that applies at it, until none does. */
function simplifyAt(node: Node): Node {
  for (let i = 0; i < 1000; i++) {
    let next: Node | undefined;
    for (const simplify of simplifications) {
      next = simplify(node);
      if (next) break;
    }
    if (!next) return node;
    node = next;
  }
  throw new Error("Simplifying did not finish");
}

/** Evaluates numbers and drops trivial parts: `2·3 → 6`, `x·1 → x`, `x + 0 → x`, `-(-a) → a`. */
export function simplifyArithmetic(
  node: Node,
  options: OperationOptions = {},
): Node {
  // One bottom-up pass almost always finishes, but a simplification can leave
  // a child that simplifies further, as `-1·(-x)` leaves `-(-x)`.
  for (let pass = 0; pass < 100; pass++) {
    const next = rewriteBottomUp(node, simplifyAt, options.at);
    if (next === node) return node;
    node = next;
  }
  throw new Error("Simplifying did not finish");
}
