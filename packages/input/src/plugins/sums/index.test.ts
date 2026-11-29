import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, sum, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";

// The `sums` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules (#68) and the words chosen in #74.

const { beadTypes } = resolvePlugins([defaults()]);
const config = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

describe("sum", () => {
  test.each(["verbose", "brief", "superbrief"] as const)(
    "a sum's limits are Underscript and Overscript, %s",
    (verbosity) => {
      const both = bead(sum, {}, { lower: chars("n=1"), upper: chars("∞") });
      expect(read([both, ...chars("a")], verbosity)).toBe(
        "sigma summation Underscript n equals 1 Overscript infinity Endscripts a",
      );
    },
  );

  test("only the limits that are there are read", () => {
    expect(read([bead(sum, {}, { lower: chars("i") }), ...chars("a")])).toBe(
      "sigma summation Underscript i Endscripts a",
    );
    expect(read([bead(sum, {}, { upper: chars("n") }), ...chars("a")])).toBe(
      "sigma summation Overscript n Endscripts a",
    );
    expect(read([bead(sum), ...chars("a")])).toBe("sigma summation a");
  });

  test("an empty limit is blank", () => {
    expect(read([bead(sum, {}, { lower: [] })])).toBe(
      "sigma summation Underscript blank Endscripts",
    );
  });
});
