import { bead } from "../../bead-type.js";
import { fraction } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { at, caret, inSlot, select } from "../scenarios.js";
import { editingGroup, press } from "./scenario.js";

const selectAll = { key: "a", mod: true };

export const selectingScenarios = editingGroup("Select all", [
  {
    name: "Mod+A selects the whole root strand, from inside a slot",
    expression: "x (ab)/(c)",
    root: [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
    ],
    start: caret(1, inSlot(1, "numerator")),
    steps: [press(selectAll, { selection: select(at(0), at(2)) })],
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
