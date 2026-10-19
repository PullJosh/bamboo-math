import { describe, expect, test } from "vitest";
import {
  effectivePreference,
  memoryPreferenceStore,
  resolvePreference,
} from "./index.js";

// User preferences live in preference stores, outside the input (ADR 0018).
// Each input uses the stored value if it allows it, and otherwise its own
// starting value.

describe("effectivePreference", () => {
  const choices = {
    start: "verbose",
    allowed: ["verbose", "brief"],
  } as const;

  test("is the stored value when it's allowed", () => {
    expect(effectivePreference("brief", choices)).toBe("brief");
  });

  test("is the starting value when the stored value isn't allowed", () => {
    expect(effectivePreference("superbrief", choices)).toBe("verbose");
  });

  test("is the starting value when nothing is stored", () => {
    expect(effectivePreference(undefined, choices)).toBe("verbose");
  });

  test("is the starting value when the stored value isn't one at all", () => {
    expect(effectivePreference({ level: "brief" }, choices)).toBe("verbose");
    expect(effectivePreference(3, choices)).toBe("verbose");
  });
});

describe("resolvePreference", () => {
  test("defaults to the built-in starting value, with every value allowed", () => {
    expect(resolvePreference("verbosity")).toEqual({
      start: "verbose",
      allowed: ["verbose", "brief", "superbrief"],
    });
    expect(resolvePreference("arrowMovementStyle")).toEqual({
      start: "layout",
      allowed: ["layout", "reading-order"],
    });
    expect(resolvePreference("backspaceAndDelete")).toEqual({
      start: "move",
      allowed: ["move", "delete"],
    });
    expect(resolvePreference("upDownToEdges")).toEqual({
      start: false,
      allowed: [false, true],
    });
  });

  test("takes the input author's starting value and allowed values", () => {
    expect(
      resolvePreference("verbosity", {
        start: "brief",
        allowed: ["brief", "superbrief"],
      }),
    ).toEqual({ start: "brief", allowed: ["brief", "superbrief"] });
  });

  test("starts at the built-in default when it's allowed", () => {
    expect(
      resolvePreference("verbosity", { allowed: ["brief", "verbose"] }),
    ).toEqual({ start: "verbose", allowed: ["brief", "verbose"] });
  });

  test("starts at the first allowed value when the default isn't allowed", () => {
    expect(
      resolvePreference("backspaceAndDelete", { allowed: ["delete"] }),
    ).toEqual({ start: "delete", allowed: ["delete"] });
  });

  test("throws when the starting value isn't allowed", () => {
    expect(() =>
      resolvePreference("verbosity", { start: "brief", allowed: ["verbose"] }),
    ).toThrow(/verbosity.*"brief".*allowed/);
  });

  test("throws when no value is allowed", () => {
    expect(() => resolvePreference("verbosity", { allowed: [] })).toThrow(
      /verbosity/,
    );
  });
});

describe("memoryPreferenceStore", () => {
  test("holds a value, and tells its watchers when it changes", () => {
    const store = memoryPreferenceStore<string>();
    expect(store.get()).toBeUndefined();
    const seen: unknown[] = [];
    const stop = store.subscribe(() => seen.push(store.get()));
    store.set("brief");
    expect(store.get()).toBe("brief");
    stop();
    store.set("verbose");
    expect(seen).toEqual(["brief"]);
  });

  test("can start with a value", () => {
    expect(memoryPreferenceStore("delete").get()).toBe("delete");
  });
});
