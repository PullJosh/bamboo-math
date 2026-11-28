import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, system, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";

// The `systems` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules (#68) and the words chosen in #74.

const { beadTypes } = resolvePlugins([defaults()]);
const config = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

const equations = (...items: Strand[]) =>
  bead(system, {}, { equations: items.map((equation) => ({ equation })) });

describe("system", () => {
  const three = equations(chars("x+y=7"), chars("x-y=1"), []);

  test.each([
    [
      "verbose",
      "StartLayout Enlarged left brace 1st Row x plus y equals 7 2nd Row x minus y equals 1 3rd Row blank EndLayout",
    ],
    [
      "brief",
      "StartLayout 1st Row x plus y equals 7 2nd Row x minus y equals 1 3rd Row blank EndLayout",
    ],
    [
      "superbrief",
      "Layout 1st Row x plus y equals 7 2nd Row x minus y equals 1 3rd Row blank EndLayout",
    ],
  ] as const)("each equation is a row, %s", (verbosity, expected) => {
    expect(read([three], verbosity)).toBe(expected);
  });
});
