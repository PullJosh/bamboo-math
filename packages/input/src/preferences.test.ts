import { describe, expect, test } from "vitest";
import {
  act,
  createState,
  defineKeyHandler,
  handleKeyPress,
  memoryPreferenceStore,
  type InputConfig,
  type KeyHandler,
  type Transaction,
} from "./index.js";
import { effectivePreference, resolvePreference } from "./preferences.js";
import { bead, fraction } from "@math-libraries/strands";
import { chars } from "./fixtures/index.js";
import { at, caret, inSlot, select } from "./fixtures/scenarios.js";
import { defaultsWith } from "./fixtures/plugin.js";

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

// The core takes the current preferences as plain data, beside the config,
// and returns the ones a transaction changed for the DOM to write.

const config: InputConfig = defaultsWith();

/** A key handler for `key` that runs `handle`. */
const on = (key: string, handle: (tx: Transaction) => void) =>
  defineKeyHandler({ keys: key, handle: (_press, tx) => handle(tx) });

function withHandler(handler: KeyHandler): InputConfig {
  return defaultsWith({ keyHandlers: [handler] });
}

const frac = (num: string, den: string) =>
  bead(fraction, {}, { numerator: chars(num), denominator: chars(den) });

describe("tx.preferences", () => {
  test("get gives the current value, or the default when none is given", () => {
    const seen: unknown[] = [];
    const look = on("#", (tx) => {
      seen.push(tx.preferences.get("verbosity"));
      seen.push(tx.preferences.get("backspaceAndDelete"));
      tx.announce("looked");
    });
    handleKeyPress(createState([]), { key: "#" }, withHandler(look), {
      platform: "other",
      preferences: { verbosity: "brief" },
    });
    expect(seen).toEqual(["brief", "move"]);
  });

  test("allowed gives the values the input allows, or all of them", () => {
    const seen: unknown[] = [];
    const look = on("#", (tx) => {
      seen.push(tx.preferences.allowed("verbosity"));
      seen.push(tx.preferences.allowed("arrowMovementStyle"));
      tx.announce("looked");
    });
    handleKeyPress(createState([]), { key: "#" }, withHandler(look), {
      platform: "other",
      allowedPreferences: { verbosity: ["verbose", "brief"] },
    });
    expect(seen).toEqual([
      ["verbose", "brief"],
      ["layout", "reading-order"],
    ]);
  });

  test("set changes the draft's value and returns what changed, taking the press without an edit", () => {
    const seen: unknown[] = [];
    const cycle = on("#", (tx) => {
      tx.preferences.set("verbosity", "superbrief");
      seen.push(tx.preferences.get("verbosity"));
    });
    const state = createState(chars("x"));
    const after = handleKeyPress(state, { key: "#" }, withHandler(cycle), {
      platform: "other",
    });
    expect(seen).toEqual(["superbrief"]);
    expect(after?.preferences).toEqual({ verbosity: "superbrief" });
    expect(after?.state.root).toBe(state.root);
    expect(after?.state.history.undo).toEqual([]);
  });

  test("setting a value to what it already is takes the press but changes nothing", () => {
    const same = on("#", (tx) => tx.preferences.set("verbosity", "verbose"));
    const after = handleKeyPress(
      createState([]),
      { key: "#" },
      withHandler(same),
      { platform: "other" },
    );
    expect(after).toBeDefined();
    expect(after?.preferences).toBeUndefined();
  });

  test("setting a value the input doesn't allow throws", () => {
    const bad = on("#", (tx) => tx.preferences.set("verbosity", "superbrief"));
    expect(() =>
      handleKeyPress(createState([]), { key: "#" }, withHandler(bad), {
        platform: "other",
        allowedPreferences: { verbosity: ["verbose", "brief"] },
      }),
    ).toThrow(/"superbrief".*verbosity.*allow/);
  });

  test("a preference change is never undone", () => {
    const cycle = on("#", (tx) => tx.preferences.set("verbosity", "brief"));
    const typed = handleKeyPress(createState([]), { key: "a" }, config, {
      platform: "other",
    })!.state;
    const changed = handleKeyPress(typed, { key: "#" }, withHandler(cycle), {
      platform: "other",
    })!;
    const undone = handleKeyPress(
      changed.state,
      { key: "z", ctrl: true },
      config,
      { platform: "other", preferences: changed.preferences },
    )!;
    expect(undone.state.root).toEqual([]);
    expect(undone.preferences).toBeUndefined();
  });

  test("works in act", () => {
    const after = act(createState([]), config, { platform: "other" }, (tx) =>
      tx.preferences.set("arrowMovementStyle", "reading-order"),
    );
    expect(after?.preferences).toEqual({ arrowMovementStyle: "reading-order" });
  });

  test("a disallowed set in act throws", () => {
    expect(() =>
      act(
        createState([]),
        config,
        { platform: "other", allowedPreferences: { upDownToEdges: [false] } },
        (tx) => tx.preferences.set("upDownToEdges", true),
      ),
    ).toThrow(/upDownToEdges/);
  });

  test("a current value the input doesn't allow throws", () => {
    expect(() =>
      handleKeyPress(createState([]), { key: "a" }, config, {
        platform: "other",
        preferences: { verbosity: "superbrief" },
        allowedPreferences: { verbosity: ["verbose"] },
      }),
    ).toThrow(/verbosity/);
  });
});

