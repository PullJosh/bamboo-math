import {
  add,
  grouped,
  integer,
  multiply,
  power,
  subtract,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  combineLikeTerms,
  expand,
  factor,
  factorAc,
  factorTrinomial,
  simplifyArithmetic,
  type AnyStep,
  type Computation,
} from "./index.js";

// Speed and size budgets. Traces are shown to people and sent over networks,
// so the number of steps and the size of the JSON matter as much as time.
// Budgets are several times what was measured when they were set, so slower
// machines pass but anything that grows exponentially fails. If a change
// needs a bigger budget, raise it on purpose and say why.

const allSteps = (steps: readonly AnyStep[]): number =>
  steps.reduce((n, s) => n + 1 + allSteps(s.substeps ?? []), 0);

// The package is typed without Node or DOM globals, but vitest provides this.
const clock = (globalThis as unknown as { performance: { now(): number } })
  .performance;
const now = () => clock.now();

/** The fastest of a few runs, in milliseconds, and the computation. */
function timed(run: () => Computation): {
  ms: number;
  computation: Computation;
} {
  let ms = Infinity;
  let computation = run();
  for (let i = 0; i < 3; i++) {
    const start = now();
    computation = run();
    ms = Math.min(ms, now() - start);
  }
  return { ms, computation };
}

interface Budget {
  /** Milliseconds for one run. */
  readonly ms: number;
  /** Steps at the top level of the trace. */
  readonly steps?: number;
  /** Steps at every level, substeps included. */
  readonly allSteps?: number;
  /** Kilobytes of the computation as JSON. */
  readonly kb?: number;
}

const sum = (...terms: Parameters<typeof add>) => grouped(add(...terms));
const x = (n: number) => power("x", n);

const cases: [string, () => Computation, Budget][] = [
  // Measured: 0.4ms, 2 steps, 7 in all, 14 KB.
  [
    "(x + 2)(x - 3)",
    () => expand(multiply.implicit(sum("x", 2), grouped(subtract("x", 3)))),
    { ms: 20, steps: 2, allSteps: 8, kb: 30 },
  ],
  // Measured: 0.6ms, 5 steps, 17 in all, 40 KB.
  [
    "(x + 1)³",
    () => expand(power(sum("x", 1), 3)),
    { ms: 20, steps: 6, allSteps: 20, kb: 80 },
  ],
  // Measured: 3.7ms, 19 steps, 136 in all, 1287 KB.
  [
    "(x + 1)¹⁰",
    () => expand(power(sum("x", 1), 10)),
    { ms: 100, steps: 25, allSteps: 170, kb: 2500 },
  ],
  // Measured: 12.6ms, 39 steps, 476 in all.
  [
    "(x + 1)²⁰",
    () => expand(power(sum("x", 1), 20)),
    { ms: 300, steps: 45, allSteps: 600 },
  ],
  // Measured: 5.7ms, 11 steps, 181 in all.
  [
    "(x + y + z)⁶",
    () => expand(power(sum("x", "y", "z"), 6)),
    { ms: 150, allSteps: 250 },
  ],
  // Measured: 0.3ms, 3 steps in all.
  [
    "factor 2x² + 10x + 12",
    () =>
      factor(add(multiply.implicit(2, x(2)), multiply.implicit(10, "x"), 12)),
    { ms: 20, steps: 1, allSteps: 4 },
  ],
  // Measured: 0.5ms, 5 steps in all.
  [
    "factor x³ + 2x² - 9x - 18",
    () =>
      factor(
        subtract(
          subtract(
            add(x(3), multiply.implicit(2, x(2))),
            multiply.implicit(9, "x"),
          ),
          18,
        ),
      ),
    { ms: 20, steps: 1, allSteps: 6 },
  ],
  // Measured: 0.3ms, 5 steps in all.
  ["factor x¹⁶ - 1", () => factor(subtract(x(16), 1)), { ms: 20, allSteps: 6 }],
  // Searching for factors of c would take ~10⁹ tries here; it must not.
  [
    "a trinomial with a huge c",
    () =>
      factorTrinomial(
        add(
          x(2),
          multiply.implicit(integer("1000000000000000003"), "x"),
          integer("3000000000000000000"),
        ),
      ),
    { ms: 20, steps: 1 },
  ],
  // (2x + 10¹⁵ + 1)(x + 3), so ac is about 6·10¹⁵.
  [
    "the AC method with a huge ac",
    () =>
      factorAc(
        add(
          multiply.implicit(2, x(2)),
          multiply.implicit(integer("1000000000000007"), "x"),
          integer("3000000000000003"),
        ),
      ),
    { ms: 20, steps: 1 },
  ],
  // Measured: 1.0ms, 1 step, 117 KB.
  [
    "combining 200 terms",
    () =>
      combineLikeTerms(
        add(
          ...Array.from({ length: 200 }, (_, i) =>
            multiply.implicit(i + 1, x(i % 10)),
          ),
        ),
      ),
    { ms: 50, steps: 1, kb: 300 },
  ],
  // Measured: 0.9ms, 202 steps, 8479 KB: every step holds the whole tree.
  [
    "simplifying 200 products",
    () =>
      simplifyArithmetic(
        add(...Array.from({ length: 200 }, (_, i) => multiply(i, 2))),
      ),
    { ms: 100, steps: 210, kb: 12000 },
  ],
];

describe("budgets", () => {
  test.each(cases)("%s", (_name, run, budget) => {
    const { ms, computation } = timed(run);
    expect(computation.steps.length).toBeGreaterThan(0);
    expect(ms, "milliseconds").toBeLessThanOrEqual(budget.ms);
    if (budget.steps !== undefined) {
      expect(computation.steps.length, "top-level steps").toBeLessThanOrEqual(
        budget.steps,
      );
    }
    if (budget.allSteps !== undefined) {
      expect(allSteps(computation.steps), "steps in all").toBeLessThanOrEqual(
        budget.allSteps,
      );
    }
    if (budget.kb !== undefined) {
      expect(
        JSON.stringify(computation).length / 1024,
        "kilobytes",
      ).toBeLessThanOrEqual(budget.kb);
    }
  });
});

test("large inputs still give correct results", () => {
  const node: Node = power(sum("x", 1), 20);
  const { result } = expand(node);
  // The middle coefficient of (x + 1)²⁰ is 20 choose 10.
  expect(JSON.stringify(result)).toContain('"184756"');
});
