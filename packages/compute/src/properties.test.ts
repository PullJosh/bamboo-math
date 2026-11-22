import {
  abs,
  add,
  approximate,
  call,
  constants,
  decimal,
  divide,
  eq,
  fraction,
  grouped,
  identical,
  integer,
  multiply,
  negate,
  power,
  rational,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  tuple,
  vector,
  visit,
  type Apply,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  collect,
  combineLikeTerms,
  expand,
  factor,
  factorByGrouping,
  factorDifferenceOfCubes,
  factorDifferenceOfSquares,
  factorGcf,
  factorPerfectSquare,
  factorSumOfCubes,
  factorTrinomial,
  simplifyArithmetic,
  type FactoringMethod,
  type OperationOptions,
} from "./index.js";
import { expectSameValue } from "./testing.js";

// Properties every operation should have, checked on many generated inputs.
// Generation is seeded, so a failure names an input that reproduces. To
// investigate one, copy the printed input into a test.

const RUNS = 150;

/** A deterministic pseudo-random generator. */
function generator(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const int = (lo: number, hi: number) =>
    lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)]!;
  return { next, int, pick, chance: (p: number) => next() < p };
}
type Random = ReturnType<typeof generator>;

/** A monomial `c·xᵃyᵇ`, written in one of the ways people write them. */
function monomialNode(r: Random, variables: readonly string[]): Node {
  const coefficient = r.chance(0.1)
    ? fraction(r.pick([1, -1, 2, -3]), r.pick([2, 3, 4]))
    : integer(r.pick([1, 1, 2, 3, 4, 5, 6, 9, -1, -2, -3, -4]));
  const factors: Node[] = variables.flatMap((v) => {
    const e = r.int(0, 3);
    return e === 0 ? [] : [e === 1 ? symbol(v) : power(v, e)];
  });
  if (factors.length === 0) return coefficient;
  const integerCoefficient =
    coefficient.kind === "rational" && coefficient.denominator === "1"
      ? coefficient.numerator
      : undefined;
  const one = integerCoefficient === "1";
  const minusOne = integerCoefficient === "-1";
  if (one)
    return factors.length === 1 ? factors[0]! : multiply.implicit(...factors);
  if (minusOne && r.chance(0.5)) {
    return negate(
      factors.length === 1 ? factors[0]! : multiply.implicit(...factors),
    );
  }
  return r.chance(0.15)
    ? multiply.dot(coefficient, ...factors)
    : multiply.implicit(coefficient, ...factors);
}

/** A polynomial written as a chain of `+` and `-`, with 1 to 4 terms. */
function polynomial(
  r: Random,
  variables = r.pick([["x"], ["x"], ["x", "y"]]),
): Node {
  const count = r.int(1, 4);
  let node = monomialNode(r, variables);
  for (let i = 1; i < count; i++) {
    const term = monomialNode(r, variables);
    node = r.chance(0.4) ? subtract(node, term) : add(node, term);
  }
  return node;
}

/** A product of small binomials and monomials, like `2x(x - 3)(x + 1)`. */
function product(r: Random): Node {
  const factors: Node[] = [];
  if (r.chance(0.4)) factors.push(monomialNode(r, ["x"]));
  for (let i = r.int(1, 3); i > 0; i--) {
    const a = r.pick([1, 1, 1, 2, 3]);
    const b = r.pick([1, 2, 3, 4, 5, -1, -2, -3]);
    const linear = a === 1 ? symbol("x") : multiply.implicit(a, "x");
    factors.push(grouped(b < 0 ? subtract(linear, -b) : add(linear, b)));
  }
  return factors.length === 1 ? factors[0]! : multiply.implicit(...factors);
}

