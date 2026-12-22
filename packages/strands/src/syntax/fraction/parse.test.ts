import { describe, expect, test } from "vitest";
import {
  add,
  divide,
  fraction as fractionOf,
  integer,
  multiply,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { bead, fraction, parseStructs, type Strand } from "../../index.js";
import { chars } from "../../chars.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Fraction beads (#156), through `parseStructs`. Expected structs are written
// by hand from #150's mappings.

const parsed = (strand: Strand) =>
  parseStructs(strand, defaultGrammarParselets, {});

/** A fraction bead with the text of its numerator and denominator. */
const over = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

const x = symbol("x");

describe("fractions", () => {
  test.each<[string, Strand, Node]>([
    ["½", [over("1", "2")], fractionOf(1, 2)],
    ["2/4 stays as written", [over("2", "4")], fractionOf(2, 4)],
    ["x/2", [over("x", "2")], divide(x, integer(2))],
    [
      "1/0 is a division, not a rational",
      [over("1", "0")],
      divide(integer(1), integer(0)),
    ],
    ["x+1 over 2", [over("x+1", "2")], divide(add(x, integer(1)), integer(2))],
    [
      "a fraction in a fraction",
      [
        bead(
          fraction,
          {},
          { numerator: [over("1", "2")], denominator: chars("3") },
        ),
      ],
      divide(fractionOf(1, 2), integer(3)),
    ],
    [
      "1 + ½ × 4",
      [...chars("1+"), over("1", "2"), ...chars("×4")],
      add(integer(1), multiply.times(fractionOf(1, 2), integer(4))),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parsed(strand).result).toEqual(expected);
  });

  test("the integers of a division by 0 keep their beads", () => {
    const { rangeAt } = parsed([over("1", "0")]);
    const inSlot = (slot: string) => ({
      start: { path: [{ bead: 0, slot }], gap: 0 },
      end: { path: [{ bead: 0, slot }], gap: 1 },
    });
    expect(rangeAt(["args", 0])).toEqual(inSlot("numerator"));
    expect(rangeAt(["args", 1])).toEqual(inSlot("denominator"));
  });
});