describe("the built-in keys follow the preferences", () => {
  test("backspaceAndDelete: Backspace after a fraction moves in, or deletes it", () => {
    const state = { ...createState([frac("1", "2")]), selection: caret(1) };
    const press = { key: "Backspace" };
    const moved = handleKeyPress(state, press, config, { platform: "other" });
    expect(moved?.state.root).toEqual(state.root);
    const deleted = handleKeyPress(state, press, config, {
      platform: "other",
      preferences: { backspaceAndDelete: "delete" },
    });
    expect(deleted?.state.root).toEqual([]);
  });

  test("upDownToEdges: Up with nowhere to go stays, or goes to the start", () => {
    const state = { ...createState(chars("ab")), selection: caret(1) };
    const press = { key: "ArrowUp" };
    const stayed = handleKeyPress(state, press, config, { platform: "other" });
    expect(stayed?.state.selection).toEqual(caret(1));
    const moved = handleKeyPress(state, press, config, {
      platform: "other",
      preferences: { upDownToEdges: true },
    });
    expect(moved?.state.selection).toEqual(caret(0));
  });

  test("arrowMovementStyle: Right from the end of a numerator leaves the fraction, or goes to the denominator", () => {
    const state = {
      ...createState([frac("1", "2")]),
      selection: caret(1, inSlot(0, "numerator")),
    };
    const press = { key: "ArrowRight" };
    const layout = handleKeyPress(state, press, config, { platform: "other" });
    expect(layout?.state.selection).toEqual(caret(1));
    const reading = handleKeyPress(state, press, config, {
      platform: "other",
      preferences: { arrowMovementStyle: "reading-order" },
    });
    expect(reading?.state.selection).toEqual(
      caret(0, inSlot(0, "denominator")),
    );
  });

  test("a move in a transaction follows a preference set earlier in it", () => {
    const both = on("#", (tx) => {
      tx.preferences.set("upDownToEdges", true);
      tx.move("ArrowUp");
    });
    const after = handleKeyPress(
      { ...createState(chars("ab")), selection: caret(1) },
      { key: "#" },
      withHandler(both),
      { platform: "other" },
    );
    expect(after?.state.selection).toEqual(caret(0));
  });
});

describe("platform", () => {
  test("is given beside the config, and decides what Mod means", () => {
    const state = createState(chars("ab"));
    const selectAll = { key: "a", meta: true };
    expect(
      handleKeyPress(state, selectAll, config, { platform: "mac" })?.state
        .selection,
    ).toEqual(select(at(0), at(2)));
    expect(
      handleKeyPress(state, selectAll, config, { platform: "other" }),
    ).toBeUndefined();
  });
});
