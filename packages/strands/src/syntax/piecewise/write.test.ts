import {
  gt,
  lt,
  multiply,
  negate,
  piecewise,
  power,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { bead } from "../../bead-type.js";
import { piecewise as piecewiseBead } from "../../bead-types.js";
import { chars } from "../../chars.js";
import { expectReadsBackExactly, written } from "../../fixtures/written.js";

const step = piecewise([[1, gt("x", 0)]], 0);

describe("writing piecewise values", () => {
  test.each<[string, Node, string]>([
    [
      "cases",
      piecewise([
        [negate("x"), lt("x", 0)],
        ["x", gt("x", 0)],
      ]),
      "{−x if x<0;x if x>0}",
    ],
    ["an otherwise", step, "{1 if x>0;0 otherwise}"],
    [
      "a separator",
      piecewise([[1, gt("x", 0)]], 0, { separator: "comma" }),
      "{1 , x>0;0 otherwise}",
    ],
    ["a number times one", multiply(2, step), "2{1 if x>0;0 otherwise}"],
    ["a power of one", power(step, 2), "{1 if x>0;0 otherwise}^{2}"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test.each(["if", ",", ";", "space"] as const)(
    "reads back exactly as written, with %s",
    (separator) => {
      for (const otherwise of [null, chars("0")]) {
        expectReadsBackExactly([
          ...chars("2"),
          bead(
            piecewiseBead,
            { separator },
            {
              cases: ["x<0", "x>1"].map((condition) => ({
                value: chars("x"),
                condition: chars(condition),
              })),
              otherwise,
            },
          ),
        ]);
      }
    },
  );
});
