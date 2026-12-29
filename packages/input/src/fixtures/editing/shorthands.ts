import {
  bead,
  integral,
  limit,
  matrix,
  radical,
  product,
  sum,
  type Bead,
} from "@bamboo-math/strands";
import { defaultKeyMap } from "../../plugins/typing/index.js";
import { chars } from "../bead-types.js";
import { caret, inCell, inSlot } from "../scenarios.js";
import {
  editingGroup,
  press,
  type EditingStep,
  type ExpectedEditAnnouncement,
} from "./scenario.js";

const undo = { key: "z", mod: true };
const redo = { key: "Z", mod: true, shift: true };

const emptyMatrix = bead(
  matrix,
  {},
  { cells: [0, 1].map(() => [0, 1].map(() => ({ entry: [] }))) },
);

/**
 * Steps that press the keys of `text` one at a time after `before`, at the
 * end of the root strand, with no shorthand firing. A key in the
 * `defaultKeyMap` types its mapped character.
 */
function typeOut(text: string, before: Bead[] = []): EditingStep[] {
  const typed = [...text].map((key) => defaultKeyMap[key] ?? key);
  return [...text].map((key, i) => {
    const root = [...before, ...chars(typed.slice(0, i + 1).join(""))];
    return press(key, { root, selection: caret(root.length) });
  });
}

/**
 * A scenario that types `text` into an empty input and gets `root`, saying
 * `announcement` as it does, when checked.
 */
function becomes(
  text: string,
  root: Bead[],
  name?: string,
  announcement?: ExpectedEditAnnouncement,
) {
  return {
    name: name ?? `"${text}" becomes ${describe(root)}`,
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      ...typeOut(text.slice(0, -1)),
      press(text.slice(-1), {
        root,
        selection: caret(root.length),
        ...(announcement !== undefined && { announcement }),
      }),
    ],
  };
}

function describe(root: Bead[]): string {
  return root.map((b) => b.properties.value ?? b.type).join("");
}

