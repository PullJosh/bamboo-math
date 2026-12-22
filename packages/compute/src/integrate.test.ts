import {
  abs,
  add,
  call,
  constants,
  derivative,
  divide,
  integral,
  lambda,
  multiply,
  negate,
  power,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  type Node,
  type NodeLike,
} from "@bamboo-math/structs";
import { describe, expect, onTestFinished, test, vi } from "vitest";
import {
  compileFloat,
  evaluateExact,
  evaluateFloat,
  evaluationProblems,
  integrate,
} from "./index.js";
import { integralBetween } from "./integrate/index.js";
import type { Scope } from "./scope.js";

const { sin, cos, tan, sec, ln, arctan, e, pi, infinity } = constants;
const x = symbol("x");
const y = symbol("y");
const bare = (fn: Node, arg: NodeLike) => call.bare(fn, arg);
const sq = (n: NodeLike) => power(n, 2);

/** The integral's value as text (≈ if estimated), or its problem's kind. */
function integralText(
  node: Node,
  options: { from?: NodeLike; to?: NodeLike; scope?: Scope } = {},
): string {
  const found = integrate(node, "x", { ...options, constant: false });
  if (!found.value) return `(${found.problem.kind})`;
  const mark = found.value.kind === "approximate" ? "≈" : "";
  return mark + toDebugString(found.value);
}

