import { describe, expect, test } from "vitest";
import {
  bead,
  createState,
  defaults,
  defineBead,
  fraction,
  grid,
  h,
  handleKeyPress,
  matrix,
  resolvePlugins,
  slot,
  subsup,
  type InputState,
  type Selection,
} from "../../index.js";
import {
  at,
  caret,
  chars,
  defaultsWith,
  inCell,
  inSlot,
  select,
} from "../../fixtures/index.js";

const config = resolvePlugins([defaults()]);

// a, a fraction x/y, b, then x with a superscript 2: "a x/y b x²".
const root = [
  ...chars("a"),
  bead(fraction, {}, { numerator: chars("x"), denominator: chars("y") }),
  ...chars("bx"),
  bead(subsup, {}, { sup: chars("2") }),
];
const numerator = inSlot(1, "numerator");
const denominator = inSlot(1, "denominator");
const sup = inSlot(4, "sup");

function press(selection: Selection, shift = false): InputState | undefined {
  return handleKeyPress(
    { ...createState(root), selection },
    { key: "Tab", shift },
    config,
    { platform: "other" },
  )?.state;
}

describe("Tab", () => {
  test("in a numerator moves to the start of the denominator", () => {
    expect(press(caret(1, numerator))).toMatchObject({
      root,
      selection: caret(0, denominator),
    });
  });

  test("in a denominator moves on to the next slot after the fraction", () => {
    expect(press(caret(0, denominator))?.selection).toEqual(caret(0, sup));
  });

  test("before a fraction moves into its numerator", () => {
    expect(press(caret(1))?.selection).toEqual(caret(0, numerator));
  });

  test("with no slot ahead is unhandled, so focus can leave", () => {
    expect(press(caret(1, sup))).toBe(undefined);
    expect(press(caret(5))).toBe(undefined);
  });

  test("goes through a matrix's cells row by row", () => {
    const entry = { entry: [] };
    const matrixRoot = [
      bead(
        matrix,
        {},
        {
          cells: [
            [entry, entry],
            [entry, entry],
          ],
        },
      ),
    ];
    const cell = (row: number, col: number) =>
      inCell(0, "cells", row, col, "entry");
    const tab = (selection: Selection) =>
      handleKeyPress(
        { ...createState(matrixRoot), selection },
        { key: "Tab" },
        config,
        { platform: "other" },
      )?.state.selection;
    expect(tab(caret(0, cell(0, 0)))).toEqual(caret(0, cell(0, 1)));
    expect(tab(caret(0, cell(0, 1)))).toEqual(caret(0, cell(1, 0)));
  });

  test("follows reading order: a subscript before its superscript", () => {
    const scripts = [bead(subsup, {}, { sup: chars("2"), sub: chars("1") })];
    const tab = (selection: Selection, shift = false) =>
      handleKeyPress(
        { ...createState(scripts), selection },
        { key: "Tab", shift },
        config,
        { platform: "other" },
      )?.state.selection;
    expect(tab(caret(0))).toEqual(caret(0, inSlot(0, "sub")));
    expect(tab(caret(0, inSlot(0, "sub")))).toEqual(caret(0, inSlot(0, "sup")));
    expect(tab(caret(1, inSlot(0, "sup")), true)).toEqual(
      caret(0, inSlot(0, "sub")),
    );
  });

  test("follows a grid read by columns", () => {
    const table = defineBead({
      name: "table",
      layout: grid("cells", slot("entry"), { readBy: "columns" }),
      render: () => h("span"),
      read: {
        name: "table",
        slots: { entry: { name: "entry" } },
        arrays: { cells: { item: "cell" } },
      },
    });
    const entry = { entry: [] };
    const contents = [
      bead(
        table,
        {},
        {
          cells: [
            [entry, entry],
            [entry, entry],
          ],
        },
      ),
    ];
    const cell = (row: number, col: number) =>
      inCell(0, "cells", row, col, "entry");
    const tab = (selection: Selection) =>
      handleKeyPress(
        { ...createState(contents), selection },
        { key: "Tab" },
        defaultsWith({ beads: [table] }),
        { platform: "other" },
      )?.state.selection;
    expect(tab(caret(0, cell(0, 0)))).toEqual(caret(0, cell(1, 0)));
    expect(tab(caret(0, cell(1, 0)))).toEqual(caret(0, cell(0, 1)));
  });

  test("enters a slot nested in the caret's slot", () => {
    const nested = [bead(subsup, {}, { sup: [bead(fraction), ...chars("z")] })];
    const outer = inSlot(0, "sup");
    const tab = (selection: Selection, shift = false) =>
      handleKeyPress(
        { ...createState(nested), selection },
        { key: "Tab", shift },
        config,
        { platform: "other" },
      )?.state.selection;
    expect(tab(caret(0, outer))).toEqual(
      caret(0, outer, inSlot(0, "numerator")),
    );
    // Shift+Tab from after the fraction goes back into its denominator.
    expect(tab(caret(2, outer), true)).toEqual(
      caret(0, outer, inSlot(0, "denominator")),
    );
  });

  test("with a selection collapses to the start of the next slot", () => {
    const selection = select(at(0, numerator), at(1, numerator));
    expect(press(selection)?.selection).toEqual(caret(0, denominator));
  });
});

describe("Shift+Tab", () => {
  test("in a denominator moves to the start of the numerator", () => {
    expect(press(caret(1, denominator), true)).toMatchObject({
      root,
      selection: caret(0, numerator),
    });
  });

  test("in a numerator moves back past the slot the caret is in", () => {
    expect(press(caret(1, numerator), true)).toBe(undefined);
    expect(press(caret(0, sup), true)?.selection).toEqual(
      caret(0, denominator),
    );
  });

  test("after a fraction moves to the start of its denominator", () => {
    expect(press(caret(3), true)?.selection).toEqual(caret(0, denominator));
  });

  test("with no slot behind is unhandled, so focus can leave", () => {
    expect(press(caret(1), true)).toBe(undefined);
    expect(press(caret(0, numerator), true)).toBe(undefined);
  });
});
