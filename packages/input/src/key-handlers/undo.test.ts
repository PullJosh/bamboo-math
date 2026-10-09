import { describe, expect, test } from "vitest";
import {
  bead,
  char,
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineInputConfig,
  defineKeyHandler,
  handleKeyPress,
  insert,
  type InputConfig,
  type InputState,
  type KeyHandler,
  type KeyPress,
} from "../index.js";
import { caret, chars } from "../fixtures/index.js";

// Undo settings on input authors' own key handlers. The built-in undo
// behaviour is in the editing scenarios.

function configWith(keyHandlers: readonly KeyHandler[]): InputConfig {
  return defineInputConfig({
    beadTypes: defaultBeadTypes,
    keyHandlers: [...keyHandlers, ...defaultKeyHandlers],
    shorthands: [],
    options: { platform: "other" },
  });
}

const undo: KeyPress = { key: "z", ctrl: true };

/** Presses each key in turn, expecting every press to be handled. */
function pressAll(
  state: InputState,
  presses: (string | KeyPress)[],
  config: InputConfig,
): InputState {
  for (const p of presses) {
    const next = handleKeyPress(
      state,
      typeof p === "string" ? { key: p } : p,
      config,
    );
    expect(next, JSON.stringify(p)).toBeDefined();
    state = next!;
  }
  return state;
}

describe("undo settings", () => {
  test("a key handler's edits are their own undo step by default", () => {
    const typeTwo = defineKeyHandler({
      name: "typeTwo",
      keys: "#",
      beadTypes: [char],
      handle: (_press, state, { config }) => insert(state, chars("##"), config),
    });
    const config = configWith([typeTwo]);
    const state = pressAll(createState([]), ["a", "#", "b"], config);
    expect(state.root).toEqual(chars("a##b"));
    expect(pressAll(state, [undo], config)).toMatchObject({
      root: chars("a##"),
      selection: caret(3),
    });
    expect(pressAll(state, [undo, undo], config)).toMatchObject({
      root: chars("a"),
      selection: caret(1),
    });
  });

  test("a key handler's undo setting can be overridden for one edit", () => {
    // Types the key, but only an "!" is recorded, as an undo step of its own.
    const loud = defineKeyHandler({
      name: "loud",
      keys: ["!", "?"],
      beadTypes: [char],
      undo: "none",
      handle: (press, state, { config }) => {
        const next = insert(state, [bead(char, { value: press.key })], config);
        return press.key === "!" ? { state: next, undo: "own-step" } : next;
      },
    });
    const config = configWith([loud]);
    const state = pressAll(createState([]), ["a", "!", "?"], config);
    expect(state.root).toEqual(chars("a!?"));
    // The "?" wasn't recorded, so undo takes back the "!" from before it.
    expect(pressAll(state, [undo], config)).toMatchObject({
      root: chars("a"),
      selection: caret(1),
    });
  });

  test("an override to merge-typing merges into a run of typing", () => {
    const typeX = defineKeyHandler({
      name: "typeX",
      keys: "#",
      beadTypes: [char],
      handle: (_press, state, { config }) => ({
        state: insert(state, chars("x"), config),
        undo: "merge-typing",
      }),
    });
    const config = configWith([typeX]);
    const state = pressAll(createState([]), ["a", "#", "b"], config);
    expect(state.root).toEqual(chars("axb"));
    expect(pressAll(state, [undo], config)).toMatchObject({
      root: [],
      selection: caret(0),
    });
  });
});
