import { describe, expect, test } from "vitest";
import { z } from "zod";
import { bead, defineBeadType } from "./bead-type.js";
import {
  moveCaret,
  type Caret,
  type CaretKey,
  type InputOptions,
} from "./caret.js";
import {
  col,
  colArray,
  grid,
  optional,
  row,
  rowArray,
  slot,
} from "./layout.js";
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

const sum = defineBeadType({
  name: "sum",
  layout: row(col(optional("upper"), optional("lower")), slot("body")),
});

const matrix = defineBeadType({
  name: "matrix",
  layout: grid("cells", slot("entry")),
});

const piecewise = defineBeadType({
  name: "piecewise",
  layout: colArray("cases", row(slot("expr"), optional("cond"))),
});

const tuple = defineBeadType({
  name: "tuple",
  layout: rowArray("entries", slot("entry")),
});

const longDivision = defineBeadType({
  name: "longDivision",
  layout: col(slot("quotient"), row(slot("divisor"), slot("dividend"))),
});

const beadTypes = [
  char,
  subsup,
  fraction,
  radical,
  sum,
  matrix,
  piecewise,
  tuple,
  longDivision,
];

const c = (value: string) => bead(char, { value });

/** Presses a key and returns where the caret ends up. */
function press(
  root: Strand,
  caret: Caret,
  key: CaretKey,
  options?: InputOptions,
): Caret {
  return moveCaret({ root, caret }, key, { beadTypes, options }).caret;
}

