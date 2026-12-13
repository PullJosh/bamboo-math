import { describe, expect, test } from "vitest";
import { createState, handleKeyPress, type InputState } from "../../index.js";
import { resolvePlugins } from "../../plugin.js";
import { defaults } from "../../presets/defaults.js";
import { chars } from "../../fixtures/index.js";
import { caret } from "../../fixtures/scenarios.js";

describe.each(["move", "delete"] as const)(
  "Backspace after a symbol with an extra stroke, in %s mode",
  (mode) => {
    const config = resolvePlugins([defaults()]);
    const context = {
      platform: "other",
      preferences: { backspaceAndDelete: mode },
    } as const;
    const press = (state: InputState, key: string, ctrl = false) =>
      handleKeyPress(state, { key, ctrl }, config, context)!.state;
    const at = (text: string, gap: number): InputState => ({
      ...createState(chars(text)),
      selection: caret(gap),
    });

    test.each([
      ["x≤y", "x<y"],
      ["x≥y", "x>y"],
      ["x≠y", "x=y"],
      ["x≢y", "x≡y"],
      ["x∉y", "x∈y"],
      ["x⊆y", "x⊂y"],
      ["x⊇y", "x⊃y"],
      ["x⊄y", "x⊂y"],
      ["x→y", "x−y"],
    ])("turns %s into %s, keeping the caret after it", (text, strict) => {
      const after = press(at(text, 2), "Backspace");
      expect(after.root).toEqual(chars(strict));
      expect(after.selection).toEqual(caret(2));
    });

    test("says where the caret is, after the symbol left", () => {
      const said = handleKeyPress(at("x≠y", 2), { key: "Backspace" }, config, {
        ...context,
        reading: true,
      })?.announcement;
      expect(said).toBe("between equals and y");
    });

    test("a second Backspace deletes the strict inequality", () => {
      const after = press(press(at("x≤y", 2), "Backspace"), "Backspace");
      expect(after.root).toEqual(chars("xy"));
    });

    test("one undo brings ≤ back", () => {
      const after = press(press(at("x≤y", 2), "Backspace"), "z", true);
      expect(after.root).toEqual(chars("x≤y"));
    });

    test("with the caret before ≤, Backspace deletes what's before it", () => {
      expect(press(at("x≤y", 1), "Backspace").root).toEqual(chars("≤y"));
    });

    test("Delete before ≤ deletes it", () => {
      expect(press(at("x≤y", 1), "Delete").root).toEqual(chars("xy"));
    });

    test("over a selection that holds ≤, Backspace deletes the selection", () => {
      const state: InputState = {
        ...createState(chars("x≤y")),
        selection: {
          anchor: { path: [], gap: 1 },
          head: { path: [], gap: 2 },
        },
      };
      expect(press(state, "Backspace").root).toEqual(chars("xy"));
    });
  },
);
