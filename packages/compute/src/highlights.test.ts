import {
  add,
  grouped,
  multiply,
  negate,
  nodeAt,
  power,
  subtract,
  toDebugString,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  collect,
  combineLikeTerms,
  expand,
  factor,
  factorAc,
  factorByGrouping,
  factorDifferenceOfCubes,
  factorDifferenceOfSquares,
  factorGcf,
  factorPerfectSquare,
  factorTrinomial,
  simplifyArithmetic,
  type AnyStep,
  type Computation,
} from "./index.js";
import { expectValidTrace } from "./testing.js";

// Highlights must point at the right parts, not just at parts that exist.
// `expectValidTrace` checks each built-in rule's highlights numerically (see
// `highlightRelations.ts`); these tests check that it catches wrong ones, and
// pin what each kind of step highlights in readable form.

const x = (n: number) => (n === 1 ? "x" : power("x", n));
const term = (c: number, n: number) =>
  n === 0 ? c : c === 1 ? x(n) : multiply.implicit(c, x(n));

/** A step's highlights as text: `x, 3 → 3x`, one correspondence per entry. */
function highlightText(step: AnyStep): string[] {
  const part = (root: Node, path: readonly (string | number)[]) => {
    const node = nodeAt(root, path);
    return node ? toDebugString(node) : `MISSING ${JSON.stringify(path)}`;
  };
  return step.highlights.map(
    (h) =>
      `${h.role ? `${h.role}: ` : ""}${h.before.map((p) => part(step.before, p)).join(", ")} → ${h.after.map((p) => part(step.after, p)).join(", ")}`,
  );
}

const allSteps = (steps: readonly AnyStep[]): AnyStep[] =>
  steps.flatMap((s) => [s, ...allSteps(s.substeps ?? [])]);

function stepOf(computation: Computation, rule: string): AnyStep {
  const step = allSteps(computation.steps).find((s) => s.rule === rule);
  if (!step) throw new Error(`No ${rule} step`);
  return step;
}

describe("highlights point at the parts each step relates", () => {
  test.each<[string, Computation, string, string[]]>([
    [
      "like terms",
      combineLikeTerms(add(term(3, 1), 5, term(2, 1))),
      "combine.likeTerms",
      ["likeTerms: 3x, 2x → 5x"],
    ],
    [
      "distributing",
      expand(
        multiply.implicit(grouped(add("x", 2)), grouped(subtract("x", 3))),
      ),
      "expand.distribute",
      ["x, x → x^2", "x, 3 → 3x", "2, x → 2x", "2, 3 → 6"],
    ],
    [
      "distributing when cleanup merges numbers",
      expand(multiply.implicit(2, grouped(add("x", 2, 3))), { combine: false }),
      "expand.distribute",
      ["2, x → 2x", "2, 2 → 4", "2, 3 → 6"],
    ],
    [
      "GCF",
      factorGcf(add(term(6, 3), term(9, 2))),
      "factor.gcf",
      ["gcf:  → 3, x^2", "6x^3 → 2x", "9x^2 → 3"],
    ],
    [
      "difference of squares",
      factorDifferenceOfSquares(subtract(x(2), 9)),
      "factor.differenceOfSquares",
      ["a: x^2 → x, x", "b: 9 → 3, 3"],
    ],
    [
      "perfect square",
      factorPerfectSquare(add(x(2), term(6, 1), 9)),
      "factor.perfectSquare",
      ["a: x^2 → x", "b: 9 → 3"],
    ],
    [
      "difference of cubes",
      factorDifferenceOfCubes(subtract(x(3), 8)),
      "factor.differenceOfCubes",
      ["a: x^3 → x, x^2", "b: 8 → 2, 4"],
    ],
    [
      "trinomial",
      factorTrinomial(add(x(2), term(5, 1), 6)),
      "factor.trinomial",
      ["x^2 → x, x", "c: 6 → 2, 3"],
    ],
    [
      "splitting the middle term",
      factorAc(add(subtract(term(2, 2), term(7, 1)), 3)),
      "factor.splitMiddle",
      ["b: 7x → x, 6x", "2x^2 → 2x^2", "3 → 3"],
    ],
    [
      "grouping",
      factorByGrouping(add(x(3), term(2, 2), term(3, 1), 6)),
      "factor.grouping",
      ["common:  → (x + 2)", "x^3, 2x^2 → x^2", "3x, 6 → 3"],
    ],
    [
      "collecting",
      collect(
        add(multiply.implicit("a", "x"), multiply.implicit("b", "x"), "c"),
        "x",
      ),
      "collect.variable",
      ["collected: ax, bx → (a + b)x"],
    ],
    [
      "adding numbers",
      simplifyArithmetic(add("x", 2, 3)),
      "arithmetic.add",
      ["2, 3 → 5"],
    ],
  ])("%s", (_name, computation, rule, expected) => {
    expectValidTrace(computation);
    expect(highlightText(stepOf(computation, rule))).toEqual(expected);
  });

  test("a factor spliced into its product keeps its highlights true", () => {
    const computation = factor(
      add(subtract(term(4, 3), term(14, 2)), term(6, 1)),
    );
    expectValidTrace(computation);
    expect(highlightText(stepOf(computation, "factor.commonBinomial"))).toEqual(
      [
        "common: (2x - 1), (2x - 1) → (2x - 1)",
        "x(2x - 1), 3(2x - 1) → (x - 3)",
      ],
    );
  });
});

