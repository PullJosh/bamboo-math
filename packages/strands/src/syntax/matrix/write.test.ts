import {
  add,
  fraction,
  matrix,
  multiply,
  symbol,
  vector,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { bead } from "../../bead-type.js";
import { matrix as matrixBead } from "../../bead-types.js";
import { chars } from "../../chars.js";
import { expectReadsBackExactly, written } from "../../fixtures/written.js";

const x = symbol("x");

// A matrix bead is written here as `[a,b;c,d]`.
describe("writing matrices and vectors", () => {
  test.each<[string, Node, string]>([
    [
      "a matrix",
      matrix([
        [1, x],
        [add(x, 1), fraction(1, 2)],
      ]),
      "[1,x;x+1,[1/2]]",
    ],
    ["round brackets, lost", matrix([[1, 2]], { brackets: "round" }), "[1,2]"],
    ["a row vector", vector([1, 2, 3], "row"), "[1,2,3]"],
    ["a column vector", vector([1, 2, 3]), "[1;2;3]"],
    ["a matrix in a product", multiply(2, matrix([[1], [x]])), "2·[1;x]"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test("a matrix reads back exactly as written", () => {
    expectReadsBackExactly([
      bead(
        matrixBead,
        {},
        {
          cells: [
            [{ entry: chars("1") }, { entry: chars("x") }],
            [{ entry: chars("2x") }, { entry: chars("−3") }],
          ],
        },
      ),
    ]);
  });
});
