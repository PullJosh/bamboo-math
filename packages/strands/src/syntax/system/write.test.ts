import {
  add,
  eq,
  gt,
  lt,
  symbol,
  system,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { bead } from "../../bead-type.js";
import { system as systemBead } from "../../bead-types.js";
import { chars } from "../../chars.js";
import { expectReadsBackExactly, written } from "../../fixtures/written.js";

const x = symbol("x");
const y = symbol("y");

describe("writing systems", () => {
  test.each<[string, Node, string]>([
    ["two inequalities", system(gt(x, 0), lt(y, x)), "{x>0;y<x}"],
    ["two equations", system(eq(add(x, y), 2), eq(x, y)), "{x+y=2;x=y}"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test("reads back exactly as written", () => {
    expectReadsBackExactly([
      bead(
        systemBead,
        {},
        {
          equations: ["x+y=2", "x<y"].map((line) => ({
            equation: chars(line),
          })),
        },
      ),
    ]);
  });
});
