import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, limit, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";

// The `limits` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules (#68) and the words chosen in #74.

const { beadTypes } = resolvePlugins([defaults()]);
const config = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

describe("limit", () => {
  test.each(["verbose", "brief", "superbrief"] as const)(
    "a limit, %s",
    (verbosity) => {
      const lim = bead(limit, {}, { lower: chars("x→0") });
      expect(read([lim, ...chars("f")], verbosity)).toBe(
        "limit Underscript x right arrow 0 Endscripts f",
      );
    },
  );

  test("a limit with both", () => {
    expect(
      read([bead(limit, {}, { lower: chars("n"), upper: chars("2") })]),
    ).toBe("limit Underscript n Overscript 2 Endscripts");
  });
});
