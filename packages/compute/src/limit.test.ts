import {
  abs,
  sign,
  add,
  call,
  constants,
  derivative,
  divide,
  fraction,
  integer,
  limit,
  multiply,
  negate,
  power,
  root,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  type Node,
  type NodeLike,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import {
  compileFloat,
  evaluateExact,
  evaluateFloat,
  evaluationProblems,
  findLimit,
  type LimitProblem,
} from "./index.js";
import { provenInfinite } from "./limit.js";
import type { Scope } from "./scope.js";

const { sin, cos, ln, exp, arctan, tan, e, infinity } = constants;
const { sinh, cosh, tanh, sech, csch, coth } = constants;
const x = symbol("x");
const minusInfinity = negate(infinity);
const recip = (n: NodeLike) => divide(1, n);

/** The limit's value as text (≈ if estimated), or its problem's kind. */
function limitText(
  node: Node,
  point: NodeLike,
  side?: "left" | "right",
  scope: Scope = {},
): string {
  const found = findLimit(node, "x", point, { side, scope });
  if (!found.value) return `(${found.problem.kind})`;
  // An estimate is marked, so a case can't pass by numbers alone.
  const mark = found.value.kind === "approximate" ? "≈" : "";
  return mark + toDebugString(found.value);
}

describe("findLimit", () => {
  test.each<[string, Node, NodeLike, "left" | "right" | undefined, string]>([
    ["by putting the point in", power("x", 2), 2, undefined, "4"],
    [
      "a hole, by cancelling",
      divide(subtract(power("x", 2), 1), subtract("x", 1)),
      1,
      undefined,
      "2",
    ],
    ["sin x / x", divide(call.bare(sin, "x"), "x"), 0, undefined, "1"],
    [
      "L'Hôpital twice",
      divide(subtract(1, call.bare(cos, "x")), power("x", 2)),
      0,
      undefined,
      "1/2",
    ],
    ["(eˣ − 1)/x", divide(subtract(power(e, "x"), 1), "x"), 0, undefined, "1"],
    ["0 · ∞", multiply.implicit("x", call.bare(ln, "x")), 0, "right", "0"],
    ["0⁰", power("x", "x"), 0, "right", "1"],
    ["1^∞", power(add(1, recip("x")), "x"), infinity, undefined, "e"],
    ["1/x at ∞", recip("x"), infinity, undefined, "0"],
    // Powers follow realPower: a negative base to an exponent with an odd
    // denominator is real, and to any other fraction isn't.
    [
      "a cube root as a power, at −∞",
      power("x", fraction(1, 3)),
      minusInfinity,
      undefined,
      "-∞",
    ],
    [
      "an even power of a cube root, below 0",
      power("x", fraction(-2, 3)),
      0,
      undefined,
      "∞",
    ],
    [
      "a square root as a power, at 0 from the left",
      power("x", fraction(-1, 2)),
      0,
      "left",
      "(noValue)",
    ],
    [
      "a root that isn't whole, at 0 from the left",
      root("x", fraction(5, 2)),
      0,
      "left",
      "(noValue)",
    ],
    ["a root whose index varies, as a power", root(2, "x"), 0, "right", "∞"],
    [
      "a rational function at ∞",
      divide(
        add(multiply.implicit(3, power("x", 2)), 1),
        subtract(multiply.implicit(2, power("x", 2)), "x"),
      ),
      infinity,
      undefined,
      "3/2",
    ],
    [
      "at −∞",
      divide(
        add(multiply.implicit(3, power("x", 2)), 1),
        subtract(multiply.implicit(2, power("x", 2)), "x"),
      ),
      minusInfinity,
      undefined,
      "3/2",
    ],
    [
      "eˣ beats x²",
      divide(power(e, "x"), power("x", 2)),
      infinity,
      undefined,
      "∞",
    ],
    ["x beats ln x", divide(call.bare(ln, "x"), "x"), infinity, undefined, "0"],
    ["eˣ at −∞", power(e, "x"), minusInfinity, undefined, "0"],
    ["arctan at ∞", call.bare(arctan, "x"), infinity, undefined, "π / 2"],
    ["sinh at −∞", call.bare(sinh, "x"), minusInfinity, undefined, "-∞"],
    ["cosh at −∞", call.bare(cosh, "x"), minusInfinity, undefined, "∞"],
    ["tanh at ∞", call.bare(tanh, "x"), infinity, undefined, "1"],
    ["tanh at −∞", call.bare(tanh, "x"), minusInfinity, undefined, "-1"],
    ["sech at ∞", call.bare(sech, "x"), infinity, undefined, "0"],
    ["cosh at 0", call.bare(cosh, "x"), 0, undefined, "1"],
    ["csch at 0 from the right", call.bare(csch, "x"), 0, "right", "∞"],
    ["coth at 0 from the left", call.bare(coth, "x"), 0, "left", "-∞"],
    ["coth at ∞", call.bare(coth, "x"), infinity, undefined, "1"],
    [
      "bounded over growing",
      divide(call.bare(sin, "x"), "x"),
      infinity,
      undefined,
      "0",
    ],
    [
      "bounded times shrinking",
      multiply.implicit("x", call(sin, recip("x"))),
      0,
      undefined,
      "0",
    ],
    ["a pole on both sides", recip(power("x", 2)), 0, undefined, "∞"],
    ["a pole from the right", recip("x"), 0, "right", "∞"],
    ["a pole from the left", recip("x"), 0, "left", "-∞"],
    ["ln at 0", call.bare(ln, "x"), 0, "right", "-∞"],
    [
      "tan at π/2 from the left",
      call.bare(tan, "x"),
      divide(constants.pi, 2),
      "left",
      "∞",
    ],
    [
      "tan at a pole far out, from the left",
      call.bare(tan, "x"),
      divide(multiply(636619773, constants.pi), 2),
      "left",
      "∞",
    ],
    [
      "tan at a pole far out, from the right",
      call.bare(tan, "x"),
      divide(multiply(636619773, constants.pi), 2),
      "right",
      "-∞",
    ],
    ["an edge, from inside", sqrt("x"), 0, "right", "0"],
    [
      "arcsin at its edge, from inside",
      call.bare(constants.arcsin, "x"),
      1,
      "left",
      "arcsin(1)",
    ],
    [
      "arcsin past its edge",
      call.bare(constants.arcsin, "x"),
      1,
      "right",
      "(noValue)",
    ],
    ["e^x at a point", call(exp, "x"), 0, undefined, "1"],
    ["sides that differ", recip("x"), 0, undefined, "(sidesDiffer)"],
    ["a jump", divide(abs("x"), "x"), 0, undefined, "(sidesDiffer)"],
    ["a sign at 0", sign("x"), 0, undefined, "(sidesDiffer)"],
    ["a sign from the left", sign("x"), 0, "left", "-1"],
    ["a sign away from 0", sign("x"), 2, undefined, "1"],
    ["a sign at ∞", sign("x"), infinity, undefined, "1"],
    ["no value on one side", sqrt("x"), 0, undefined, "(noValue)"],
    ["no value nearby", sqrt("x"), -1, undefined, "(noValue)"],
    ["oscillating", call(sin, recip("x")), 0, "right", "(oscillates)"],
    [
      "oscillating at ∞",
      call.bare(sin, "x"),
      infinity,
      undefined,
      "(oscillates)",
    ],
    [
      "a quotient with a limit, though its derivatives' oscillates",
      divide(add("x", call(sin, "x")), "x"),
      infinity,
      undefined,
      "≈1",
    ],
  ])("%s", (_, node, point, side, expected) => {
    expect(limitText(node, point, side)).toBe(expected);
  });

  test("sides that differ say what each is", () => {
    expect(findLimit(divide(abs("x"), "x"), "x", 0).problem).toEqual({
      kind: "sidesDiffer",
      left: findLimit(divide(abs("x"), "x"), "x", 0, { side: "left" }).value!,
      right: findLimit(divide(abs("x"), "x"), "x", 0, { side: "right" }).value!,
    } satisfies LimitProblem);
  });

  test("each side of a jump, exactly", () => {
    const jump = divide(abs("x"), "x");
    expect(limitText(jump, 0, "left")).toBe("-1");
    expect(limitText(jump, 0, "right")).toBe("1");
  });

  test("no value on one side says which", () => {
    expect(findLimit(sqrt("x"), "x", 0).problem).toEqual({
      kind: "noValue",
      side: "left",
    });
  });

  test("a point and symbols from the scope", () => {
    const node = divide(
      subtract(power("x", 2), power("a", 2)),
      subtract("x", "a"),
    );
    expect(limitText(node, "a", undefined, { a: 3 })).toBe("6");
  });

  test("what the rules can't find, estimated numerically", () => {
    // ∞ − ∞, which the rules leave alone.
    const node = subtract(sqrt(add(power("x", 2), "x")), "x");
    const found = findLimit(node, "x", infinity);
    expect(found.value?.kind).toBe("approximate");
    expect(evaluateFloat(found.value!)).toBeCloseTo(0.5, 6);
  });

  test("a written limit", () => {
    const written = limit(divide(call.bare(sin, "x"), "x"), "x", 0);
    expect(toDebugString(findLimit(written).value!)).toBe("1");
  });
});

describe("evaluating a written limit", () => {
  const written = limit(divide(call.bare(sin, "t"), "t"), "t", 0);

  test("in floating point", () => {
    expect(evaluateFloat(add(written, 1))).toBe(2);
  });

  test("exactly", () => {
    expect(toDebugString(evaluateExact(written)!)).toBe("1");
  });

  test("with its point from a compiled variable", () => {
    // lim_{t→x} t² is x².
    const f = compileFloat(limit(power("t", 2), "t", "x"), {}, "x");
    expect([1, 2, 3].map(f)).toEqual([1, 4, 9]);
  });

  test("with no limit has no value", () => {
    const none = limit(recip("t"), "t", 0);
    expect(evaluateFloat(none)).toBeNaN();
    expect(evaluationProblems(none)).toEqual([
      { kind: "notANumber", node: none },
    ]);
  });

  test("differentiated, as a constant when it doesn't depend on x", () => {
    expect(evaluateFloat(derivative(add(written, x), "x"))).toBe(1);
  });
});

describe("provenInfinite", () => {
  test("a limit the rules find to be ±∞", () => {
    expect(provenInfinite(recip("x"), "x", integer(0), "left")).toBe(true);
    expect(provenInfinite(root(2, "x"), "x", integer(0), "right")).toBe(true);
  });

  test("a finite limit", () => {
    expect(provenInfinite(root(2, "x"), "x", integer(0), "left")).toBe(false);
  });

  test("not a limit the rules can't settle, though values nearby grow", () => {
    // 1/(eˣ − 1 − x) does run to ∞ at 0, but the rules can't tell the sign
    // the bottom approaches 0 from.
    const node = recip(subtract(subtract(power(e, "x"), 1), "x"));
    expect(provenInfinite(node, "x", integer(0), "right")).toBe(false);
  });
});
