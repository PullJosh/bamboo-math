import { describe, expect, test } from "vitest";
import { defineLatexPiece } from "@bamboo-math/latex";
import { definePlainTextPiece } from "@bamboo-math/plain-text";
import {
  bead,
  char,
  defineBeadType,
  row,
  slot,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import {
  act,
  beside,
  createState,
  defineBead,
  defineKeyHandler,
  definePlugin,
  defineShorthand,
  handleKeyPress,
  mark,
  readSlot,
  renderSlot,
  resolvePlugins,
  typing,
  type InputState,
  type Overlay,
  type PluginView,
} from "./index.js";

// The outside-in test of input's extension point (root ADR 0004): a plugin
// author's plugin, built only from input's and strands' entry points, with a
// bead, a key handler, a shorthand and an overlay, driven without a DOM. If
// this can't be written, the extension API is missing something.

const absType = defineBeadType({
  name: "abs",
  layout: row(slot("body")),
});

const absBead = defineBead({
  ...absType,
  render: () => beside([mark("|"), renderSlot("body"), mark("|")]),
  read: {
    name: "absolute value",
    slots: { body: { name: "body" } },
    speech: () => ["absolute value of", readSlot("body"), "end absolute value"],
  },
});

const absLatex = defineLatexPiece("abs", () => ({
  writers: { abs: (_, write) => ["\\left|", write("body"), "\\right|"] },
}));

const absPlainText = definePlainTextPiece("abs", () => ({
  writers: {
    abs: (_, write) => ({ text: `abs(${write("body").text})`, closed: true }),
  },
}));

/**
 * An empty absolute value.
 */
const emptyAbs = () => bead(absType, {}, { body: [] });

const absoluteValues = definePlugin("absoluteValues", () => ({
  beads: [absBead],
  formatPieces: [absLatex(), absPlainText()],
  // Ctrl+| makes an empty absolute value with the caret inside.
  keyHandlers: [
    defineKeyHandler({
      keys: "Ctrl+|",
      help: { name: "Absolute value", section: "Structures" },
      handle: (_press, tx) => {
        tx.insert([emptyAbs()]);
        const { path, gap } = tx.state.selection.head;
        tx.select({ path: [...path, { bead: gap - 1, slot: "body" }], gap: 0 });
      },
    }),
    // Ctrl+B puts bars around what the selection covers.
    defineKeyHandler({
      keys: "Ctrl+b",
      handle: (_press, tx) => {
        const { range } = tx;
        if (range.kind === "strand") tx.wrap(range, emptyAbs(), "body");
      },
    }),
    // Ctrl+R reads the slot the caret is in, then where it is.
    defineKeyHandler({
      keys: "Ctrl+r",
      handle: (_press, tx) => {
        if (!tx.reading) return;
        tx.announce(tx.readAloud("slot"));
        tx.announce(tx.readAloud("position"));
      },
    }),
    // Ctrl+K, from a cut event, cuts the selection, as Mod+X would.
    defineKeyHandler({
      keys: "Ctrl+k",
      handle: (press, tx) => {
        if (press.clipboard && tx.setClipboard()) tx.delete();
      },
    }),
  ],
  shorthands: [
    defineShorthand({
      match: "abs",
      help: { name: "Absolute value", section: "My structures" },
      replace: () => [emptyAbs()],
      caret: { path: [{ bead: 0, slot: "body" }], gap: 0 },
    }),
  ],
  // A button on each absolute value in the root strand that takes the bars
  // away and keeps what was inside.
  overlays: (view): Overlay[] =>
    view.state.root.flatMap((item, index) =>
      item.type === "abs"
        ? [
            {
              at: { path: [], index },
              key: `unwrap-${index}`,
              children: [
                {
                  tag: "button",
                  children: ["Remove bars"],
                  click: (tx) => tx.unwrap([], index),
                },
              ],
            },
          ]
        : [],
    ),
}));

const config = resolvePlugins([typing(), absoluteValues()]);
const context = { platform: "other" } as const;

/**
 * The state after typing `keys`, each a key press
 * handled by the config.
 */
function press(state: InputState, ...keys: string[]): InputState {
  for (const key of keys) {
    const ctrl = key.startsWith("Ctrl+");
    const handled = handleKeyPress(
      state,
      { key: ctrl ? key.slice("Ctrl+".length) : key, ctrl },
      config,
      context,
    );
    if (!handled) throw new Error(`${key} wasn't handled`);
    state = handled.state;
  }
  return state;
}

const x: Bead = bead(char, { value: "x" });
const y: Bead = bead(char, { value: "y" });
const abs = (body: Strand) => bead(absType, {}, { body });

/**
 * A view of `state` as the input shows it to
 * `overlays`.
 */
function viewOf(state: InputState): PluginView {
  return {
    state,
    parsed: undefined,
    structsContext: undefined,
    config,
    preferences: {} as PluginView["preferences"],
    focused: true,
    readOnly: false,
    disabled: false,
    drag: undefined,
  };
}

describe("a plugin built only from the entry points", () => {
  test("its shorthand makes its bead and puts the caret inside", () => {
    const state = press(createState([]), "a", "b", "s", "x");
    expect(state.root).toEqual([abs([x])]);
    expect(state.selection.head).toEqual({
      path: [{ bead: 0, slot: "body" }],
      gap: 1,
    });
  });

  test("its key handler places a caret with tx.select(position)", () => {
    const state = press(createState([]), "x", "Ctrl+|", "x");
    expect(state.root).toEqual([x, abs([x])]);
    expect(state.selection.head).toEqual({
      path: [{ bead: 1, slot: "body" }],
      gap: 1,
    });
  });

  test("its bead's reader names it and its slot when the caret enters", () => {
    const state = press(createState([]), "a", "b");
    const typed = handleKeyPress(state, { key: "s" }, config, {
      ...context,
      reading: true,
    });
    expect(typed?.announcement).toBe("absolute value, body, blank");
  });

  test("its key handler reads the selection's range from tx.range", () => {
    const typed = press(createState([]), "x", "y");
    const selected: InputState = {
      ...typed,
      selection: { anchor: { path: [], gap: 0 }, head: { path: [], gap: 2 } },
    };
    expect(press(selected, "Ctrl+b").root).toEqual([abs([x, y])]);
  });

  test("its key handler reads aloud with tx.readAloud", () => {
    const state = press(createState([]), "a", "b", "s", "x");
    const read = handleKeyPress(state, { key: "r", ctrl: true }, config, {
      ...context,
      reading: true,
    });
    expect(read?.announcement).toBe("body, x absolute value, body; after x");
  });

  test("it reads the allowed preference values in their own order", () => {
    let allowed: readonly string[] = [];
    act(
      createState([]),
      config,
      {
        ...context,
        allowedPreferences: { verbosity: ["superbrief", "verbose"] },
      },
      (tx) => {
        allowed = tx.preferences.allowed("verbosity");
      },
    );
    expect(allowed).toEqual(["verbose", "superbrief"]);
  });

  test("its key handler copies the selection with tx.setClipboard()", () => {
    const typed = press(createState([]), "x", "y");
    const cut = { key: "k", ctrl: true, clipboard: {} };
    const selected: InputState = {
      ...typed,
      selection: { anchor: { path: [], gap: 0 }, head: { path: [], gap: 2 } },
    };
    const result = handleKeyPress(selected, cut, config, context);
    expect(result?.clipboard?.["text/plain"]).toBe("xy");
    expect(result?.state.root).toEqual([]);
    // A caret covers nothing, so the key press passes on.
    expect(handleKeyPress(typed, cut, config, context)).toBeUndefined();
  });

  test("its overlay's click edits through a transaction", () => {
    const state = press(createState([]), "a", "b", "s", "x");
    const [source] = config.overlays!.filter(
      (overlay) => overlay.plugin === "absoluteValues",
    );
    const [overlay] = source!.overlays(viewOf(state));
    const button = overlay!.children![0];
    if (typeof button !== "object") throw new Error("no button");
    const clicked = act(state, config, context, (tx) =>
      button.click!(tx, {
        box: { left: 0, top: 0, right: 10, bottom: 10 },
        count: 1,
        ctrl: false,
        alt: false,
        shift: false,
        meta: false,
      }),
    );
    expect(clicked?.state.root).toEqual([x]);
  });
});
