import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  handleKeyPress,
  resolvePlugins,
  typing,
} from "../../index.js";
import { type KeyPress } from "../../key-press.js";
import { typeKey } from "./key-handlers.js";
import { replace } from "../../compose.js";
import { chars } from "../../fixtures/index.js";
import { caret } from "../../fixtures/scenarios.js";
import { defaultsWith } from "../../fixtures/plugin.js";

// Typing behaviour that editing scenarios can't show, because a scenario's
// every press is handled, plus input authors' own typing key handlers.

const ab = { ...createState(chars("ab")), selection: caret(1) };

describe("typing", () => {
  test.each<[string, KeyPress, "mac" | "other"]>([
    ["Ctrl+letter", { key: "c", ctrl: true }, "other"],
    ["Ctrl+Shift+letter", { key: "C", ctrl: true, shift: true }, "other"],
    ["Cmd+letter", { key: "c", meta: true }, "mac"],
    ["Cmd+Option+letter", { key: "ç", meta: true, alt: true }, "mac"],
    ["Ctrl+letter on a Mac", { key: "c", ctrl: true }, "mac"],
    ["Space", { key: " " }, "other"],
    ["Shift+Space", { key: " ", shift: true }, "other"],
    ["a named key", { key: "F5" }, "other"],
    ["a dead key", { key: "Dead", alt: true }, "mac"],
    ["Ctrl+*", { key: "*", ctrl: true }, "other"],
    ["Cmd+*", { key: "*", meta: true }, "mac"],
  ])("%s doesn't type", (_name, press, platform) => {
    const config = resolvePlugins([defaults()]);
    expect(handleKeyPress(ab, press, config, { platform })).toBe(undefined);
  });

  test("an input author's typeKey in a later plugin remaps a key", () => {
    const config = defaultsWith({ keyHandlers: [typeKey("-", "−")] });
    expect(
      handleKeyPress(ab, { key: "-" }, config, { platform: "other" })?.state,
    ).toMatchObject({
      root: chars("a−b"),
      selection: caret(2),
    });
  });

  /**
   * AI-GENERATED DESCRIPTION: The text that typing `keys` makes, with `typing`
   * given `keyMap`.
   */
  const typed = (
    keyMap: Readonly<Record<string, string | null>>,
    keys: string[],
  ) => {
    const config = resolvePlugins([defaults(), replace(typing({ keyMap }))]);
    let state = createState([]);
    for (const key of keys) {
      state = handleKeyPress(state, { key }, config, {
        platform: "other",
      })!.state;
    }
    return state.root;
  };

  test.each<[string, Record<string, string | null>, string[], string]>([
    ["keeps the defaults", {}, ["2", "*", "x", "-", "1"], "2⋅x−1"],
    ["adds a key", { "#": "≠" }, ["x", "#", "2", "*", "y"], "x≠2⋅y"],
    ["replaces a default", { "*": "×" }, ["2", "*", "x", "-", "1"], "2×x−1"],
    [
      "removes a default with null",
      { "*": null },
      ["2", "*", "x", "-", "1"],
      "2*x−1",
    ],
  ])("keyMap %s", (_name, keyMap, keys, text) => {
    expect(typed(keyMap, keys)).toEqual(chars(text));
  });

  test("with - removed from keyMap, a hyphen still starts the -> shorthand", () => {
    expect(typed({ "-": null }, ["x", "-", ">"])).toEqual(chars("x→"));
  });
});
