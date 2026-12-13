import {
  add,
  constants,
  eq,
  finiteSet,
  intersection,
  setDifference,
  symbol,
  union,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

const A = symbol("A");
const B = symbol("B");
const C = symbol("C");

// No parselet reads these signs yet, so these only check what's written.
describe("writing set operators", () => {
  test.each<[string, Node, string]>([
    ["a union", union(finiteSet(0), constants.integers), "{0}∪ℤ"],
    ["an intersection", intersection(A, B), "A∩B"],
    ["a difference", setDifference(A, B), "A∖B"],
    ["an intersection in a union", union(A, intersection(B, C)), "A∪B∩C"],
    ["a union in an intersection", intersection(A, union(B, C)), "A∩(B∪C)"],
    [
      "a difference of a difference",
      setDifference(A, setDifference(B, C)),
      "A∖(B∖C)",
    ],
    ["a union in a relation", eq(symbol("S"), union(A, B)), "S=A∪B"],
    ["a sum in a union", union(add(A, 1), B), "A+1∪B"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
