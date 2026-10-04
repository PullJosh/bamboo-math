import { describe, expect, test } from "vitest";
import { z } from "zod";
import { bead, defineBeadType } from "./bead-type.js";
import { moveCaret, type Caret, type CaretKey } from "./caret.js";
import { col, colArray, grid, optional, row, slot } from "./layout.js";
import type { Strand } from "./strand.js";

// These bead types are only for tests. They are not a standard bead set.

const char = defineBeadType({
  name: "char",
  properties: z.object({ value: z.string() }),
});

const subsup = defineBeadType({
  name: "subsup",
  layout: col(optional("sup"), optional("sub")),
});

const fraction = defineBeadType({
  name: "fraction",
  layout: col(slot("numerator"), slot("denominator")),
});

const radical = defineBeadType({
  name: "radical",
  layout: row(optional("index"), slot("radicand")),
});

const matrix = defineBeadType({
  name: "matrix",
  layout: grid("cells", slot("entry")),
});

const piecewise = defineBeadType({
  name: "piecewise",
  layout: colArray("cases", row(slot("expr"), optional("cond"))),
});

const beadTypes = [char, subsup, fraction, radical, matrix, piecewise];

const c = (value: string) => bead(char, { value });

/** Presses a key and returns where the caret ends up. */
function press(root: Strand, caret: Caret, key: CaretKey): Caret {
  return moveCaret({ root, caret }, key, { beadTypes }).caret;
}

describe("moveCaret", () => {
  describe("Left and Right over beads with no present slots", () => {
    // xy
    const root = [c("x"), c("y")];

    test("Right moves one gap at a time through the root strand", () => {
      expect(press(root, { path: [], gap: 0 }, "ArrowRight")).toEqual({
        path: [],
        gap: 1,
      });
      expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
        path: [],
        gap: 2,
      });
    });

    test("Left moves one gap at a time through the root strand", () => {
      expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
        path: [],
        gap: 1,
      });
      expect(press(root, { path: [], gap: 1 }, "ArrowLeft")).toEqual({
        path: [],
        gap: 0,
      });
    });

    test("Right and Left move through a strand inside a slot", () => {
      // (ab)/()
      const root = [bead(fraction, {}, { numerator: [c("a"), c("b")] })];
      const path = [{ bead: 0, slot: "numerator" }];
      expect(press(root, { path, gap: 0 }, "ArrowRight")).toEqual({
        path: [{ bead: 0, slot: "numerator" }],
        gap: 1,
      });
      expect(press(root, { path, gap: 2 }, "ArrowLeft")).toEqual({
        path: [{ bead: 0, slot: "numerator" }],
        gap: 1,
      });
    });

    test("Right and Left move through a deeply nested strand", () => {
      // x + (√(ab))/()
      const root = [
        c("x"),
        c("+"),
        bead(
          fraction,
          {},
          { numerator: [bead(radical, {}, { radicand: [c("a"), c("b")] })] },
        ),
      ];
      const path = [
        { bead: 2, slot: "numerator" },
        { bead: 0, slot: "radicand" },
      ];
      expect(press(root, { path, gap: 1 }, "ArrowRight")).toEqual({
        path: [
          { bead: 2, slot: "numerator" },
          { bead: 0, slot: "radicand" },
        ],
        gap: 2,
      });
      expect(press(root, { path, gap: 1 }, "ArrowLeft")).toEqual({
        path: [
          { bead: 2, slot: "numerator" },
          { bead: 0, slot: "radicand" },
        ],
        gap: 0,
      });
    });

    test("Right and Left move through a strand in a slot array item", () => {
      // { ab if c
      const root = [
        bead(
          piecewise,
          {},
          { cases: [{ expr: [c("a"), c("b")], cond: [c("c")] }] },
        ),
      ];
      const path = [{ bead: 0, array: "cases", item: 0, slot: "expr" }];
      expect(press(root, { path, gap: 1 }, "ArrowRight")).toEqual({
        path: [{ bead: 0, array: "cases", item: 0, slot: "expr" }],
        gap: 2,
      });
      expect(press(root, { path, gap: 1 }, "ArrowLeft")).toEqual({
        path: [{ bead: 0, array: "cases", item: 0, slot: "expr" }],
        gap: 0,
      });
    });

    test("Right and Left move through a strand in a grid cell", () => {
      // [ a  bc ]
      const root = [
        bead(
          matrix,
          {},
          { cells: [[{ entry: [c("a")] }, { entry: [c("b"), c("c")] }]] },
        ),
      ];
      const path = [{ bead: 0, array: "cells", row: 0, col: 1, slot: "entry" }];
      expect(press(root, { path, gap: 1 }, "ArrowRight")).toEqual({
        path: [{ bead: 0, array: "cells", row: 0, col: 1, slot: "entry" }],
        gap: 2,
      });
      expect(press(root, { path, gap: 1 }, "ArrowLeft")).toEqual({
        path: [{ bead: 0, array: "cells", row: 0, col: 1, slot: "entry" }],
        gap: 0,
      });
    });

    test("steps over a bead whose optional slots are all absent as one unit", () => {
      // x, then a subsup with neither script, then y
      const root = [c("x"), bead(subsup, {}), c("y")];
      expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
        path: [],
        gap: 2,
      });
      expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
        path: [],
        gap: 1,
      });
    });
  });

  describe("the edges of the input", () => {
    const root = [c("x"), c("y")];

    test("Left at the start of the input leaves the caret unchanged", () => {
      expect(press(root, { path: [], gap: 0 }, "ArrowLeft")).toEqual({
        path: [],
        gap: 0,
      });
    });

    test("Right at the end of the input leaves the caret unchanged", () => {
      expect(press(root, { path: [], gap: 2 }, "ArrowRight")).toEqual({
        path: [],
        gap: 2,
      });
    });

    test("Left and Right in an empty input leave the caret unchanged", () => {
      expect(press([], { path: [], gap: 0 }, "ArrowLeft")).toEqual({
        path: [],
        gap: 0,
      });
      expect(press([], { path: [], gap: 0 }, "ArrowRight")).toEqual({
        path: [],
        gap: 0,
      });
    });
  });

  test("returns the contents unchanged", () => {
    const root = [c("x"), bead(subsup, {}), c("y")];
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveCaret(
      { root, caret: { path: [], gap: 0 } },
      "ArrowRight",
      { beadTypes },
    );
    expect(result).toEqual({ root: copy, caret: { path: [], gap: 1 } });
    expect(root).toEqual(copy);
  });

  test("throws on a bead whose type isn't among the given bead types", () => {
    const root = [c("x"), { type: "mystery", properties: {}, slots: {} }];
    expect(() => press(root, { path: [], gap: 1 }, "ArrowRight")).toThrow(
      /"mystery"/,
    );
    expect(() =>
      moveCaret({ root, caret: { path: [], gap: 1 } }, "ArrowLeft", {
        beadTypes: [subsup],
      }),
    ).toThrow(/"char"/);
  });
});
