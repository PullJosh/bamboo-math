import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, piecewise, subsup, type Strand } from "@bamboo-math/strands";
import { chars } from "../../fixtures/index.js";

// The `piecewiseFunctions` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules (#68) and the words chosen in #74.

const { beadTypes } = resolvePlugins([defaults()]);
const config = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

const sup = (contents: Strand) => bead(subsup, {}, { sup: contents });
const sub = (contents: Strand) => bead(subsup, {}, { sub: contents });

const cases = (...items: [value: Strand, condition: Strand][]) =>
  bead(
    piecewise,
    { separator: "if" },
    { cases: items.map(([value, condition]) => ({ value, condition })) },
  );

describe("piecewise", () => {
  const absolute = cases(
    [[...chars("x"), sup(chars("2"))], chars("x<0")],
    [chars("x"), chars("x>0")],
  );

  test.each([
    [
      "verbose",
      "StartLayout Enlarged left brace, 1st Case, x squared, if, x less than 0, 2nd Case, x, if, x greater than 0, EndLayout",
    ],
    [
      "brief",
      "StartLayout, 1st Case, x squared, if, x less than 0, 2nd Case, x, if, x greater than 0, EndLayout",
    ],
    [
      "superbrief",
      "Layout, 1st Case, x squared, if, x less than 0, 2nd Case, x, if, x greater than 0, EndLayout",
    ],
  ] as const)("cases with if, %s", (verbosity, expected) => {
    expect(read([absolute], verbosity)).toBe(expected);
  });

  test("an empty condition is if, blank", () => {
    expect(read([cases([chars("0"), []])])).toBe(
      "StartLayout Enlarged left brace, 1st Case, 0, if, blank, EndLayout",
    );
  });

  test("an otherwise is the last case, with no if", () => {
    const step = bead(
      piecewise,
      { separator: "if" },
      {
        cases: [{ value: chars("1"), condition: chars("x>0") }],
        otherwise: chars("0"),
      },
    );
    expect(read([step])).toBe(
      "StartLayout Enlarged left brace, 1st Case, 1, if, x greater than 0, 2nd Case, 0, otherwise, EndLayout",
    );
  });

  test("if is said whatever separator is drawn", () => {
    const comma = bead(
      piecewise,
      { separator: "," },
      { cases: [{ value: chars("1"), condition: chars("x") }] },
    );
    expect(read([comma], "brief")).toBe(
      "StartLayout, 1st Case, 1, if, x, EndLayout",
    );
  });

  test("a value ending in a script says no Baseline before if", () => {
    expect(read([cases([[...chars("x"), sub(chars("n"))], chars("n")])])).toBe(
      "StartLayout Enlarged left brace, 1st Case, x Subscript n, if, n, EndLayout",
    );
  });
});
