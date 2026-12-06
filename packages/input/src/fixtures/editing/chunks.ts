import { bead, fraction } from "@math-libraries/strands";
import { chars } from "../bead-types.js";
import { at, caret, inSlot, select } from "../scenarios.js";
import { editingGroup, press, type StepPress } from "./scenario.js";

// The chunk keys (ADR 0017): Ctrl+Left/Right, or Option+Left/Right on a Mac,
// move past one chunk, a bead or a run that a run reader reads as one, and
// announce it whole.

const chunkRight: StepPress = { key: "ArrowRight", chunk: true };
const chunkLeft: StepPress = { key: "ArrowLeft", chunk: true };

/** A fraction with the given numerator and denominator. */
function frac(numerator: string, denominator: string) {
  return bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );
}

const moving = editingGroup("Moving", [
  {
    name: "Moving by chunk crosses a number whole and reads it",
    expression: "120+x",
    root: chars("120+x"),
    start: caret(0),
    steps: [
      press(chunkRight, { selection: caret(3), announcement: "120" }),
      press(chunkRight, { selection: caret(4), announcement: "plus" }),
      press(chunkLeft, { selection: caret(3), announcement: "plus" }),
      press(chunkLeft, { selection: caret(0), announcement: "120" }),
    ],
  },
  {
    name: "Moving by chunk crosses a structure whole and reads it at the verbosity",
    expression: "(7)/(x+4)=0",
    root: [frac("7", "x+4"), ...chars("=0")],
    start: caret(0),
    steps: [
      press(chunkRight, {
        selection: caret(1),
        announcement: {
          verbose: "StartFraction 7 Over x plus 4 EndFraction",
          brief: "StartFrac 7 Over x plus 4 EndFrac",
          superbrief: "Frac 7 Over x plus 4 EndFrac",
        },
      }),
      press(chunkRight, { selection: caret(2), announcement: "equals" }),
      press(chunkLeft, { selection: caret(1), announcement: "equals" }),
      press(chunkLeft, {
        selection: caret(0),
        announcement: {
          verbose: "StartFraction 7 Over x plus 4 EndFraction",
          brief: "StartFrac 7 Over x plus 4 EndFrac",
          superbrief: "Frac 7 Over x plus 4 EndFrac",
        },
      }),
    ],
  },
  {
    name: "Moving by chunk crosses a function name whole",
    expression: "sinx",
    root: chars("sinx"),
    start: caret(0),
    steps: [
      press(chunkRight, { selection: caret(3), announcement: "sine" }),
      press(chunkRight, { selection: caret(4), announcement: "x" }),
    ],
  },
  {
    name: "Moving by chunk crosses a mixed number whole",
    expression: "3(5)/(8)",
    root: [...chars("3"), frac("5", "8")],
    start: caret(0),
    steps: [
      press(chunkRight, {
        selection: caret(2),
        announcement: "3 and five eighths",
      }),
    ],
  },
  {
    name: "A negative sign is a chunk of its own",
    expression: "-3",
    root: chars("-3"),
    start: caret(0),
    steps: [
      press(chunkRight, { selection: caret(1), announcement: "negative" }),
      press(chunkRight, { selection: caret(2), announcement: "3" }),
    ],
  },
  {
    name: "From the middle of a run, moving by chunk stops at its edge and reads only what it crossed",
    expression: "1203",
    root: chars("1203"),
    start: caret(1),
    steps: [
      press(chunkRight, { selection: caret(4), announcement: "203" }),
      press(chunkLeft, { selection: caret(0), announcement: "1203" }),
    ],
  },
  {
    name: "From the middle of a function name, moving by chunk reads the letters crossed",
    expression: "sinx",
    root: chars("sinx"),
    start: caret(1),
    steps: [press(chunkRight, { selection: caret(3), announcement: "i n" })],
  },
  {
    name: "At a strand's edge, moving by chunk does what Left or Right does",
    expression: "(7)/(x)",
    root: [frac("7", "x")],
    start: caret(0, inSlot(0, "numerator")),
    steps: [
      press(chunkLeft, {
        selection: caret(0),
        announcement: { verbose: "out of fraction", superbrief: "out" },
      }),
      press(chunkRight, {
        selection: caret(1),
        announcement: {
          verbose: "StartFraction 7 Over x EndFraction",
          brief: "StartFrac 7 Over x EndFrac",
          superbrief: "Frac 7 Over x EndFrac",
        },
      }),
      press(chunkRight, { selection: caret(1), announcement: "end" }),
      press(chunkLeft, {
        selection: caret(0),
        announcement: {
          verbose: "StartFraction 7 Over x EndFraction",
          brief: "StartFrac 7 Over x EndFrac",
          superbrief: "Frac 7 Over x EndFrac",
        },
      }),
      press(chunkLeft, { selection: caret(0), announcement: "start" }),
    ],
  },
  {
    name: "At the end of a slot, moving by chunk leaves the bead as Right does",
    expression: "(7)/(x)",
    root: [frac("7", "x")],
    start: caret(1, inSlot(0, "numerator")),
    steps: [
      press(chunkRight, {
        selection: caret(1),
        announcement: { verbose: "out of fraction", superbrief: "out" },
      }),
    ],
  },
  {
    name: "At the end of a slot, moving by chunk goes on to the next slot in reading order",
    expression: "(7)/(x)",
    root: [frac("7", "x")],
    preferences: { arrowMovementStyle: "reading-order" },
    start: caret(1, inSlot(0, "numerator")),
    steps: [
      press(chunkRight, {
        selection: caret(0, inSlot(0, "denominator")),
        announcement: { verbose: "denominator", superbrief: "den" },
      }),
    ],
  },
  {
    name: "With a range selected, moving by chunk collapses it as Left or Right does",
    expression: "abc",
    root: chars("abc"),
    start: select(at(0), at(2)),
    steps: [
      press(chunkRight, { selection: caret(2), announcement: "unselected" }),
      press(chunkRight, { selection: caret(3), announcement: "c" }),
    ],
  },
]);

