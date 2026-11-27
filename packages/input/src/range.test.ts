import { testSerializers } from "@math-libraries/strands/fixtures";
import { describe, expect, test } from "vitest";
import {
  bead,
  defineBeadType,
  grid,
  slot,
  fraction,
  matrix,
  piecewise,
  radical,
  subsup,
} from "@math-libraries/strands";
import { chars, longDivision, prescript, tuple } from "./fixtures/index.js";
import {
  at,
  caret,
  inCell,
  inItem,
  inSlot,
  range,
  select,
  slotRange,
} from "./fixtures/scenarios.js";
import { fixtureConfig } from "./fixtures/plugin.js";
import { rangeOf } from "./range.js";

const config = fixtureConfig;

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

  test("covers every slot of a bead from inside it, unlike the bead itself", () => {
    // x a/b y
    const root = [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
      ...chars("y"),
    ];
    const numerator = at(1, inSlot(1, "numerator"));
    const denominator = at(0, inSlot(1, "denominator"));
    expect(rangeOf(root, select(numerator, denominator), config)).toEqual(
      slotRange({ vertical: "ttb" }, [
        inSlot(1, "numerator"),
        inSlot(1, "denominator"),
      ]),
    );
    expect(rangeOf(root, select(denominator, numerator), config)).toEqual(
      slotRange({ vertical: "btt" }, [
        inSlot(1, "numerator"),
        inSlot(1, "denominator"),
      ]),
    );
    expect(rangeOf(root, select(numerator, at(2)), config)).toEqual(
      range(1, 2, "ltr"),
    );
  });

  test("runs a row's slots left to right", () => {
    // √[n](a)
    const root = [
      bead(radical, {}, { index: chars("n"), radicand: chars("a") }),
    ];
    const index = at(1, inSlot(0, "index"));
    const radicand = at(0, inSlot(0, "radicand"));
    expect(rangeOf(root, select(radicand, index), config)).toEqual(
      slotRange({ horizontal: "rtl" }, [
        inSlot(0, "index"),
        inSlot(0, "radicand"),
      ]),
    );
  });

  test("lists a grid's cells row by row", () => {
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
    expect(rangeOf(root, select(b, c), config)).toEqual(
      slotRange({ horizontal: "rtl", vertical: "ttb" }, [
        inCell(0, "cells", 0, 0, "entry"),
        inCell(0, "cells", 0, 1, "entry"),
        inCell(0, "cells", 1, 0, "entry"),
        inCell(0, "cells", 1, 1, "entry"),
      ]),
    );
  });

  test("lists slots in reading order, with a spatial direction", () => {
    // x^(2)_(1), read from the subscript
    const root = [bead(subsup, {}, { sup: chars("2"), sub: chars("1") })];
    const sup = at(1, inSlot(0, "sup"));
    const sub = at(0, inSlot(0, "sub"));
    expect(rangeOf(root, select(sup, sub), config)).toEqual(
      slotRange({ vertical: "ttb" }, [inSlot(0, "sub"), inSlot(0, "sup")]),
    );
  });

  test("lists a grid's cells in its reading order", () => {
    const table = defineBeadType({
      serialize: testSerializers,
      name: "table",
      layout: grid("cells", slot("entry"), {
        readFrom: "bottom-right",
        readBy: "columns",
      }),
    });
    const entry = () => ({ entry: chars("a") });
    const root = [
      bead(
        table,
        {},
        {
          cells: [
            [entry(), entry()],
            [entry(), entry()],
          ],
        },
      ),
    ];
    const cell = (r: number, c: number) => inCell(0, "cells", r, c, "entry");
    expect(
      rangeOf(root, select(at(0, cell(0, 0)), at(0, cell(1, 1))), {
        beadTypes: [...config.beadTypes, table],
      }),
    ).toEqual(
      slotRange({ horizontal: "ltr", vertical: "ttb" }, [
        cell(1, 1),
        cell(0, 1),
        cell(1, 0),
        cell(0, 0),
      ]),
    );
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

describe("rangeOf with the anchor and head in different slots of one bead", () => {
  // [ a b c ; d e f ; g h i ]
  const grid3 = [
    bead(
      matrix,
      {},
      {
        cells: ["abc", "def", "ghi"].map((row) =>
          [...row].map((c) => ({ entry: chars(c) })),
        ),
      },
    ),
  ];
  const cell = (row: number, col: number) =>
    inCell(0, "cells", row, col, "entry");

  test("covers a column of a grid", () => {
    expect(
      rangeOf(grid3, select(at(0, cell(0, 0)), at(1, cell(2, 0))), config),
    ).toEqual(
      slotRange({ horizontal: "ltr", vertical: "ttb" }, [
        cell(0, 0),
        cell(1, 0),
        cell(2, 0),
      ]),
    );
  });

  test("covers a row of a grid", () => {
    expect(
      rangeOf(grid3, select(at(0, cell(0, 0)), at(1, cell(0, 2))), config),
    ).toEqual(
      slotRange({ horizontal: "ltr", vertical: "ttb" }, [
        cell(0, 0),
        cell(0, 1),
        cell(0, 2),
      ]),
    );
  });

  test("covers a rectangle of a grid, with a direction on each axis", () => {
    expect(
      rangeOf(grid3, select(at(1, cell(2, 2)), at(0, cell(1, 1))), config),
    ).toEqual(
      slotRange({ horizontal: "rtl", vertical: "btt" }, [
        cell(1, 1),
        cell(1, 2),
        cell(2, 1),
        cell(2, 2),
      ]),
    );
    expect(
      rangeOf(grid3, select(at(0, cell(2, 0)), at(0, cell(1, 1))), config),
    ).toEqual(
      slotRange({ horizontal: "ltr", vertical: "btt" }, [
        cell(1, 0),
        cell(1, 1),
        cell(2, 0),
        cell(2, 1),
      ]),
    );
  });

  test("covers a run of a row of items", () => {
    // (a, b, c)
    const root = [
      bead(
        tuple,
        {},
        { entries: [..."abc"].map((c) => ({ entry: chars(c) })) },
      ),
    ];
    const entry = (i: number) => inItem(0, "entries", i, "entry");
    expect(
      rangeOf(root, select(at(1, entry(1)), at(0, entry(0))), config),
    ).toEqual(slotRange({ horizontal: "rtl" }, [entry(0), entry(1)]));
  });

  test("covers a run of the deepest group holding both slots", () => {
    // long division: quotient above divisor and dividend
    const root = [
      bead(
        longDivision,
        {},
        {
          quotient: chars("q"),
          divisor: chars("d"),
          dividend: chars("n"),
        },
      ),
    ];
    expect(
      rangeOf(
        root,
        select(at(0, inSlot(0, "divisor")), at(1, inSlot(0, "dividend"))),
        config,
      ),
    ).toEqual(
      slotRange({ horizontal: "ltr" }, [
        inSlot(0, "divisor"),
        inSlot(0, "dividend"),
      ]),
    );
    expect(
      rangeOf(
        root,
        select(at(0, inSlot(0, "dividend")), at(1, inSlot(0, "quotient"))),
        config,
      ),
    ).toEqual(
      slotRange({ vertical: "btt" }, [
        inSlot(0, "quotient"),
        inSlot(0, "divisor"),
        inSlot(0, "dividend"),
      ]),
    );
  });

  test("covers whole items of a column of items", () => {
    // { a if b ; c if d ; e if f
    const root = [
      bead(
        piecewise,
        { separator: "if" },
        {
          cases: ["ab", "cd", "ef"].map(([v, c]) => ({
            value: chars(v),
            condition: chars(c),
          })),
        },
      ),
    ];
    const value = (i: number) => inItem(0, "cases", i, "value");
    const condition = (i: number) => inItem(0, "cases", i, "condition");
    expect(
      rangeOf(root, select(at(0, value(0)), at(0, value(1))), config),
    ).toEqual(
      slotRange({ vertical: "ttb" }, [
        value(0),
        condition(0),
        value(1),
        condition(1),
      ]),
    );
    expect(
      rangeOf(root, select(at(0, condition(2)), at(0, value(2))), config),
    ).toEqual(slotRange({ horizontal: "rtl" }, [value(2), condition(2)]));
  });

  test("leaves absent slots out", () => {
    // a prescript with a presup and no presub
    const root = [
      bead(prescript, {}, { presup: chars("1"), base: chars("C") }),
    ];
    expect(
      rangeOf(
        root,
        select(at(0, inSlot(0, "presup")), at(1, inSlot(0, "base"))),
        config,
      ),
    ).toEqual(
      slotRange({ horizontal: "ltr" }, [
        inSlot(0, "presup"),
        inSlot(0, "base"),
      ]),
    );
    expect(
      rangeOf(grid3, select(at(0, cell(0, 2)), at(0, cell(2, 0))), config),
    ).toEqual(
      slotRange(
        { horizontal: "rtl", vertical: "ttb" },
        [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => cell(r, c))),
      ),
    );
  });
});
