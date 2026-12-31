import { ne, type Apply, type Node } from "@bamboo-math/structs";
import { tidyConditions, type Conditional } from "./conditions.js";
import { factor } from "./factor/index.js";
import { negated, powerNode, product } from "./output.js";
import {
  isApply,
  isRational,
  isValue,
  likeKey,
  polynomialOf,
  scaled,
  smallExponent,
} from "./polynomial.js";
import * as Q from "./q.js";
import { rewriteBottomUp, type OperationOptions } from "./walk.js";

// Cancelling common factors from a fraction: each side is factored
// completely, and factors on both sides, or opposite on each (x − 1 and
// 1 − x), are divided out, along with common numbers.

/** One factor of a side, to a power. */
interface Piece {
  readonly node: Node;
  readonly exponent: number;
  /**
   * The same for a factor and its opposite, so `x − 1` matches `1 − x`:
   * the factor's polynomial, made to lead with a positive coefficient.
   */
  readonly key: string;
  /** Whether the factor is the opposite of the polynomial its key names. */
  readonly flipped: boolean;
}

/** A side of a fraction as a number times factors. */
interface Side {
  readonly coefficient: Q.Q;
  readonly pieces: readonly Piece[];
}

/** The key a factor matches by, and whether it was flipped to get it. */
function factorKey(node: Node): { key: string; flipped: boolean } {
  let p = polynomialOf(node);
  const flipped = p[0] !== undefined && Q.isNegative(p[0].coefficient);
  if (flipped) p = scaled(p, Q.q(-1n));
  const key = p
    .map((m) => `${m.coefficient.n}/${m.coefficient.d}:${likeKey(m)}`)
    .join(" + ");
  return { key, flipped };
}

/** `node`, factored completely, read as a number times powers of factors. */
function sideOf(node: Node): Side {
  let coefficient = Q.ONE;
  const pieces: Piece[] = [];
  const walk = (n: Node, exponent: number) => {
    if (isRational(n)) {
      coefficient = Q.mul(coefficient, Q.pow(Q.qOf(n), exponent));
      return;
    }
    if (n.kind === "apply") {
      if (n.operator === "negate") {
        if (exponent % 2 === 1) coefficient = Q.neg(coefficient);
        walk(n.args[0]!, exponent);
        return;
      }
      if (n.operator === "multiply") {
        for (const arg of n.args) walk(arg, exponent);
        return;
      }
      const e = n.operator === "power" ? smallExponent(n.args[1]!) : undefined;
      if (e !== undefined && e > 0) {
        walk(n.args[0]!, exponent * e);
        return;
      }
    }
    pieces.push({ node: n, exponent, ...factorKey(n) });
  };
  walk(factor(node), 1);
  return { coefficient, pieces: merged(pieces) };
}

/** Pieces with one key made one, in the first one's orientation. */
function merged(pieces: readonly Piece[]): Piece[] {
  const byKey = new Map<string, Piece>();
  for (const piece of pieces) {
    const existing = byKey.get(piece.key);
    byKey.set(
      piece.key,
      existing
        ? { ...existing, exponent: existing.exponent + piece.exponent }
        : piece,
    );
  }
  return [...byKey.values()];
}

/** A side's number and remaining factors as one node. */
function nodeOf(coefficient: Q.Q, pieces: readonly Piece[]): Node {
  const factors = pieces
    .filter((p) => p.exponent > 0)
    .map((p) => powerNode(p.node, p.exponent));
  const number = Q.isOne(coefficient) ? [] : [Q.toRational(coefficient)];
  return product([...number, ...factors]);
}

/**
 * `fraction` with its common factors cancelled, or itself if it has none.
 * Each factor divided out of the denominator entirely, so that it no longer
 * says where the fraction has no value, is pushed to `lost`.
 */
