import { testSerializers } from "./fixtures/index.js";
import { describe, expect, expectTypeOf, test } from "vitest";
import { z } from "zod";
import { bead, defineBeadType, type BeadOf } from "./bead-type.js";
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
  serialize: testSerializers,
  name: "char",
  properties: z.object({ value: z.string() }),
});

const subsup = defineBeadType({
  serialize: testSerializers,
  name: "subsup",
  layout: col(optional("sup"), optional("sub")),
});

const fraction = defineBeadType({
  serialize: testSerializers,
  name: "fraction",
  layout: col(slot("numerator"), slot("denominator")),
});

const radical = defineBeadType({
  serialize: testSerializers,
  name: "radical",
  layout: row(optional("index"), slot("radicand")),
});

const sum = defineBeadType({
  serialize: testSerializers,
  name: "sum",
  layout: row(col(optional("upper"), optional("lower")), slot("body")),
});

const accent = defineBeadType({
  serialize: testSerializers,
  name: "accent",
  properties: z.object({
    style: z.enum(["hat", "bar", "tilde"]).default("hat"),
  }),
  layout: slot("body"),
});

const matrix = defineBeadType({
  serialize: testSerializers,
  name: "matrix",
  properties: z.object({
    delimiterStyle: z.enum(["none", "parenthesis", "bracket"]).default("none"),
  }),
  layout: grid("cells", slot("entry")),
});

const piecewise = defineBeadType({
  serialize: testSerializers,
  name: "piecewise",
  layout: colArray("cases", row(slot("expr"), optional("cond"))),
});

const system = defineBeadType({
  serialize: testSerializers,
  name: "system",
  layout: colArray("equations", slot("eq")),
});

type Char = BeadOf<typeof char>;
type SubSup = BeadOf<typeof subsup>;

const c = (value: string) => bead(char, { value });

// y=x²
const root: (Char | SubSup)[] = [
  { type: "char", properties: { value: "y" }, slots: {} },
  { type: "char", properties: { value: "=" }, slots: {} },
  { type: "char", properties: { value: "x" }, slots: {} },
  {
    type: "subsup",
    properties: {},
    slots: {
      sup: [{ type: "char", properties: { value: "2" }, slots: {} }],
      sub: null,
    },
  },
];

