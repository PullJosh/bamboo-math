import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  handleKeyPress,
  resolvePlugins,
} from "../../index.js";
import { bead, fraction } from "@math-libraries/strands";
import { type NumeratorRule } from "./key-handlers.js";
import { chars } from "../../fixtures/index.js";
import { caret, inSlot } from "../../fixtures/scenarios.js";

// Input authors' own numerator rules for `/`, which editing scenarios can't
// show because they run with the built-in key handlers.

describe("slashFraction", () => {
  test("uses a custom numerator rule passed to the fractions plugin", () => {
    const calls: [number, number][] = [];
    // Takes just the one bead before the caret.
    const lastBead: NumeratorRule = (strand, gap) => {
      calls.push([strand.length, gap]);
      return Math.max(0, gap - 1);
    };
    const config = resolvePlugins([
      defaults({ fractions: { numeratorRule: lastBead } }),
    ]);
    const state = { ...createState(chars("2xy")), selection: caret(2) };
    expect(
      handleKeyPress(state, { key: "/" }, config, { platform: "other" })?.state,
    ).toMatchObject({
      root: [
        ...chars("2"),
        bead(fraction, {}, { numerator: chars("x"), denominator: [] }),
        ...chars("y"),
      ],
      selection: caret(0, inSlot(1, "denominator")),
    });
    expect(calls).toEqual([[3, 2]]);
  });
});
