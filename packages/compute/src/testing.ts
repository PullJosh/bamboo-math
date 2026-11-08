import {
  freeSymbols,
  identical,
  nodeAt,
  toDebugString,
  type Node,
  type Relation,
  type SymbolNode,
} from "@math-libraries/structs";
import { evaluate, values } from "./evaluate.js";
import { highlightProblem, highlightRelations } from "./highlightRelations.js";
import { keyOf } from "./polynomial.js";
import { branchesOf } from "./rules/solve.js";
import type { AnyStep, Computation, Path } from "./trace.js";

// A check for traces, for tests in compute and anything showing its traces.
// Throws an Error describing the first problem found.

/** A deterministic pseudo-random generator, so failures reproduce. */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Values for symbols at a random rational point, chosen on first use. */
function randomPoint(random: () => number): (symbol: SymbolNode) => number {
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

const close = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

function fail(message: string, step?: AnyStep): never {
  const where = step
    ? `\n  step ${step.rule}: ${toDebugString(step.before)}  →  ${toDebugString(step.after)}`
    : "";
  throw new Error(message + where);
}

function checkEqual(step: AnyStep): void {
  const random = generator(7);
  for (let i = 0; i < 6; i++) {
    const point = randomPoint(random);
    const before = values(step.before, point);
    const after = values(step.after, point);
    // An expression holding a container, such as a vector plus 0, has no value.
    const unknown = (xs: number[]) => xs.every((x) => !Number.isFinite(x));
    if (before.length !== after.length) {
      if (unknown(before) || unknown(after)) continue;
      fail("Before and after have different shapes", step);
    }
    before.forEach((value, j) => {
      const other = after[j]!;
      if (!Number.isFinite(value) || !Number.isFinite(other)) return;
      if (!close(value, other))
        fail(`Before is ${value} but after is ${other}`, step);
    });
  }
}

/** `left - right` of an equation at `point`. */
function gap(
  equation: Relation,
  point: (symbol: SymbolNode) => number,
): number {
  const [left, right] = equation.operands as [Node, Node];
  return evaluate(left, point) - evaluate(right, point);
}

/**
 * A step that rewrites a whole equation must keep its solutions. When the
 * after is solved, `v = …`, each value (each sign of a `±`) must satisfy the
 * before. Otherwise `left - right` before and after must be in a fixed ratio,
 * as when subtracting the right side or swapping the sides.
 */
function checkEquivalent(
  step: AnyStep,
  before: Relation,
  after: Relation,
): void {
  const [solved, value] = after.operands as [Node, Node];
  const isSolved =
    solved.kind === "symbol" &&
    !freeSymbols(value).some((s) => keyOf(s) === keyOf(solved));
  const random = generator(13);
  let ratio: number | undefined;
  for (let i = 0; i < 6; i++) {
    const point = randomPoint(random);
    if (isSolved) {
      for (const branch of branchesOf(value)) {
        const v = evaluate(branch, point);
        if (!Number.isFinite(v)) continue;
        const at = (s: SymbolNode) =>
          keyOf(s) === keyOf(solved) ? v : point(s);
        const [left, right] = before.operands as [Node, Node];
        const [l, r] = [evaluate(left, at), evaluate(right, at)];
        if (Number.isFinite(l) && Number.isFinite(r) && !close(l, r)) {
          fail(
            `${toDebugString(solved)} = ${v} doesn't solve the before`,
            step,
          );
        }
      }
      continue;
    }
    const [g1, g2] = [gap(before, point), gap(after, point)];
    if (!Number.isFinite(g1) || !Number.isFinite(g2)) continue;
    if (close(g1, 0) !== close(g2, 0)) {
      fail("The before and after don't hold at the same points", step);
    }
    if (close(g2, 0)) continue;
    ratio ??= g1 / g2;
    if (!close(g1 / g2, ratio)) {
      fail("The before and after aren't the same equation", step);
    }
  }
}

function checkPaths(step: AnyStep): void {
  const exists = (root: Node, path: Path) => nodeAt(root, path) !== undefined;
  if (!exists(step.before, step.at) || !exists(step.after, step.at)) {
    fail(`No node at the step's path ${JSON.stringify(step.at)}`, step);
  }
  for (const h of step.highlights) {
    for (const p of h.before) {
      if (!exists(step.before, p))
        fail(`Highlight path ${JSON.stringify(p)} is not in before`, step);
    }
    for (const p of h.after) {
      if (!exists(step.after, p))
        fail(`Highlight path ${JSON.stringify(p)} is not in after`, step);
    }
  }
}

function checkChain(
  steps: readonly AnyStep[],
  from: Node,
  to: Node,
  parent?: AnyStep,
): void {
  let current = from;
  for (const step of steps) {
    if (!identical(step.before, current)) {
      fail("A step's before is not the tree the previous step left", step);
    }
    checkStep(step);
    current = step.after;
  }
  if (!identical(current, to)) {
    fail(
      parent
        ? "The last substep's after is not the step's after"
        : "The last step's after is not the result",
      parent,
    );
  }
}

/** Built-in rules' highlights must relate their parts as `highlightRelations` says. */
function checkHighlights(step: AnyStep): void {
  const random = generator(11);
  for (let i = 0; i < 3; i++) {
    const problem = highlightProblem(
      step,
      highlightRelations,
      randomPoint(random),
    );
    if (problem) fail(`Highlights don't match their parts: ${problem}`, step);
  }
}

function checkStep(step: AnyStep): void {
  if (step.validity === "valid") {
    const [before, after] = [
      nodeAt(step.before, step.at),
      nodeAt(step.after, step.at),
    ];
    if (before?.kind === "relation" && after?.kind === "relation") {
      checkEquivalent(step, before, after);
    } else {
      checkEqual(step);
    }
  }
  checkPaths(step);
  checkHighlights(step);
  if (step.substeps) {
    if (step.substeps.length === 0)
      fail("A step has an empty list of substeps", step);
    checkChain(step.substeps, step.before, step.after, step);
  }
}

/**
 * Checks a computation's trace: each step's before and after agree at several
 * random rational points (for a step that rewrites a whole equation, the
 * after has the before's solutions), paths point at real nodes, built-in rules'
 * highlights relate the parts they point at as each rule says (such as like
 * terms adding up to the combined term), substeps lead from their step's
 * before to its after, and the steps lead from `input` to the result. The
 * computation must also survive a JSON round trip unchanged.
 */
export function expectValidTrace(
  computation: Computation<AnyStep>,
  input?: Node,
): void {
  const from = input ?? computation.steps[0]?.before ?? computation.result;
  checkChain(computation.steps, from, computation.result);
  const copy: unknown = JSON.parse(JSON.stringify(computation));
  if (JSON.stringify(copy) !== JSON.stringify(computation)) {
    fail("The computation does not survive a JSON round trip");
  }
}
