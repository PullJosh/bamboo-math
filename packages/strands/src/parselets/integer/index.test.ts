import { describe, expect, test } from "vitest";
import { integer, type Node } from "@math-libraries/structs";
import { parseStructs } from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Integers (#155), through `parseStructs`. Expected structs are written by hand
// from #150's mappings.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

describe("integers", () => {
  test.each<[string, Node]>([
    ["7", integer(7)],
    ["2026", integer(2026)],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });
});
