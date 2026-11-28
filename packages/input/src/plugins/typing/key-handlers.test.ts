import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  handleKeyPress,
  resolvePlugins,
  typeKey,
  typing,
  type KeyPress,
} from "../../index.js";
import { replace } from "@math-libraries/strands";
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

  test("typing with an empty keyMap types * as itself", () => {
    const config = resolvePlugins([
      defaults(),
      replace(typing({ keyMap: {} })),
    ]);
    expect(
      handleKeyPress(ab, { key: "*", shift: true }, config, {
        platform: "other",
      })?.state.root,
    ).toEqual(chars("a*b"));
  });

  test("with an empty keyMap, a hyphen still starts the -> shorthand", () => {
    const config = resolvePlugins([
      defaults(),
      replace(typing({ keyMap: {} })),
    ]);
    let state = createState([]);
    for (const key of ["x", "-", ">"]) {
      state = handleKeyPress(state, { key }, config, {
        platform: "other",
      })!.state;
    }
    expect(state.root).toEqual(chars("x→"));
  });

  test("typing's keyMap replaces the default remap", () => {
    const config = resolvePlugins([
      defaults(),
      replace(typing({ keyMap: { "*": "×", "-": "−" } })),
    ]);
    const press = (state: typeof ab, key: string) =>
      handleKeyPress(state, { key }, config, { platform: "other" })!.state;
    expect(press(press(ab, "*"), "-")).toMatchObject({
      root: chars("a×−b"),
      selection: caret(3),
    });
  });
});