const selectRight: StepPress = { ...chunkRight, shift: true };
const selectLeft: StepPress = { ...chunkLeft, shift: true };

// What selecting by chunk announces comes from the selection rules (#128).
const selecting = editingGroup("Selecting", [
  {
    name: "Selecting by chunk at an edge of the input says the edge",
    expression: "12",
    root: chars("12"),
    start: select(at(0), at(2)),
    steps: [
      press(selectRight, {
        selection: select(at(0), at(2)),
        announcement: "end",
      }),
    ],
  },
  {
    name: "Selecting by chunk extends the selection by a number, then a symbol",
    expression: "120+x",
    root: chars("120+x"),
    start: caret(0),
    steps: [
      press(selectRight, {
        selection: select(at(0), at(3)),
        announcement: "120 selected",
      }),
      press(selectRight, {
        selection: select(at(0), at(4)),
        announcement: "plus selected",
      }),
      press(selectLeft, {
        selection: select(at(0), at(3)),
        announcement: "plus unselected",
      }),
    ],
  },
  {
    name: "Selecting by chunk takes in a structure whole",
    expression: "x+(7)/(y)",
    root: [...chars("x+"), frac("7", "y")],
    start: caret(3),
    steps: [
      press(selectLeft, {
        selection: select(at(3), at(2)),
        announcement: {
          verbose: "StartFraction 7 Over y EndFraction selected",
          brief: "StartFrac 7 Over y EndFrac selected",
          superbrief: "Frac 7 Over y EndFrac selected",
        },
      }),
      press(selectLeft, {
        selection: select(at(3), at(1)),
        announcement: "plus selected",
      }),
      press(selectRight, {
        selection: select(at(3), at(2)),
        announcement: "plus unselected",
      }),
    ],
  },
  {
    name: "Selecting by chunk from the middle of a function name stops at its edge",
    expression: "sinx",
    root: chars("sinx"),
    start: caret(1),
    steps: [
      press(selectRight, {
        selection: select(at(1), at(3)),
        announcement: "i n selected",
      }),
      press(selectRight, {
        selection: select(at(1), at(4)),
        announcement: "x selected",
      }),
      press(selectLeft, {
        selection: select(at(1), at(3)),
        announcement: "x unselected",
      }),
      // From the end of "sin", the chunk is all of it.
      press(selectLeft, {
        selection: select(at(1), at(0)),
        announcement: "i n unselected, s selected",
      }),
    ],
  },
  {
    name: "Selecting by chunk from inside a slot stays on the anchor's path",
    expression: "(12)/(y)+3",
    root: [frac("12", "y"), ...chars("+3")],
    start: caret(2, inSlot(0, "numerator")),
    steps: [
      press(selectLeft, {
        selection: select(
          at(2, inSlot(0, "numerator")),
          at(0, inSlot(0, "numerator")),
        ),
        announcement: "12 selected",
      }),
    ],
  },
  {
    name: "Selecting by chunk out of a slot takes in the bead, as Shift+Right does",
    expression: "(12)/(y)+3",
    root: [frac("12", "y"), ...chars("+3")],
    start: caret(2, inSlot(0, "numerator")),
    steps: [
      press(selectRight, {
        selection: select(at(2, inSlot(0, "numerator")), at(1)),
        announcement: "fraction selected",
      }),
      press(selectRight, {
        selection: select(at(2, inSlot(0, "numerator")), at(2)),
        announcement: "plus selected",
      }),
      press(selectLeft, {
        selection: select(at(2, inSlot(0, "numerator")), at(1)),
        announcement: "plus unselected",
      }),
      // Back across the bead that holds the anchor, as Shift+Left goes.
      press(selectLeft, {
        selection: caret(2, inSlot(0, "numerator")),
        announcement: "fraction unselected",
      }),
    ],
  },
]);

