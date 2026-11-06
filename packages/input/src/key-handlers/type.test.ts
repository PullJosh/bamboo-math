import { describe, expect, test } from "vitest";
import {
  charBead,
  createState,
  defaults,
  definePlugin,
  handleKeyPress,
  replace,
  resolvePlugins,
  typeCharacter,
  typeKey,
  type KeyPress,
} from "../index.js";
import { caret, chars, defaultsWith } from "../fixtures/index.js";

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

  test("typing without the built-in * remap types * as itself", () => {
    const typing = definePlugin("typing", () => ({
      beads: [charBead],
      keyHandlers: [{ ...typeCharacter, fallback: true }],
    }));
    const config = resolvePlugins([defaults(), replace(typing())]);
    expect(
      handleKeyPress(ab, { key: "*", shift: true }, config, {
        platform: "other",
      })?.state.root,
    ).toEqual(chars("a*b"));
  });
});