describe("defineBeadType", () => {
  test("defaults to no properties schema", () => {
    expect(subsup.properties).toBeUndefined();
  });

  test("returns the bead type as plain data, with a missing layout as an empty row", () => {
    expect(char).toEqual({
      name: "char",
      properties: char.properties,
      layout: { kind: "row", readFrom: "left", children: [] },
      serialize: testSerializers,
    });
  });

  test("normalizes slots, optional slots, rows and columns", () => {
    expect(sum.layout).toEqual({
      kind: "row",
      readFrom: "left",
      children: [
        {
          kind: "col",
          readFrom: "top",
          children: [
            { kind: "slot", name: "upper", optional: true },
            { kind: "slot", name: "lower", optional: true },
          ],
        },
        { kind: "slot", name: "body", optional: false },
      ],
    });
    expect(accent.layout).toEqual({
      kind: "slot",
      name: "body",
      optional: false,
    });
  });

  test("normalizes row and column slot arrays, filling in default limits", () => {
    expect(system.layout).toEqual({
      kind: "colArray",
      name: "equations",
      template: { kind: "slot", name: "eq", optional: false },
      readFrom: "top",
      min: 1,
      max: null,
    });
    expect(rowArray("terms", slot("term"), { min: 0, max: 5 })).toEqual({
      kind: "rowArray",
      name: "terms",
      template: { kind: "slot", name: "term", optional: false },
      readFrom: "left",
      min: 0,
      max: 5,
    });
  });

  test("normalizes grids, filling in default limits", () => {
    expect(matrix.layout).toEqual({
      kind: "grid",
      name: "cells",
      template: { kind: "slot", name: "entry", optional: false },
      readFrom: "top-left",
      readBy: "rows",
      minRows: 1,
      maxRows: null,
      minCols: 1,
      maxCols: null,
    });
    expect(
      grid("cells", slot("entry"), { minRows: 2, maxCols: 1 }),
    ).toMatchObject({ minRows: 2, maxRows: null, minCols: 1, maxCols: 1 });
  });

  test("takes where each group's reading starts", () => {
    expect(col({ readFrom: "bottom" }, slot("a"), slot("b"))).toEqual({
      kind: "col",
      readFrom: "bottom",
      children: [
        { kind: "slot", name: "a", optional: false },
        { kind: "slot", name: "b", optional: false },
      ],
    });
    expect(row({ readFrom: "right" }, slot("a"))).toMatchObject({
      kind: "row",
      readFrom: "right",
    });
    expect(colArray("rows", slot("a"), { readFrom: "bottom" })).toMatchObject({
      readFrom: "bottom",
      min: 1,
    });
    expect(rowArray("items", slot("a"), { readFrom: "right" })).toMatchObject({
      readFrom: "right",
    });
    expect(
      grid("cells", slot("a"), { readFrom: "bottom-right", readBy: "columns" }),
    ).toMatchObject({ readFrom: "bottom-right", readBy: "columns" });
  });

  test("throws when a group reads from a side it doesn't have", () => {
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: a column reads from the top or bottom
        layout: col({ readFrom: "left" }, slot("a")),
      }),
    ).toThrow(/"top" or "bottom"/);
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: a grid reads from a corner
        layout: grid("cells", slot("a"), { readFrom: "top" }),
      }),
    ).toThrow(/"top-left"/);
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: a grid reads by rows or columns
        layout: grid("cells", slot("a"), { readBy: "diagonals" }),
      }),
    ).toThrow(/"rows" or "columns"/);
  });

  test("stores a layout that survives a JSON round trip", () => {
    for (const type of [subsup, sum, accent, matrix, piecewise, system]) {
      expect(JSON.parse(JSON.stringify(type.layout))).toEqual(type.layout);
    }
  });

  test("throws on a bare string instead of a slot", () => {
    expect(() =>
      // @ts-expect-error: slots are written slot(name)
      defineBeadType({ serialize: testSerializers, name: "x", layout: "body" }),
    ).toThrow();
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: slots are written slot(name)
        layout: row("a", slot("b")),
      }),
    ).toThrow();
  });

  test("throws when two slots share a name", () => {
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        layout: row(slot("a"), optional("a")),
      }),
    ).toThrow(/"a"/);
  });

  test("throws when a slot array shares a name with a slot", () => {
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        layout: col(slot("rows"), colArray("rows", slot("cell"))),
      }),
    ).toThrow(/"rows"/);
  });

  test("throws when two slots in a template share a name", () => {
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        layout: colArray("rows", row(slot("a"), slot("a"))),
      }),
    ).toThrow(/"a"/);
  });

  test("scopes names in a template to each item", () => {
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        layout: col(slot("body"), rowArray("items", slot("body"))),
      }),
    ).not.toThrow();
  });

  test("throws when optional wraps anything but a slot name", () => {
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: optional takes a single slot name
        layout: optional(row(slot("a"), slot("b"))),
      }),
    ).toThrow(/optional/);
  });

  test("throws when optional is the direct child of a slot array", () => {
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: items of a slot array always exist
        layout: colArray("rows", optional("eq")),
      }),
    ).toThrow(/optional/);
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: items of a slot array always exist
        layout: grid("cells", optional("entry")),
      }),
    ).toThrow(/optional/);
  });

  test("throws when a slot array is nested inside another's template", () => {
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: slot arrays can't be nested
        layout: colArray("rows", row(slot("a"), rowArray("b", slot("c")))),
      }),
    ).toThrow(/"b"/);
    expect(() =>
      defineBeadType({
        serialize: testSerializers,
        name: "x",
        // @ts-expect-error: slot arrays can't be nested
        layout: grid("cells", colArray("rows", slot("a"))),
      }),
    ).toThrow(/"rows"/);
  });
});

