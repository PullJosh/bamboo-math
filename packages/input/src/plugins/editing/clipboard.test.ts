import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  defineBead,
  h,
  handleKeyPress,
  resolvePlugins,
  type InputState,
  type Selection,
} from "../../index.js";
import { type ClipboardContent } from "../../clipboard.js";
import { type KeyPress } from "../../key-press.js";
import {
  bead,
  colArray,
  fraction,
  grid,
  matrix,
  piecewise,
  slot,
  subsup,
  type Bead,
} from "@bamboo-math/strands";
import { beadsMimeType } from "../../clipboard.js";
import { latexMimeType } from "../../clipboard-formats.js";
import { chars, testSerializers } from "../../fixtures/index.js";
import { at, caret, inCell, inSlot, select } from "../../fixtures/scenarios.js";
import { defaultsWith } from "../../fixtures/plugin.js";

// Copy, cut and paste take key presses that come with the clipboard, as the
// DOM makes them from copy, cut and paste events.

/** A grid that's at most two columns wide. */
const pair = defineBead({
  serialize: testSerializers,
  name: "pair",
  layout: grid("cells", slot("entry"), { maxCols: 2 }),
  render: () => h("span"),
  read: {
    name: "pair",
    slots: { entry: { name: "entry" } },
    arrays: { cells: { item: "cell" } },
  },
});

/** A column that always has at least three lines. */
const lines = defineBead({
  serialize: testSerializers,
  name: "lines",
  layout: colArray("lines", slot("line"), { min: 3 }),
  render: () => h("span"),
  read: {
    name: "lines",
    slots: { line: { name: "line" } },
    arrays: { lines: { item: "line" } },
  },
});

const config = defaultsWith({ beads: [pair, lines] });

const copy: KeyPress = { key: "c", ctrl: true, clipboard: {} };
const cut: KeyPress = { key: "x", ctrl: true, clipboard: {} };
const paste = (clipboard: ClipboardContent): KeyPress => ({
  key: "v",
  ctrl: true,
  clipboard,
});
const undo: KeyPress = { key: "z", ctrl: true };

function state(root: Bead[], selection: Selection): InputState {
  return { ...createState(root), selection };
}

/** What copying the selection puts on the clipboard. */
function copied(from: InputState): ClipboardContent {
  return handleKeyPress(from, copy, config, { platform: "other" })!.clipboard!;
}

function pressed(from: InputState, press: KeyPress): InputState {
  const next = handleKeyPress(from, press, config, { platform: "other" });
  expect(next).toBeDefined();
  return next!.state;
}

function grid2(
  rows: string[][],
  type: typeof matrix | typeof pair = matrix,
): Bead {
  return bead(type, {}, {
    cells: rows.map((r) => r.map((c) => ({ entry: chars(c) }))),
  } as never);
}

const cell = (row: number, col: number, beadIndex = 0) =>
  inCell(beadIndex, "cells", row, col, "entry");

describe("copy", () => {
  const xFracY = [
    ...chars("x"),
    bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
    ...chars("y"),
  ];

  test("puts the beads on the clipboard, and writes them as plain text and LaTeX", () => {
    const from = state(xFracY, select(at(0), at(3)));
    const result = handleKeyPress(from, copy, config, { platform: "other" })!;
    expect(result.state.root).toBe(from.root);
    expect(result.clipboard!["text/plain"]).toBe("x(1/2)y");
    expect(result.clipboard![latexMimeType]).toBe("x\\frac{1}{2}y");
    expect(JSON.parse(result.clipboard![beadsMimeType]!)).toEqual({
      beads: xFracY,
    });
  });

  test("ignores just a caret, and a press without the clipboard", () => {
    expect(
      handleKeyPress(state(xFracY, caret(1)), copy, config, {
        platform: "other",
      }),
    ).toBe(undefined);
    const { clipboard: _clipboard, ...keydown } = copy;
    const selected = state(xFracY, select(at(0), at(3)));
    expect(
      handleKeyPress(selected, keydown, config, { platform: "other" }),
    ).toBe(undefined);
  });

  test("isn't an undo step", () => {
    const typed = pressed(createState([]), { key: "a" });
    const selected = { ...typed, selection: select(at(0), at(1)) };
    const after = pressed(selected, copy);
    expect(after.history.undo).toHaveLength(typed.history.undo.length);
  });
});