function cancelFraction(fraction: Apply, lost: Node[] = []): Node {
  const [top, bottom] = fraction.args as [Node, Node];
  const numerator = sideOf(top);
  const denominator = sideOf(bottom);
  if (Q.isZero(numerator.coefficient) || Q.isZero(denominator.coefficient)) {
    return fraction;
  }
  let negative = false;
  let changed = false;
  const remaining = denominator.pieces.map((p) => ({ ...p }));
  const kept = numerator.pieces.map((piece) => {
    const other = remaining.find((p) => p.key === piece.key);
    if (!other) return piece;
    const common = Math.min(piece.exponent, other.exponent);
    if (common === 0) return piece;
    changed = true;
    if (piece.flipped !== other.flipped && common % 2 === 1) {
      negative = !negative;
    }
    other.exponent -= common;
    if (other.exponent === 0) lost.push(other.node);
    return { ...piece, exponent: piece.exponent - common };
  });

  // Numbers cancel as a fraction in lowest terms, its sign kept apart.
  const ratio = Q.div(numerator.coefficient, denominator.coefficient);
  if (Q.isNegative(ratio)) negative = !negative;
  const numbers = Q.absQ(ratio);
  const sameNumbers =
    Q.eqQ(Q.absQ(numerator.coefficient), Q.q(numbers.n)) &&
    Q.eqQ(Q.absQ(denominator.coefficient), Q.q(numbers.d));
  if (!sameNumbers) changed = true;
  if (!changed) return fraction;

  const up = nodeOf(Q.q(numbers.n), kept);
  const down = nodeOf(Q.q(numbers.d), remaining);
  const sign = (n: Node) => (negative ? negated(n) : n);
  if (isValue(down, 1n)) return sign(up);
  if (isRational(up) && isRational(down)) {
    return Q.toRational(negative ? Q.neg(numbers) : numbers);
  }
  // A minus sign goes on the numerator: −1/(1 − x), not −(1/(1 − x)).
  return { ...fraction, args: [sign(up), down] };
}

/**
 * Simplifies fractions by cancelling what the top and bottom have in common.
 * For example, `(x² − 1)/(x − 1)` becomes `x + 1`, and `6x/4` becomes `3x/2`.
 *
 * To find what they share, it factors both sides completely, as {@link factor}
 * does. Whatever remains is left in factored form. Opposites cancel too,
 * leaving `−1`, so `(1 − x)/(x − 1)` becomes `−1`.
 *
 * Cancelling can lose information. `x²/x` has no value when `x` is `0`, but the
 * result, `x`, does. If that matters to you, use {@link cancelWhere}, which
 * also tells you which values to rule out.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means). Every fraction in it is simplified.
 * @param options - Lets you simplify only one part of the expression. Usually
 *   left out.
 * @returns A new struct, or the same object you passed in if nothing cancelled.
 *
 * @example
 * ```ts
 * import { cancel } from "@bamboo-math/compute";
 * import { divide, power, subtract } from "@bamboo-math/structs";
 *
 * // (x² − 1)/(x − 1)
 * cancel(divide(subtract(power("x", 2), 1), subtract("x", 1))); // → x + 1
 * ```
 */
export function cancel(node: Node, options: OperationOptions = {}): Node {
  return cancelWhere(node, options).node;
}

/**
 * Simplifies fractions as {@link cancel} does, and also tells you when the
 * result is equal to the original. For example, `x²/x` gives `x`, with the
 * condition `x ≠ 0`, because the original has no value at `0`.
 *
 * Use this instead of `cancel` when you need to show or check those conditions,
 * as in "`x + 1`, where `x ≠ 1`".
 *
 * You get one condition for each factor that disappears from the bottom of a
 * fraction. If the factor is still there after cancelling, there's no condition
 * for it, since the result already has no value there. So `x/x²` gives `1/x`
 * with no conditions.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means). Every fraction in it is simplified.
 * @param options - Lets you simplify only one part of the expression. Usually
 *   left out.
 * @returns The simplified expression as `node`, and the conditions as a list in
 *   `where`. To join them into one statement, such as `y = x + 1 and x ≠ 1`,
 *   use {@link conditionOf}.
 *
 * @example
 * ```ts
 * import { cancelWhere } from "@bamboo-math/compute";
 * import { divide, power, subtract } from "@bamboo-math/structs";
 *
 * // (x² − 1)/(x − 1)
 * const { node, where } = cancelWhere(
 *   divide(subtract(power("x", 2), 1), subtract("x", 1)),
 * );
 * node; // → x + 1
 * where; // → [x ≠ 1]
 * ```
 */
export function cancelWhere(
  node: Node,
  options: OperationOptions = {},
): Conditional {
  const lost: Node[] = [];
  const result = rewriteBottomUp(
    node,
    (n) => (isApply(n, "divide") ? cancelFraction(n, lost) : n),
    options.at,
  );
  return {
    node: result,
    where: tidyConditions(lost.map((divisor) => ne(divisor, 0))),
  };
}