describe("integrate, without bounds", () => {
  test.each<[string, Node, string]>([
    // The table, with a linear inside.
    ["a power", sq("x"), "x^3 / 3"],
    [
      "a polynomial",
      add(multiply(3, sq("x")), multiply(2, "x"), 1),
      "x^3 + x^2 + x",
    ],
    ["a constant", symbol("a"), "ax"],
    ["1/x, as ln|x|", divide(1, "x"), "ln abs(x)"],
    ["a negative power, as a quotient", divide(1, sq("x")), "-(1 / x)"],
    ["a root", sqrt("x"), "2x^(3/2) / 3"],
    ["e^x", power(e, "x"), "e^x"],
    [
      "e to a linear power",
      power(e, add(multiply(2, "x"), 1)),
      "e^(2x + 1) / 2",
    ],
    ["another base", power(2, "x"), "2^x / ln(2)"],
    ["sin", bare(sin, "x"), "-cos x"],
    ["cos of a multiple", bare(cos, multiply(3, "x")), "sin (3x) / 3"],
    ["tan", bare(tan, "x"), "-ln abs(cos x)"],
    ["sec", bare(sec, "x"), "ln abs(sec x + tan x)"],
    ["sec²", sq(bare(sec, "x")), "tan x"],
    ["a parameter inside", power(e, multiply("k", "x")), "e^(kx) / k"],
    [
      "a power of a linear sum",
      power(add(multiply(2, "x"), 1), 5),
      "(2x + 1)^6 / 12",
    ],
    // Partial fractions.
    ["1/(1 + x²)", divide(1, add(1, sq("x"))), "arctan x"],
    [
      "distinct linear factors",
      divide(1, subtract(sq("x"), 1)),
      "ln abs(x - 1) / 2 - ln abs(x + 1) / 2",
    ],
    [
      "a quotient divided first",
      divide(power("x", 3), add(sq("x"), 1)),
      "x^2 / 2 - ln (x^2 + 1) / 2",
    ],
    [
      "a quadratic with no real roots",
      divide(1, add(sq("x"), multiply(2, "x"), 5)),
      "arctan ((x + 1) / 2) / 2",
    ],
    ["a repeated factor", divide(1, sq(subtract("x", 1))), "-(1 / (x - 1))"],
    // Roots of quadratics.
    ["1/√(1 − x²)", divide(1, sqrt(subtract(1, sq("x")))), "arcsin x"],
    [
      "√(1 − x²)",
      sqrt(subtract(1, sq("x"))),
      "x · root(1 - x^2, 2) / 2 + arcsin x / 2",
    ],
    // Substitution.
    ["2x cos x²", multiply(2, "x", call(cos, sq("x"))), "sin(x^2)"],
    ["x e^(x²)", multiply("x", power(e, sq("x"))), "e^x^2 / 2"],
    ["x/(x² + 1)", divide("x", add(sq("x"), 1)), "ln (x^2 + 1) / 2"],
    ["ln x / x", divide(bare(ln, "x"), "x"), "ln^2 x / 2"],
    ["1/(x ln x)", divide(1, multiply("x", bare(ln, "x"))), "ln abs(ln x)"],
    [
      "x √(x² + 1)",
      multiply("x", sqrt(add(sq("x"), 1))),
      "(x^2 + 1)^(3/2) / 3",
    ],
    // Parts.
    ["x eˣ", multiply("x", power(e, "x")), "xe^x - e^x"],
    ["x² eˣ", multiply(sq("x"), power(e, "x")), "x^2 · e^x - 2xe^x + 2e^x"],
    ["ln x", bare(ln, "x"), "x · ln x - x"],
    ["x ln x", multiply("x", bare(ln, "x")), "x^2 · ln x / 2 - x^2 / 4"],
    ["arctan x", bare(arctan, "x"), "x · arctan x - ln (1 + x^2) / 2"],
    [
      "eˣ sin x, which comes back to itself",
      multiply(power(e, "x"), bare(sin, "x")),
      "(sin x - cos x)e^x / 2",
    ],
    // Powers of trig functions.
    ["sin² x", sq(bare(sin, "x")), "x / 2 - sin (2x) / 4"],
    ["sin³ x", power(bare(sin, "x"), 3), "cos^3 x / 3 - cos x"],
    [
      "sin² x cos² x",
      multiply(sq(bare(sin, "x")), sq(bare(cos, "x"))),
      "x / 8 - sin (4x) / 32",
    ],
    ["tan² x", sq(bare(tan, "x")), "tan x - x"],
    [
      "sec³ x",
      power(bare(sec, "x"), 3),
      "sec x · tan x / 2 + ln abs(sec x + tan x) / 2",
    ],
    [
      "tan³ x sec x",
      multiply(power(bare(tan, "x"), 3), bare(sec, "x")),
      "sec^3 x / 3 - sec x",
    ],
  ])("%s", (_, node, expected) => {
    expect(integralText(node)).toBe(expected);
  });

  test.each<[string, Node]>([
    ["e^(x²), which has no elementary antiderivative", power(e, sq("x"))],
    ["sin x / x", divide(bare(sin, "x"), "x")],
    ["|x|", abs("x")],
  ])("finds none for %s", (_, node) => {
    expect(integralText(node)).toBe("(noAntiderivative)");
  });

  test.each<[string, Node, Scope, string, string]>([
    ["C, when it's free", sq("x"), {}, "x^3 / 3 + C", "C"],
    [
      "C₁, when the integrand has a C",
      multiply("C", "x"),
      {},
      "Cx^2 / 2 + C_1",
      "C_1",
    ],
    ["C₁, when the scope gives C", sq("x"), { C: 2 }, "x^3 / 3 + C_1", "C_1"],
  ])(
    "adds a constant of integration: %s",
    (_, node, scope, value, constant) => {
      const found = integrate(node, x, { scope });
      expect(toDebugString(found.value!)).toBe(value);
      expect(toDebugString(found.constant!)).toBe(constant);
    },
  );

  test("leaves the constant out when asked", () => {
    const found = integrate(sq("x"), x, { constant: false });
    expect(toDebugString(found.value!)).toBe("x^3 / 3");
    expect(found.constant).toBeUndefined();
  });

  test("writes out definitions and derivatives first", () => {
    const scope: Scope = { a: 3 };
    expect(integralText(multiply("a", derivative(sq("x"), x)), { scope })).toBe(
      "ax^2",
    );
  });

  test("integrates integrals inside, innermost first", () => {
    const inner = integral(multiply("x", "y"), x);
    const found = integrate(integral(inner, y), { constant: false });
    expect(toDebugString(found.value!)).toBe("x^2 · y^2 / 4");
  });
});

