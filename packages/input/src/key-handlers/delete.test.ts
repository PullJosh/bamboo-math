import { describe, expect, test } from "vitest";
import {
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineInputConfig,
  handleKeyPress,
  type InputState,
} from "../index.js";
import { caret, chars } from "../fixtures/index.js";

describe.each(["move", "delete"] as const)("In %s mode", (mode) => {
  const config = defineInputConfig({
    beadTypes: defaultBeadTypes,
    keyHandlers: defaultKeyHandlers,
    shorthands: [],
  });
  const context = {
    platform: "other",
    preferences: { backspaceAndDelete: mode },
  } as const;
  const at = (gap: number): InputState => ({
    ...createState(chars("ab")),
    selection: caret(gap),
  });

  test("Backspace at the start of the input is ignored", () => {
    expect(handleKeyPress(at(0), { key: "Backspace" }, config, context)).toBe(
      undefined,
    );
  });

  test("Delete at the end of the input is ignored", () => {
    expect(handleKeyPress(at(2), { key: "Delete" }, config, context)).toBe(
      undefined,
    );
  });

  test("Backspace in an empty input is ignored", () => {
    const empty = createState([]);
    expect(handleKeyPress(empty, { key: "Backspace" }, config, context)).toBe(
      undefined,
    );
  });
});