describe("cut", () => {
  test("puts the beads on the clipboard and deletes them, as one undo step", () => {
    const from = state(chars("abc"), select(at(1), at(3)));
    const result = handleKeyPress(from, cut, config, { platform: "other" })!;
    expect(result.clipboard!["text/plain"]).toBe("bc");
    expect(result.state).toMatchObject({
      root: chars("a"),
      selection: caret(1),
    });
    expect(pressed(result.state, undo)).toMatchObject({
      root: chars("abc"),
      selection: select(at(1), at(3)),
    });
  });
});

describe("paste", () => {
  test("inserts copied beads at the caret, with the caret after them", () => {
    const fracs = [bead(fraction, {}, { numerator: chars("1") })];
    const clipboard = copied(state(fracs, select(at(0), at(1))));
    expect(
      pressed(state(chars("ab"), caret(1)), paste(clipboard)),
    ).toMatchObject({
      root: [...chars("a"), ...fracs, ...chars("b")],
      selection: caret(2),
    });
  });

  test("replaces the selection, and is one undo step", () => {
    const after = pressed(
      state(chars("abc"), select(at(0), at(2))),
      paste({ "text/plain": "xy" }),
    );
    expect(after).toMatchObject({ root: chars("xyc"), selection: caret(2) });
    expect(pressed(after, undo).root).toEqual(chars("abc"));
  });

  test("reads plain text into beads", () => {
    expect(
      pressed(createState([]), paste({ "text/plain": "1/2x" })).root,
    ).toEqual([
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
      ...chars("x"),
    ]);
  });

  test("reads Greek letters by name, but not other shorthands", () => {
    expect(
      pressed(createState([]), paste({ "text/plain": "pi + abs" })).root,
    ).toEqual(chars("π+abs"));
  });

  test.each([
    ["text that doesn't read whole", "1/", "1/"],
    ["text too long to be math", "1/2 ".repeat(300), "1/2".repeat(300)],
  ])("inserts %s as chars", (_, text, expected) => {
    expect(
      pressed(createState([]), paste({ "text/plain": text })).root,
    ).toEqual(chars(expected));
  });

  test("inserts plain text of a bead type the input doesn't have as chars", () => {
    const noMatrices = resolvePlugins([defaults({ matrices: false })]);
    const result = handleKeyPress(
      createState([]),
      paste({ "text/plain": "[[1,2]]" }),
      noMatrices,
      { platform: "other" },
    )!;
    expect(result.state.root).toEqual(chars("[[1,2]]"));
  });

  test("leaves out plain text's whitespace", () => {
    expect(
      pressed(createState([]), paste({ "text/plain": "a b\n2" })).root,
    ).toEqual(chars("ab2"));
  });

  test("falls back to plain text for beads of a bead type the input doesn't have", () => {
    const foreign = JSON.stringify({
      beads: [{ type: "unknown", properties: {}, slots: {} }],
    });
    const clipboard = { [beadsMimeType]: foreign, "text/plain": "q" };
    expect(pressed(createState([]), paste(clipboard)).root).toEqual(chars("q"));
  });

  test("reads LaTeX into beads, before plain text", () => {
    const clipboard = {
      [latexMimeType]: "\\frac{1}{2}x",
      "text/plain": "(1/2)x",
    };
    expect(pressed(createState([]), paste(clipboard)).root).toEqual([
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
      ...chars("x"),
    ]);
  });

  test("prefers copied beads to LaTeX", () => {
    const beads = JSON.stringify({ beads: chars("q") });
    const clipboard = { [beadsMimeType]: beads, [latexMimeType]: "x" };
    expect(pressed(createState([]), paste(clipboard)).root).toEqual(chars("q"));
  });

  test.each([
    ["LaTeX that doesn't read whole", "\\frac{1}{"],
    ["LaTeX with a command beads have no bead type for", "\\mathbb{R}"],
  ])("falls back to plain text for %s", (_, latex) => {
    const clipboard = { [latexMimeType]: latex, "text/plain": "q" };
    expect(pressed(createState([]), paste(clipboard)).root).toEqual(chars("q"));
  });

  test("falls back to plain text for LaTeX of a bead type the input doesn't have", () => {
    const noMatrices = resolvePlugins([defaults({ matrices: false })]);
    const clipboard = {
      [latexMimeType]: "\\begin{bmatrix}1\\end{bmatrix}",
      "text/plain": "q",
    };
    const result = handleKeyPress(
      createState([]),
      paste(clipboard),
      noMatrices,
      { platform: "other" },
    )!;
    expect(result.state.root).toEqual(chars("q"));
  });

  test("ignores an empty clipboard, and a press without the clipboard", () => {
    expect(
      handleKeyPress(createState([]), paste({ "text/plain": " " }), config, {
        platform: "other",
      }),
    ).toBe(undefined);
    expect(
      handleKeyPress(createState([]), { key: "v", ctrl: true }, config, {
        platform: "other",
      }),
    ).toBe(undefined);
  });

  test("puts beads over a slot range in its first slot, emptying the others", () => {
    const from = state(
      [grid2([["a", "b"]])],
      select(at(0, cell(0, 0)), at(0, cell(0, 1))),
    );
    expect(pressed(from, paste({ "text/plain": "z" }))).toMatchObject({
      root: [grid2([["z", ""]])],
      selection: caret(1, cell(0, 0)),
    });
  });
});

