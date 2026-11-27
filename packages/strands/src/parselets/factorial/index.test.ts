import { describe, expect, test } from "vitest";
import {
  add,
  factorial,
  integer,
  multiply,
  negate,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { parseStructs } from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Factorials (#155), through `parseStructs`. Expected structs are written by
// hand from #150's mappings.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

describe("factorials", () => {
  test.each<[string, Node]>([
    ["3!", factorial(integer(3))],
    ["2n!", multiply.implicit(integer(2), factorial(symbol("n")))],
    ["-3!", negate(factorial(integer(3)))],
    ["n!+1", add(factorial(symbol("n")), integer(1))],
    ["3!!", factorial(factorial(integer(3)))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });
});
