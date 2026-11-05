import { describe, expect, test } from "vitest";
import { fraction as fractionStruct } from "@math-libraries/structs";
import * as api from "./index.js";
import {
  bead,
  charBead,
  checkKnownBeadTypes,
  defaultBeadTypes,
  defaultParselets,
  defaultReaders,
  fractionBead,
  integralBead,
  limitBead,
  matrixBead,
  parseStructs,
  piecewiseBead,
  radicalBead,
  subsupBead,
  sumBead,
  systemBead,
  type BeadType,
  type Strand,
} from "./index.js";
import { chars } from "./fixtures/index.js";

declare global {
  interface ImportMeta {
    glob(
      patterns: string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, string>;
  }
}

// Every built-in bead type has a bead definition, made with the public
// `defineBead` (ADR 0029), carrying its built-in drawing and reading. The
// plain bead types stay in `beads` for servers, which parse without drawing.

/** What these tests look at in a bead definition, whatever its bead type. */
type Definition = BeadType & {
  render: unknown;
  read: { name: string; slots?: unknown; speech?: unknown };
};

const definitions: [keyof typeof defaultReaders, Definition][] = [
  ["char", charBead],
  ["fraction", fractionBead],
  ["subsup", subsupBead],
  ["radical", radicalBead],
  ["matrix", matrixBead],
  ["sum", sumBead],
  ["integral", integralBead],
  ["limit", limitBead],
  ["piecewise", piecewiseBead],
  ["system", systemBead],
];

describe("built-in bead definitions", () => {
  test("there's one for every built-in bead type", () => {
    expect(definitions.map(([name]) => name).sort()).toEqual(
      defaultBeadTypes.map((type) => type.name).sort(),
    );
  });

  test.each(definitions)(
    "%s is the built-in bead type, drawn and read",
    (name, definition) => {
      const plain = defaultBeadTypes.find((type) => type.name === name)!;
      expect(definition.name).toBe(name);
      expect(definition.layout).toEqual(plain.layout);
      expect(definition.properties).toBe(plain.properties);
      expect(definition.render).toBeTypeOf("function");
      expect(definition.read.name).toBeTypeOf("string");
    },
  );

  test.each(definitions)(
    "the default reader of %s is its definition's",
    (name, definition) => {
      const reader = defaultReaders[name];
      expect(reader.name).toBe(definition.read.name);
      expect(reader.slots).toEqual(definition.read.slots ?? {});
      expect(reader.speech).toBe(definition.read.speech);
    },
  );

  test("they make the same beads as the plain bead types", () => {
    expect(
      bead(fractionBead, {}, { numerator: chars("1"), denominator: [] }),
    ).toEqual(
      bead(api.fraction, {}, { numerator: chars("1"), denominator: [] }),
    );
  });
});

describe("a server", () => {
  const beadTypes = definitions.map(([, definition]) => definition);

  test("checks and parses saved contents with the bead definitions and parselets", () => {
    const saved = JSON.stringify([
      bead(
        fractionBead,
        {},
        { numerator: chars("1"), denominator: chars("2") },
      ),
    ]);
    const contents = JSON.parse(saved) as Strand;
    expect(() => checkKnownBeadTypes(contents, beadTypes)).not.toThrow();
    expect(parseStructs(contents, defaultParselets, {}).result).toEqual(
      fractionStruct(1, 2),
    );
  });

  test("rejects saved contents with a bead type the definitions don't have", () => {
    const contents = [{ type: "acme/star", properties: {}, slots: {} }];
    expect(() => checkKnownBeadTypes(contents, beadTypes)).toThrow(
      /acme\/star/,
    );
  });

  // The core entry point, which a server imports, never imports
  // `@math-libraries/input/dom`.
  const core = import.meta.glob(
    ["./**/*.ts", "!./**/*.test.ts", "!./dom/**", "!./fixtures/**"],
    { query: "?raw", import: "default", eager: true },
  );

  test.each(Object.entries(core))("%s doesn't import /dom", (_file, source) => {
    expect(source).not.toMatch(/from "(\.\.?\/)+dom\//);
  });
});