describe("copying and pasting blocks", () => {
  const abcd = grid2([
    ["a", "b", "c"],
    ["d", "e", "f"],
    ["g", "h", "i"],
  ]);
  /** The block of e, f, h and i. */
  const efhi = copied(
    state([abcd], select(at(0, cell(1, 1)), at(0, cell(2, 2)))),
  );

  test("copies a block, written as a bead of its type with only its slots", () => {
    expect(efhi["text/plain"]).toBe("[[e,f],[h,i]]");
    expect(efhi[latexMimeType]).toBe(
      "\\begin{bmatrix}e&f\\\\h&i\\end{bmatrix}",
    );
  });

  test("overwrites cells starting at the caret's cell, and selects them", () => {
    const into = state(
      [
        grid2([
          ["1", "2", "3"],
          ["4", "5", "6"],
        ]),
      ],
      caret(0, cell(0, 0)),
    );
    expect(pressed(into, paste(efhi))).toMatchObject({
      root: [
        grid2([
          ["e", "f", "3"],
          ["h", "i", "6"],
        ]),
      ],
      selection: select(at(0, cell(0, 0)), at(1, cell(1, 1))),
    });
  });

  test("starts at the first slot of a slot range", () => {
    const into = state(
      [
        grid2([
          ["1", "2"],
          ["3", "4"],
        ]),
      ],
      select(at(0, cell(1, 1)), at(0, cell(0, 1))),
    );
    expect(pressed(into, paste(efhi)).root).toEqual([
      grid2([
        ["1", "e", "f"],
        ["3", "h", "i"],
      ]),
    ]);
  });

  test("grows the grid to fit", () => {
    const into = state([grid2([["1"]])], caret(1, cell(0, 0)));
    expect(pressed(into, paste(efhi)).root).toEqual([
      grid2([
        ["e", "f"],
        ["h", "i"],
      ]),
    ]);
  });

  test("leaves out what doesn't fit past the grid's maximum", () => {
    const ab = state(
      [grid2([["a", "b"]], pair)],
      select(at(0, cell(0, 0)), at(0, cell(0, 1))),
    );
    const into = state([grid2([["1", "2"]], pair)], caret(0, cell(0, 1)));
    expect(pressed(into, paste(copied(ab)))).toMatchObject({
      root: [grid2([["1", "a"]], pair)],
      selection: select(at(0, cell(0, 1)), at(1, cell(0, 1))),
    });
  });

  test("pastes into the nearest bead of its bead type holding the caret", () => {
    const inner = grid2([["1"]]);
    const outer = bead(matrix, {}, { cells: [[{ entry: [inner] }]] });
    const into = state([outer], caret(0, cell(0, 0), cell(0, 0)));
    const root = pressed(into, paste(efhi)).root;
    expect(root[0]!.slots.cells).toEqual([
      [
        {
          entry: [
            grid2([
              ["e", "f"],
              ["h", "i"],
            ]),
          ],
        },
      ],
    ]);
  });

  test("becomes a new bead of its type outside any", () => {
    expect(pressed(state(chars("xy"), caret(1)), paste(efhi))).toMatchObject({
      root: [
        ...chars("x"),
        grid2([
          ["e", "f"],
          ["h", "i"],
        ]),
        ...chars("y"),
      ],
      selection: select(at(0, cell(0, 0, 1)), at(1, cell(1, 1, 1))),
    });
  });

  const piece = (item: number, slotName: string) => ({
    bead: 0,
    array: "cases",
    item,
    slot: slotName,
  });
  const cases = bead(
    piecewise,
    { separator: ";" },
    {
      cases: [
        { value: chars("1"), condition: chars("x") },
        { value: chars("2"), condition: chars("y") },
      ],
    },
  );

  test("a new bead keeps the properties of the bead the block came from", () => {
    const both = copied(
      state(
        [cases],
        select(at(0, piece(0, "value")), at(0, piece(1, "value"))),
      ),
    );
    expect(pressed(createState([]), paste(both)).root).toEqual([cases]);
  });

  test("a new bead is padded to its bead type's minimum", () => {
    const line = (item: number) => ({
      bead: 0,
      array: "lines",
      item,
      slot: "line",
    });
    const ab = bead(
      lines,
      {},
      {
        lines: [{ line: chars("a") }, { line: chars("b") }, { line: [] }],
      },
    );
    const block = copied(state([ab], select(at(0, line(0)), at(1, line(1)))));
    expect(pressed(createState([]), paste(block)).root).toEqual([ab]);
  });

  test("a block within one item of a slot array pastes only into its bead type", () => {
    const oneCase = copied(
      state(
        [cases],
        select(at(0, piece(1, "value")), at(1, piece(1, "condition"))),
      ),
    );
    expect(
      handleKeyPress(createState([]), paste(oneCase), config, {
        platform: "other",
      }),
    ).toBe(undefined);
    const into = state([cases], caret(0, piece(0, "condition")));
    expect(pressed(into, paste(oneCase)).root[0]!.slots.cases).toEqual([
      { value: chars("2"), condition: chars("y") },
      { value: chars("2"), condition: chars("y") },
    ]);
  });

  test("a block holds its slots in reading order, and pastes selecting from the first", () => {
    const scripts = bead(subsup, {}, { sup: chars("2"), sub: chars("1") });
    const block = copied(
      state(
        [scripts],
        select(at(0, inSlot(0, "sup")), at(0, inSlot(0, "sub"))),
      ),
    );
    expect(block["text/plain"]).toBe("_1^2");
    const slots = JSON.parse(block[beadsMimeType]!).block.slots;
    expect(slots.map((s: { address: object }) => s.address)).toEqual([
      { slot: "sub" },
      { slot: "sup" },
    ]);
    const into = state(
      [bead(subsup, {}, { sup: [], sub: [] })],
      caret(0, inSlot(0, "sub")),
    );
    expect(pressed(into, paste(block))).toMatchObject({
      root: [scripts],
      selection: select(at(0, inSlot(0, "sub")), at(1, inSlot(0, "sup"))),
    });
  });

  test("a block of a fraction's slots pastes into another fraction", () => {
    const half = bead(
      fraction,
      {},
      {
        numerator: chars("1"),
        denominator: chars("2"),
      },
    );
    const block = copied(
      state(
        [half],
        select(at(0, inSlot(0, "numerator")), at(0, inSlot(0, "denominator"))),
      ),
    );
    const into = state(
      [bead(fraction), ...chars("z")],
      caret(0, inSlot(0, "denominator")),
    );
    expect(pressed(into, paste(block))).toMatchObject({
      root: [half, ...chars("z")],
      selection: select(
        at(0, inSlot(0, "numerator")),
        at(1, inSlot(0, "denominator")),
      ),
    });
    expect(
      handleKeyPress(state(chars("z"), caret(0)), paste(block), config, {
        platform: "other",
      }),
    ).toBe(undefined);
  });
});
