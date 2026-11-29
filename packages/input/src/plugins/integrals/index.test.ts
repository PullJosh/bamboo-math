import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, integral, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";

// The `integrals` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules (#68) and the words chosen in #74.

const { beadTypes } = resolvePlugins([defaults()]);
const config = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

describe("integral", () => {
  test.each([
    ["verbose", "integral Subscript 0 Superscript 1 Baseline x d x"],
    ["brief", "integral Sub 0 Sup 1 Base x d x"],
    ["superbrief", "integral Sub 0 Sup 1 Base x d x"],
  ] as const)(
    "its limits are scripts, the lower first, %s",
    (verbosity, expected) => {
      const both = bead(integral, {}, { lower: chars("0"), upper: chars("1") });
      expect(read([both, ...chars("xdx")], verbosity)).toBe(expected);
    },
  );

  test("only the limits that are there are read", () => {
    expect(
      read([bead(integral, {}, { lower: chars("R") }), ...chars("f")]),
    ).toBe("integral Subscript cap R Baseline f");
    expect(read([bead(integral), ...chars("f")])).toBe("integral f");
  });
});
