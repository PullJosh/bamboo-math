import {
  add,
  integer,
  multiply,
  power,
  subtract,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { minus, polynomialOf, squareRootOf } from "./polynomial.js";

const x = symbol("x");
const y = symbol("y");

describe("squareRootOf", () => {
  test.each<[string, Node]>([
    ["x", x],
    ["2x − 3y", subtract(multiply(2, x), multiply(3, y))],
    ["x² + y² − 1", subtract(add(power(x, 2), power(y, 2)), 1)],
    ["y − x³", subtract(y, power(x, 3))],
    ["x² + xy + y + 5", add(power(x, 2), multiply(x, y), y, 5)],
  ])("undoes the square of %s, up to its sign", (_, node) => {
    const root = squareRootOf(polynomialOf(power(node, 2)))!;
    const own = polynomialOf(node);
    const isSame =
      minus(root, own).length === 0 ||
      minus(root, polynomialOf(multiply(-1, node))).length === 0;
    expect(isSame).toBe(true);
  });

  test.each<[string, Node]>([
    ["0", integer(0)],
    ["x² + y²", add(power(x, 2), power(y, 2))],
    ["x² + 2x + 2", add(power(x, 2), multiply(2, x), 2)],
    ["x² + x³", add(power(x, 2), power(x, 3))],
    ["−x²", multiply(-1, power(x, 2))],
    ["2x²", multiply(2, power(x, 2))],
    ["x⁴ + y", add(power(x, 4), y)],
  ])("nothing for %s", (_, node) => {
    expect(squareRootOf(polynomialOf(node))).toBeUndefined();
  });
});
