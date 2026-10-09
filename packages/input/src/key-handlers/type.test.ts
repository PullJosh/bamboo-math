import { describe, expect, test } from "vitest";
import {
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineInputConfig,
  handleKeyPress,
  typeKey,
  type InputConfig,
  type KeyHandler,
  type KeyPress,
} from "../index.js";
import { caret, chars } from "../fixtures/index.js";

// Typing behaviour that editing scenarios can't show, because a scenario's
// every press is handled, plus input authors' own typing key handlers.

function configWith(
  keyHandlers: readonly KeyHandler[],
  platform: "mac" | "other",
): InputConfig {
  return defineInputConfig({
    beadTypes: defaultBeadTypes,
    keyHandlers,
    shorthands: [],
    options: { platform },
  });
}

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
    const config = configWith(defaultKeyHandlers, platform);
    expect(handleKeyPress(ab, press, config)).toBe(undefined);
  });

  test("an input author's typeKey placed first remaps a key", () => {
    const config = configWith(
      [typeKey("-", "−"), ...defaultKeyHandlers],
      "other",
    );
    expect(handleKeyPress(ab, { key: "-" }, config)).toMatchObject({
      root: chars("a−b"),
      selection: caret(2),
    });
  });

  test("a typeKey remap is named after its key", () => {
    expect(typeKey("-", "−").name).toBe("typeKey:-");
  });

  test("removing the built-in * remap by name types * as itself", () => {
    const config = configWith(
      defaultKeyHandlers.filter((h) => h.name !== "typeKey:*"),
      "other",
    );
    expect(handleKeyPress(ab, { key: "*", shift: true }, config)?.root).toEqual(
      chars("a*b"),
    );
  });
});
