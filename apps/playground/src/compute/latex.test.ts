import {
  abs,
  add,
  call,
  chain,
  constants,
  decimal,
  derivative,
  divide,
  emptySet,
  eq,
  finiteSet,
  interval,
  fraction,
  functionDerivative,
  grouped,
  gt,
  integer,
  integral,
  limit,
  lt,
  mixed,
  multiply,
  negate,
  not,
  or,
  percent,
  plusMinus,
  power,
  rational,
  scientific,
  sqrt,
  subtract,
  symbol,
  root,
  setBuilder,
  sign,
  tuple,
  vector,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { toLatex } from "./latex.js";

const cases = (rows: [Node, string][]) =>
  test.each(rows)("%#: %s", (node, expected) => {
    expect(toLatex(node)).toBe(expected);
  });

describe("follows style", () => {
  describe("multiplication", () =>
    cases([
      [multiply.implicit(2, "x"), "2x"],
      [multiply.times(3, 4), String.raw`3 \times 4`],
      [multiply.dot("a", "b"), String.raw`a \cdot b`],
      // No sign is textbook form (structs ADR 0002): implicit where that
      // reads unambiguously.
      [multiply(2, "x"), "2x"],
      [multiply(2, 3), String.raw`2 \cdot 3`],
      [
        multiply(call.bare(constants.sin, "x"), "y"),
        String.raw`\sin x \cdot y`,
      ],
      // Implicit numbers would run together.
      [multiply.implicit(2, 3), String.raw`2 \cdot 3`],
    ]));

  describe("division", () =>
    cases([
      [divide.slash("x", 2), "x / 2"],
      [divide.obelus(6, 3), String.raw`6 \div 3`],
      [divide("x", 2), String.raw`\frac{x}{2}`],
    ]));

  describe("absolute value", () =>
    cases([
      [abs("x"), String.raw`\left|x\right|`],
      [abs.function("x"), String.raw`\operatorname{abs}\left(x\right)`],
    ]));

  describe("logic", () =>
    cases([
      [or(lt("x", 0), gt("x", 1)), String.raw`x < 0 \lor x > 1`],
      [
        withStyle(or(lt("x", 0), gt("x", 1)), { notation: "words" }),
        String.raw`x < 0 \text{ or } x > 1`,
      ],
      [
        withStyle(not(eq("x", 0)), { notation: "words" }),
        String.raw`\text{not } x = 0`,
      ],
    ]));

  describe("sign", () =>
    cases([[sign("x"), String.raw`\operatorname{sgn}\left(x\right)`]]));

  describe("functions", () =>
    cases([
      [call.bare(constants.sin, "x"), String.raw`\sin x`],
      [call(constants.sin, "x"), String.raw`\sin\left(x\right)`],
      [
        power.onFunction(call.bare(constants.sin, "x"), 2),
        String.raw`\sin^{2} x`,
      ],
      [
        call.bare(constants.sin, multiply.implicit(2, "x")),
        String.raw`\sin \left(2x\right)`,
      ],
      [
        call(withStyle(constants.arcsin, { notation: "inverse" }), "x"),
        String.raw`\sin^{-1}\left(x\right)`,
      ],
      [call("f", "x", "y"), String.raw`f\left(x, y\right)`],
    ]));

  describe("grouping brackets", () =>
    cases([
      [
        multiply.implicit(2, grouped(add("x", 1))),
        String.raw`2\left(x + 1\right)`,
      ],
      [grouped(add("x", 1), "square"), String.raw`\left[x + 1\right]`],
      [grouped(add("x", 1), "curly"), String.raw`\left\{x + 1\right\}`],
      [grouped("x"), String.raw`\left(x\right)`],
      [grouped(grouped("x")), String.raw`\left(\left(x\right)\right)`],
      [
        grouped(grouped("x", "square"), "curly"),
        String.raw`\left\{\left[x\right]\right\}`,
      ],
      [power(grouped(integer(-3)), 2), String.raw`\left(-3\right)^{2}`],
      [
        power(grouped(call.bare(constants.sin, "x")), 2),
        String.raw`\left(\sin x\right)^{2}`,
      ],
      [grouped(tuple(1, 2)), String.raw`\left(\left(1, 2\right)\right)`],
    ]));

  describe("a tuple's own brackets", () =>
    cases([
      [tuple(1, 2), String.raw`\left(1, 2\right)`],
      [
        withStyle(tuple(1, 2), { brackets: "square" }),
        String.raw`\left[1, 2\right]`,
      ],
      [tuple.bare(1, 2), "1, 2"],
    ]));

  describe("sets and vectors", () =>
    cases([
      [finiteSet(), String.raw`\{\}`],
      [emptySet(), String.raw`\varnothing`],
      [
        withStyle(interval("(", 0, 1, ")"), { openEnd: "outwardSquare" }),
        String.raw`\left]0, 1\right[`,
      ],
      [
        withStyle(setBuilder("x", [], [eq("x", 1)]), { separator: "colon" }),
        String.raw`\left\{x : x = 1\right\}`,
      ],
      [vector([1, 2]), String.raw`\begin{bmatrix} 1 \\ 2 \end{bmatrix}`],
      [vector([1, 2], "row"), String.raw`\begin{bmatrix} 1 & 2 \end{bmatrix}`],
    ]));

  describe("logarithm bases", () =>
    cases([
      [call(constants.log, "x"), String.raw`\log\left(x\right)`],
      [call(constants.log, "x", 2), String.raw`\log_{2}\left(x\right)`],
      [call.bare(constants.log, "x", 10), String.raw`\log_{10} x`],
    ]));

  describe("numbers", () =>
    cases([
      [integer(-7), "-7"],
      [decimal("0.50"), "0.50"],
      [fraction(2, 4), String.raw`\frac{2}{4}`],
      [rational(-1, 2), String.raw`-\frac{1}{2}`],
      [fraction(-1, 2), String.raw`\frac{-1}{2}`],
      [mixed(-1, 2, 4), String.raw`-1\tfrac{2}{4}`],
      [decimal(".5"), ".5"],
      [mixed(1, 1, 2), String.raw`1\tfrac{1}{2}`],
      [percent("12.5"), String.raw`12.5\%`],
      [scientific("1.2", 3), String.raw`1.2 \times 10^{3}`],
      [rational(1, 6), String.raw`\frac{1}{6}`],
    ]));

  describe("other nodes", () =>
    cases([
      [symbol("speed"), String.raw`\mathrm{speed}`],
      [symbol("x", 1), "x_{1}"],
      [sqrt("x"), String.raw`\sqrt{x}`],
      [sqrt.showIndex("x"), String.raw`\sqrt[2]{x}`],
      [root(8, 3), String.raw`\sqrt[3]{8}`],
      [chain(1, "lt", "x", "le", 3), String.raw`1 < x \le 3`],
      [plusMinus(3), String.raw`\pm 3`],
      [plusMinus("x", 1), String.raw`x \pm 1`],
      [plusMinus(add("x", "y"), "z"), String.raw`x + y \pm z`],
      [plusMinus("a", add("b", "c")), String.raw`a \pm \left(b + c\right)`],
    ]));
});

describe("adds the minimum parentheses", () =>
  cases([
    [subtract("a", subtract("b", "c")), String.raw`a - \left(b - c\right)`],
    [subtract(subtract("a", "b"), "c"), "a - b - c"],
    [multiply.implicit(2, add("x", 1)), String.raw`2\left(x + 1\right)`],
    [multiply.implicit(2, negate("x")), String.raw`2\left(-x\right)`],
    [add("x", rational(-3)), "x - 3"],
    [add("x", withStyle(negate("y"), { afterPlus: true })), "x + -y"],
    [add("x", grouped(rational(-3))), String.raw`x + \left(-3\right)`],
    [subtract("x", rational(-3)), String.raw`x - \left(-3\right)`],
    [negate(multiply.implicit(2, "x")), "-2x"],
    [negate(add("x", 1)), String.raw`-\left(x + 1\right)`],
    [negate(negate("x")), String.raw`-\left(-x\right)`],
    [power(rational(-3), 2), String.raw`\left(-3\right)^{2}`],
    [power(rational(1, 2), 2), String.raw`\left(\frac{1}{2}\right)^{2}`],
    [power(grouped(add("x", 1)), 2), String.raw`\left(x + 1\right)^{2}`],
    [power(add("x", 1), 2), String.raw`\left(x + 1\right)^{2}`],
    [power("x", add("n", 1)), "x^{n + 1}"],
    [
      power(call.bare(constants.sin, "x"), 2),
      String.raw`\left(\sin x\right)^{2}`,
    ],
    [multiply.implicit(3, call.bare(constants.sin, "x")), String.raw`3\sin x`],
    [
      add(multiply.implicit(2, "x"), divide("x", 2)),
      String.raw`2x + \frac{x}{2}`,
    ],
  ]));

describe("calculus", () =>
  cases([
    [derivative(power("x", 2), "x"), String.raw`\frac{d}{dx} x^{2}`],
    [derivative(add("x", 1), "x"), String.raw`\frac{d}{dx} \left(x + 1\right)`],
    [
      withStyle(derivative("y", "x", "x"), { notation: "fraction" }),
      String.raw`\frac{d^{2}y}{dx^{2}}`,
    ],
    [
      withStyle(derivative("f", "x", "y"), {
        notation: "fraction",
        partial: true,
      }),
      String.raw`\frac{\partial ^{2}f}{\partial x \partial y}`,
    ],
    [withStyle(derivative("y", "x"), { notation: "prime" }), "y'"],
    [
      withStyle(derivative("y", "t", "t"), { notation: "dot" }),
      String.raw`\ddot{y}`,
    ],
    [call(functionDerivative("f", 2), "x"), String.raw`f''\left(x\right)`],
    [
      withStyle(functionDerivative("f", 4), { notation: "parenthesizedOrder" }),
      "f^{(4)}",
    ],
    [limit(power("x", 2), "x", 2), String.raw`\lim_{x \to 2} x^{2}`],
    [
      limit(divide(1, "x"), "x", constants.infinity, "left"),
      String.raw`\lim_{x \to \infty^{-}} \frac{1}{x}`,
    ],
    [integral(power("x", 2), "x"), String.raw`\int x^{2} \,dx`],
    [
      integral(add("x", 1), "x", 0, 1),
      String.raw`\int_{0}^{1} \left(x + 1\right) \,dx`,
    ],
  ]));
