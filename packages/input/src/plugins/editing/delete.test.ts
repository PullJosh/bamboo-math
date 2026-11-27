import { describe, expect, test } from "vitest";
import { createState, handleKeyPress, type InputState } from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { caret } from "../../fixtures/scenarios.js";
import { fixtureConfig } from "../../fixtures/plugin.js";

describe.each(["move", "delete"] as const)("In %s mode", (mode) => {
  const config = fixtureConfig;
  const context = {
    platform: "other",
    preferences: { backspaceAndDelete: mode },
    reading: true,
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
