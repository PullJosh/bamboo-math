import { bead, chars, subsup } from "@bamboo-math/strands";
import { describe, expect, test } from "vitest";
import { parsePlainText } from "./index.js";

describe("parsePlainText", () => {
  test("returns the strand the text writes, with ranges in the text", () => {
    const text = " x ^ 2 ";
    expect(parsePlainText(text)).toMatchObject({
      result: [...chars("x"), bead(subsup, {}, { sup: chars("2") })],
      issues: [],
      fragments: [],
      sourceMap: [{ range: { path: [], start: 1, end: 6 } }],
    });
  });

  test("an issue's range counts characters of the text", () => {
    const { result, issues } = parsePlainText("x  +  1 /");
    expect(result).toBeUndefined();
    expect(issues[0]!.kind).toBe("missingOperand");
    expect(issues[0]!.range.end).toBeLessThanOrEqual(9);
  });

  test("an empty text's issue is at 0", () => {
    expect(parsePlainText("  ").issues).toEqual([
      { kind: "empty", range: { path: [], start: 0, end: 0 } },
    ]);
  });
});
