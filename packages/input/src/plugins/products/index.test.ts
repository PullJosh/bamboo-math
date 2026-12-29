import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, product, type Strand } from "@bamboo-math/strands";
import { chars } from "../../fixtures/index.js";

// The `products` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules.

const { beadTypes } = resolvePlugins([defaults()]);
const config = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

describe("product", () => {
  test.each(["verbose", "brief", "superbrief"] as const)(
    "a product's limits are Underscript and Overscript, %s",
    (verbosity) => {
      const both = bead(
        product,
        {},
        { lower: chars("n=1"), upper: chars("∞") },
      );
      expect(read([both, ...chars("a")], verbosity)).toBe(
        "product Underscript n equals 1 Overscript infinity Endscripts a",
      );
    },
  );

  test("only the limits that are there are read", () => {
    expect(
      read([bead(product, {}, { lower: chars("i") }), ...chars("a")]),
    ).toBe("product Underscript i Endscripts a");
    expect(
      read([bead(product, {}, { upper: chars("n") }), ...chars("a")]),
    ).toBe("product Overscript n Endscripts a");
    expect(read([bead(product), ...chars("a")])).toBe("product a");
  });

  test("an empty limit is blank", () => {
    expect(read([bead(product, {}, { lower: [] })])).toBe(
      "product Underscript blank Endscripts",
    );
  });
});
