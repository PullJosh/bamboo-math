import { describe, test } from "vitest";
import { chars } from "../../chars.js";
import { bead } from "../../bead-type.js";
import { radical } from "../../bead-types.js";
import type { Strand } from "../../strand.js";
import { expectReadsBackExactly } from "../../fixtures/written.js";

describe("writing a leading ±", () => {
  // Its style is written too, so it reads back identical, not only equal.
  test.each<[string, Strand]>([
    ["±x", chars("±x")],
    ["±√2", [...chars("±"), bead(radical, {}, { radicand: chars("2") })]],
    ["±2x", chars("±2x")],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
