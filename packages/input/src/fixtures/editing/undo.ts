import { bead } from "../../bead-type.js";
import { fraction } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { at, caret, inSlot, select } from "../scenarios.js";
import { editingGroup, press } from "./scenario.js";

// Undo is Mod+Z, and redo Mod+Shift+Z or Ctrl+Y, on either platform.
const undo = { key: "z", mod: true };
const redo = { key: "Z", mod: true, shift: true };
const redoY = { key: "y", ctrl: true };

export const undoScenarios = editingGroup("Undo", [
  {
    name: "Undo and redo say what they took back in verbose, and only the action otherwise",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("x", { root: chars("x"), selection: caret(1) }),
      press("2", { root: chars("x2"), selection: caret(2) }),
      press(undo, {
        root: [],
        selection: caret(0),
        announcement: { verbose: "undo typing x 2", brief: "undo" },
      }),
      press(redo, {
        root: chars("x2"),
        selection: caret(2),
        announcement: { verbose: "redo typing x 2", brief: "redo" },
      }),
    ],
  },
  {
    name: "A run of typing undoes in one step",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("x", { root: chars("x"), selection: caret(1) }),
      press("+", { root: chars("x+"), selection: caret(2) }),
      press("1", { root: chars("x+1"), selection: caret(3) }),
      press(undo, { root: [], selection: caret(0) }),
    ],
  },
  {
    name: "Moving the caret ends a run of typing, and isn't undone itself",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("a", { root: chars("a"), selection: caret(1) }),
      press("b", { root: chars("ab"), selection: caret(2) }),
      press("ArrowLeft", { selection: caret(1) }),
      press("c", { root: chars("acb"), selection: caret(2) }),
      press(undo, { root: chars("ab"), selection: caret(1) }),
      press(undo, { root: [], selection: caret(0) }),
    ],
  },
  {
    name: "Moving the caret away and back still ends a run of typing",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("a", { root: chars("a"), selection: caret(1) }),
      press("b", { root: chars("ab"), selection: caret(2) }),
      press("ArrowLeft", { selection: caret(1) }),
      press("ArrowRight", { selection: caret(2) }),
      press("c", { root: chars("abc"), selection: caret(3) }),
      press(undo, { root: chars("ab"), selection: caret(2) }),
      press(undo, { root: [], selection: caret(0) }),
    ],
  },
  {
    name: "Typing after an undo starts a new undo step",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("a", { root: chars("a"), selection: caret(1) }),
      press("/", {
        root: [bead(fraction, {}, { numerator: chars("a") })],
        selection: caret(0, inSlot(0, "denominator")),
      }),
      press(undo, {
        root: chars("a"),
        selection: caret(1),
        announcement: { verbose: "undo fraction, a", brief: "undo" },
      }),
      press("b", { root: chars("ab"), selection: caret(2) }),
      press(undo, { root: chars("a"), selection: caret(1) }),
      press(undo, { root: [], selection: caret(0) }),
    ],
  },
  {
    name: "Undo with only moves since the start does nothing",
    expression: "xy",
    root: chars("xy"),
    start: caret(0),
    steps: [
      press("ArrowRight", { selection: caret(1) }),
      press({ key: "End", shift: true }, { selection: select(at(1), at(2)) }),
      press(undo, {
        selection: select(at(1), at(2)),
        announcement: "nothing to undo",
      }),
    ],
  },
  {
    name: "Typing over a selection is its own undo step, which brings the selection back",
    expression: "abc",
    root: chars("abc"),
    start: select(at(1), at(3)),
    steps: [
      press("x", { root: chars("ax"), selection: caret(2) }),
      press("y", { root: chars("axy"), selection: caret(3) }),
      press(undo, { root: chars("ax"), selection: caret(2) }),
      press(undo, { root: chars("abc"), selection: select(at(1), at(3)) }),
    ],
  },
  {
    name: "Redo brings back what undo took back",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("a", { root: chars("a"), selection: caret(1) }),
      press("b", { root: chars("ab"), selection: caret(2) }),
      press(undo, { root: [], selection: caret(0) }),
      press(redo, { root: chars("ab"), selection: caret(2) }),
      press(undo, { root: [], selection: caret(0) }),
      press(redoY, { root: chars("ab"), selection: caret(2) }),
      press(redoY, { selection: caret(2), announcement: "nothing to redo" }),
    ],
  },
  {
    name: "A new edit clears redo",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("a", { root: chars("a"), selection: caret(1) }),
      press("ArrowLeft", { selection: caret(0) }),
      press("b", { root: chars("ba"), selection: caret(1) }),
      press(undo, { root: chars("a"), selection: caret(0) }),
      press("c", { root: chars("ca"), selection: caret(1) }),
      press(redo, { selection: caret(1) }),
      press(undo, { root: chars("a"), selection: caret(0) }),
      press(undo, { root: [], selection: caret(0) }),
    ],
  },
  {
    name: "Undo brings back a deleted structure",
    expression: "x/y",
    root: [
      bead(fraction, {}, { numerator: chars("x"), denominator: chars("y") }),
    ],
    start: select(at(0), at(1)),
    steps: [
      press("z", { root: chars("z"), selection: caret(1) }),
      press(undo, {
        root: [
          bead(
            fraction,
            {},
            { numerator: chars("x"), denominator: chars("y") },
          ),
        ],
        selection: select(at(0), at(1)),
        announcement: {
          verbose: "undo typing z, StartFraction x Over y EndFraction",
          brief: "undo",
        },
      }),
      press(redo, { root: chars("z"), selection: caret(1) }),
      press(undo, {
        root: [
          bead(
            fraction,
            {},
            { numerator: chars("x"), denominator: chars("y") },
          ),
        ],
        selection: select(at(0), at(1)),
      }),
    ],
  },
]);
