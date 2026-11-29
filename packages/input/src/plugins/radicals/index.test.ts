import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  radicals,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, radical, subsup, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";

// The `radicals` plugin's bead reading, read through `readAloud` with the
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

const root = (radicand: Strand, index: Strand | null = null) =>
  bead(radical, {}, { radicand, index });

describe("radical", () => {
  test.each([
    ["verbose", "StartRoot x plus 1 EndRoot"],
    ["brief", "StartRoot x plus 1 EndRoot"],
    ["superbrief", "Root x plus 1 EndRoot"],
  ] as const)("a square root, %s", (verbosity, expected) => {
    expect(read([root(chars("x+1"))], verbosity)).toBe(expected);
  });

  test.each([
    ["verbose", "RootIndex 3 StartRoot x EndRoot"],
    ["brief", "RootIndex 3 StartRoot x EndRoot"],
    ["superbrief", "Index 3 Root x EndRoot"],
  ] as const)("with an index, %s", (verbosity, expected) => {
    expect(read([root(chars("x"), chars("3"))], verbosity)).toBe(expected);
  });

  test("an empty index is blank", () => {
    expect(read([root(chars("x"), [])])).toBe(
      "RootIndex blank StartRoot x EndRoot",
    );
  });

  test.each([
    [
      "verbose",
      "NestedRootIndex n NestedStartRoot RootIndex m StartRoot x EndRoot NestedEndRoot",
    ],
    [
      "brief",
      "NestRootIndex n NestStartRoot RootIndex m StartRoot x EndRoot NestEndRoot",
    ],
    ["superbrief", "NestIndex n NestRoot Index m Root x EndRoot NestEndRoot"],
  ] as const)("nested roots, %s", (verbosity, expected) => {
    const nested = root([root(chars("x"), chars("m"))], chars("n"));
    expect(read([nested], verbosity)).toBe(expected);
  });

  test.each([
    [
      "verbose",
      "NestedTwiceStartRoot NestedStartRoot StartRoot x EndRoot NestedEndRoot NestedTwiceEndRoot",
    ],
    [
      "brief",
      "NestTwiceStartRoot NestStartRoot StartRoot x EndRoot NestEndRoot NestTwiceEndRoot",
    ],
    [
      "superbrief",
      "NestTwiceRoot NestRoot Root x EndRoot NestEndRoot NestTwiceEndRoot",
    ],
  ] as const)("roots nested twice, %s", (verbosity, expected) => {
    expect(read([root([root([root(chars("x"))])])], verbosity)).toBe(expected);
  });

  test("a script at the end of the radicand says Baseline before EndRoot", () => {
    expect(read([root([...chars("x"), sup(chars("m"))], chars("n"))])).toBe(
      "RootIndex n StartRoot x Superscript m Baseline EndRoot",
    );
  });
});

describe("requirements", () => {
  test("radicals requires typing, for cbrt's 3", () => {
    expect(() => resolvePlugins([radicals()])).toThrow(
      'The plugin "radicals" requires the plugin "typing".',
    );
  });
});