const throughColumns = { leftRightThroughColumns: true };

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

  describe("Left and Right into and out of rows and columns", () => {
    test("entering a row lands in its first present child from the left and its last from the right", () => {
      // x √[n](a) y
      const root = [
        c("x"),
        bead(radical, {}, { index: [c("n")], radicand: [c("a")] }),
        c("y"),
      ];
      expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
        path: [{ bead: 1, slot: "index" }],
        gap: 0,
      });
      expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
        path: [{ bead: 1, slot: "radicand" }],
        gap: 1,
      });
    });

    test("entering a row skips an absent optional slot", () => {
      // x √(ab) y
      const root = [
        c("x"),
        bead(radical, {}, { radicand: [c("a"), c("b")] }),
        c("y"),
      ];
      expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
        path: [{ bead: 1, slot: "radicand" }],
        gap: 0,
      });
      expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
        path: [{ bead: 1, slot: "radicand" }],
        gap: 2,
      });
    });

    test("entering a column lands in its first present child from either side", () => {
      // x (ab)/(c) y
      const root = [
        c("x"),
        bead(
          fraction,
          {},
          { numerator: [c("a"), c("b")], denominator: [c("c")] },
        ),
        c("y"),
      ];
      expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
        path: [{ bead: 1, slot: "numerator" }],
        gap: 0,
      });
      expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
        path: [{ bead: 1, slot: "numerator" }],
        gap: 2,
      });
    });

    test("entering a column skips an absent optional slot", () => {
      // x_(ab), with no superscript
      const root = [c("x"), bead(subsup, {}, { sub: [c("a"), c("b")] })];
      expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
        path: [{ bead: 1, slot: "sub" }],
        gap: 0,
      });
      expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
        path: [{ bead: 1, slot: "sub" }],
        gap: 2,
      });
    });

    test("entering a row that starts with a column enters the column from the left", () => {
      // Σ_(i)^(n) a
      const root = [
        bead(sum, {}, { upper: [c("n")], lower: [c("i")], body: [c("a")] }),
      ];
      expect(press(root, { path: [], gap: 0 }, "ArrowRight")).toEqual({
        path: [{ bead: 0, slot: "upper" }],
        gap: 0,
      });
      expect(press(root, { path: [], gap: 1 }, "ArrowLeft")).toEqual({
        path: [{ bead: 0, slot: "body" }],
        gap: 1,
      });
    });

    test("entering a sum with only a lower limit lands in it from the left", () => {
      // Σ_(i) a
      const root = [bead(sum, {}, { lower: [c("i")], body: [c("a")] })];
      expect(press(root, { path: [], gap: 0 }, "ArrowRight")).toEqual({
        path: [{ bead: 0, slot: "lower" }],
        gap: 0,
      });
    });

    test("Right and Left move between the present children of a row", () => {
      // √[n](ab)
      const root = [
        bead(radical, {}, { index: [c("n")], radicand: [c("a"), c("b")] }),
      ];
      expect(
        press(
          root,
          { path: [{ bead: 0, slot: "index" }], gap: 1 },
          "ArrowRight",
        ),
      ).toEqual({ path: [{ bead: 0, slot: "radicand" }], gap: 0 });
      expect(
        press(
          root,
          { path: [{ bead: 0, slot: "radicand" }], gap: 0 },
          "ArrowLeft",
        ),
      ).toEqual({ path: [{ bead: 0, slot: "index" }], gap: 1 });
    });

    test("Right and Left past the edges of a row leave the bead", () => {
      // x √[n](ab) y
      const root = [
        c("x"),
        bead(radical, {}, { index: [c("n")], radicand: [c("a"), c("b")] }),
        c("y"),
      ];
      expect(
        press(
          root,
          { path: [{ bead: 1, slot: "radicand" }], gap: 2 },
          "ArrowRight",
        ),
      ).toEqual({ path: [], gap: 2 });
      expect(
        press(
          root,
          { path: [{ bead: 1, slot: "index" }], gap: 0 },
          "ArrowLeft",
        ),
      ).toEqual({ path: [], gap: 1 });
    });

    test("Left from the start of a row skips an absent optional slot", () => {
      // x √(ab) y
      const root = [
        c("x"),
        bead(radical, {}, { radicand: [c("a"), c("b")] }),
        c("y"),
      ];
      expect(
        press(
          root,
          { path: [{ bead: 1, slot: "radicand" }], gap: 0 },
          "ArrowLeft",
        ),
      ).toEqual({ path: [], gap: 1 });
    });

    test("Right and Left past either edge of a column child leave the column", () => {
      // x (ab)/(c) y
      const root = [
        c("x"),
        bead(
          fraction,
          {},
          { numerator: [c("a"), c("b")], denominator: [c("c")] },
        ),
        c("y"),
      ];
      const numerator = [{ bead: 1, slot: "numerator" }];
      const denominator = [{ bead: 1, slot: "denominator" }];
      expect(press(root, { path: numerator, gap: 2 }, "ArrowRight")).toEqual({
        path: [],
        gap: 2,
      });
      expect(press(root, { path: numerator, gap: 0 }, "ArrowLeft")).toEqual({
        path: [],
        gap: 1,
      });
      expect(press(root, { path: denominator, gap: 1 }, "ArrowRight")).toEqual({
        path: [],
        gap: 2,
      });
      expect(press(root, { path: denominator, gap: 0 }, "ArrowLeft")).toEqual({
        path: [],
        gap: 1,
      });
    });

    test("Right and Left past the edges of a script leave the subsup", () => {
      // x^(a)_(b) y
      const root = [
        c("x"),
        bead(subsup, {}, { sup: [c("a")], sub: [c("b")] }),
        c("y"),
      ];
      expect(
        press(root, { path: [{ bead: 1, slot: "sup" }], gap: 1 }, "ArrowRight"),
      ).toEqual({ path: [], gap: 2 });
      expect(
        press(root, { path: [{ bead: 1, slot: "sub" }], gap: 0 }, "ArrowLeft"),
      ).toEqual({ path: [], gap: 1 });
    });

    describe("leaving a nested group continues in the enclosing group", () => {
      // x Σ_(i)^(n) (ab) y
      const root = [
        c("x"),
        bead(
          sum,
          {},
          { upper: [c("n")], lower: [c("i")], body: [c("a"), c("b")] },
        ),
        c("y"),
      ];

      test("Right from the end of either limit enters the body at its start", () => {
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "upper" }], gap: 1 },
            "ArrowRight",
          ),
        ).toEqual({ path: [{ bead: 1, slot: "body" }], gap: 0 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "lower" }], gap: 1 },
            "ArrowRight",
          ),
        ).toEqual({ path: [{ bead: 1, slot: "body" }], gap: 0 });
      });

      test("Left from the start of the body enters the limits at the end of the upper limit", () => {
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "body" }], gap: 0 },
            "ArrowLeft",
          ),
        ).toEqual({ path: [{ bead: 1, slot: "upper" }], gap: 1 });
      });

      test("Left from the start of either limit leaves the sum", () => {
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "upper" }], gap: 0 },
            "ArrowLeft",
          ),
        ).toEqual({ path: [], gap: 1 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "lower" }], gap: 0 },
            "ArrowLeft",
          ),
        ).toEqual({ path: [], gap: 1 });
      });

      test("Right from the end of the body leaves the sum", () => {
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "body" }], gap: 2 },
            "ArrowRight",
          ),
        ).toEqual({ path: [], gap: 2 });
      });

      test("Left from the start of the body skips limits that are all absent", () => {
        // x Σ a y
        const root = [c("x"), bead(sum, {}, { body: [c("a")] }), c("y")];
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "body" }], gap: 0 },
            "ArrowLeft",
          ),
        ).toEqual({ path: [], gap: 1 });
      });
    });

    test("leaving a bead inside a slot puts the caret beside it in that slot", () => {
      // √(a (b)/(c) d)
      const root = [
        bead(
          radical,
          {},
          {
            radicand: [
              c("a"),
              bead(
                fraction,
                {},
                { numerator: [c("b")], denominator: [c("c")] },
              ),
              c("d"),
            ],
          },
        ),
      ];
      const radicand = { bead: 0, slot: "radicand" };
      expect(
        press(
          root,
          { path: [radicand, { bead: 1, slot: "numerator" }], gap: 1 },
          "ArrowRight",
        ),
      ).toEqual({ path: [{ bead: 0, slot: "radicand" }], gap: 2 });
      expect(
        press(
          root,
          { path: [radicand, { bead: 1, slot: "denominator" }], gap: 0 },
          "ArrowLeft",
        ),
      ).toEqual({ path: [{ bead: 0, slot: "radicand" }], gap: 1 });
    });
  });

  describe("Left and Right through slot arrays", () => {
    describe("a grid", () => {
      // x [ a  bc ; d  e ] y
      const root = [
        c("x"),
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: [c("a")] }, { entry: [c("b"), c("c")] }],
              [{ entry: [c("d")] }, { entry: [c("e")] }],
            ],
          },
        ),
        c("y"),
      ];

      test("entering lands in the first row, at its first cell from the left and its last cell from the right", () => {
        expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
          path: [{ bead: 1, array: "cells", row: 0, col: 0, slot: "entry" }],
          gap: 0,
        });
        expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
          path: [{ bead: 1, array: "cells", row: 0, col: 1, slot: "entry" }],
          gap: 2,
        });
      });

      test("Right and Left move between the cells of a row", () => {
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 1, col: 0, slot: "entry" },
              ],
              gap: 1,
            },
            "ArrowRight",
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cells", row: 1, col: 1, slot: "entry" }],
          gap: 0,
        });
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 0, col: 1, slot: "entry" },
              ],
              gap: 0,
            },
            "ArrowLeft",
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cells", row: 0, col: 0, slot: "entry" }],
          gap: 1,
        });
      });

      test("Right past the end of a row leaves the bead", () => {
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 0, col: 1, slot: "entry" },
              ],
              gap: 2,
            },
            "ArrowRight",
          ),
        ).toEqual({ path: [], gap: 2 });
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 1, col: 1, slot: "entry" },
              ],
              gap: 1,
            },
            "ArrowRight",
          ),
        ).toEqual({ path: [], gap: 2 });
      });

      test("Left past the start of a row leaves the bead", () => {
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 0, col: 0, slot: "entry" },
              ],
              gap: 0,
            },
            "ArrowLeft",
          ),
        ).toEqual({ path: [], gap: 1 });
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 1, col: 0, slot: "entry" },
              ],
              gap: 0,
            },
            "ArrowLeft",
          ),
        ).toEqual({ path: [], gap: 1 });
      });
    });

    describe("a column of rows", () => {
      // x { a if b ; cd } y, where the second case has no condition
      const root = [
        c("x"),
        bead(
          piecewise,
          {},
          {
            cases: [
              { expr: [c("a")], cond: [c("b")] },
              { expr: [c("c"), c("d")] },
            ],
          },
        ),
        c("y"),
      ];

      test("entering lands in the first row, at its first slot from the left and its last present slot from the right", () => {
        expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
          path: [{ bead: 1, array: "cases", item: 0, slot: "expr" }],
          gap: 0,
        });
        expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
          path: [{ bead: 1, array: "cases", item: 0, slot: "cond" }],
          gap: 1,
        });
      });

      test("entering from the right skips an absent condition in the first row", () => {
        // { a ; b if c }
        const root = [
          bead(
            piecewise,
            {},
            {
              cases: [{ expr: [c("a")] }, { expr: [c("b")], cond: [c("c")] }],
            },
          ),
        ];
        expect(press(root, { path: [], gap: 1 }, "ArrowLeft")).toEqual({
          path: [{ bead: 0, array: "cases", item: 0, slot: "expr" }],
          gap: 1,
        });
      });

      test("Right moves from the expression to a present condition, and Left back", () => {
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 0, slot: "expr" }],
              gap: 1,
            },
            "ArrowRight",
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cases", item: 0, slot: "cond" }],
          gap: 0,
        });
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 0, slot: "cond" }],
              gap: 0,
            },
            "ArrowLeft",
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cases", item: 0, slot: "expr" }],
          gap: 1,
        });
      });

      test("Right from the expression leaves the bead when the condition is absent", () => {
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 1, slot: "expr" }],
              gap: 2,
            },
            "ArrowRight",
          ),
        ).toEqual({ path: [], gap: 2 });
      });

      test("Right from the end of a condition and Left from the start of an expression leave the bead", () => {
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 0, slot: "cond" }],
              gap: 1,
            },
            "ArrowRight",
          ),
        ).toEqual({ path: [], gap: 2 });
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 1, slot: "expr" }],
              gap: 0,
            },
            "ArrowLeft",
          ),
        ).toEqual({ path: [], gap: 1 });
      });
    });

    describe("a rowArray", () => {
      // x (a, bc) y
      const root = [
        c("x"),
        bead(
          tuple,
          {},
          { entries: [{ entry: [c("a")] }, { entry: [c("b"), c("c")] }] },
        ),
        c("y"),
      ];

      test("entering lands in its first item from the left and its last from the right", () => {
        expect(press(root, { path: [], gap: 1 }, "ArrowRight")).toEqual({
          path: [{ bead: 1, array: "entries", item: 0, slot: "entry" }],
          gap: 0,
        });
        expect(press(root, { path: [], gap: 2 }, "ArrowLeft")).toEqual({
          path: [{ bead: 1, array: "entries", item: 1, slot: "entry" }],
          gap: 2,
        });
      });

      test("Right and Left move between its items", () => {
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "entries", item: 0, slot: "entry" }],
              gap: 1,
            },
            "ArrowRight",
          ),
        ).toEqual({
          path: [{ bead: 1, array: "entries", item: 1, slot: "entry" }],
          gap: 0,
        });
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "entries", item: 1, slot: "entry" }],
              gap: 0,
            },
            "ArrowLeft",
          ),
        ).toEqual({
          path: [{ bead: 1, array: "entries", item: 0, slot: "entry" }],
          gap: 1,
        });
      });

      test("Right and Left past its ends leave the bead", () => {
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "entries", item: 1, slot: "entry" }],
              gap: 2,
            },
            "ArrowRight",
          ),
        ).toEqual({ path: [], gap: 2 });
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "entries", item: 0, slot: "entry" }],
              gap: 0,
            },
            "ArrowLeft",
          ),
        ).toEqual({ path: [], gap: 1 });
      });
    });
  });

  describe("Left and Right through columns, with the input author's option on", () => {
    describe("a fraction", () => {
      // x (ab)/(c) y
      const root = [
        c("x"),
        bead(
          fraction,
          {},
          { numerator: [c("a"), c("b")], denominator: [c("c")] },
        ),
        c("y"),
      ];
      const numerator = [{ bead: 1, slot: "numerator" }];
      const denominator = [{ bead: 1, slot: "denominator" }];

      test("Right from the end of the numerator enters the denominator at its start", () => {
        expect(
          press(
            root,
            { path: numerator, gap: 2 },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 1, slot: "denominator" }], gap: 0 });
      });

      test("Left from the start of the denominator enters the numerator at its end", () => {
        expect(
          press(
            root,
            { path: denominator, gap: 0 },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 1, slot: "numerator" }], gap: 2 });
      });

      test("Right from the end of the denominator and Left from the start of the numerator leave the bead", () => {
        expect(
          press(
            root,
            { path: denominator, gap: 1 },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 2 });
        expect(
          press(root, { path: numerator, gap: 0 }, "ArrowLeft", throughColumns),
        ).toEqual({ path: [], gap: 1 });
      });

      test("the option turned off leaves the column as by default", () => {
        const off = { leftRightThroughColumns: false };
        expect(
          press(root, { path: numerator, gap: 2 }, "ArrowRight", off),
        ).toEqual({ path: [], gap: 2 });
        expect(
          press(root, { path: denominator, gap: 0 }, "ArrowLeft", off),
        ).toEqual({ path: [], gap: 1 });
      });
    });

    describe("a subsup", () => {
      test("with both scripts, Right and Left move between them", () => {
        // x^(a)_(b) y
        const root = [
          c("x"),
          bead(subsup, {}, { sup: [c("a")], sub: [c("b")] }),
          c("y"),
        ];
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "sup" }], gap: 1 },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 1, slot: "sub" }], gap: 0 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "sub" }], gap: 0 },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 1, slot: "sup" }], gap: 1 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "sub" }], gap: 1 },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 2 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "sup" }], gap: 0 },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 1 });
      });

      test("with only a superscript, Right from its end skips the absent subscript and leaves the bead", () => {
        // x^(a) y
        const root = [c("x"), bead(subsup, {}, { sup: [c("a")] }), c("y")];
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "sup" }], gap: 1 },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 2 });
      });

      test("with only a subscript, Left from its start skips the absent superscript and leaves the bead", () => {
        // x_(a) y
        const root = [c("x"), bead(subsup, {}, { sub: [c("a")] }), c("y")];
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "sub" }], gap: 0 },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 1 });
      });
    });

    describe("a grid", () => {
      // x [ a  bc ; d  e ] y
      const root = [
        c("x"),
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: [c("a")] }, { entry: [c("b"), c("c")] }],
              [{ entry: [c("d")] }, { entry: [c("e")] }],
            ],
          },
        ),
        c("y"),
      ];

      test("Right from the end of a row's last cell enters the first cell of the next row", () => {
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 0, col: 1, slot: "entry" },
              ],
              gap: 2,
            },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cells", row: 1, col: 0, slot: "entry" }],
          gap: 0,
        });
      });

      test("Left from the start of a row's first cell enters the last cell of the row above", () => {
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 1, col: 0, slot: "entry" },
              ],
              gap: 0,
            },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cells", row: 0, col: 1, slot: "entry" }],
          gap: 2,
        });
      });

      test("Right past the last row and Left past the first row leave the bead", () => {
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 1, col: 1, slot: "entry" },
              ],
              gap: 1,
            },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 2 });
        expect(
          press(
            root,
            {
              path: [
                { bead: 1, array: "cells", row: 0, col: 0, slot: "entry" },
              ],
              gap: 0,
            },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 1 });
      });
    });

    describe("a column of rows", () => {
      // x { a if b ; c ; d if e } y, where the second case has no condition
      const root = [
        c("x"),
        bead(
          piecewise,
          {},
          {
            cases: [
              { expr: [c("a")], cond: [c("b")] },
              { expr: [c("c")] },
              { expr: [c("d")], cond: [c("e")] },
            ],
          },
        ),
        c("y"),
      ];

      test("Right moves through the cases in reading order", () => {
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 0, slot: "cond" }],
              gap: 1,
            },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cases", item: 1, slot: "expr" }],
          gap: 0,
        });
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 1, slot: "expr" }],
              gap: 1,
            },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cases", item: 2, slot: "expr" }],
          gap: 0,
        });
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 2, slot: "cond" }],
              gap: 1,
            },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 2 });
      });

      test("Left moves through the cases in reverse reading order", () => {
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 2, slot: "expr" }],
              gap: 0,
            },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cases", item: 1, slot: "expr" }],
          gap: 1,
        });
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 1, slot: "expr" }],
              gap: 0,
            },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({
          path: [{ bead: 1, array: "cases", item: 0, slot: "cond" }],
          gap: 1,
        });
        expect(
          press(
            root,
            {
              path: [{ bead: 1, array: "cases", item: 0, slot: "expr" }],
              gap: 0,
            },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 1 });
      });
    });

    describe("a column nested in a row", () => {
      // x Σ_(i)^(n) (ab) y
      const root = [
        c("x"),
        bead(
          sum,
          {},
          { upper: [c("n")], lower: [c("i")], body: [c("a"), c("b")] },
        ),
        c("y"),
      ];

      test("Right moves from the upper limit to the lower limit, then to the body", () => {
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "upper" }], gap: 1 },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 1, slot: "lower" }], gap: 0 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "lower" }], gap: 1 },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 1, slot: "body" }], gap: 0 });
      });

      test("Left moves from the lower limit to the upper limit, then out of the sum", () => {
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "lower" }], gap: 0 },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 1, slot: "upper" }], gap: 1 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "upper" }], gap: 0 },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [], gap: 1 });
      });

      test("Left from the start of the body still enters the limits at the end of the upper limit", () => {
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "body" }], gap: 0 },
            "ArrowLeft",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 1, slot: "upper" }], gap: 1 });
      });

      test("with only an upper limit, Right from its end skips the absent lower limit and enters the body", () => {
        // Σ^(n) a
        const root = [bead(sum, {}, { upper: [c("n")], body: [c("a")] })];
        expect(
          press(
            root,
            { path: [{ bead: 0, slot: "upper" }], gap: 1 },
            "ArrowRight",
            throughColumns,
          ),
        ).toEqual({ path: [{ bead: 0, slot: "body" }], gap: 0 });
      });
    });

    test("leaving a column inside a slot still puts the caret beside its bead", () => {
      // (x^(a)_(b))/(c)
      const root = [
        bead(
          fraction,
          {},
          {
            numerator: [bead(subsup, {}, { sup: [c("a")], sub: [c("b")] })],
            denominator: [c("c")],
          },
        ),
      ];
      const numerator = { bead: 0, slot: "numerator" };
      expect(
        press(
          root,
          { path: [numerator, { bead: 0, slot: "sub" }], gap: 1 },
          "ArrowRight",
          throughColumns,
        ),
      ).toEqual({ path: [{ bead: 0, slot: "numerator" }], gap: 1 });
    });
  });

  describe("Up and Down", () => {
    test("move between the numerator and denominator, landing at the end", () => {
      // x (ab)/(cd) y
      const root = [
        c("x"),
        bead(
          fraction,
          {},
          { numerator: [c("a"), c("b")], denominator: [c("c"), c("d")] },
        ),
        c("y"),
      ];
      expect(
        press(
          root,
          { path: [{ bead: 1, slot: "numerator" }], gap: 0 },
          "ArrowDown",
        ),
      ).toEqual({ path: [{ bead: 1, slot: "denominator" }], gap: 2 });
      expect(
        press(
          root,
          { path: [{ bead: 1, slot: "denominator" }], gap: 1 },
          "ArrowUp",
        ),
      ).toEqual({ path: [{ bead: 1, slot: "numerator" }], gap: 2 });
    });

    test("move between a sum's upper and lower limits, landing at the end", () => {
      // Σ_(ij)^(n) a
      const root = [
        bead(
          sum,
          {},
          { upper: [c("n")], lower: [c("i"), c("j")], body: [c("a")] },
        ),
      ];
      expect(
        press(
          root,
          { path: [{ bead: 0, slot: "upper" }], gap: 0 },
          "ArrowDown",
        ),
      ).toEqual({ path: [{ bead: 0, slot: "lower" }], gap: 2 });
      expect(
        press(root, { path: [{ bead: 0, slot: "lower" }], gap: 0 }, "ArrowUp"),
      ).toEqual({ path: [{ bead: 0, slot: "upper" }], gap: 1 });
    });

    test("move between a superscript and a subscript", () => {
      // x^(a)_(b)
      const root = [c("x"), bead(subsup, {}, { sup: [c("a")], sub: [c("b")] })];
      expect(
        press(root, { path: [{ bead: 1, slot: "sup" }], gap: 0 }, "ArrowDown"),
      ).toEqual({ path: [{ bead: 1, slot: "sub" }], gap: 1 });
      expect(
        press(root, { path: [{ bead: 1, slot: "sub" }], gap: 0 }, "ArrowUp"),
      ).toEqual({ path: [{ bead: 1, slot: "sup" }], gap: 1 });
    });

    test("entering a group lands as if from the right", () => {
      // a long division with quotient q, divisor d and dividend (ef)
      const root = [
        bead(
          longDivision,
          {},
          { quotient: [c("q")], divisor: [c("d")], dividend: [c("e"), c("f")] },
        ),
      ];
      expect(
        press(
          root,
          { path: [{ bead: 0, slot: "quotient" }], gap: 0 },
          "ArrowDown",
        ),
      ).toEqual({ path: [{ bead: 0, slot: "dividend" }], gap: 2 });
      expect(
        press(
          root,
          { path: [{ bead: 0, slot: "divisor" }], gap: 0 },
          "ArrowUp",
        ),
      ).toEqual({ path: [{ bead: 0, slot: "quotient" }], gap: 1 });
    });

    describe("through slot arrays", () => {
      describe("a grid", () => {
        // (a)/([ b  cd ; ef  g ]) x
        const root = [
          bead(
            fraction,
            {},
            {
              numerator: [c("a")],
              denominator: [
                bead(
                  matrix,
                  {},
                  {
                    cells: [
                      [{ entry: [c("b")] }, { entry: [c("c"), c("d")] }],
                      [{ entry: [c("e"), c("f")] }, { entry: [c("g")] }],
                    ],
                  },
                ),
              ],
            },
          ),
          c("x"),
        ];
        const denominator = { bead: 0, slot: "denominator" };

        test("Up and Down stay in the same column, landing at the end of the cell", () => {
          expect(
            press(
              root,
              {
                path: [
                  denominator,
                  { bead: 0, array: "cells", row: 0, col: 0, slot: "entry" },
                ],
                gap: 0,
              },
              "ArrowDown",
            ),
          ).toEqual({
            path: [
              denominator,
              { bead: 0, array: "cells", row: 1, col: 0, slot: "entry" },
            ],
            gap: 2,
          });
          expect(
            press(
              root,
              {
                path: [
                  denominator,
                  { bead: 0, array: "cells", row: 1, col: 1, slot: "entry" },
                ],
                gap: 0,
              },
              "ArrowUp",
            ),
          ).toEqual({
            path: [
              denominator,
              { bead: 0, array: "cells", row: 0, col: 1, slot: "entry" },
            ],
            gap: 2,
          });
        });

        test("Up from the first row and Down from the last row pass outward", () => {
          expect(
            press(
              root,
              {
                path: [
                  denominator,
                  { bead: 0, array: "cells", row: 0, col: 1, slot: "entry" },
                ],
                gap: 0,
              },
              "ArrowUp",
            ),
          ).toEqual({ path: [{ bead: 0, slot: "numerator" }], gap: 1 });
          expect(
            press(
              root,
              {
                path: [
                  denominator,
                  { bead: 0, array: "cells", row: 1, col: 0, slot: "entry" },
                ],
                gap: 0,
              },
              "ArrowDown",
            ),
          ).toEqual({ path: [], gap: 2 });
        });

        test("Up from a numerator in the lower row moves to the same column of the row above", () => {
          // [ a  bc ; d  (e)/(f) ]
          const root = [
            bead(
              matrix,
              {},
              {
                cells: [
                  [{ entry: [c("a")] }, { entry: [c("b"), c("c")] }],
                  [
                    { entry: [c("d")] },
                    {
                      entry: [
                        bead(
                          fraction,
                          {},
                          { numerator: [c("e")], denominator: [c("f")] },
                        ),
                      ],
                    },
                  ],
                ],
              },
            ),
          ];
          expect(
            press(
              root,
              {
                path: [
                  { bead: 0, array: "cells", row: 1, col: 1, slot: "entry" },
                  { bead: 0, slot: "numerator" },
                ],
                gap: 0,
              },
              "ArrowUp",
            ),
          ).toEqual({
            path: [{ bead: 0, array: "cells", row: 0, col: 1, slot: "entry" }],
            gap: 2,
          });
        });
      });

      describe("a column of rows", () => {
        // { a if b ; c ; d if ef ; gh if i }, where the second case has no
        // condition
        const root = [
          bead(
            piecewise,
            {},
            {
              cases: [
                { expr: [c("a")], cond: [c("b")] },
                { expr: [c("c")] },
                { expr: [c("d")], cond: [c("e"), c("f")] },
                { expr: [c("g"), c("h")], cond: [c("i")] },
              ],
            },
          ),
        ];

        test("Down and Up from a condition move to the next case's condition", () => {
          expect(
            press(
              root,
              {
                path: [{ bead: 0, array: "cases", item: 2, slot: "cond" }],
                gap: 0,
              },
              "ArrowDown",
            ),
          ).toEqual({
            path: [{ bead: 0, array: "cases", item: 3, slot: "cond" }],
            gap: 1,
          });
          expect(
            press(
              root,
              {
                path: [{ bead: 0, array: "cases", item: 3, slot: "cond" }],
                gap: 0,
              },
              "ArrowUp",
            ),
          ).toEqual({
            path: [{ bead: 0, array: "cases", item: 2, slot: "cond" }],
            gap: 2,
          });
        });

        test("Down and Up from a condition enter a case with no condition as if from the right", () => {
          expect(
            press(
              root,
              {
                path: [{ bead: 0, array: "cases", item: 0, slot: "cond" }],
                gap: 0,
              },
              "ArrowDown",
            ),
          ).toEqual({
            path: [{ bead: 0, array: "cases", item: 1, slot: "expr" }],
            gap: 1,
          });
          expect(
            press(
              root,
              {
                path: [{ bead: 0, array: "cases", item: 2, slot: "cond" }],
                gap: 0,
              },
              "ArrowUp",
            ),
          ).toEqual({
            path: [{ bead: 0, array: "cases", item: 1, slot: "expr" }],
            gap: 1,
          });
        });

        test("Down and Up from an expression move to the next case's expression", () => {
          expect(
            press(
              root,
              {
                path: [{ bead: 0, array: "cases", item: 2, slot: "expr" }],
                gap: 0,
              },
              "ArrowDown",
            ),
          ).toEqual({
            path: [{ bead: 0, array: "cases", item: 3, slot: "expr" }],
            gap: 2,
          });
          expect(
            press(
              root,
              {
                path: [{ bead: 0, array: "cases", item: 1, slot: "expr" }],
                gap: 0,
              },
              "ArrowUp",
            ),
          ).toEqual({
            path: [{ bead: 0, array: "cases", item: 0, slot: "expr" }],
            gap: 1,
          });
        });

        test("Up from the first case and Down from the last case pass outward", () => {
          expect(
            press(
              root,
              {
                path: [{ bead: 0, array: "cases", item: 0, slot: "expr" }],
                gap: 1,
              },
              "ArrowUp",
            ),
          ).toEqual({ path: [], gap: 0 });
          expect(
            press(
              root,
              {
                path: [{ bead: 0, array: "cases", item: 3, slot: "cond" }],
                gap: 0,
              },
              "ArrowDown",
            ),
          ).toEqual({ path: [], gap: 1 });
        });
      });
    });

    describe("passing outward", () => {
      // (x^(a) √[n](b))/(cd)
      const root = [
        bead(
          fraction,
          {},
          {
            numerator: [
              c("x"),
              bead(subsup, {}, { sup: [c("a")] }),
              bead(radical, {}, { index: [c("n")], radicand: [c("b")] }),
            ],
            denominator: [c("c"), c("d")],
          },
        ),
      ];
      const numerator = { bead: 0, slot: "numerator" };

      test("Down from a superscript with no subscript passes to the enclosing column", () => {
        expect(
          press(
            root,
            { path: [numerator, { bead: 1, slot: "sup" }], gap: 0 },
            "ArrowDown",
          ),
        ).toEqual({ path: [{ bead: 0, slot: "denominator" }], gap: 2 });
      });

      test("Up and Down inside a row pass to the enclosing column", () => {
        expect(
          press(
            root,
            { path: [numerator, { bead: 2, slot: "radicand" }], gap: 0 },
            "ArrowDown",
          ),
        ).toEqual({ path: [{ bead: 0, slot: "denominator" }], gap: 2 });
        expect(
          press(
            root,
            { path: [numerator, { bead: 2, slot: "index" }], gap: 1 },
            "ArrowDown",
          ),
        ).toEqual({ path: [{ bead: 0, slot: "denominator" }], gap: 2 });
      });

      test("Up from a bead in the denominator passes to the enclosing column", () => {
        // (ab)/(√(c))
        const root = [
          bead(
            fraction,
            {},
            {
              numerator: [c("a"), c("b")],
              denominator: [bead(radical, {}, { radicand: [c("c")] })],
            },
          ),
        ];
        expect(
          press(
            root,
            {
              path: [
                { bead: 0, slot: "denominator" },
                { bead: 0, slot: "radicand" },
              ],
              gap: 0,
            },
            "ArrowUp",
          ),
        ).toEqual({ path: [{ bead: 0, slot: "numerator" }], gap: 2 });
      });

      test("Down from a sum's lower limit passes outward, past the sum's row", () => {
        // (Σ_(i) a)/(b)
        const root = [
          bead(
            fraction,
            {},
            {
              numerator: [bead(sum, {}, { lower: [c("i")], body: [c("a")] })],
              denominator: [c("b")],
            },
          ),
        ];
        expect(
          press(
            root,
            {
              path: [
                { bead: 0, slot: "numerator" },
                { bead: 0, slot: "lower" },
              ],
              gap: 0,
            },
            "ArrowDown",
          ),
        ).toEqual({ path: [{ bead: 0, slot: "denominator" }], gap: 1 });
      });
    });

    describe("the root fallback", () => {
      // x √[n](a) y^(b)
      const root = [
        c("x"),
        bead(radical, {}, { index: [c("n")], radicand: [c("a")] }),
        c("y"),
        bead(subsup, {}, { sup: [c("b")] }),
      ];

      test("Up and Down in the root strand go to its start and end", () => {
        expect(press(root, { path: [], gap: 2 }, "ArrowUp")).toEqual({
          path: [],
          gap: 0,
        });
        expect(press(root, { path: [], gap: 2 }, "ArrowDown")).toEqual({
          path: [],
          gap: 4,
        });
      });

      test("Up and Down that nothing handles go to the start and end of the root strand", () => {
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "radicand" }], gap: 1 },
            "ArrowUp",
          ),
        ).toEqual({ path: [], gap: 0 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "index" }], gap: 0 },
            "ArrowDown",
          ),
        ).toEqual({ path: [], gap: 4 });
        expect(
          press(
            root,
            { path: [{ bead: 3, slot: "sup" }], gap: 0 },
            "ArrowDown",
          ),
        ).toEqual({ path: [], gap: 4 });
        expect(
          press(root, { path: [{ bead: 3, slot: "sup" }], gap: 1 }, "ArrowUp"),
        ).toEqual({ path: [], gap: 0 });
      });

      test("Up from the numerator and Down from the denominator of a fraction go to the edges of the input", () => {
        // x (a)/(b) y
        const root = [
          c("x"),
          bead(fraction, {}, { numerator: [c("a")], denominator: [c("b")] }),
          c("y"),
        ];
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "numerator" }], gap: 1 },
            "ArrowUp",
          ),
        ).toEqual({ path: [], gap: 0 });
        expect(
          press(
            root,
            { path: [{ bead: 1, slot: "denominator" }], gap: 0 },
            "ArrowDown",
          ),
        ).toEqual({ path: [], gap: 3 });
      });

      test("Up and Down in an empty input leave the caret unchanged", () => {
        expect(press([], { path: [], gap: 0 }, "ArrowUp")).toEqual({
          path: [],
          gap: 0,
        });
        expect(press([], { path: [], gap: 0 }, "ArrowDown")).toEqual({
          path: [],
          gap: 0,
        });
      });
    });

    test("return the contents unchanged", () => {
      const root = [
        bead(fraction, {}, { numerator: [c("a")], denominator: [c("b")] }),
      ];
      const copy = JSON.parse(JSON.stringify(root));
      const result = moveCaret(
        { root, caret: { path: [{ bead: 0, slot: "numerator" }], gap: 0 } },
        "ArrowDown",
        { beadTypes },
      );
      expect(result).toEqual({
        root: copy,
        caret: { path: [{ bead: 0, slot: "denominator" }], gap: 1 },
      });
      expect(root).toEqual(copy);
    });
  });

  describe("Home and End", () => {
    // x a/(b c^(de)) y
    const root = [
      c("x"),
      bead(
        fraction,
        {},
        {
          numerator: [c("a")],
          denominator: [
            c("b"),
            c("c"),
            bead(subsup, {}, { sup: [c("d"), c("e")] }),
          ],
        },
      ),
      c("y"),
    ];
    const sup = [
      { bead: 1, slot: "denominator" },
      { bead: 2, slot: "sup" },
    ];

    test("Home and End in the root strand go to its start and end", () => {
      expect(press(root, { path: [], gap: 1 }, "Home")).toEqual({
        path: [],
        gap: 0,
      });
      expect(press(root, { path: [], gap: 1 }, "End")).toEqual({
        path: [],
        gap: 3,
      });
    });

    test("Home and End inside a slot go to the start and end of its strand", () => {
      expect(press(root, { path: sup, gap: 1 }, "Home")).toEqual({
        path: [
          { bead: 1, slot: "denominator" },
          { bead: 2, slot: "sup" },
        ],
        gap: 0,
      });
      expect(press(root, { path: sup, gap: 1 }, "End")).toEqual({
        path: [
          { bead: 1, slot: "denominator" },
          { bead: 2, slot: "sup" },
        ],
        gap: 2,
      });
    });

    test("Home and End inside a slot array go to the start and end of the slot's strand", () => {
      // [ab]
      const root = [
        bead(matrix, {}, { cells: [[{ entry: [c("a"), c("b")] }]] }),
      ];
      const path = [{ bead: 0, array: "cells", row: 0, col: 0, slot: "entry" }];
      expect(press(root, { path, gap: 1 }, "Home")).toEqual({
        path: [{ bead: 0, array: "cells", row: 0, col: 0, slot: "entry" }],
        gap: 0,
      });
      expect(press(root, { path, gap: 1 }, "End")).toEqual({
        path: [{ bead: 0, array: "cells", row: 0, col: 0, slot: "entry" }],
        gap: 2,
      });
    });

    test("Home at the start and End at the end of a slot's strand go to the start and end of the root strand", () => {
      expect(press(root, { path: sup, gap: 0 }, "Home")).toEqual({
        path: [],
        gap: 0,
      });
      expect(press(root, { path: sup, gap: 2 }, "End")).toEqual({
        path: [],
        gap: 3,
      });
    });

    test("Home and End in an empty slot go to the start and end of the root strand", () => {
      // x ()/() y
      const root = [c("x"), bead(fraction, {}), c("y")];
      const path = [{ bead: 1, slot: "denominator" }];
      expect(press(root, { path, gap: 0 }, "Home")).toEqual({
        path: [],
        gap: 0,
      });
      expect(press(root, { path, gap: 0 }, "End")).toEqual({
        path: [],
        gap: 3,
      });
    });

    test("pressing End twice goes to the end of the slot's strand, then of the root strand", () => {
      const once = press(root, { path: sup, gap: 0 }, "End");
      expect(once).toEqual({
        path: [
          { bead: 1, slot: "denominator" },
          { bead: 2, slot: "sup" },
        ],
        gap: 2,
      });
      expect(press(root, once, "End")).toEqual({ path: [], gap: 3 });
    });

    test("Home at the start and End at the end of the root strand leave the caret unchanged", () => {
      expect(press(root, { path: [], gap: 0 }, "Home")).toEqual({
        path: [],
        gap: 0,
      });
      expect(press(root, { path: [], gap: 3 }, "End")).toEqual({
        path: [],
        gap: 3,
      });
      expect(press([], { path: [], gap: 0 }, "Home")).toEqual({
        path: [],
        gap: 0,
      });
      expect(press([], { path: [], gap: 0 }, "End")).toEqual({
        path: [],
        gap: 0,
      });
    });

    test("return the contents unchanged", () => {
      const copy = JSON.parse(JSON.stringify(root));
      const result = moveCaret({ root, caret: { path: sup, gap: 2 } }, "End", {
        beadTypes,
      });
      expect(result).toEqual({ root: copy, caret: { path: [], gap: 3 } });
      expect(root).toEqual(copy);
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
