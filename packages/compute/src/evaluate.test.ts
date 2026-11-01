import { call, constants, type Node } from "@math-libraries/structs";
import { expect, test } from "vitest";
import { evaluate } from "./evaluate.js";

const x = () => 8;

test.each<[string, Node, number]>([
  ["log without a base is base 10", call(constants.log, 1000), 3],
  ["log's second argument is its base", call(constants.log, "x", 2), 3],
  ["a bare log with a base", call.bare(constants.log, 81, 3), 4],
  ["ln", call(constants.ln, constants.e), 1],
])("%s", (_, node, expected) => {
  expect(evaluate(node, x)).toBeCloseTo(expected, 12);
});
