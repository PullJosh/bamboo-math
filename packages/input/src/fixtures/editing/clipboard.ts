import { bead } from "../../bead-type.js";
import { fraction } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { at, caret, inSlot, select } from "../scenarios.js";
import { editingGroup, press } from "./scenario.js";

// Copy, cut and paste presses come with the clipboard, as the DOM makes them
// from copy, cut and paste events (ADR 0009).
const copy = { key: "c", mod: true, clipboard: {} };
const cut = { key: "x", mod: true, clipboard: {} };
const paste = (text: string) => ({
  key: "v",
  mod: true,
  clipboard: { "text/plain": text },
});

const undo = { key: "z", mod: true };
const redo = { key: "Z", mod: true, shift: true };

const num = inSlot(0, "numerator");

export const clipboardScenarios = editingGroup("Clipboard", [
  {
    name: "Copy says what it copied in verbose, and only the action otherwise",
    expression: "x+1",
    root: chars("x+1"),
    start: select(at(0), at(3)),
    steps: [
      press(copy, {
        selection: select(at(0), at(3)),
        announcement: { verbose: "copied x plus 1", brief: "copied" },
      }),
    ],
  },
  {
    name: "Cut says what it cut in verbose, and only the action otherwise",
    expression: "x+1",
    root: chars("x+1"),
    start: select(at(0), at(3)),
    steps: [
      press(cut, {
        root: [],
        selection: caret(0),
        announcement: { verbose: "cut x plus 1", brief: "cut" },
      }),
    ],
  },
  {
    name: "Paste says where the caret lands: at the end",
    expression: "x+",
    root: chars("x+"),
    start: caret(2),
    steps: [
      press(paste("y"), {
        root: chars("x+y"),
        selection: caret(3),
        announcement: "pasted, end",
      }),
    ],
  },
  {
    name: "Paste says where the caret lands: in a slot",
    expression: "(ab)/()",
    root: [bead(fraction, {}, { numerator: chars("ab") })],
    start: caret(1, num),
    steps: [
      press(paste("z"), {
        root: [bead(fraction, {}, { numerator: chars("azb") })],
        selection: caret(2, num),
        announcement: {
          verbose: "pasted, numerator",
          superbrief: "pasted, num",
        },
      }),
      press(paste("c"), {
        root: [bead(fraction, {}, { numerator: chars("azcb") })],
        selection: caret(3, num),
        announcement: {
          verbose: "pasted, numerator",
          superbrief: "pasted, num",
        },
      }),
      press("End", { selection: caret(4, num) }),
      press(paste("d"), {
        root: [bead(fraction, {}, { numerator: chars("azcbd") })],
        selection: caret(5, num),
        announcement: {
          verbose: "pasted, end of numerator",
          superbrief: "pasted, end of num",
        },
      }),
    ],
  },
  {
    name: "Undo and redo of a paste say paste in verbose, and only the action otherwise",
    expression: "x+",
    root: chars("x+"),
    start: caret(2),
    steps: [
      press(paste("y"), {
        root: chars("x+y"),
        selection: caret(3),
        announcement: "pasted, end",
      }),
      press(undo, {
        root: chars("x+"),
        selection: caret(2),
        announcement: { verbose: "undo paste", brief: "undo" },
      }),
      press(redo, {
        root: chars("x+y"),
        selection: caret(3),
        announcement: { verbose: "redo paste", brief: "redo" },
      }),
    ],
  },
]);