describe("the trace check catches wrong highlights", () => {
  /** The computation with one step's highlights changed by `corrupt`. */
  function corrupted(
    computation: Computation,
    rule: string,
    corrupt: (step: AnyStep) => AnyStep,
  ): Computation {
    const fix = (steps: readonly AnyStep[]): AnyStep[] =>
      steps.map((s) => {
        const step = s.substeps ? { ...s, substeps: fix(s.substeps) } : s;
        return step.rule === rule ? corrupt(step) : step;
      });
    return { ...computation, steps: fix(computation.steps) };
  }

  /** Swaps the after parts of the first two correspondences. */
  const swapAfters = (step: AnyStep): AnyStep => ({
    ...step,
    highlights: step.highlights.map((h, i, all) =>
      i === 0
        ? { ...h, after: all[1]!.after }
        : i === 1
          ? { ...h, after: all[0]!.after }
          : h,
    ),
  });

  test.each<[string, Computation, string]>([
    [
      "distributing",
      expand(
        multiply.implicit(grouped(add("x", 2)), grouped(subtract("x", 3))),
      ),
      "expand.distribute",
    ],
    ["GCF quotients", factorGcf(add(term(6, 3), term(9, 2), 12)), "factor.gcf"],
    [
      "difference of squares",
      factorDifferenceOfSquares(subtract(x(2), 9)),
      "factor.differenceOfSquares",
    ],
    [
      "trinomial",
      factorTrinomial(add(x(2), term(5, 1), 6)),
      "factor.trinomial",
    ],
    [
      "cubes",
      factorDifferenceOfCubes(subtract(x(3), 8)),
      "factor.differenceOfCubes",
    ],
    [
      "grouping",
      factorByGrouping(add(x(3), term(2, 2), term(3, 1), 6)),
      "factor.grouping",
    ],
  ])("swapped correspondences: %s", (_name, computation, rule) => {
    expectValidTrace(computation);
    expect(() =>
      expectValidTrace(corrupted(computation, rule, swapAfters)),
    ).toThrow(/Highlights don't match/);
  });

  test("a like term left out of its group", () => {
    const computation = combineLikeTerms(add(term(3, 1), 5, term(2, 1)));
    const dropped = corrupted(computation, "combine.likeTerms", (step) => ({
      ...step,
      highlights: step.highlights.map((h) => ({
        ...h,
        before: h.before.slice(0, 1),
      })),
    }));
    expect(() => expectValidTrace(dropped)).toThrow(/Highlights don't match/);
  });

  test("a sign lost by pointing at the wrong term", () => {
    const computation = simplifyArithmetic(subtract("x", negate(3)));
    expectValidTrace(computation);
    const moved = corrupted(
      computation,
      "arithmetic.subtractNegative",
      (step) => ({
        ...step,
        highlights: step.highlights.map((h) => ({
          ...h,
          after: [["args", 0]],
        })),
      }),
    );
    expect(() => expectValidTrace(moved)).toThrow(/Highlights don't match/);
  });
});
