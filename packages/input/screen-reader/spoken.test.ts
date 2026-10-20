import { describe, expect, test } from "vitest";
import { spokenIncludes } from "./spoken.js";

describe("spokenIncludes", () => {
  test("finds the announcement among other things said", () => {
    expect(
      spokenIncludes(
        ["math input, edit", "out of fraction"],
        "out of fraction",
      ),
    ).toBe(true);
  });

  test("ignores case, punctuation and spacing, which screen readers change", () => {
    expect(
      spokenIncludes(
        ["Fraction,  numerator;\u00a0blank."],
        "fraction, numerator, blank",
      ),
    ).toBe(true);
  });

  test("finds an announcement split across phrases", () => {
    expect(
      spokenIncludes(
        ["StartFraction a Over", "b EndFraction"],
        "StartFraction a Over b EndFraction",
      ),
    ).toBe(true);
  });

  test("matches MathSpeak's joined words however they are split", () => {
    expect(
      spokenIncludes(
        ["Start Fraction 1 Over 2 End Fraction selected"],
        "StartFraction 1 Over 2 EndFraction selected",
      ),
    ).toBe(true);
    expect(spokenIncludes(["StartStartFraction"], "Start Start Fraction")).toBe(
      true,
    );
  });

  test("matches whole words only", () => {
    expect(spokenIncludes(["xy"], "x")).toBe(false);
    expect(spokenIncludes(["start of numerator"], "end")).toBe(false);
  });

  test("is false when the announcement wasn't said", () => {
    expect(spokenIncludes(["numerator"], "denominator")).toBe(false);
  });
});
