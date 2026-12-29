import {
  chain,
  ge,
  integer,
  lt,
  multiply,
  negate,
  piecewise,
  symbol,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import {
  bead,
  parseStructs,
  piecewise as piecewiseBead,
  type PathStep,
  type Strand,
} from "../../index.js";
import { chars } from "../../chars.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

const cases = (
  rows: [value: string, condition: string][],
  otherwise: string | null = null,
  separator: "if" | "," | ";" | "space" = "if",
) =>
  bead(
    piecewiseBead,
    { separator },
    {
      cases: rows.map(([value, condition]) => ({
        value: chars(value),
        condition: chars(condition),
      })),
      otherwise: otherwise === null ? null : chars(otherwise),
    },
  );
const parseBeads = (strand: Strand) =>
  parseStructs(strand, defaultGrammarParselets, {});

describe("piecewise values", () => {
  test("cases with conditions", () => {
    const parsed = parseBeads([
      ...chars("2"),
      cases([
        ["−x", "x<0"],
        ["x", "x≥0"],
      ]),
    ]);
    expect(parsed.result).toEqual(
      multiply.implicit(
        2,
        piecewise([
          [negate("x"), lt("x", 0)],
          ["x", ge("x", 0)],
        ]),
      ),
    );
    expect(parsed.rangeAt(["args", 1, "cases", 1, "condition"])).toEqual(
      range([{ bead: 1, array: "cases", item: 1, slot: "condition" }], 0, 3),
    );
  });

  test("an otherwise", () => {
    const parsed = parseBeads([cases([["1", "0<x<2"]], "y")]);
    expect(parsed.result).toEqual(
      piecewise([[1, chain(0, "lt", "x", "lt", 2)]], "y"),
    );
    expect(parsed.rangeAt(["otherwise"])).toEqual(
      range([{ bead: 0, slot: "otherwise" }], 0, 1),
    );
  });

  test.each([
    [",", "comma"],
    [";", "semicolon"],
    ["space", "space"],
  ] as const)("the separator %s is kept as a style", (separator, style) => {
    expect(parseBeads([cases([["1", "x<0"]], null, separator)]).result).toEqual(
      piecewise([[integer(1), lt(symbol("x"), 0)]], undefined, {
        separator: style,
      }),
    );
  });

  test("a condition that isn't one is an issue", () => {
    const { result, issues } = parseBeads([
      cases([
        ["1", "x<0"],
        ["2", "x"],
      ]),
    ]);
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "notACondition", range: range([], 0, 1) }]);
  });

  test.each([
    ["value", cases([["", "x<0"]])],
    ["condition", cases([["1", ""]])],
    ["otherwise", cases([["1", "x<0"]], "")],
  ])("an empty %s is only a placeholder's issue", (_, strand) => {
    const { result, issues } = parseBeads([strand]);
    expect(result).toBeUndefined();
    expect(issues.map(({ kind }) => kind)).toEqual(["empty"]);
  });
});
