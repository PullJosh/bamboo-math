import { describe, expect, expectTypeOf, test } from "vitest";
import { z } from "zod";
import { bead, defineBeadType, type BeadOf } from "./bead-type.js";
import type { Strand } from "./strand.js";

const char = defineBeadType({
  name: "char",
  properties: z.object({ value: z.string() }),
});

const subsup = defineBeadType({
  name: "subsup",
  slots: ["sub", "sup"],
});

type Char = BeadOf<typeof char>;
type SubSup = BeadOf<typeof subsup>;

// y=x²
const root: (Char | SubSup)[] = [
  { type: "char", properties: { value: "y" }, slots: {} },
  { type: "char", properties: { value: "=" }, slots: {} },
  { type: "char", properties: { value: "x" }, slots: {} },
  {
    type: "subsup",
    properties: {},
    slots: {
      sub: [],
      sup: [{ type: "char", properties: { value: "2" }, slots: {} }],
    },
  },
];

describe("defineBeadType", () => {
  test("defaults to no slots", () => {
    expect(char.slots).toEqual([]);
  });

  test("defaults to no properties schema", () => {
    expect(subsup.properties).toBeUndefined();
  });
});

describe("BeadOf", () => {
  test("infers properties from the schema", () => {
    expectTypeOf<Char["properties"]>().toEqualTypeOf<{ value: string }>();
  });

  test("uses the bead type's name and slot names", () => {
    expectTypeOf<SubSup["type"]>().toEqualTypeOf<"subsup">();
    expectTypeOf<keyof SubSup["slots"]>().toEqualTypeOf<"sub" | "sup">();
  });

  test("produces beads that fit in a strand", () => {
    expectTypeOf(root).toExtend<Strand>();
  });
});

test("the example survives a JSON round trip", () => {
  expect(JSON.parse(JSON.stringify(root))).toEqual(root);
});

describe("bead", () => {
  test("builds the same beads as writing them out by hand", () => {
    expect([
      bead(char, { value: "y" }),
      bead(char, { value: "=" }),
      bead(char, { value: "x" }),
      bead(subsup, {}, { sup: [bead(char, { value: "2" })] }),
    ]).toEqual(root);
  });

  test("fills slots that are left out with empty strands", () => {
    expect(bead(subsup, {})).toEqual({
      type: "subsup",
      properties: {},
      slots: { sub: [], sup: [] },
    });
  });

  test("accepts a strand in a slot", () => {
    const two = bead(char, { value: "2" });
    const three = bead(char, { value: "3" });
    expect(bead(subsup, {}, { sup: [two, three] }).slots.sup).toEqual([
      two,
      three,
    ]);
  });

  test("returns a bead of the given bead type", () => {
    expectTypeOf(bead(char, { value: "y" })).toEqualTypeOf<Char>();
    expectTypeOf(bead(subsup, {})).toEqualTypeOf<SubSup>();
  });

  test("rejects properties that don't match the schema", () => {
    // Never called; these only need to fail type checking.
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
    () => {
      // @ts-expect-error: char has no slots
      bead(char, { value: "x" }, { sup: [] });
      // @ts-expect-error: a slot takes a strand, not a single bead
      bead(subsup, {}, { sup: bead(char, { value: "2" }) });
      // @ts-expect-error: subsup has no "over" slot
      bead(subsup, {}, { over: [] });
    };
  });
});
