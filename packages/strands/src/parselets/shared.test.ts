import { describe, expect, expectTypeOf, test } from "vitest";
import * as beads from "../index.js";
import { defineLeafParselet, type Reader } from "@math-libraries/parse";
import {
  add,
  apply,
  integer,
  symbol,
  type Context,
  type Node,
} from "@math-libraries/structs";
import {
  bead,
  chars,
  fraction,
  isBead,
  matrix,
  parseSlot,
  parseStructs,
  radical,
  type Bead,
  type StructsParselet,
} from "../index.js";
import { defaultGrammarParselets } from "../fixtures/default-grammar-parselets.js";

describe("isBead", () => {
  test.each<[string, Bead, boolean]>([
    ["a radical", bead(radical), true],
    ["a fraction", bead(fraction), false],
    ["a char", chars("x")[0]!, false],
  ])("for radicals, passes %s: %s", (_, tested, passes) => {
    expect(isBead(radical)(tested)).toBe(passes);
  });

  test("narrows to a bead of its type", () => {
    const tested: Bead = bead(radical);
    if (isBead(radical)(tested)) {
      expectTypeOf(tested.slots.radicand).toEqualTypeOf<Bead[]>();
      expectTypeOf(tested.slots.index).toEqualTypeOf<Bead[] | null>();
    }
  });
});

// The binding powers the built-in parselets share.

describe("parseSlot", () => {
  // A fraction bead as a division, read by a parselet of the author's.
  const division: StructsParselet = defineLeafParselet({
    parse(reader) {
      const taken = reader.consume(isBead(fraction));
      if (taken === undefined) return undefined;
      const top = parseSlot(reader, taken, { slot: "numerator" });
      const bottom = parseSlot(reader, taken, { slot: "denominator" });
      return top && bottom && apply("div", [top, bottom]);
    },
  });
  const over = (numerator: string, denominator: string) =>
    bead(
      fraction,
      {},
      { numerator: chars(numerator), denominator: chars(denominator) },
    );

  test("parses a slot of the bead the reader consumed last", () => {
    const parsed = parseStructs(
      [...chars("1+"), over("x", "2")],
      [division, ...defaultGrammarParselets],
      {},
    );
    expect(parsed.result).toEqual(
      add(integer(1), apply("div", [symbol("x"), integer(2)])),
    );
    expect(parsed.rangeAt(["args", 1, "args", 0])).toEqual({
      start: { path: [{ bead: 2, slot: "numerator" }], gap: 0 },
      end: { path: [{ bead: 2, slot: "numerator" }], gap: 1 },
    });
  });

  test("parses a slot in a slot array", () => {
    const firstEntry: StructsParselet = defineLeafParselet({
      parse(reader) {
        const taken = reader.consume(isBead(matrix));
        return (
          taken &&
          parseSlot(reader, taken, {
            array: "cells",
            row: 0,
            col: 0,
            slot: "entry",
          })
        );
      },
    });
    const strand = [bead(matrix, {}, { cells: [[{ entry: chars("7") }]] })];
    expect(
      parseStructs(strand, [firstEntry, ...defaultGrammarParselets], {}).result,
    ).toEqual(integer(7));
  });

  test("reports a slot that doesn't parse, and returns nothing", () => {
    const parsed = parseStructs(
      [over("x+", "2")],
      [division, ...defaultGrammarParselets],
      {},
    );
    expect(parsed.result).toBeUndefined();
    expect(parsed.issues).toEqual([
      {
        kind: "missingOperand",
        range: {
          start: { path: [{ bead: 0, slot: "numerator" }], gap: 1 },
          end: { path: [{ bead: 0, slot: "numerator" }], gap: 2 },
        },
      },
    ]);
  });

  test("takes only the addresses of the bead's slots", () => {
    // Checked by the type checker only: never called.
    const typeChecks = (reader: Reader<Bead, Node, Context>) => {
      const fractionBead = reader.consume(isBead(fraction))!;
      parseSlot(reader, fractionBead, { slot: "numerator" });
      // @ts-expect-error: a fraction has no "radicand" slot.
      parseSlot(reader, fractionBead, { slot: "radicand" });
      const matrixBead = reader.consume(isBead(matrix))!;
      parseSlot(reader, matrixBead, {
        array: "cells",
        row: 0,
        col: 0,
        slot: "entry",
      });
      // @ts-expect-error: a matrix's cells are a grid, with rows and columns.
      parseSlot(reader, matrixBead, { array: "cells", item: 0, slot: "entry" });
    };
    expectTypeOf(typeChecks).toBeFunction();
  });

  test("throws for a bead the reader didn't consume last", () => {
    const stray = over("1", "2");
    const reading: StructsParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume(isBead(fraction)) === undefined) return undefined;
        return parseSlot(reader, stray, { slot: "numerator" });
      },
    });
    expect(() => parseStructs([over("1", "2")], [reading], {})).toThrow(
      /consumed last/,
    );
  });
});

describe("built-in binding powers", () => {
  test("are exported by name, from loosest to tightest as #150 lists them", () => {
    const loosestFirst = [
      "commaBindingPower",
      "relationBindingPower",
      "sumBindingPower",
      "productBindingPower",
      "implicitProductBindingPower",
      "unaryMinusBindingPower",
      "scriptBindingPower",
    ] as const;
    const powers = loosestFirst.map((name) => beads[name]);
    for (const power of powers) expect(power).toBeTypeOf("number");
    powers.slice(1).forEach((power, i) => {
      expect(power).toBeGreaterThan(powers[i]!);
    });
  });
});

describe("bindingPowers", () => {
  test("lists the built-in levels in scale order, loosest first", () => {
    expect(Object.entries(beads.bindingPowers)).toEqual([
      ["comma", 10],
      ["relation", 20],
      ["sum", 30],
      ["product", 40],
      ["implicitProduct", 45],
      ["unaryMinus", 50],
      ["mixedNumber", 55],
      ["script", 60],
    ]);
  });

  test.each<[keyof typeof beads.bindingPowers, number]>([
    ["comma", beads.commaBindingPower],
    ["relation", beads.relationBindingPower],
    ["sum", beads.sumBindingPower],
    ["product", beads.productBindingPower],
    ["implicitProduct", beads.implicitProductBindingPower],
    ["unaryMinus", beads.unaryMinusBindingPower],
    ["mixedNumber", beads.mixedNumberBindingPower],
    ["script", beads.scriptBindingPower],
  ])("has the same %s level as the old constant", (level, constant) => {
    expect(beads.bindingPowers[level]).toBe(constant);
  });

  test("is frozen", () => {
    expect(Object.isFrozen(beads.bindingPowers)).toBe(true);
  });
});