describe("BeadOf", () => {
  test("infers properties from the schema", () => {
    expectTypeOf<Char["properties"]>().toEqualTypeOf<{ value: string }>();
  });

  test("uses the bead type's name", () => {
    expectTypeOf<SubSup["type"]>().toEqualTypeOf<"subsup">();
  });

  test("infers no slots when there is no layout", () => {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- a bead type with no layout has exactly the empty slots object
    expectTypeOf<Char["slots"]>().toEqualTypeOf<{}>();
  });

  test("infers strands for required slots and null for absent optional ones", () => {
    expectTypeOf<BeadOf<typeof accent>["slots"]>().toEqualTypeOf<{
      body: Strand;
    }>();
    expectTypeOf<BeadOf<typeof sum>["slots"]>().toEqualTypeOf<{
      upper: Strand | null;
      lower: Strand | null;
      body: Strand;
    }>();
  });

  test("infers an array of records for a row or column slot array", () => {
    expectTypeOf<BeadOf<typeof system>["slots"]>().toEqualTypeOf<{
      equations: { eq: Strand }[];
    }>();
    expectTypeOf<BeadOf<typeof piecewise>["slots"]>().toEqualTypeOf<{
      cases: { expr: Strand; cond: Strand | null }[];
    }>();
  });

  test("infers an array of rows of records for a grid", () => {
    expectTypeOf<BeadOf<typeof matrix>["slots"]>().toEqualTypeOf<{
      cells: { entry: Strand }[][];
    }>();
  });

  test("ignores whether slots are arranged in a row or a column", () => {
    const stacked = defineBeadType({
      serialize: testSerializers,
      name: "radical",
      layout: col(optional("index"), slot("radicand")),
    });
    expectTypeOf<BeadOf<typeof stacked>>().toEqualTypeOf<
      BeadOf<typeof radical>
    >();
    expect(bead(stacked, {})).toEqual(bead(radical, {}));
  });

  test("produces beads that fit in a strand", () => {
    expectTypeOf(root).toExtend<Strand>();
    expectTypeOf<
      BeadOf<typeof matrix | typeof piecewise | typeof sum>
    >().toExtend<Strand[number]>();
  });
});

