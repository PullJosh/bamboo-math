import { describe, expect, test } from "vitest";
import { bead } from "./bead-type.js";
import {
  at,
  beadTypes,
  caret,
  chars,
  fraction,
  inCell,
  subsup,
  inSlot,
  matrix,
  radical,
  range,
  select,
} from "./fixtures/index.js";
import { rangeOf } from "./range.js";

const config = { beadTypes };

describe("rangeOf", () => {
  test("a collapsed selection has an empty range, left to right", () => {
    // a/(bc)
    const root = [
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("bc") }),
    ];
    expect(rangeOf(root, caret(1, inSlot(0, "denominator")), config)).toEqual(
      range(1, 1, "ltr", inSlot(0, "denominator")),
    );
  });

  test("covers the gaps between anchor and head in one strand", () => {
    const root = chars("abcd");
    expect(rangeOf(root, select(at(1), at(3)), config)).toEqual(
      range(1, 3, "ltr"),
    );
    expect(rangeOf(root, select(at(3), at(1)), config)).toEqual(
      range(1, 3, "rtl"),
    );
  });

  test("covers the whole bead that the anchor or head is nested in", () => {
    // x a/b y
    const root = [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
      ...chars("y"),
    ];
    const inNumerator = at(1, inSlot(1, "numerator"));
    expect(rangeOf(root, select(inNumerator, at(0)), config)).toEqual(
      range(0, 2, "rtl"),
    );
    expect(rangeOf(root, select(inNumerator, at(3)), config)).toEqual(
      range(1, 3, "ltr"),
    );
    expect(rangeOf(root, select(at(3), inNumerator), config)).toEqual(
      range(1, 3, "rtl"),
    );
    expect(rangeOf(root, select(at(1), inNumerator), config)).toEqual(
      range(1, 2, "ltr"),
    );
  });

  test("orders sibling slots of one bead as they appear in its layout", () => {
    // x a/b y
    const root = [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
      ...chars("y"),
    ];
    const numerator = at(1, inSlot(1, "numerator"));
    const denominator = at(0, inSlot(1, "denominator"));
    expect(rangeOf(root, select(numerator, denominator), config)).toEqual(
      range(1, 2, "ltr"),
    );
    expect(rangeOf(root, select(denominator, numerator), config)).toEqual(
      range(1, 2, "rtl"),
    );
  });

  test("orders a row's slots left to right", () => {
    // √[n](a)
    const root = [
      bead(radical, {}, { index: chars("n"), radicand: chars("a") }),
    ];
    const index = at(1, inSlot(0, "index"));
    const radicand = at(0, inSlot(0, "radicand"));
    expect(rangeOf(root, select(radicand, index), config)).toEqual(
      range(0, 1, "rtl"),
    );
  });

  test("orders a grid's cells row by row", () => {
    // [ a b ; c d ]
    const root = [
      bead(
        matrix,
        {},
        {
          cells: [
            [{ entry: chars("a") }, { entry: chars("b") }],
            [{ entry: chars("c") }, { entry: chars("d") }],
          ],
        },
      ),
    ];
    const b = at(1, inCell(0, "cells", 0, 1, "entry"));
    const c = at(0, inCell(0, "cells", 1, 0, "entry"));
    expect(rangeOf(root, select(b, c), config)).toEqual(range(0, 1, "ltr"));
    expect(rangeOf(root, select(c, b), config)).toEqual(range(0, 1, "rtl"));
  });

  test("covers both beads when anchor and head are deep in different ones", () => {
    // a/b + √(c^2)
    const root = [
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
      ...chars("+"),
      bead(
        radical,
        {},
        { radicand: [...chars("c"), bead(subsup, {}, { sup: chars("2") })] },
      ),
    ];
    const inDenominator = at(1, inSlot(0, "denominator"));
    const inSup = at(0, inSlot(2, "radicand"), inSlot(1, "sup"));
    expect(rangeOf(root, select(inDenominator, inSup), config)).toEqual(
      range(0, 3, "ltr"),
    );
    expect(rangeOf(root, select(inSup, inDenominator), config)).toEqual(
      range(0, 3, "rtl"),
    );
  });

  test("lies in the deepest strand both ends share", () => {
    // √(c^2 d)
    const root = [
      bead(
        radical,
        {},
        {
          radicand: [
            ...chars("c"),
            bead(subsup, {}, { sup: chars("2") }),
            ...chars("d"),
          ],
        },
      ),
    ];
    const inSup = at(1, inSlot(0, "radicand"), inSlot(1, "sup"));
    expect(
      rangeOf(root, select(inSup, at(3, inSlot(0, "radicand"))), config),
    ).toEqual(range(1, 3, "ltr", inSlot(0, "radicand")));
    expect(
      rangeOf(root, select(inSup, at(0, inSlot(0, "radicand"))), config),
    ).toEqual(range(0, 2, "rtl", inSlot(0, "radicand")));
  });

  test("throws on a selection that doesn't point into the contents", () => {
    const root = chars("xy");
    for (const selection of [
      select(at(3), at(0)),
      select(at(0), at(-1)),
      select(at(0), at(0, inSlot(0, "numerator"))),
      select(at(0, inSlot(5, "numerator")), at(0)),
    ]) {
      expect(() => rangeOf(root, selection, config)).toThrow();
    }
  });
});
