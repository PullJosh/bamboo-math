import { describe, expect, test } from "vitest";
import { expectedText, findCheck, labChecks, stepKeys } from "./checks.js";

const named = (name: string) => labChecks.findIndex((c) => c.name === name);

describe("labChecks", () => {
  test("lists the screen reader Scenarios first", () => {
    const marked = labChecks.filter((check) => check.screenReader).length;
    expect(marked).toBeGreaterThan(0);
    expect(labChecks.slice(0, marked).every((c) => c.screenReader)).toBe(true);
    expect(named("Right moves one gap at a time through the root strand")).toBe(
      0,
    );
    expect(named("Shift+letter types a capital")).toBeGreaterThanOrEqual(
      marked,
    );
  });

  test("leaves out Scenarios with no expected announcements", () => {
    expect(
      named("Characters type one after another in the middle of a strand"),
    ).toBe(-1);
    // Saying nothing is an expected announcement.
    expect(
      named("Mod+A says nothing when everything is already selected"),
    ).not.toBe(-1);
  });

  test("finds a check by its Scenario's id", () => {
    const check = findCheck(
      "Typing › Characters › Shift+letter types a capital",
    );
    expect(check?.name).toBe("Shift+letter types a capital");
    expect(findCheck("No such check")).toBeUndefined();
  });
});

describe("expectedText", () => {
  test("resolves the platform, then the verbosity", () => {
    const [step] = findCheck(
      "Typing › Characters › A letter types at the caret",
    )!.steps;
    expect(expectedText(step!.announcement, "mac", "verbose")).toBe("x");
    expect(expectedText(step!.announcement, "windows", "verbose")).toBeNull();
    const shiftRight = labChecks.find(
      (c) => c.focus !== undefined && typeof c.focus === "object",
    )!;
    expect(expectedText(shiftRight.focus, "mac", "superbrief")).toBe(
      "x Frac a Over b EndFrac y",
    );
    expect(expectedText(shiftRight.focus, "mac", "verbose")).toBe(
      "x StartFraction a Over b EndFraction y",
    );
  });

  test("is undefined for a step that isn't checked", () => {
    expect(expectedText(undefined, "mac", "verbose")).toBeUndefined();
  });
});

describe("stepKeys", () => {
  test("names a review command's keys for the platform", () => {
    const press = { key: "W", code: "KeyW", alt: true, shift: true };
    expect(stepKeys(press, "mac")).toEqual({
      label: "⌥⇧W",
      spoken: "Option Shift W",
    });
    expect(stepKeys(press, "windows").label).toBe("Alt+Shift+W");
  });

  test("resolves Mod and the chunk modifier", () => {
    expect(stepKeys({ key: "a", mod: true }, "mac").label).toBe("⌘A");
    expect(stepKeys({ key: "a", mod: true }, "windows").label).toBe("Ctrl+A");
    expect(stepKeys({ key: "ArrowRight", chunk: true }, "mac").label).toBe(
      "⌥→",
    );
  });

  test("leaves a typed character as it is typed", () => {
    expect(stepKeys({ key: "x" }, "mac")).toEqual({ label: "x", spoken: "x" });
  });
});
