import { bead } from "../../bead-type.js";
import { fraction } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { at, caret, inSlot, select } from "../scenarios.js";
import { editingGroup, press } from "./scenario.js";

// These scenarios set the platform to "other", so that `Mod` means Ctrl
// wherever they run: undo is Ctrl+Z, and redo Ctrl+Shift+Z or Ctrl+Y.
const options = { platform: "other" } as const;
const undo = { key: "z", ctrl: true };
const redo = { key: "Z", ctrl: true, shift: true };
const redoY = { key: "y", ctrl: true };

export const undoScenarios = editingGroup("Undo", [
  {
    name: "A run of typing undoes in one step",
    expression: "",
    root: [],
    options,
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
    options,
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
    options,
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
    options,
    start: caret(0),
    steps: [
      press("a", { root: chars("a"), selection: caret(1) }),
      press("/", {
        root: [bead(fraction, {}, { numerator: chars("a") })],
        selection: caret(0, inSlot(0, "denominator")),
      }),
      press(undo, { root: chars("a"), selection: caret(1) }),
      press("b", { root: chars("ab"), selection: caret(2) }),
      press(undo, { root: chars("a"), selection: caret(1) }),
      press(undo, { root: [], selection: caret(0) }),
    ],
  },
  {
    name: "Undo with only moves since the start does nothing",
    expression: "xy",
    root: chars("xy"),
    options,
    start: caret(0),
    steps: [
      press("ArrowRight", { selection: caret(1) }),
      press({ key: "End", shift: true }, { selection: select(at(1), at(2)) }),
      press(undo, { selection: select(at(1), at(2)) }),
    ],
  },
  {
    name: "Typing over a selection is its own undo step, which brings the selection back",
    expression: "abc",
    root: chars("abc"),
    options,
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
    options,
    start: caret(0),
    steps: [
      press("a", { root: chars("a"), selection: caret(1) }),
      press("b", { root: chars("ab"), selection: caret(2) }),
      press(undo, { root: [], selection: caret(0) }),
      press(redo, { root: chars("ab"), selection: caret(2) }),
      press(undo, { root: [], selection: caret(0) }),
      press(redoY, { root: chars("ab"), selection: caret(2) }),
      press(redoY, { selection: caret(2) }),
    ],
  },
  {
    name: "A new edit clears redo",
    expression: "",
    root: [],
    options,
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
    options,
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
