import { describe, expect, test } from "vitest";
import {
  add,
  finiteSet,
  grouped,
  integer,
  symbol,
  tuple,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { parseStructs, type PathStep } from "../../index.js";
import { finiteSetParselet } from "./index.js";
import { chars } from "../../chars.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Braces as finite sets (#158), through `parseStructs`. Expected structs are
// written by hand from #150's mappings.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

const x = symbol("x");

const a = symbol("a");

const b = symbol("b");

describe("finite sets", () => {
  test.each<[string, Node]>([
    ["{}", finiteSet()],
    ["{x}", finiteSet(x)],
    ["{x+1}", finiteSet(add(x, integer(1)))],
    ["{1,2}", finiteSet(integer(1), integer(2))],
    ["{a,b,x}", finiteSet(a, b, x)],
    ["{(1,2)}", finiteSet(tuple(integer(1), integer(2)))],
    ["{1,2}+1", add(finiteSet(integer(1), integer(2)), integer(1))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  describe("without the finite-set parselet, braces are curly grouping", () => {
    const withoutSets = defaultGrammarParselets.filter(
      (parselet) => parselet !== finiteSetParselet,
    );
    const parse = (text: string) => parseStructs(chars(text), withoutSets, {});

    test.each<[string, Node]>([
      ["{x}", grouped(x, "curly")],
      [
        "{1,2}",
        withStyle(tuple(integer(1), integer(2)), { brackets: "curly" }),
      ],
      ["{a,b,x}", withStyle(tuple(a, b, x), { brackets: "curly" })],
    ])("%s", (text, expected) => {
      expect(parse(text).result).toEqual(expected);
    });

    test("{} is empty", () => {
      expect(parse("{}").issues).toEqual([
        { kind: "empty", range: range([], 0, 2) },
      ]);
    });
  });
});
