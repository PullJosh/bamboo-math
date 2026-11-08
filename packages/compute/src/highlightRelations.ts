import { nodeAt, type Node, type SymbolNode } from "@math-libraries/structs";
import type { BuiltinRuleId } from "./builtins.js";
import { evaluate } from "./evaluate.js";
import type { AnyStep, Highlight, Path } from "./trace.js";

// How the parts in each built-in rule's highlights relate, so tests can check
// that highlights point at the right parts and not just at parts that exist.
// Used by `expectValidTrace`. Every built-in rule must have an entry: the
// table is typed by rule id, so adding a rule without one is a type error.
//
// Values are "signed": a part's value, negated once for each subtraction or
// negation between the step's `at` and the part. So in `x² - 3x`, the part
// `3x` counts as -3x.

export type Relation =
  /** Every part, before and after, has the same signed value. */
  | "same"
  /** Every part has the same value, ignoring the signs around it. */
  | "sameValue"
  /** The before parts add up to the after parts. */
  | "sum"
  /** The before parts multiply to the after parts. */
  | "product"
  /** The before parts multiply to the square of the after parts. */
  | "square"
  /**
   * Each before part is its after part times one factor, the same for every
   * highlight with this relation in the step (a GCF's quotients).
   */
  | "ratio"
  /** The after parts multiply to that common factor (the GCF itself). */
  | "common"
  /**
   * The before parts add up to the after parts times the after part of the
   * step's highlight with role `timesRole` (a common binomial).
   */
  | { readonly timesRole: string }
  /** Each before part has this value, and nothing replaces it. */
  | { readonly removed: number }
  /** Not checked, with the reason in a comment beside it. */
  | "unchecked";

type RelationOf = (highlight: Highlight) => Relation;
const always =
  (relation: Relation): RelationOf =>
  () =>
    relation;

export const highlightRelations: {
  readonly [Id in BuiltinRuleId]: RelationOf;
} = {
  "arithmetic.multiplyByZero": always("product"),
  "arithmetic.multiply": always("product"),
  "arithmetic.multiplyByOne": always({ removed: 1 }),
  "arithmetic.multiplyByNegativeOne": always({ removed: -1 }),
  "arithmetic.divide": always("same"),
  "arithmetic.power": always("same"),
  "arithmetic.exponentOne": always("same"),
  "arithmetic.exponentZero": always("same"),
  "arithmetic.doubleNegation": always("same"),
  "arithmetic.addZero": always({ removed: 0 }),
  "arithmetic.add": always("sum"),
  "arithmetic.addNegative": always("same"),
  "arithmetic.subtractNegative": always("same"),
  "combine.likeTerms": always("sum"),
  "expand.power": always("same"),
  "expand.negation": always("same"),
  "expand.distribute": always("product"),
  "expand.partialProducts": always("product"),
  "monomial.multiply": always("same"),
  "collect.variable": always("sum"),
  "factor.gcf": (h) => (h.role === "gcf" ? "common" : "ratio"),
  "factor.differenceOfSquares": always("product"),
  "factor.sumOfCubes": always("product"),
  "factor.differenceOfCubes": always("product"),
  "factor.perfectSquare": always("square"),
  "factor.trinomial": always("product"),
  // Its work is in its substeps, which are checked; it has no highlights.
  "factor.ac": always("unchecked"),
  // The pairs are checked. The common binomial has no before part to compare.
  "factor.grouping": (h) =>
    h.role === "common" ? "unchecked" : { timesRole: "common" },
  "factor.splitMiddle": (h) => (h.role === "b" ? "sum" : "same"),
  "factor.groupPairs": always("sum"),
  "factor.commonBinomial": (h) =>
    h.role === "common" ? "sameValue" : { timesRole: "common" },
  // Its work is in its substeps, which are checked; it has no highlights.
  "factor.completely": always("unchecked"),
  "solve.swapSides": always("same"),
  "solve.subtractRightSide": always("sameValue"),
  // These rewrite the whole equation and have no highlights.
  "solve.linear": always("unchecked"),
  "solve.squareRoot": always("unchecked"),
  "solve.quadraticFormula": always("unchecked"),
};

