import { bead } from "../../bead-type.js";
import { fraction } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { at, caret, inSlot, select } from "../scenarios.js";
import { editingGroup, press } from "./scenario.js";

const selectAll = { key: "a", mod: true };

const selectAllScenarios = editingGroup("Select all", [
  {
    name: "Mod+A selects the whole root strand, from inside a slot",
    expression: "x (ab)/(c)",
    root: [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
    ],
    start: caret(1, inSlot(1, "numerator")),
    steps: [
      press(selectAll, {
        selection: select(at(0), at(2)),
        announcement: {
          verbose: "x StartFraction a b Over c EndFraction selected",
          brief: "all selected",
        },
      }),
    ],
  },
  {
    name: "Mod+A says the whole content in verbose, even what was selected",
    expression: "xyz",
    root: chars("xyz"),
    start: select(at(1), at(2)),
    steps: [
      press(selectAll, {
        selection: select(at(0), at(3)),
        announcement: { verbose: "x y z selected", brief: "all selected" },
      }),
    ],
  },
  {
    name: "Mod+A says nothing when everything is already selected",
    expression: "xy",
    root: chars("xy"),
    start: select(at(0), at(2)),
    steps: [
      press(selectAll, { selection: select(at(0), at(2)), announcement: null }),
    ],
  },
  {
    name: "Mod+A says nothing in an empty input",
    expression: "(empty)",
    root: [],
    start: caret(0),
    steps: [press(selectAll, { selection: caret(0), announcement: null })],
  },
  {
    name: "Typing over everything Mod+A selected replaces it",
    expression: "xy",
    root: chars("xy"),
    start: caret(1),
    steps: [
      press(selectAll, { selection: select(at(0), at(2)) }),
      press("z", { root: chars("z"), selection: caret(1) }),
    ],
  },
]);

// Tab jumps from the head, dropping the selection (#74: "unselected", then
// the slot it lands in).
const tabScenarios = editingGroup("Tab on a selection", [
  {
    name: "Tab drops the selection and names the slot it lands in",
    expression: "x (a)/() y",
    root: [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("a") }),
      ...chars("y"),
    ],
    start: select(at(0), at(1)),
    steps: [
      press("Tab", {
        selection: caret(0, inSlot(1, "numerator")),
        announcement: {
          verbose: "unselected, fraction, numerator",
          brief: "unselected, numerator",
          superbrief: "unselected, num",
        },
      }),
    ],
  },
]);

export const selectingScenarios = [...selectAllScenarios, ...tabScenarios];