export const shorthandScenarios = editingGroup("Shorthands", [
  ...editingGroup("Structures", [
    {
      name: '"sqrt" becomes a square root as "t" is typed, with the caret in the radicand',
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        ...typeOut("sqr"),
        press("t", {
          root: [bead(radical)],
          selection: caret(0, inSlot(0, "radicand")),
          announcement: {
            verbose: "root, radicand, blank",
            brief: "root, blank",
          },
        }),
        press("x", {
          root: [bead(radical, {}, { radicand: chars("x") })],
          selection: caret(1, inSlot(0, "radicand")),
        }),
      ],
    },
    {
      name: '"cbrt" becomes a cube root',
      expression: "2",
      root: chars("2"),
      start: caret(1),
      steps: [
        ...typeOut("cbr", chars("2")),
        press("t", {
          root: [...chars("2"), bead(radical, {}, { index: chars("3") })],
          selection: caret(0, inSlot(1, "radicand")),
        }),
      ],
    },
    {
      name: '"root" becomes a root with the caret in its empty index',
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        ...typeOut("roo"),
        press("t", {
          root: [bead(radical, {}, { index: [] })],
          selection: caret(0, inSlot(0, "index")),
        }),
      ],
    },
    {
      name: '"sum" becomes a summation with empty limits, the caret in the lower',
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        ...typeOut("su"),
        press("m", {
          root: [bead(sum, {}, { upper: [], lower: [] })],
          selection: caret(0, inSlot(0, "lower")),
        }),
      ],
    },
    {
      name: '"prod" becomes a product with empty limits, the caret in the lower',
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        ...typeOut("pro"),
        press("d", {
          root: [bead(product, {}, { upper: [], lower: [] })],
          selection: caret(0, inSlot(0, "lower")),
        }),
      ],
    },
    becomes("int", [bead(integral)], '"int" becomes an integral'),
    {
      name: '"lim" becomes a limit with the caret below it',
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        ...typeOut("li"),
        press("m", {
          root: [bead(limit, {}, { lower: [] })],
          selection: caret(0, inSlot(0, "lower")),
        }),
      ],
    },
    {
      name: '"matrix" becomes an empty 2×2 matrix with the caret in the top left',
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        ...typeOut("matri"),
        press("x", {
          root: [emptyMatrix],
          selection: caret(0, inCell(0, "cells", 0, 0, "entry")),
        }),
      ],
    },
  ]),
  ...editingGroup("Letters", [
    becomes("pi", chars("π"), '"pi" becomes π, said on every platform', "pi"),
    becomes("alpha", chars("α")),
    becomes("omega", chars("ω")),
    becomes("Delta", chars("Δ")),
    becomes("delta", chars("δ"), '"delta" in lowercase becomes δ, not Δ'),
    becomes("Omega", chars("Ω")),
    becomes("epsilon", chars("ε"), '"epsilon" becomes ε, not eψlon'),
    becomes("upsilon", chars("υ"), '"upsilon" becomes υ, not uψlon'),
    becomes("theta", chars("θ"), '"theta" becomes θ, not tη'),
    becomes("eta", chars("η")),
    becomes("psi", chars("ψ"), '"psi" on its own becomes ψ'),
    becomes(
      "xpsi",
      chars("xψ"),
      '"psi" after letters that start no longer shorthand becomes ψ',
    ),
    {
      name: '"psi" held back while "epsilon" was possible never fires later',
      expression: "",
      root: [],
      start: caret(0),
      steps: typeOut("epsix"),
    },
  ]),
  ...editingGroup("Symbols", [
    becomes(
      "<=",
      chars("≤"),
      '"<=" becomes ≤, said on every platform',
      "less than or equals",
    ),
    becomes(
      ">=",
      chars("≥"),
      '">=" becomes ≥, said on every platform',
      "greater than or equals",
    ),
    becomes(
      "!=",
      chars("≠"),
      '"!=" becomes ≠, said on every platform',
      "not equals",
    ),
    becomes(
      "->",
      chars("→"),
      '"->" becomes →, said on every platform',
      "right arrow",
    ),
    becomes(
      "inf",
      chars("∞"),
      '"inf" becomes ∞, said on every platform',
      "infinity",
    ),
    becomes(
      "x<=",
      chars("x≤"),
      "A symbol shorthand works right after a letter",
    ),
  ]),
  ...editingGroup("Undo", [
    {
      name: "Undo after a shorthand gives back what was typed, then the typing",
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        ...typeOut("sqr"),
        press("t", {
          root: [bead(radical)],
          selection: caret(0, inSlot(0, "radicand")),
        }),
        press(undo, {
          root: chars("sqrt"),
          selection: caret(4),
          announcement: { verbose: "undo root, s q r t", brief: "undo" },
        }),
        press(undo, {
          root: [],
          selection: caret(0),
          announcement: { verbose: "undo typing s q r t", brief: "undo" },
        }),
        press(redo, {
          root: chars("sqrt"),
          selection: caret(4),
          announcement: { verbose: "redo typing s q r t", brief: "redo" },
        }),
        press(redo, {
          root: [bead(radical)],
          selection: caret(0, inSlot(0, "radicand")),
          announcement: { verbose: "redo root, s q r t", brief: "redo" },
        }),
      ],
    },
    {
      name: "Typing on after undoing a shorthand doesn't fire it again, and is an undo step of its own",
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        ...typeOut("p"),
        press("i", { root: chars("π"), selection: caret(1) }),
        press(undo, { root: chars("pi"), selection: caret(2) }),
        press("n", { root: chars("pin"), selection: caret(3) }),
        press(undo, { root: chars("pi"), selection: caret(2) }),
        press(undo, { root: [], selection: caret(0) }),
      ],
    },
  ]),
]);
