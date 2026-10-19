import { describe, expect, test } from "vitest";
import {
  bead,
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  fraction,
  handleKeyPress,
  defineSlashFraction,
  slashFraction,
  type InputConfig,
  type NumeratorRule,
} from "../index.js";
import { caret, chars, inSlot } from "../fixtures/index.js";

// Input authors' own numerator rules for `/`, which editing scenarios can't
// show because they run with the built-in key handlers.

describe("slashFraction", () => {
  test("uses a custom numerator rule passed to the factory", () => {
    const calls: [number, number][] = [];
    // Takes just the one bead before the caret.
    const lastBead: NumeratorRule = (strand, gap) => {
      calls.push([strand.length, gap]);
      return Math.max(0, gap - 1);
    };
    const config: InputConfig = {
      beadTypes: defaultBeadTypes,
      keyHandlers: [
        defineSlashFraction({ numerator: lastBead }),
        ...defaultKeyHandlers.filter((h) => h !== slashFraction),
      ],
      shorthands: [],
    };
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
