import { integer, type Apply, type Node } from "@math-libraries/structs";
import { factor } from "./factor/index.js";
import {
  asFactor,
  negated,
  powerNode,
  product,
  styledRational,
} from "./output.js";
import {
  isRational,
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
    .map((p) => powerNode(asFactor(p.node), p.exponent));
  const number = Q.isOne(coefficient) ? [] : [styledRational(coefficient, [])];
  const all = [...number, ...factors];
  if (all.length === 0) return integer(1);
  // A side that's one factor needs no brackets around it.
  if (all.length === 1) return ungrouped(all[0]!);
  return product(all);
}

/** `node` without the grouping brackets it had as a factor. */
function ungrouped(node: Node): Node {
  if (!node.style?.grouped) return node;
  const { grouped: _, ...style } = node.style;
  return { ...node, style } as Node;
}

/** `fraction` with its common factors cancelled, or itself if it has none. */
function cancelFraction(fraction: Apply): Node {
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
  const isOne = (n: Node) => isRational(n) && Q.isOne(Q.qOf(n));
  const sign = (n: Node) => (negative ? negated(n) : n);
  if (isOne(down)) return sign(up);
  if (isRational(up) && isRational(down)) {
    return styledRational(negative ? Q.neg(numbers) : numbers, []);
  }
  // A minus sign goes on the numerator: −1/(1 − x), not −(1/(1 − x)).
  return { ...fraction, args: [sign(up), down] };
}

/**
 * Cancels the common factors of each fraction: each side is factored
 * completely, as `factor` does, and factors on both sides are divided out,
 * as are common numbers. `(x² − 1)/(x − 1)` is `x + 1`, and `(1 − x)/(x − 1)`
 * is `−1`, since a factor cancels with its opposite too. What remains is
 * left factored. A fraction with nothing in common comes back as the same
 * node.
 *
 * Cancelling can widen the domain: `x²/x` has no value at 0, but `x` does.
 * Find what the original excluded with `restrictions` on it.
 */
export function cancel(node: Node, options: OperationOptions = {}): Node {
  return rewriteBottomUp(
    node,
    (n) =>
      n.kind === "apply" && n.operator === "divide" ? cancelFraction(n) : n,
    options.at,
  );
}
