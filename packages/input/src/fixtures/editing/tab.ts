import { bead } from "../../bead-type.js";
import { fraction, radical } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { caret, inSlot } from "../scenarios.js";
import { editingGroup, press } from "./scenario.js";

// Tab and Shift+Tab jump to the start of the next or previous slot in
// reading order (#8), and say the slot they land in as entering it would.

export const tabScenarios = editingGroup("Tab", [
  {
    name: "Tab jumps from slot to slot, naming the bead and slot in verbose",
    screenReader: true,
    expression: "x (a)/() y",
    root: [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("a") }),
      ...chars("y"),
    ],
    start: caret(0),
    steps: [
      press("Tab", {
        selection: caret(0, inSlot(1, "numerator")),
        announcement: {
          verbose: "fraction, numerator",
          brief: "numerator",
          superbrief: "num",
        },
      }),
      press("Tab", {
        selection: caret(0, inSlot(1, "denominator")),
        announcement: {
          verbose: "fraction, denominator, blank",
          brief: "denominator, blank",
          superbrief: "den, blank",
        },
      }),
      press(
        { key: "Tab", shift: true },
        {
          selection: caret(0, inSlot(1, "numerator")),
          announcement: {
            verbose: "fraction, numerator",
            brief: "numerator",
            superbrief: "num",
          },
        },
      ),
    ],
  },
  {
    name: "Tab names only the slot it lands in, however deep",
    expression: "(√())/(b)",
    root: [
      bead(
        fraction,
        {},
        {
          numerator: [bead(radical, {}, {})],
          denominator: chars("b"),
        },
      ),
    ],
    start: caret(0, inSlot(0, "denominator")),
    steps: [
      press(
        { key: "Tab", shift: true },
        {
          selection: caret(0, inSlot(0, "numerator"), inSlot(0, "radicand")),
          announcement: {
            verbose: "root, radicand, blank",
            brief: "radicand, blank",
          },
        },
      ),
    ],
  },
]);
