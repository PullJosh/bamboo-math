import { expect, test } from "vitest";
import * as structs from "./index.js";
import {
  constants,
  divide,
  equals,
  identical,
  rational,
  withStyle,
} from "./index.js";

// A style the node's type allows, read off the node rather than named.
export const product: structs.Apply<"multiply">["style"] = { sign: "dot" };

test("a rational with a style is rational with bigints, then withStyle", () => {
  expect(
    withStyle(rational(-6n, 4n), { notation: "fraction", scale: "2" }),
  ).toEqual({
    kind: "rational",
    numerator: "-3",
    denominator: "2",
    style: { notation: "fraction", scale: "2" },
  });
});

test("a styled constant is constants.name, then withStyle", () => {
  const inverse = withStyle(constants.arcsin, { notation: "inverse" });
  expect(inverse).toEqual({
    kind: "constant",
    name: "arcsin",
    style: { notation: "inverse" },
  });
  expect(equals(inverse, constants.arcsin)).toBe(true);
  expect(identical(inverse, constants.arcsin)).toBe(false);
});

test("divide is the quotient with a fraction bar", () => {
  expect(divide("x", 2)).toEqual({
    kind: "apply",
    operator: "divide",
    args: [
      { kind: "symbol", name: "x" },
      { kind: "rational", numerator: "2", denominator: "1" },
    ],
  });
  expect("fraction" in divide).toBe(false);
});
