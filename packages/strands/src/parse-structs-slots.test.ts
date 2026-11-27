import { describe, expect, test } from "vitest";
import { visit } from "@math-libraries/structs";
import {
  bead,
  fraction,
  parseStructs,
  radical,
  subsup,
  type PathStep,
  type Position,
  type Strand,
} from "./index.js";
import { chars } from "./fixtures/index.js";
import { defaultGrammarParselets } from "./fixtures/default-grammar-parselets.js";

/** A path step into slot `slot` of the bead at `index`. */
const into = (index: number, slot: string) => ({ bead: index, slot });

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

// Slots (#156), through `parseStructs`: where in its slots each node is from,
// and issues inside slots.

const parsed = (strand: Strand) =>
  parseStructs(strand, defaultGrammarParselets, {});

/** A fraction bead with the text of its numerator and denominator. */
const over = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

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

/** A script bead with the text of its subscript and superscript, if any. */
const script = (scripts: { sub?: string; sup?: string }) =>
  bead(
    subsup,
    {},
    {
      ...(scripts.sub !== undefined && { sub: chars(scripts.sub) }),
      ...(scripts.sup !== undefined && { sup: chars(scripts.sup) }),
    },
  );

describe("source ranges in slots", () => {
  const strand = [...chars("1+"), over("x+1", "2")];

  test.each<[string, Strand]>([
    ["1 + (x+1)/2", strand],
    ["½", [over("1", "2")]],
    ["√x + ∛y", [rad("x"), ...chars("+"), rad("y", "3")]],
    ["x₁²", [...chars("x"), script({ sub: "1", sup: "2" })]],
    ["3.14 over x²", [over("3.14", "x")]],
  ])("every node in %s has a range", (_, beads) => {
    const { result, rangeAt } = parsed(beads);
    const missing: unknown[] = [];
    visit(result!, (_node, path) => {
      if (rangeAt(path) === undefined) missing.push(path);
    });
    expect(missing).toEqual([]);
  });

  test.each<[(string | number)[], ReturnType<typeof range>]>([
    [["args", 1], range([], 2, 3)],
    [["args", 1, "args", 0], range([into(2, "numerator")], 0, 3)],
    [["args", 1, "args", 0, "args", 1], range([into(2, "numerator")], 2, 3)],
    [["args", 1, "args", 1], range([into(2, "denominator")], 0, 1)],
  ])("the node at %j is from %j", (path, expected) => {
    expect(parsed(strand).rangeAt(path)).toEqual(expected);
  });

  test("point into slots of slots", () => {
    const nested = [
      bead(
        fraction,
        {},
        { numerator: chars("a"), denominator: [over("b", "c")] },
      ),
    ];
    expect(parsed(nested).rangeAt(["args", 1, "args", 1])).toEqual(
      range([into(0, "denominator"), into(0, "denominator")], 0, 1),
    );
  });

  test.each<[Position, (string | number)[]]>([
    [{ path: [], gap: 2 }, ["args", 1]],
    [{ path: [], gap: 3 }, ["args", 1]],
    [
      { path: [into(2, "numerator")], gap: 0 },
      ["args", 1, "args", 0, "args", 0],
    ],
    [
      { path: [into(2, "numerator")], gap: 3 },
      ["args", 1, "args", 0, "args", 1],
    ],
    [{ path: [into(2, "denominator")], gap: 1 }, ["args", 1, "args", 1]],
  ])("the smallest node around %j is the one at %j", (position, path) => {
    expect(parsed(strand).nodeAround(position)?.path).toEqual(path);
  });

  test("a rational from a fraction bead is around positions in its slots", () => {
    const half = [...chars("1+"), over("1", "2")];
    expect(
      parsed(half).nodeAround({ path: [into(2, "denominator")], gap: 0 })?.path,
    ).toEqual(["args", 1]);
  });
});

describe("slots that don't parse", () => {
  test.each<[string, Strand, PathStep[], { kind: string; start: number }]>([
    [
      "a blank denominator",
      [over("1", "")],
      [into(0, "denominator")],
      {
        kind: "empty",
        start: 0,
      },
    ],
    [
      "a blank numerator",
      [over("", "2")],
      [into(0, "numerator")],
      {
        kind: "empty",
        start: 0,
      },
    ],
    [
      "a blank radicand",
      [rad("")],
      [into(0, "radicand")],
      {
        kind: "empty",
        start: 0,
      },
    ],
    [
      "a blank index",
      [rad("x", "")],
      [into(0, "index")],
      {
        kind: "empty",
        start: 0,
      },
    ],
    [
      "a blank superscript",
      [...chars("x"), script({ sup: "" })],
      [into(1, "sup")],
      { kind: "empty", start: 0 },
    ],
    [
      "a blank denominator in a sum",
      [...chars("1+"), over("1", "")],
      [into(2, "denominator")],
      { kind: "empty", start: 0 },
    ],
    [
      "a slot stuck before its end",
      [over("1", "2.3.4")],
      [into(0, "denominator")],
      { kind: "unexpected", start: 3 },
    ],
  ])("%s gives an issue in the slot", (_, strand, path, { kind, start }) => {
    const { result, issues } = parsed(strand);
    expect(result).toBeUndefined();
    const end = kind === "empty" ? start : start + 1;
    expect(issues).toEqual([{ kind, range: range(path, start, end) }]);
  });

  test("an issue deep in a slot is the one reported", () => {
    const strand = [over("1", ""), ...chars("+")];
    const nested = [
      bead(fraction, {}, { numerator: strand, denominator: chars("2") }),
    ];
    expect(parsed(nested).issues).toEqual([
      {
        kind: "empty",
        range: range([into(0, "numerator"), into(0, "denominator")], 0, 0),
      },
    ]);
  });
});
