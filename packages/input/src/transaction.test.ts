import { describe, expect, test } from "vitest";
import {
  act,
  createState,
  defaults,
  defineKeyHandler,
  definePlugin,
  defineShorthand,
  handleKeyPress,
  resolvePlugins,
  type InputConfig,
  type InputState,
  type KeyHandler,
  type Transaction,
} from "./index.js";
import { type KeyPress } from "./key-press.js";
import { type PluginContents } from "./plugin.js";
import { bead, char, fraction, system } from "@bamboo-math/strands";
import { charBead } from "./plugins/typing/index.js";
import { fractionBead } from "./plugins/fractions/index.js";
import { chars } from "./fixtures/index.js";
import { caret, inItem, select, at } from "./fixtures/scenarios.js";

// Key handlers take actions in a transaction (ADR 0019). What a press does
// to the undo history, shorthands and the clipboard follows from the actions
// it takes, not from settings.

const builtIns = resolvePlugins([defaults()]);

/** A config of one plugin: `contents` beside these pieces of `defaults()`. */
function pluginConfig(contents: PluginContents): InputConfig {
  return resolvePlugins([
    definePlugin("test", () => ({
      beads: builtIns.beadTypes,
      runReaders: builtIns.runReaders,
      ...contents,
    }))(),
  ]);
}

/**
 * The built-in bead types and key handlers, after `keyHandlers`, and no
 * shorthands but any in `contents`.
 */
function configWith(
  keyHandlers: readonly KeyHandler[],
  contents: PluginContents = {},
): InputConfig {
  return pluginConfig({
    keyHandlers: [...keyHandlers, ...builtIns.keyHandlers],
    ...contents,
  });
}

const undo: KeyPress = { key: "z", ctrl: true };

/** A key handler for `key` that runs `handle`. */
const on = (key: string, handle: (tx: Transaction) => void) =>
  defineKeyHandler({ keys: key, handle: (_press, tx) => handle(tx) });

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
      { platform: "other" },
    );
    expect(next, JSON.stringify(p)).toBeDefined();
    state = next!.state;
  }
  return state;
}

