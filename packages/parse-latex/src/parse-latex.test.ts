import { describe, expect, test } from "vitest";
import { bead, chars, fraction } from "@bamboo-math/strands";
import { parseLatex } from "./index.js";

describe("parseLatex", () => {
  test("returns the strand the LaTeX writes", () => {
    expect(parseLatex("\\frac{1}{2}x")).toEqual({
      result: [
        bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
        ...chars("x"),
      ],
      issues: [],
      fragments: [],
      sourceMap: [
        expect.objectContaining({ range: { path: [], start: 0, end: 12 } }),
      ],
    });
  });

  test("honours symbols, on top of the defaults", () => {
    const { result } = parseLatex("90\\degree*2\\times3", {
      symbols: { "\\degree": "°", "*": "⋅" },
    });
    expect(result).toEqual(chars("90°⋅2×3"));
  });

  test("an issue's range counts characters of the text", () => {
    const latex = "x  +  \\text{hi}";
    const { issues } = parseLatex(latex);
    expect(issues).toEqual([
      { kind: "unsupported", range: { path: [], start: 6, end: 11 } },
    ]);
    expect(latex.slice(6, 11)).toBe("\\text");
  });

  test("a range leaves out the whitespace and comments around it", () => {
    const { issues } = parseLatex("\\sqrt  % a comment");
    expect(issues).toEqual([
      { kind: "missingOperand", range: { path: [], start: 0, end: 5 } },
    ]);
  });

  test("an empty text's issue is at 0", () => {
    expect(parseLatex("").issues).toEqual([
      { kind: "empty", range: { path: [], start: 0, end: 0 } },
    ]);
  });

  test("fragments' ranges count characters of the text", () => {
    const { result, fragments } = parseLatex("\\alpha }");
    expect(result).toBeUndefined();
    expect(fragments).toEqual([
      { result: chars("α"), range: { path: [], start: 0, end: 6 } },
    ]);
  });

  test("the source map's ranges count characters of the text", () => {
    const latex = " \\sqrt { x } ";
    const { sourceMap } = parseLatex(latex);
    const ranges = (entries: typeof sourceMap): unknown[] =>
      entries.map((entry) => ({
        range: entry.range,
        ...(entry.inner && { inner: entry.inner }),
        parts: ranges(entry.parts),
      }));
    expect(ranges(sourceMap)).toEqual([
      {
        range: { path: [], start: 1, end: 12 },
        parts: [
          {
            range: { path: [], start: 9, end: 10 },
            parts: [],
          },
        ],
      },
    ]);
  });

  test.each([
    ["letters", "x".repeat(6_000)],
    ["a sum", "x+".repeat(3_000) + "x"],
  ])("reads long LaTeX: %s", (_name, latex) => {
    const { result, issues, sourceMap } = parseLatex(latex);
    expect(issues).toEqual([]);
    expect(result).toHaveLength(latex.length);
    expect(sourceMap[0]!.range).toEqual({
      path: [],
      start: 0,
      end: latex.length,
    });
  });
});
