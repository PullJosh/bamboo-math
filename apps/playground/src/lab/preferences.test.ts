import { defaultPreferences } from "@math-libraries/input";
import { expect, test } from "vitest";
import { preferencesToStart } from "./preferences.js";

test("puts back the defaults a check doesn't name, keeping the verbosity", () => {
  const saved = {
    verbosity: "brief",
    arrowMovementStyle: "reading-order",
    backspaceAndDelete: "move",
    upDownToEdges: true,
  } as const;
  expect(preferencesToStart({}, saved)).toEqual({
    arrowMovementStyle: "layout",
    upDownToEdges: false,
  });
});

test("sets the preferences a check names, the verbosity among them", () => {
  expect(
    preferencesToStart(
      { verbosity: "superbrief", backspaceAndDelete: "delete" },
      defaultPreferences,
    ),
  ).toEqual({ verbosity: "superbrief", backspaceAndDelete: "delete" });
});