/** Anything at all: numbers of every kind, functions, odd powers, containers. */
function messy(r: Random, depth = 0): Node {
  if (depth > 3 || r.chance(0.25)) {
    return r.pick<() => Node>([
      () => integer(r.int(-5, 9)),
      () => decimal(r.pick(["0.5", "1.25", "-2.0"])),
      () => fraction(r.int(1, 5), r.int(2, 6)),
      () => symbol(r.pick(["x", "y", "θ"])),
      () => constants.pi,
      () => approximate("3.14"),
      () => rational(0),
    ])();
  }
  const sub = () => messy(r, depth + 1);
  return r.pick<() => Node>([
    () => add(sub(), sub()),
    () => add(sub(), sub(), sub()),
    () => subtract(sub(), sub()),
    () => multiply.implicit(sub(), sub()),
    () => multiply.times(sub(), sub()),
    () => multiply(sub(), sub(), sub()),
    () => divide(sub(), sub()),
    () =>
      power(
        sub(),
        r.pick<Node>([
          integer(2),
          integer(3),
          integer(-1),
          integer(0),
          decimal("0.5"),
          symbol("n"),
        ]),
      ),
    () => negate(sub()),
    () => grouped(add(sub(), sub())),
    () => sqrt(sub()),
    () => abs(sub()),
    () => call.bare(constants.sin, sub()),
    () => call("f", sub()),
    () => eq(sub(), sub()),
    () => vector([sub(), sub()]),
    () => tuple(sub(), polynomial(r)),
    () => polynomial(r),
    () => product(r),
  ])();
}

type Operation = (node: Node, options?: OperationOptions) => Node;

/** Factoring with one method, repeated on each new factor. */
const factorWith =
  (method: FactoringMethod): Operation =>
  (n, o) =>
    factor(n, { ...o, methods: [method] });

const methods: [string, FactoringMethod][] = [
  ["factorGcf", factorGcf],
  ["factorDifferenceOfSquares", factorDifferenceOfSquares],
  ["factorPerfectSquare", factorPerfectSquare],
  ["factorSumOfCubes", factorSumOfCubes],
  ["factorDifferenceOfCubes", factorDifferenceOfCubes],
  ["factorTrinomial", factorTrinomial],
  ["factorByGrouping", factorByGrouping],
];

const operations: [string, Operation][] = [
  ["simplifyArithmetic", simplifyArithmetic],
  ["combineLikeTerms", combineLikeTerms],
  ["expand", expand],
  ["expand without combining", (n, o) => expand(n, { ...o, combine: false })],
  ["collect", (n, o) => collect(n, "x", o)],
  ["factor", factor],
  ...methods.map(([name, method]): [string, Operation] => [
    `factor with ${name}`,
    factorWith(method),
  ]),
];

/** Operations that should have nothing left to do when run on their own result. */
const idempotent = [
  "simplifyArithmetic",
  "combineLikeTerms",
  "expand",
  "collect",
  "factor",
];

/** Generated inputs, each with a label that reproduces it. */
function inputs(seed: number, make: (r: Random) => Node): [string, Node][] {
  const r = generator(seed);
  return Array.from({ length: RUNS }, () => {
    const node = make(r);
    return [toDebugString(node), node];
  });
}

const polynomials = inputs(1, (r) =>
  r.chance(0.3) ? product(r) : polynomial(r),
);

/** Runs `check` on every input, reporting the first that fails. */
function forAll(cases: [string, Node][], check: (node: Node) => void): void {
  for (const [label, node] of cases) {
    try {
      check(node);
    } catch (error) {
      throw new Error(`For input ${label}:\n${(error as Error).message}`);
    }
  }
}

describe.each(operations)("%s", (name, operation) => {
  test("keeps the value of a polynomial", () => {
    forAll(polynomials, (node) => expectSameValue(node, operation(node)));
  });

  test("keeps the value of any tree, without throwing", () => {
    forAll(
      inputs(2, (r) => messy(r)),
      (node) => expectSameValue(node, operation(node)),
    );
  });

  test("leaves untouched parts as they were", () => {
    const untouched = multiply.implicit(7, "w");
    forAll(polynomials, (node) => {
      const result = operation(eq(node, untouched));
      expect(result.kind === "relation" && result.operands[1]).toBe(untouched);
    });
  });

  test("with `at`, changes nothing outside it", () => {
    forAll(polynomials, (node) => {
      const other = polynomial(generator(toDebugString(node).length));
      const input = eq(other, node);
      const result = operation(input, { at: ["operands", 1] });
      expectSameValue(input, result);
      expect(result.kind === "relation" && result.operands[0]).toBe(other);
    });
  });

  if (idempotent.includes(name)) {
    test("has nothing left to do on its own result", () => {
      forAll(polynomials, (node) => {
        const once = operation(node);
        expect(operation(once)).toBe(once);
      });
    });
  }
});

