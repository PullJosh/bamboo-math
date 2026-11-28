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
  simplifyArithmetic,
} from "./index.js";
import { factorTrinomial } from "./factor/methods.js";

// Speed budgets. Budgets are several times what was measured when they were
// set, so slower machines pass but anything that grows exponentially fails.
// If a change needs a bigger budget, raise it on purpose and say why.

// The package is typed without Node or DOM globals, but vitest provides this.
const clock = (globalThis as unknown as { performance: { now(): number } })
  .performance;
const now = () => clock.now();

/** The fastest of a few runs, in milliseconds. */
function timed(run: () => unknown): number {
  run();
  let ms = Infinity;
  for (let i = 0; i < 3; i++) {
    const start = now();
    run();
    ms = Math.min(ms, now() - start);
  }
  return ms;
}

const sum = (...terms: Parameters<typeof add>) => grouped(add(...terms));
const x = (n: number) => power("x", n);

const cases: [string, () => unknown, number][] = [
  // Measured: 0.04ms.
  [
    "(x + 2)(x - 3)",
    () => expand(multiply.implicit(sum("x", 2), grouped(subtract("x", 3)))),
    20,
  ],
  // Measured: 0.03ms.
  ["(x + 1)³", () => expand(power(sum("x", 1), 3)), 20],
  // Measured: 0.1ms.
  ["(x + 1)¹⁰", () => expand(power(sum("x", 1), 10)), 20],
  // Measured: 0.3ms.
  ["(x + 1)²⁰", () => expand(power(sum("x", 1), 20)), 20],
  // Measured: 0.3ms.
  ["(x + y + z)⁶", () => expand(power(sum("x", "y", "z"), 6)), 20],
  // Measured: 0.2ms.
  [
    "factor 2x² + 10x + 12",
    () =>
      factor(add(multiply.implicit(2, x(2)), multiply.implicit(10, "x"), 12)),
    20,
  ],
  // Measured: 0.2ms.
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
    20,
  ],
  // Measured: 0.2ms.
  ["factor x¹⁶ - 1", () => factor(subtract(x(16), 1)), 20],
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
    20,
  ],
  // (2x + 10¹⁵ + 1)(x + 3), so ac is about 6·10¹⁵.
  [
    "a trinomial with a huge ac",
    () =>
      factorTrinomial(
        add(
          multiply.implicit(2, x(2)),
          multiply.implicit(integer("1000000000000007"), "x"),
          integer("3000000000000003"),
        ),
      ),
    20,
  ],
  // Measured: 0.6ms.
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
    20,
  ],
  // Measured: 0.5ms.
  [
    "simplifying 200 products",
    () =>
      simplifyArithmetic(
        add(...Array.from({ length: 200 }, (_, i) => multiply(i, 2))),
      ),
    20,
  ],
];

describe("budgets", () => {
  test.each(cases)("%s", (_name, run, budget) => {
    expect(timed(run), "milliseconds").toBeLessThanOrEqual(budget);
  });
});

test("large inputs still give correct results", () => {
  const node: Node = power(sum("x", 1), 20);
  const result = expand(node);
  // The middle coefficient of (x + 1)²⁰ is 20 choose 10.
  expect(JSON.stringify(result)).toContain('"184756"');
});
