import { describe, expect, test } from "vitest";
import {
  add,
  integer,
  multiply,
  root,
  sqrt,
  symbol,
  type Node,
} from "@math-libraries/structs";
import {
  bead,
  parseStructs,
  radical,
  type PathStep,
  type Position,
  type Strand,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Radical beads (#156), through `parseStructs`. Expected structs are written by
// hand from #150's mappings.

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

// Beads with slots, and decimals (#156), through `parseStructs`. Expected
// structs are written by hand from #150's mappings.

const parsed = (strand: Strand) =>
  parseStructs(strand, defaultGrammarParselets, {});

const x = symbol("x");

/** A radical bead with the text of its radicand, and of its index if any. */
const rad = (radicand: string, index?: string) =>
  bead(
    radical,
    {},
    {
      radicand: chars(radicand),
      ...(index !== undefined && { index: chars(index) }),
    },
  );

describe("radicals", () => {
  test.each<[string, Strand, Node]>([
    ["√x", [rad("x")], sqrt(x)],
    ["√x, as a root of index 2", [rad("x")], root(x, integer(2))],
    ["²√x, with its index written", [rad("x", "2")], sqrt.showIndex(x)],
    ["∛x", [rad("x", "3")], root(x, integer(3))],
    ["the nth root of x", [rad("x", "n")], root(x, symbol("n"))],
    ["√(x+1)", [rad("x+1")], sqrt(add(x, integer(1)))],
    [
      "2×√2",
      [...chars("2×"), rad("2")],
      multiply.times(integer(2), sqrt(integer(2))),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parsed(strand).result).toEqual(expected);
  });

  test("a square root's 2, written nowhere, is from the radical bead", () => {
    const { rangeAt } = parsed([...chars("1+"), rad("x")]);
    expect(rangeAt(["args", 1, "args", 1])).toEqual(range([], 2, 3));
  });

  test("a square root's 2, written nowhere, isn't among the nodes", () => {
    const paths = parsed([...chars("1+"), rad("x")])
      .nodes()
      .map((n) => n.path);
    expect(paths).toEqual([
      [],
      ["args", 0],
      ["args", 1],
      ["args", 1, "args", 0],
    ]);
  });

  test("a written 2 has its own range", () => {
    const { rangeAt } = parsed([...chars("1+"), rad("x", "2")]);
    expect(rangeAt(["args", 1, "args", 1])).toEqual(
      range([{ bead: 2, slot: "index" }], 0, 1),
    );
  });

  test.each<Position>([
    { path: [], gap: 2 },
    { path: [], gap: 3 },
  ])("around %j is the square root, not its 2", (position) => {
    expect(
      parsed([...chars("1+"), rad("x")]).nodeAround(position)?.path,
    ).toEqual(["args", 1]);
  });

  test("an index that doesn't parse doesn't make a square root", () => {
    expect(parsed([rad("x", "3+")]).result).toBeUndefined();
  });
});