describe.each(methods)("%s", (_name, method) => {
  test("gives undefined or a factored form with the same value", () => {
    forAll([...polynomials, ...inputs(3, (r) => messy(r))], (node) => {
      const result = method(node, {});
      if (result) expectSameValue(node, result);
    });
  });
});

/**
 * The terms of a sum, each with its sign and without style, sorted: the sum
 * up to the order of its terms.
 */
function termsOf(node: Node): string[] {
  const terms: string[] = [];
  const walk = (n: Node, sign: string, top = false): void => {
    if (
      n.kind === "apply" &&
      (top || !n.style?.grouped) &&
      (n.operator === "add" || n.operator === "subtract")
    ) {
      n.args.forEach((arg, i) =>
        walk(
          arg,
          n.operator === "subtract" && i === 1
            ? sign === "+"
              ? "-"
              : "+"
            : sign,
        ),
      );
      return;
    }
    // A leading minus counts as the term's sign: `+ -3x` is `- 3x`.
    const flip = sign === "+" ? "-" : "+";
    if (n.kind === "rational" && n.numerator.startsWith("-")) {
      return walk(rational(n.numerator.slice(1), n.denominator), flip);
    }
    if (n.kind === "apply" && n.operator === "negate")
      return walk(n.args[0]!, flip);
    const first =
      n.kind === "apply" && n.operator === "multiply" ? n.args[0] : undefined;
    if (
      n.kind === "apply" &&
      first?.kind === "rational" &&
      first.numerator.startsWith("-")
    ) {
      const magnitude = rational(first.numerator.slice(1), first.denominator);
      const rest = n.args.slice(1);
      const args =
        first.numerator === "-1" && first.denominator === "1"
          ? rest
          : [magnitude, ...rest];
      return walk(args.length === 1 ? args[0]! : { ...n, args }, flip);
    }
    terms.push(
      sign +
        JSON.stringify(n, (key, value: unknown) =>
          key === "style" ? undefined : value,
        ),
    );
  };
  walk(node, "+", true);
  return terms.sort();
}

/** Whether a tree still has a product or power of a sum to multiply out. */
function hasUnexpanded(node: Node): boolean {
  let found = false;
  const isSum = (n: Node) =>
    n.kind === "apply" && (n.operator === "add" || n.operator === "subtract");
  visit(node, (n) => {
    if (n.kind !== "apply") return;
    const a = n as Apply;
    if (a.operator === "multiply" && a.args.some(isSum)) found = true;
    if (a.operator === "power" && isSum(a.args[0]!)) {
      const e = a.args[1]!;
      if (
        e.kind === "rational" &&
        e.denominator === "1" &&
        Number(e.numerator) >= 2
      ) {
        found = true;
      }
    }
  });
  return found;
}

describe("results have the form each operation promises", () => {
  test("expand leaves no product or power of a sum", () => {
    forAll(polynomials, (node) =>
      expect(hasUnexpanded(expand(node))).toBe(false),
    );
  });

  test("expanding a factored polynomial gives back its expanded form", () => {
    forAll(polynomials, (node) => {
      // Tidied, since factoring and expanding again also tidies signs.
      const expanded = simplifyArithmetic(expand(node));
      const roundTrip = expand(factor(expanded));
      // Ignoring term order and style: expanding writes products its own way.
      expect(termsOf(roundTrip)).toEqual(termsOf(expanded));
    });
  });

  test("combining like terms twice is the same as once", () => {
    forAll(polynomials, (node) => {
      const once = combineLikeTerms(node);
      expect(identical(combineLikeTerms(once), once)).toBe(true);
    });
  });
});
