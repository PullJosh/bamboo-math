import { testSerializers } from "./fixtures/bead-types.js";
import { describe, expect, test } from "vitest";
import { presentSlots } from "./structure-edits.js";
import {
  bead,
  col,
  colArray,
  defineBeadType,
  grid,
  integral,
  limit,
  row,
  rowArray,
  slot,
  subsup,
  product,
  sum,
  type Bead,
  type BeadType,
  type SlotAddress,
  type GridNode,
} from "@bamboo-math/strands";
import { chars } from "./fixtures/index.js";
import { fixtureConfig } from "./fixtures/plugin.js";

// Reading order is the order the math is written out on one line, set by
// where each group of a layout starts reading (ADR 0014). It's seen here
// through `presentSlots`, which lists a bead's present slots in it.

function order(type: BeadType, slots: Record<string, unknown>): SlotAddress[] {
  const config = { beadTypes: [...fixtureConfig.beadTypes, type] };
  return presentSlots(bead(type, {}, slots as never) as Bead, config).map(
    (s) => s.address,
  );
}

describe("reading order of rows and columns", () => {
  test("a column reads from the top by default", () => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "stack",
      layout: col(slot("a"), slot("b"), slot("c")),
    });
    expect(order(type, {})).toEqual([
      { slot: "a" },
      { slot: "b" },
      { slot: "c" },
    ]);
  });

  test("a column can read from the bottom", () => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "stack",
      layout: col({ readFrom: "bottom" }, slot("a"), slot("b"), slot("c")),
    });
    expect(order(type, {})).toEqual([
      { slot: "c" },
      { slot: "b" },
      { slot: "a" },
    ]);
  });

  test("a row can read from the right", () => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "line",
      layout: row({ readFrom: "right" }, slot("a"), slot("b")),
    });
    expect(order(type, {})).toEqual([{ slot: "b" }, { slot: "a" }]);
  });

  test("never cuts across a layout's groups", () => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "nested",
      layout: row(
        { readFrom: "right" },
        col(slot("a"), slot("b")),
        col({ readFrom: "bottom" }, slot("c"), slot("d")),
      ),
    });
    expect(order(type, {})).toEqual([
      { slot: "d" },
      { slot: "c" },
      { slot: "a" },
      { slot: "b" },
    ]);
  });

  test("leaves out absent slots", () => {
    expect(order(subsup, { sup: chars("2") })).toEqual([{ slot: "sup" }]);
  });
});

describe("reading order of slot arrays", () => {
  const items = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ entry: chars(`${i}`) }));

  test("a column slot array can read from the bottom", () => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "lines",
      layout: colArray("lines", slot("entry"), { readFrom: "bottom" }),
    });
    expect(order(type, { lines: items(3) })).toEqual(
      [2, 1, 0].map((item) => ({ array: "lines", item, slot: "entry" })),
    );
  });

  test("a row slot array can read from the right", () => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "entries",
      layout: rowArray("entries", slot("entry"), { readFrom: "right", min: 0 }),
    });
    expect(order(type, { entries: items(3) })).toEqual(
      [2, 1, 0].map((item) => ({ array: "entries", item, slot: "entry" })),
    );
  });

  test("an item's template keeps its own reading order", () => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "cases",
      layout: colArray(
        "cases",
        row({ readFrom: "right" }, slot("value"), slot("condition")),
      ),
    });
    const cases = [
      { value: chars("a"), condition: chars("b") },
      { value: chars("c"), condition: chars("d") },
    ];
    expect(order(type, { cases })).toEqual([
      { array: "cases", item: 0, slot: "condition" },
      { array: "cases", item: 0, slot: "value" },
      { array: "cases", item: 1, slot: "condition" },
      { array: "cases", item: 1, slot: "value" },
    ]);
  });
});

describe("reading order of a grid", () => {
  // A 2 by 3 grid, its cells named by their row and column:
  //   00 01 02
  //   10 11 12
  const cells = [0, 1].map((r) =>
    [0, 1, 2].map((c) => ({ entry: chars(`${r}${c}`) })),
  );
  const cases: [GridNode["readFrom"], GridNode["readBy"], string][] = [
    ["top-left", "rows", "00 01 02 10 11 12"],
    ["top-right", "rows", "02 01 00 12 11 10"],
    ["bottom-left", "rows", "10 11 12 00 01 02"],
    ["bottom-right", "rows", "12 11 10 02 01 00"],
    ["top-left", "columns", "00 10 01 11 02 12"],
    ["top-right", "columns", "02 12 01 11 00 10"],
    ["bottom-left", "columns", "10 00 11 01 12 02"],
    ["bottom-right", "columns", "12 02 11 01 10 00"],
  ];

  test.each(cases)("from the %s by %s", (readFrom, readBy, expected) => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "table",
      layout: grid("cells", slot("entry"), { readFrom, readBy }),
    });
    const read = order(type, { cells }).map((a) =>
      "row" in a ? `${a.row}${a.col}` : "?",
    );
    expect(read.join(" ")).toBe(expected);
  });

  test("reads from the top left by rows by default", () => {
    const type = defineBeadType({
      serialize: testSerializers,
      name: "table",
      layout: grid("cells", slot("entry")),
    });
    const read = order(type, { cells }).map((a) =>
      "row" in a ? `${a.row}${a.col}` : "?",
    );
    expect(read.join(" ")).toBe("00 01 02 10 11 12");
  });
});

describe("built-in bead types", () => {
  test.each([
    ["subsup", subsup, "sup", "sub"],
    ["sum", sum, "upper", "lower"],
    ["product", product, "upper", "lower"],
    ["integral", integral, "upper", "lower"],
    ["limit", limit, "upper", "lower"],
  ] as const)("%s reads its lower slot first", (_name, type, upper, lower) => {
    const slots = { [upper]: chars("a"), [lower]: chars("b") };
    expect(order(type, slots)).toEqual([{ slot: lower }, { slot: upper }]);
  });
});
