import type { StandardSchemaV1 } from "@standard-schema/spec";
import { describe, expect, test } from "vitest";
import {
  bead,
  char,
  defaultBeadTypes,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
  type PropertiesSchema,
} from "./index.js";

function validate(schema: PropertiesSchema | undefined, value: unknown) {
  return schema!["~standard"].validate(value) as StandardSchemaV1.Result<
    Record<string, unknown>
  >;
}

describe("built-in bead types", () => {
  test("defaultBeadTypes holds every built-in, each exported on its own", () => {
    expect(defaultBeadTypes).toEqual([
      char,
      fraction,
      subsup,
      radical,
      matrix,
      sum,
      integral,
      limit,
      piecewise,
      system,
    ]);
    expect(defaultBeadTypes.map((t) => t.name)).toEqual([
      "char",
      "fraction",
      "subsup",
      "radical",
      "matrix",
      "sum",
      "integral",
      "limit",
      "piecewise",
      "system",
    ]);
  });

  test("a char holds one string value", () => {
    expect(validate(char.properties, { value: "x" })).toEqual({
      value: { value: "x" },
    });
    expect(validate(char.properties, { value: 1 }).issues).toBeDefined();
    expect(validate(char.properties, {}).issues).toBeDefined();
    expect(validate(char.properties, "x").issues).toBeDefined();
  });

  test("a piecewise function's separator is one of a fixed set", () => {
    for (const separator of [",", ";", "space", "if"]) {
      expect(validate(piecewise.properties, { separator })).toEqual({
        value: { separator },
      });
    }
    expect(
      validate(piecewise.properties, { separator: "otherwise" }).issues,
    ).toBeDefined();
  });

  test("bead types without properties take none", () => {
    for (const type of defaultBeadTypes) {
      if (type === char || type === piecewise) continue;
      expect(type.properties).toBeUndefined();
    }
  });

  test("beads of the built-ins fill in their slots", () => {
    expect(bead(fraction)).toEqual({
      type: "fraction",
      properties: {},
      slots: { numerator: [], denominator: [] },
    });
    expect(bead(subsup)).toEqual({
      type: "subsup",
      properties: {},
      slots: { sup: null, sub: null },
    });
    expect(bead(radical).slots).toEqual({ index: null, radicand: [] });
    expect(bead(char, { value: "a" })).toEqual({
      type: "char",
      properties: { value: "a" },
      slots: {},
    });
  });
});
