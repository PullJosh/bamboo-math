import {
  abs,
  add,
  call,
  constants,
  divide,
  multiply,
  negate,
  power,
  sqrt,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { continuousValue } from "./continuity.js";

const { sin, cos, tan, ln, e } = constants;

describe("continuousValue", () => {
  test.each<[string, Node, number, number]>([
    ["cos(xt), with x given", call.bare(cos, multiply("x", "t")), 0, 1],
    ["√t at its edge", sqrt("t"), 0, 0],
    ["|t| at its corner", abs("t"), 0, 0],
    ["e^(−t²)", power(e, negate(power("t", 2))), 1, Math.exp(-1)],
    ["sin t / (1 + t)", divide(call.bare(sin, "t"), add(1, "t")), 0, 0],
    ["ln t, away from 0", call.bare(ln, "t"), 1, 0],
  ])("%s", (_, node, at, expected) => {
    expect(continuousValue(node, "t", at, { x: 2 })).toBeCloseTo(expected, 12);
  });

  test.each<[string, Node, number]>([
    ["1/t, at its pole", divide(1, "t"), 0],
    [
      "1/t, near enough its pole that floats could hide it",
      divide(1, "t"),
      1e-10,
    ],
    ["tan, at a pole", call.bare(tan, "t"), Math.PI / 2],
    ["ln, at 0", call.bare(ln, "t"), 0],
    ["0⁰", power("t", "t"), 0],
    ["something huge", power(e, "t"), 100],
    ["a variable not given", multiply("y", "t"), 1],
  ])("nothing for %s", (_, node, at) => {
    expect(continuousValue(node, "t", at, { x: 2 })).toBeUndefined();
  });
});