describe("integrate, with bounds", () => {
  test.each<[string, Node, NodeLike, NodeLike, string]>([
    ["a power", sq("x"), 0, 1, "1/3"],
    ["to a log", divide(1, "x"), 1, 2, "ln 2"],
    ["to e", divide(1, "x"), 1, e, "1"],
    ["sin over a half turn", bare(sin, "x"), 0, pi, "2"],
    ["bounds the wrong way round", x, 2, 0, "-2"],
    ["the same bounds", sq("x"), 3, 3, "0"],
    ["symbols for bounds", x, "a", "b", "b^2 / 2 - a^2 / 2"],
    ["a parameter", multiply("a", "x"), 0, 1, "a / 2"],
    // Improper integrals, as limits.
    ["to ∞", divide(1, sq("x")), 1, infinity, "1"],
    [
      "from −∞ to ∞",
      divide(1, add(1, sq("x"))),
      negate(infinity),
      infinity,
      "π",
    ],
    ["a decaying exponential", power(e, negate("x")), 0, infinity, "1"],
    ["a pole at a bound", divide(1, sqrt("x")), 0, 1, "2"],
    ["a log at a bound", bare(ln, "x"), 0, 1, "-1"],
    // Estimated, with no antiderivative.
    ["e^(x²)", power(e, sq("x")), 0, 1, "≈1.46265174591"],
    ["sin x / x", divide(bare(sin, "x"), "x"), 1, 2, "≈0.659329906436"],
  ])("%s", (_, node, from, to, expected) => {
    expect(integralText(node, { from, to })).toBe(expected);
  });

  test.each<[string, Node, NodeLike, NodeLike, string]>([
    ["1/x to ∞", divide(1, "x"), 1, infinity, "(diverges)"],
    ["across a pole", divide(1, sq("x")), -1, 1, "(diverges)"],
    ["tan across π/2", bare(tan, "x"), 0, pi, "(diverges)"],
    ["where there are no values", sqrt("x"), -2, -1, "(noValue)"],
  ])("has no value %s", (_, node, from, to, expected) => {
    expect(integralText(node, { from, to })).toBe(expected);
  });

  test("uses the bounds written in an integral", () => {
    const found = integrate(integral(sq("x"), x, 0, 3));
    expect(toDebugString(found.value!)).toBe("9");
    expect(found.constant).toBeUndefined();
  });
});