const deleteBack: StepPress = { key: "Backspace", chunk: true };
const deleteForward: StepPress = { key: "Delete", chunk: true };
const undo: StepPress = { key: "z", mod: true };

// What deleting a chunk announces comes from the editing rules (#127).
const deleting = editingGroup("Deleting", [
  {
    name: "Deleting a chunk takes a whole number, as one undo step",
    expression: "120+x",
    root: chars("120+x"),
    start: caret(3),
    steps: [
      press(deleteBack, {
        root: chars("+x"),
        selection: caret(0),
        announcement: { verbose: "120 deleted", brief: "120" },
      }),
      press(undo, { root: chars("120+x"), selection: caret(3) }),
      press(deleteForward, {
        root: chars("120x"),
        selection: caret(3),
        announcement: { verbose: "plus deleted", brief: "plus" },
      }),
    ],
  },
  {
    name: "Deleting a chunk just typed is its own undo step, apart from the typing",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("1", { root: chars("1"), selection: caret(1) }),
      press("2", { root: chars("12"), selection: caret(2) }),
      press(deleteBack, {
        root: [],
        selection: caret(0),
        announcement: { verbose: "12 deleted", brief: "12" },
      }),
      press(undo, { root: chars("12"), selection: caret(2) }),
      press(undo, { root: [], selection: caret(0) }),
    ],
  },
  {
    name: "Deleting a chunk takes a structure whole, without going into it",
    expression: "x+(7)/(y)",
    root: [...chars("x+"), frac("7", "y")],
    start: caret(3),
    steps: [
      press(deleteBack, {
        root: chars("x+"),
        selection: caret(2),
        announcement: {
          verbose: "StartFraction 7 Over y EndFraction deleted",
          brief: "StartFrac 7 Over y EndFrac",
          superbrief: "Frac 7 Over y EndFrac",
        },
      }),
      press(undo, {
        root: [...chars("x+"), frac("7", "y")],
        selection: caret(3),
      }),
    ],
  },
  {
    name: "Deleting a chunk from the middle of a run takes only the part up to its edge",
    expression: "sinx",
    root: chars("sinx"),
    start: caret(2),
    steps: [
      press(deleteBack, {
        root: chars("nx"),
        selection: caret(0),
        announcement: { verbose: "s i deleted", brief: "s i" },
      }),
      press(undo, { root: chars("sinx"), selection: caret(2) }),
      press(deleteForward, {
        root: chars("six"),
        selection: caret(2),
        announcement: { verbose: "n deleted", brief: "n" },
      }),
    ],
  },
  {
    name: "In move mode, at a strand's edge, deleting a chunk does what Backspace does",
    expression: "(7)/(y)",
    root: [frac("7", "y")],
    preferences: { backspaceAndDelete: "move" },
    start: caret(0, inSlot(0, "denominator")),
    steps: [
      press(deleteBack, {
        selection: caret(1, inSlot(0, "numerator")),
        announcement: { verbose: "numerator", superbrief: "num" },
      }),
    ],
  },
  {
    name: "With a range selected, deleting a chunk deletes the range",
    expression: "120+x",
    root: chars("120+x"),
    start: select(at(2), at(4)),
    steps: [
      press(deleteForward, {
        root: chars("12x"),
        selection: caret(2),
        announcement: { verbose: "0 plus deleted", brief: "0 plus" },
      }),
    ],
  },
]);

export const chunkScenarios = editingGroup("Chunk keys", [
  ...moving,
  ...selecting,
  ...deleting,
]);
