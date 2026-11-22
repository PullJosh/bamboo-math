import {
  toDebugString,
  type Node,
  type SymbolNode,
  keyOf,
  validate,
} from "@math-libraries/structs";
import { evaluate, values } from "./evaluate.js";

// Checks for compute's tests: an operation's result must have the same value
// as its input everywhere. Not part of the package's exports.

/** A deterministic pseudo-random generator, so failures reproduce. */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Values for symbols at a random rational point, chosen on first use. */
export function randomPoint(
  random: () => number,
): (symbol: SymbolNode) => number {
  const chosen = new Map<string, number>();
  return (symbol) => {
    const key = keyOf(symbol);
    if (!chosen.has(key)) {
      const numerator = Math.floor(random() * 41) - 20 || 1;
      const denominator = Math.floor(random() * 7) + 1;
      chosen.set(key, numerator / denominator);
    }
    return chosen.get(key)!;
  };
}

export const close = (a: number, b: number): boolean =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Throws if `validate` finds a problem in `node` (structs ADR 0003), so an
 * operation that builds a malformed tree fails its tests.
 */
export function expectValid(node: Node): void {
  const problems = validate(node);
  if (problems.length === 0) return;
  const list = problems
    .map(({ path, message }) => `  at ${JSON.stringify(path)}: ${message}`)
    .join("\n");
  throw new Error(`${toDebugString(node)} is malformed:\n${list}`);
}

/**
 * Throws unless `before` and `after` are valid and agree at several random rational points,
 * reading through containers such as equations and vectors, so each side of
 * an equation must keep its value. Points where either has no real value are
 * skipped.
 */
export function expectSameValue(before: Node, after: Node): void {
  const fail = (message: string): never => {
    throw new Error(
      `${message}\n  ${toDebugString(before)}  →  ${toDebugString(after)}`,
    );
  };
  expectValid(before);
  expectValid(after);
  const random = generator(7);
  for (let i = 0; i < 6; i++) {
    const point = randomPoint(random);
    const a = values(before, point);
    const b = values(after, point);
    // An expression holding a container, such as a vector plus 0, has no value.
    const unknown = (xs: number[]) => xs.every((x) => !Number.isFinite(x));
    if (a.length !== b.length) {
      if (unknown(a) || unknown(b)) continue;
      fail("Before and after have different shapes");
    }
    a.forEach((value, j) => {
      const other = b[j]!;
      if (!Number.isFinite(value) || !Number.isFinite(other)) return;
      if (!close(value, other))
        fail(`Before is ${value} but after is ${other}`);
    });
  }
}

/**
 * Throws unless `equation` and `solutions` are valid, and each of `solutions`,
 * put in for `variable`, satisfies `equation` at random points.
 */
export function expectSolutions(
  equation: Node,
  variable: SymbolNode,
  solutions: readonly Node[],
): void {
  if (equation.kind !== "relation") throw new Error("Not an equation");
  const [left, right] = equation.operands as [Node, Node];
  expectValid(equation);
  solutions.forEach(expectValid);
  const random = generator(13);
  for (let i = 0; i < 6; i++) {
    const point = randomPoint(random);
    for (const solution of solutions) {
      const v = evaluate(solution, point);
      if (!Number.isFinite(v)) continue;
      const at = (s: SymbolNode) =>
        keyOf(s) === keyOf(variable) ? v : point(s);
      const [l, r] = [evaluate(left, at), evaluate(right, at)];
      if (Number.isFinite(l) && Number.isFinite(r) && !close(l, r)) {
        throw new Error(
          `${toDebugString(variable)} = ${toDebugString(solution)} doesn't solve ${toDebugString(equation)}`,
        );
      }
    }
  }
}
