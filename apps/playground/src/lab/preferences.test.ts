import { defaultPreferences } from "../input-source.js";
import { expect, test } from "vitest";
import { preferencesToSet } from "./preferences.js";

test("asks for the defaults a check doesn't name, keeping the verbosity", () => {
  const saved = {
    verbosity: "brief",
    arrowMovementStyle: "reading-order",
    backspaceAndDelete: "delete",
    upDownToEdges: true,
    editingMode: "math",
  } as const;
  expect(preferencesToSet({}, saved)).toEqual({
    arrowMovementStyle: "layout",
    upDownToEdges: false,
  });
});

test("asks for the preferences a check names, the verbosity among them", () => {
  expect(
    preferencesToSet(
      { verbosity: "superbrief", backspaceAndDelete: "move" },
      defaultPreferences,
    ),
  ).toEqual({ verbosity: "superbrief", backspaceAndDelete: "move" });
});

test("asks for nothing when the saved preferences already suit the check", () => {
  expect(
    preferencesToSet(
      { backspaceAndDelete: "move" },
      {
        ...defaultPreferences,
        backspaceAndDelete: "move",
      },
    ),
  ).toEqual({});
});