describe("actions", () => {
  test("a key handler edits by taking actions, each seeing the draft so far", () => {
    const seen: number[] = [];
    const twice = on("#", (tx) => {
      tx.insert(chars("x"));
      seen.push(tx.state.root.length);
      tx.insert(chars("y"));
      seen.push(tx.state.root.length);
    });
    const after = handleKeyPress(
      createState([]),
      { key: "#" },
      configWith([twice]),
      { platform: "other" },
    );
    expect(after).toEqual({
      state: expect.objectContaining({
        root: chars("xy"),
        selection: caret(2),
      }),
    });
    expect(seen).toEqual([1, 2]);
  });

  test("select places a caret at a bare position", () => {
    const toStart = on("#", (tx) => tx.select({ path: [], gap: 0 }));
    const typed = { ...createState(chars("ab")), selection: caret(2) };
    const after = pressAll(typed, ["#"], configWith([toStart]));
    expect(after.selection).toEqual(caret(0));
  });

  test("select checks a bare position too", () => {
    const strays = on("#", (tx) => tx.select({ path: [], gap: 5 }));
    expect(() =>
      handleKeyPress(createState([]), { key: "#" }, configWith([strays]), {
        platform: "other",
      }),
    ).toThrow(/gap 5 isn't in its strand/);
  });

  test("replace sets the contents and selection, for edits no action covers", () => {
    const swap = on("#", (tx) =>
      tx.replace({ root: chars("new"), selection: caret(1) }),
    );
    const after = pressAll(createState(chars("ab")), ["#"], configWith([swap]));
    expect(after).toMatchObject({ root: chars("new"), selection: caret(1) });
    expect(pressAll(after, [undo], configWith([swap])).root).toEqual(
      chars("ab"),
    );
  });

  test("an action taken after the transaction ended throws, saying to use act", () => {
    let kept: Transaction | undefined;
    const keep = on("#", (tx) => {
      kept = tx;
      tx.insert(chars("x"));
    });
    pressAll(createState([]), ["#"], configWith([keep]));
    expect(() => kept!.insert(chars("y"))).toThrow(
      /after its transaction ended.*input\.act/,
    );
  });
});

describe("ignoring a press", () => {
  test("a key handler that takes no action ignores the press", () => {
    const nothing = on("#", () => {});
    const config: InputConfig = { ...configWith([]), keyHandlers: [nothing] };
    expect(
      handleKeyPress(createState([]), { key: "#" }, config, {
        platform: "other",
      }),
    ).toBe(undefined);
  });

  test("an action that finds nothing to do takes nothing, so the next key handler gets the press", () => {
    // Enter outside a slot array: `addSlotArrayItem` returns false.
    let added: boolean | undefined;
    const grow = on("#", (tx) => {
      added = tx.addSlotArrayItem(tx.state.selection.head.path, "item");
    });
    const after = handleKeyPress(
      createState([]),
      { key: "#" },
      configWith([grow]),
      { platform: "other" },
    );
    expect(added).toBe(false);
    // The catch-all typed it instead.
    expect(after?.state.root).toEqual(chars("#"));
  });

  test.each<[string, (tx: Transaction) => void]>([
    ["delete with just a caret", (tx) => tx.delete()],
    [
      "delete of an empty range",
      (tx) =>
        tx.delete({
          kind: "strand",
          path: [],
          start: 0,
          end: 0,
          direction: "ltr",
        }),
    ],
    ["insert of nothing with just a caret", (tx) => tx.insert([])],
    [
      "insert of nothing, as typing",
      (tx) => tx.insert([], { mergeTyping: true, applyShorthands: true }),
    ],
  ])("%s takes nothing", (_, nothing) => {
    const state = { ...createState(chars("ab")), selection: caret(1) };
    const reading = { platform: "other", reading: true } as const;
    expect(act(state, configWith([]), reading, nothing)).toBeUndefined();
    // So the next key handler gets the press: the catch-all types it.
    const after = handleKeyPress(
      state,
      { key: "#" },
      configWith([on("#", nothing)]),
      { platform: "other" },
    );
    expect(after?.state.root).toEqual(chars("a#b"));
  });

  test("undo with nothing to undo still takes the press", () => {
    const after = handleKeyPress(createState([]), undo, configWith([]), {
      platform: "other",
    });
    expect(after?.state).toEqual(createState([]));
  });

  test("an announcement alone takes the press, without an edit", () => {
    const say = on("#", (tx) => tx.announce("hello"));
    const from = createState(chars("ab"));
    const after = handleKeyPress(from, { key: "#" }, configWith([say]), {
      platform: "other",
    });
    expect(after).toEqual({ state: from, announcement: "hello" });
  });
});

describe("undo steps", () => {
  test("a transaction that changes the contents is one undo step, however many actions it takes", () => {
    const typeTwo = on("#", (tx) => {
      tx.insert(chars("#"));
      tx.insert(chars("#"));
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

  test("a transaction that changes only the selection records nothing, but ends a run of typing", () => {
    const stay = on("#", (tx) => tx.select(tx.state.selection));
    const config = configWith([stay]);
    const state = pressAll(createState([]), ["a", "#", "b"], config);
    expect(state.history.undo).toHaveLength(2);
    expect(pressAll(state, [undo], config)).toMatchObject({
      root: chars("a"),
      selection: caret(1),
    });
  });

  test("a mergeTyping insert at a caret merges into a run of typing", () => {
    const typeX = on("#", (tx) => tx.insert(chars("x"), { mergeTyping: true }));
    const config = configWith([typeX]);
    const state = pressAll(createState([]), ["a", "#", "b"], config);
    expect(state.root).toEqual(chars("axb"));
    expect(pressAll(state, [undo], config)).toMatchObject({
      root: [],
      selection: caret(0),
    });
  });

  test("an insert without mergeTyping is an undo step of its own", () => {
    const typeX = on("#", (tx) => tx.insert(chars("x")));
    const config = configWith([typeX]);
    const state = pressAll(createState([]), ["a", "#", "b"], config);
    expect(pressAll(state, [undo, undo], config).root).toEqual(chars("a"));
  });

  test("a mergeTyping insert over a selection is an undo step of its own", () => {
    const typeX = on("#", (tx) => tx.insert(chars("x"), { mergeTyping: true }));
    const config = configWith([typeX]);
    const typed = pressAll(createState([]), ["a", "b"], config);
    const selected = { ...typed, selection: select(at(1), at(2)) };
    const state = pressAll(selected, ["#"], config);
    expect(state.root).toEqual(chars("ax"));
    expect(pressAll(state, [undo], config)).toMatchObject({
      root: chars("ab"),
      selection: select(at(1), at(2)),
    });
  });

  test("a mergeTyping insert that isn't the transaction's only edit doesn't merge", () => {
    const deleteThenType = on("#", (tx) => {
      tx.delete({
        kind: "strand",
        path: [],
        start: 0,
        end: 1,
        direction: "ltr",
      });
      tx.insert(chars("x"), { mergeTyping: true });
    });
    const config = configWith([deleteThenType]);
    const state = pressAll(createState([]), ["a", "b", "#"], config);
    expect(state.root).toEqual(chars("xb"));
    expect(pressAll(state, [undo], config).root).toEqual(chars("ab"));
  });

  test("undo and redo are actions, and the edit before an undo is its own step", () => {
    const typeThenUndo = on("#", (tx) => {
      tx.insert(chars("x"));
      tx.undo();
    });
    const config = configWith([typeThenUndo]);
    const state = pressAll(createState([]), ["a", "#"], config);
    // The "x" was recorded, then undone, so redo brings it back.
    expect(state.root).toEqual(chars("a"));
    expect(pressAll(state, [{ key: "y", ctrl: true }], config).root).toEqual(
      chars("ax"),
    );
  });

  test("a mergeTyping insert after an undo starts a run of typing", () => {
    const undoThenType = on("#", (tx) => {
      tx.undo();
      tx.insert(chars("x"), { mergeTyping: true });
    });
    const config = configWith([undoThenType]);
    const state = pressAll(
      createState([]),
      ["a", "ArrowLeft", "ArrowRight", "{", "#", "b"],
      config,
    );
    expect(state.root).toEqual(chars("axb"));
    // "x" and "b" are one run of typing, after "a".
    expect(pressAll(state, [undo], config).root).toEqual(chars("a"));
  });

  test("a shorthand is replaced as an undo step of its own, after the transaction", () => {
    const config = configWith([], {
      shorthands: [defineShorthand({ match: "pi", replace: "π" })],
    });
    const state = pressAll(createState([]), ["p", "i"], config);
    expect(state.root).toEqual(chars("π"));
    expect(pressAll(state, [undo], config).root).toEqual(chars("pi"));
  });
});

describe("all or nothing", () => {
  test("a key handler that throws after an action throws, and nothing is returned to apply", () => {
    const fails = on("#", (tx) => {
      tx.insert(chars("x"));
      throw new Error("handler failed");
    });
    expect(() =>
      handleKeyPress(createState([]), { key: "#" }, configWith([fails]), {
        platform: "other",
      }),
    ).toThrow("handler failed");
  });

  test("the bead type check names the action that left an unknown bead", () => {
    const makesFractions = on("#", (tx) => {
      tx.insert(chars("x"));
      tx.wrap(
        { kind: "strand", path: [], start: 0, end: 1, direction: "ltr" },
        bead(fraction),
        "numerator",
      );
    });
    const config = configWith([makesFractions], {
      beads: builtIns.beadTypes.filter((t) => t.name !== fraction.name),
    });
    expect(() =>
      handleKeyPress(createState([]), { key: "#" }, config, {
        platform: "other",
      }),
    ).toThrow(
      /tx\.wrap left a bead whose bead type "fraction" isn't in the config.*Add the bead type/,
    );
  });

  test("an invalid selection throws, saying what's wrong", () => {
    const strays = on("#", (tx) => tx.select(caret(5)));
    expect(() =>
      handleKeyPress(createState([]), { key: "#" }, configWith([strays]), {
        platform: "other",
      }),
    ).toThrow(/gap 5 isn't in its strand/);
  });
});

describe("the clipboard", () => {
  const copyAll = on("#", (tx) => tx.setClipboard({ "text/plain": "all" }));

  test("setClipboard hands the content back beside the state", () => {
    const after = handleKeyPress(
      createState([]),
      { key: "#", clipboard: {} },
      configWith([copyAll]),
      { platform: "other" },
    );
    expect(after?.clipboard).toEqual({ "text/plain": "all" });
  });

  test("setClipboard throws on a key press that didn't come with the clipboard", () => {
    expect(() =>
      handleKeyPress(createState([]), { key: "#" }, configWith([copyAll]), {
        platform: "other",
      }),
    ).toThrow(/didn't come with the clipboard.*check press\.clipboard/);
  });

  test("setClipboard throws in act", () => {
    expect(() =>
      act(createState([]), configWith([]), { platform: "other" }, (tx) =>
        tx.setClipboard({ "text/plain": "x" }),
      ),
    ).toThrow(/in input\.act, which can't write to the clipboard/);
  });
});

describe("announcements", () => {
  test("several announcements are said in order", () => {
    const say = on("#", (tx) => {
      tx.announce("one");
      tx.insert(chars("x"));
      tx.announce("two");
    });
    const after = handleKeyPress(
      createState([]),
      { key: "#" },
      configWith([say]),
      { platform: "other" },
    );
    expect(after?.announcement).toBe("one two");
  });

  // When the input reads aloud, the engine works out a default announcement
  // from the states before and after the transaction.
  const readableWith = (keyHandlers: readonly KeyHandler[]) =>
    pluginConfig({
      beads: [charBead, fractionBead],
      keyHandlers,
      shorthands: [defineShorthand({ match: "pm", replace: "±" })],
    });
  const readable = readableWith(builtIns.keyHandlers);
  const reading = { platform: "other", reading: true } as const;
  const xPlus = { ...createState(chars("x+")), selection: caret(0) };

  test("a move says the bead the caret crossed", () => {
    const after = handleKeyPress(
      xPlus,
      { key: "ArrowRight" },
      readable,
      reading,
    );
    expect(after?.announcement).toBe("x");
  });

  test("a crossed bead is read with the run readers, in its strand", () => {
    const minus = (text: string, gap: number) =>
      handleKeyPress(
        { ...createState(chars(text)), selection: caret(gap) },
        { key: "ArrowRight" },
        readable,
        reading,
      )?.announcement;
    expect(minus("−1", 0)).toBe("negative");
    expect(minus("x−1", 1)).toBe("minus");
  });

  test("Tab and Shift+Tab are left to the browser and say nothing", () => {
    for (const shift of [false, true]) {
      const after = handleKeyPress(
        xPlus,
        { key: "Tab", shift },
        readable,
        reading,
      );
      expect(after).toBeUndefined();
    }
  });

  test("there's no default announcement when the input doesn't read aloud", () => {
    const after = handleKeyPress(xPlus, { key: "ArrowRight" }, readable, {
      platform: "other",
    });
    expect(after).toBeDefined();
    expect(after?.announcement).toBeUndefined();
  });

  test("an announcement replaces the default", () => {
    const right = on("ArrowRight", (tx) => {
      tx.move("ArrowRight");
      tx.announce("moved");
    });
    const after = handleKeyPress(
      xPlus,
      { key: "ArrowRight" },
      readableWith([right]),
      reading,
    );
    expect(after?.announcement).toBe("moved");
  });

  test("act announces by default too", () => {
    const after = act(xPlus, readable, reading, (tx) => {
      tx.move("ArrowRight");
      tx.move("ArrowRight");
    });
    expect(after?.announcement).toBe("x plus");
  });

  test("the default announcement is worked out after shorthands", () => {
    const typed = { ...createState(chars("p")), selection: caret(1) };
    const after = handleKeyPress(typed, { key: "m" }, readable, reading);
    expect(after?.state.root).toEqual(chars("±"));
    expect(after?.announcement).toBe("plus or minus");
  });
});

describe("act", () => {
  const config = configWith([], {
    shorthands: [defineShorthand({ match: "pi", replace: "π" })],
  });

  test("takes actions without a key press, as undo steps", () => {
    const state = pressAll(createState([]), ["a"], config);
    const after = act(state, config, { platform: "other" }, (tx) =>
      tx.insert(chars("bc")),
    );
    expect(after?.state).toMatchObject({
      root: chars("abc"),
      selection: caret(3),
    });
    expect(pressAll(after!.state, [undo], config).root).toEqual(chars("a"));
  });

  test("applies shorthands when an insert asks for them", () => {
    const after = act(
      createState(chars("p")),
      config,
      { platform: "other" },
      (tx) => {
        tx.select(caret(1));
        tx.insert([bead(char, { value: "i" })], { applyShorthands: true });
      },
    );
    expect(after?.state.root).toEqual(chars("π"));
  });

  test("inserting nothing over a selection deletes it", () => {
    const state = {
      ...createState(chars("abc")),
      selection: {
        anchor: { path: [], gap: 0 },
        head: { path: [], gap: 2 },
      },
    };
    const after = act(state, config, { platform: "other" }, (tx) =>
      tx.insert([], { mergeTyping: true }),
    );
    expect(after?.state).toMatchObject({
      root: chars("c"),
      selection: caret(0),
    });
    expect(after?.state.history.undo).toHaveLength(1);
  });

  test("deleting nothing beside another action adds nothing to it", () => {
    const state = { ...createState(chars("ab")), selection: caret(2) };
    const after = act(
      state,
      config,
      { platform: "other", reading: true },
      (tx) => {
        tx.select(caret(0));
        tx.delete();
      },
    );
    expect(after?.state.root).toBe(state.root);
    expect(after?.state.history).toEqual(state.history);
  });

  test("returns undefined when no action is taken", () => {
    expect(act(createState([]), config, { platform: "other" }, () => {})).toBe(
      undefined,
    );
  });

  test("grows a slot array as the user would", () => {
    const root = [bead(system, {}, { equations: [{ equation: chars("x") }] })];
    const at0 = {
      ...createState(root),
      selection: caret(1, inItem(0, "equations", 0, "equation")),
    };
    const after = act(at0, config, { platform: "other" }, (tx) => {
      expect(tx.addSlotArrayItem(tx.state.selection.head.path, "item")).toBe(
        true,
      );
    });
    expect(after?.state.selection).toEqual(
      caret(0, inItem(0, "equations", 1, "equation")),
    );
  });
});

describe("what transactions replaced", () => {
  test("defineKeyHandler takes only keys and handle", () => {
    defineKeyHandler({
      keys: "#",
      // @ts-expect-error The undo setting is gone: undo follows from actions.
      undo: "none",
      handle: () => {},
    });
    defineKeyHandler({
      keys: "#",
      // @ts-expect-error The shorthands setting is gone: inserts ask for them.
      shorthands: false,
      handle: () => {},
    });
  });
});

// The types that went with returned edits are gone from the exports, which
// typecheck checks.
// @ts-expect-error `EditResult` is gone: key handlers take actions.
export type { EditResult } from "./index.js";
// @ts-expect-error `KeyHandlerContext` is gone: key handlers get a transaction.
export type { KeyHandlerContext } from "./index.js";
// @ts-expect-error `UndoSetting` is gone: undo follows from the actions taken.
export type { UndoSetting } from "./index.js";
// @ts-expect-error `EditHelpers` is gone with `ctx.edit`.
export type { EditHelpers } from "./index.js";