describe("evaluating a written integral", () => {
  const definite = integral(sq("x"), x, 0, "a");

  test.each<[string, Node, Scope, number]>([
    ["with numbers for bounds", integral(sq("x"), x, 0, 3), {}, 9],
    ["with a bound from the scope", definite, { a: 3 }, 9],
  ])("evaluateFloat, %s", (_, node, scope, expected) => {
    expect(evaluateFloat(node, scope)).toBeCloseTo(expected, 12);
  });

  test("compileFloat, with the bound as the variable", () => {
    const f = compileFloat(definite, {}, "a");
    expect(f(3)).toBeCloseTo(9, 12);
    expect(f(1)).toBeCloseTo(1 / 3, 12);
  });

  const t = symbol("t");
  test.each<[string, Node, [number, number][]]>([
    [
      "a polynomial",
      sq("t"),
      [
        [3, 9],
        [-3, -9],
        [0, 0],
        [0.5, 1 / 24],
      ],
    ],
    [
      "a trig function",
      bare(cos, "t"),
      [
        [Math.PI / 2, 1],
        [-Math.PI / 2, -1],
      ],
    ],
    [
      "a break between the bounds, which diverges",
      divide(1, sq("t")),
      [
        [-1, NaN],
        [1, NaN],
      ],
    ],
    [
      "no antiderivative, estimated",
      power(e, sq("t")),
      [
        [1, 1.4626517459071817],
        [-1, -1.4626517459071817],
      ],
    ],
  ])("compileFloat, ∫₀ˣ of %s", (_, body, cases) => {
    const f = compileFloat(integral(body, t, 0, "x"), {}, "x");
    for (const [at, expected] of cases) {
      if (Number.isNaN(expected)) expect(f(at)).toBeNaN();
      else expect(f(at)).toBeCloseTo(expected, 9);
    }
  });

  test("compileFloat, Γ: an outer variable in an integrand out to ∞", () => {
    const body = multiply(power(t, subtract("x", 1)), power(e, negate(t)));
    const f = compileFloat(integral(body, t, 0, infinity), {}, "x");
    expect(f(5)).toBeCloseTo(24, 7);
    expect(f(0.5)).toBeCloseTo(Math.sqrt(Math.PI), 7);
    expect(f(-1)).toBeNaN();
  });

  test("compileFloat, ∫₀ˣ sin(t²) dt, far out, where it waves many times", () => {
    // An integrand gets only so much time in all, which a slow machine can
    // run out of here. With the clock stopped, it never does.
    const clock = vi.spyOn(Date, "now").mockReturnValue(0);
    onTestFinished(() => clock.mockRestore());
    const f = compileFloat(integral(bare(sin, sq(t)), t, 0, "x"), {}, "x");
    // Near ∞ it's about √(π/8) − cos(x²)/(2x), to within about 1/x³.
    const fresnel = (at: number) =>
      Math.sqrt(Math.PI / 8) - Math.cos(at * at) / (2 * at);
    for (const at of [100, 300]) {
      expect(f(at)).toBeCloseTo(fresnel(at), 5);
      expect(f(-at)).toBeCloseTo(-fresnel(at), 5);
    }
  });

  test("compileFloat, ∫₁² t^(−x) dt, where x = 1 makes it ln", () => {
    const f = compileFloat(integral(power(t, negate("x")), t, 1, 2), {}, "x");
    expect(f(1)).toBeCloseTo(Math.LN2, 9);
    expect(f(2)).toBeCloseTo(0.5, 9);
  });

  test("compileFloat, erf: from −∞, with no antiderivative", () => {
    const body = power(e, negate(sq(t)));
    const f = compileFloat(integral(body, t, negate(infinity), "x"), {}, "x");
    expect(f(0)).toBeCloseTo(Math.sqrt(Math.PI) / 2, 9);
    expect(f(1)).toBeCloseTo(1.633051058265185, 9);
    expect(f(-30)).toBeCloseTo(0, 9);
  });

  test("compileFloat, a function defined by an integral", () => {
    // g(x) = ∫₀ˣ f(x) dx, where the integrand's x is its own.
    const scope: Scope = {
      f: lambda([x], sq(x)),
      g: lambda([x], integral(call(symbol("f"), x), x, 0, x)),
    };
    const g = compileFloat(call(symbol("g"), x), scope, "x");
    expect(g(3)).toBeCloseTo(9, 12);
    expect(g(-3)).toBeCloseTo(-9, 12);
  });

  test("integrate, at a parameter's value where the antiderivative has none", () => {
    // sin(xy)/x has no value at x = 0, where cos(xy) is 1.
    const node = integral(bare(cos, multiply("x", y)), y, 0, divide(pi, 2));
    const found = integrate(node, { scope: { x: 0 } });
    expect(toDebugString(found.value!)).toBe("π / 2");
  });

  test.each<[string, Node, [number, number][]]>([
    [
      "cos(xy), its antiderivative without a value at x = 0",
      bare(cos, multiply("x", "y")),
      [-2, 0, 0.3, 1, 7].map((at) => [
        at,
        at === 0
          ? 1 + Math.PI / 4
          : (Math.sin((at * Math.PI) / 4) + Math.sin(at)) / at,
      ]),
    ],
    [
      "1/(y − x), with a break that moves with x",
      divide(1, subtract("y", "x")),
      [
        [3, Math.log(3 - Math.PI / 4) - Math.log(4)],
        [0.5, NaN],
      ],
    ],
    [
      "√x · y, with no value at all for x < 0",
      multiply(sqrt("x"), "y"),
      [
        [4, (Math.PI / 4) ** 2 - 1],
        [-1, NaN],
      ],
    ],
  ])("compileFloat, ∫₋₁^(π/4) of %s dy", (_, body, cases) => {
    const node = integral(body, y, -1, divide(pi, 4));
    const f = compileFloat(node, {}, "x");
    for (const [at, expected] of cases) {
      if (Number.isNaN(expected)) expect(f(at)).toBeNaN();
      else expect(f(at)).toBeCloseTo(expected, 9);
    }
  });

  test("evaluateExact", () => {
    const value = evaluateExact(integral(sq("x"), x, 0, 1));
    expect(toDebugString(value!)).toBe("1/3");
  });

  test.each<[string, Node, string[]]>([
    ["a definite integral has a value", integral(sq("x"), x, 0, 1), []],
    ["an indefinite one doesn't", integral(sq("x"), x), ["notANumber"]],
    [
      "nor does one that diverges",
      integral(divide(1, "x"), x, 1, infinity),
      ["notANumber"],
    ],
  ])("evaluationProblems: %s", (_, node, kinds) => {
    expect(evaluationProblems(node).map((p) => p.kind)).toEqual(kinds);
  });
});

