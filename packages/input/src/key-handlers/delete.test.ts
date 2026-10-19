import { describe, expect, test } from "vitest";
import {
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineInputConfig,
  handleKeyPress,
  type InputState,
} from "../index.js";
import { caret, chars, fixtureReading } from "../fixtures/index.js";

describe.each(["move", "delete"] as const)("In %s mode", (mode) => {
  const config = defineInputConfig({
    beadTypes: defaultBeadTypes,
    keyHandlers: defaultKeyHandlers,
    shorthands: [],
  });
  const context = {
    platform: "other",
    preferences: { backspaceAndDelete: mode },
    reading: fixtureReading,
  } as const;
  const at = (gap: number): InputState => ({
    ...createState(chars("ab")),
    selection: caret(gap),
  });

  /** What a press at `state` announces, and whether it changes anything. */
  const said = (state: InputState, key: string) => {
    const after = handleKeyPress(state, { key }, config, context);
    expect(after?.state.root).toBe(state.root);
    expect(after?.state.selection).toEqual(state.selection);
    return after?.announcement;
  };

  test('Backspace at the start of the input says "start"', () => {
    expect(said(at(0), "Backspace")).toBe("start");
  });

  test('Delete at the end of the input says "end"', () => {
    expect(said(at(2), "Delete")).toBe("end");
  });

  test('Backspace in an empty input says "start"', () => {
    expect(said(createState([]), "Backspace")).toBe("start");
  });
});