describe("bead", () => {
  test("builds the same beads as writing them out by hand", () => {
    expect([
      c("y"),
      c("="),
      c("x"),
      bead(subsup, {}, { sup: [c("2")] }),
    ]).toEqual(root);
  });

  test("fills required slots with empty strands and optional slots with null", () => {
    expect(bead(radical, {})).toEqual({
      type: "radical",
      properties: {},
      slots: { index: null, radicand: [] },
    });
    expect(bead(fraction, {})).toEqual({
      type: "fraction",
      properties: {},
      slots: { numerator: [], denominator: [] },
    });
  });

  test("keeps an empty optional slot distinct from an absent one", () => {
    expect(bead(subsup, {}, { sub: [], sup: [c("2")] }).slots).toEqual({
      sub: [],
      sup: [c("2")],
    });
    expect(bead(subsup, {}, { sup: [c("2")] }).slots).toEqual({
      sub: null,
      sup: [c("2")],
    });
  });

  test("accepts a strand in a slot", () => {
    expect(bead(subsup, {}, { sup: [c("2"), c("3")] }).slots.sup).toEqual([
      c("2"),
      c("3"),
    ]);
  });

  test("fills a slot array that is left out with its minimum number of items", () => {
    expect(bead(system, {}).slots).toEqual({ equations: [{ eq: [] }] });
    expect(bead(piecewise, {}).slots).toEqual({
      cases: [{ expr: [], cond: null }],
    });
    const list = defineBeadType({
      serialize: testSerializers,
      name: "list",
      layout: rowArray("items", slot("item"), { min: 3 }),
    });
    expect(bead(list, {}).slots).toEqual({
      items: [{ item: [] }, { item: [] }, { item: [] }],
    });
  });

  test("leaves a slot array with min: 0 empty", () => {
    const list = defineBeadType({
      serialize: testSerializers,
      name: "list",
      layout: rowArray("items", slot("item"), { min: 0 }),
    });
    expect(bead(list, {}).slots).toEqual({ items: [] });
  });

  test("fills in slots left out of partial items", () => {
    expect(
      bead(
        piecewise,
        {},
        { cases: [{ expr: [c("x")], cond: [c("y")] }, { expr: [c("0")] }, {}] },
      ).slots,
    ).toEqual({
      cases: [
        { expr: [c("x")], cond: [c("y")] },
        { expr: [c("0")], cond: null },
        { expr: [], cond: null },
      ],
    });
  });

  test("doesn't check slot arrays against their limits", () => {
    const pair = defineBeadType({
      serialize: testSerializers,
      name: "pair",
      layout: rowArray("items", slot("item"), { min: 2, max: 2 }),
    });
    expect(bead(pair, {}, { items: [{}] }).slots).toEqual({
      items: [{ item: [] }],
    });
  });

  test("fills a grid that is left out with its minimum rows and columns", () => {
    expect(bead(matrix, { delimiterStyle: "none" }).slots).toEqual({
      cells: [[{ entry: [] }]],
    });
    const square = defineBeadType({
      serialize: testSerializers,
      name: "square",
      layout: grid("cells", slot("entry"), { minRows: 2, minCols: 2 }),
    });
    expect(bead(square, {}).slots).toEqual({
      cells: [
        [{ entry: [] }, { entry: [] }],
        [{ entry: [] }, { entry: [] }],
      ],
    });
  });

  test("fills in slots left out of a grid's items", () => {
    const augmented = defineBeadType({
      serialize: testSerializers,
      name: "augmented",
      layout: grid("cells", row(slot("entry"), optional("note"))),
    });
    expect(
      bead(
        augmented,
        {},
        {
          cells: [
            [{ entry: [c("1")] }, {}],
            [{}, { note: [] }],
          ],
        },
      ).slots,
    ).toEqual({
      cells: [
        [
          { entry: [c("1")], note: null },
          { entry: [], note: null },
        ],
        [
          { entry: [], note: null },
          { entry: [], note: [] },
        ],
      ],
    });
  });

  test("returns a bead of the given bead type", () => {
    expectTypeOf(c("y")).toEqualTypeOf<Char>();
    expectTypeOf(bead(subsup, {})).toEqualTypeOf<SubSup>();
    expectTypeOf(bead(matrix, { delimiterStyle: "none" })).toEqualTypeOf<
      BeadOf<typeof matrix>
    >();
  });

  test("rejects properties that don't match the schema", () => {
    // Never called; these only need to fail type checking.
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions -- type-only checks, never called
    () => {
      // @ts-expect-error: value must be a string
      bead(char, { value: 2 });
      // @ts-expect-error: value is required
      bead(char, {});
      // @ts-expect-error: subsup has no properties
      bead(subsup, { value: "x" });
    };
  });

  test("rejects slots the bead type doesn't declare", () => {
    // Never called; these only need to fail type checking.
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions -- type-only checks, never called
    () => {
      // @ts-expect-error: char has no slots
      bead(char, { value: "x" }, { sup: [] });
      // @ts-expect-error: a slot takes a strand, not a single bead
      bead(subsup, {}, { sup: c("2") });
      // @ts-expect-error: subsup has no "over" slot
      bead(subsup, {}, { over: [] });
      // @ts-expect-error: a required slot can't be null
      bead(fraction, {}, { numerator: null });
      // @ts-expect-error: piecewise items have no "eq" slot
      bead(piecewise, {}, { cases: [{ eq: [] }] });
      // @ts-expect-error: a grid is an array of rows
      bead(matrix, { delimiterStyle: "none" }, { cells: [{ entry: [] }] });
    };
  });
});

test("a bead using every kind of combinator survives a JSON round trip", () => {
  const everything = defineBeadType({
    serialize: testSerializers,
    name: "everything",
    layout: col(
      row(optional("label"), slot("title")),
      rowArray("tags", slot("tag")),
      colArray("cases", row(slot("expr"), optional("cond"))),
      grid("cells", slot("entry"), { minRows: 2, minCols: 3 }),
    ),
  });
  const contents = [
    c("a"),
    bead(
      everything,
      {},
      {
        title: [bead(fraction, {}, { numerator: [c("1")] })],
        cases: [{ expr: [c("x")] }, { expr: [], cond: [] }],
      },
    ),
  ];
  expect(JSON.parse(JSON.stringify(contents))).toEqual(contents);
  expect(contents[1]!.slots).toMatchObject({
    label: null,
    tags: [{ tag: [] }],
  });
});