describe("integralBetween, for compileFloat", () => {
  const t = symbol("t");

  test.each<[string, Node, [number, number, number | undefined][]]>([
    [
      "t² anywhere",
      sq("t"),
      [
        [0, 3, 9],
        [0, 3000, 9e9],
        [-3000, 0, 9e9],
      ],
    ],
    [
      "1/t², up to its break at 0",
      divide(1, sq("t")),
      [
        [1, 2, 0.5],
        [-1, 1, NaN],
        [0, 1, NaN],
        [5000, 10000, 1e-4],
      ],
    ],
    [
      "sec² t, between its endless breaks",
      sq(bare(sec, "t")),
      [
        [0, 1, Math.tan(1)],
        [1000 * Math.PI, 1000 * Math.PI + 1, Math.tan(1)],
        [0, 2, NaN],
        [5000, 5004, NaN],
        [1e6, 1e6 + 4, NaN],
        [1e9, 1e9 + 4, NaN],
      ],
    ],
    [
      "√t, from its edge, where it doesn't run off",
      sqrt(symbol("t")),
      [
        [1, 4, 14 / 3],
        [0, 1, 2 / 3],
        [4, 0, -16 / 3],
        [0, -1, NaN],
        [-1, 1, NaN],
      ],
    ],
    [
      "1/√t, which runs off at its edge though its integral doesn't",
      divide(1, sqrt(symbol("t"))),
      [[0, 4, 4]],
    ],
    [
      "|t|/t, with no antiderivative, numerically across its jump",
      divide(abs("t"), "t"),
      [
        [-1, 2, 1],
        [2, -1, -1],
        [1, 2, 1],
      ],
    ],
    ["t² to ∞, which diverges", sq("t"), [[0, Infinity, NaN]]],
  ])("%s", (_, body, cases) => {
    const between = integralBetween(body, t, {})!;
    expect(between).toBeDefined();
    for (const [a, b, expected] of cases) {
      const value = between(a, b);
      if (expected === undefined) expect(value).toBeUndefined();
      else if (Number.isNaN(expected)) expect(value).toBeNaN();
      else expect(value! / expected).toBeCloseTo(1, 9);
    }
  });
});