const close = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** The value of the part at `path`, negated for each subtraction or negation between `at` and it. */
function signedValue(
  root: Node,
  at: Path,
  path: Path,
  point: (s: SymbolNode) => number,
  signed: boolean,
): number {
  let sign = 1;
  if (signed) {
    for (let length = at.length; length < path.length; length++) {
      const node = nodeAt(root, path.slice(0, length));
      if (node?.kind !== "apply") continue;
      const intoArgs = path[length] === "args";
      if (node.operator === "negate" && intoArgs) sign = -sign;
      if (node.operator === "subtract" && intoArgs && path[length + 1] === 1) {
        sign = -sign;
      }
    }
  }
  return sign * evaluate(nodeAt(root, path)!, point);
}

/** Why the step's highlights don't hold at `point`, if they don't. */
export function highlightProblem(
  step: AnyStep,
  relations: Readonly<Record<string, RelationOf>>,
  point: (s: SymbolNode) => number,
): string | undefined {
  const relationOf = relations[step.rule];
  if (!relationOf) return undefined;
  const value = (side: "before" | "after", path: Path, signed = true) =>
    signedValue(step[side], step.at, path, point, signed);
  const sum = (side: "before" | "after", paths: readonly Path[]) =>
    paths.reduce((s, p) => s + value(side, p), 0);
  const product = (side: "before" | "after", paths: readonly Path[]) =>
    paths.reduce((s, p) => s * value(side, p), 1);
  const finite = (...xs: number[]) => xs.every(Number.isFinite);

  const ratios: number[] = [];
  const commons: number[] = [];
  for (const [k, h] of step.highlights.entries()) {
    const relation = relationOf(h);
    const where = `highlight ${k}${h.role ? ` (${h.role})` : ""}`;
    const expect = (a: number, b: number, what: string) =>
      finite(a, b) && !close(a, b)
        ? `${where}: ${what}: ${a} vs ${b}`
        : undefined;
    let problem: string | undefined;
    if (relation === "unchecked") continue;
    if (relation === "same" || relation === "sameValue") {
      const signed = relation === "same";
      const all = [
        ...h.before.map((p) => value("before", p, signed)),
        ...h.after.map((p) => value("after", p, signed)),
      ];
      problem = all
        .map((v) => expect(all[0]!, v, "parts should be equal"))
        .find(Boolean);
    } else if (relation === "sum") {
      problem = expect(sum("before", h.before), sum("after", h.after), "sum");
    } else if (relation === "product") {
      problem = expect(
        product("before", h.before),
        product("after", h.after),
        "product",
      );
    } else if (relation === "square") {
      problem = expect(
        product("before", h.before),
        product("after", h.after) ** 2,
        "before should be the square of after",
      );
    } else if (relation === "ratio") {
      ratios.push(sum("before", h.before) / sum("after", h.after));
    } else if (relation === "common") {
      if (h.after.length > 0) commons.push(product("after", h.after));
    } else if ("timesRole" in relation) {
      const common = step.highlights.find((x) => x.role === relation.timesRole)
        ?.after[0];
      problem = common
        ? expect(
            sum("before", h.before),
            sum("after", h.after) * value("after", common, false),
            `sum, times the ${relation.timesRole} part`,
          )
        : `${where}: no ${relation.timesRole} highlight to multiply by`;
    } else {
      problem = h.before
        .map((p) =>
          expect(value("before", p, false), relation.removed, "removed part"),
        )
        .find(Boolean);
      if (h.after.length > 0)
        problem ??= `${where}: removed parts have an after`;
    }
    if (problem) return problem;
  }
  const factor = ratios.find(Number.isFinite);
  for (const r of [...ratios, ...commons]) {
    if (factor !== undefined && Number.isFinite(r) && !close(r, factor)) {
      return `the parts don't share one common factor: ${factor} vs ${r}`;
    }
  }
  return undefined;
}
