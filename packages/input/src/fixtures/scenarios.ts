import {
  bead,
  fraction,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
  type PathStep,
  type Position,
  type Strand,
} from "@math-libraries/strands";
import type { Preferences } from "../preferences.js";
import type {
  Range,
  SlotRange,
  SlotRangeDirection,
  StrandRange,
} from "../range.js";
import type { MoveKey, Selection } from "../selection.js";
import {
  accent,
  chars,
  longDivision,
  piecewiseOptionalCond,
  prescript,
  tuple,
} from "./bead-types.js";

// Hand-written, from the wording in issue #74.
/**
 * AI-GENERATED DESCRIPTION: What a step should announce, read with the
 * fixtures' bead readers. It's one string for every verbosity, or a string
 * for each verbosity, where a verbosity left out says the same as the next
 * more verbose one. `null` means the step announces nothing.
 */
export type ExpectedAnnouncement =
  string | { verbose: string; brief?: string; superbrief?: string } | null;

/**
 * AI-GENERATED DESCRIPTION: One step of a movement {@link Scenario}: a move
 * key and the selection it should lead to.
 */
export interface ScenarioStep {
  /** AI-GENERATED DESCRIPTION: The move key pressed. */
  key: MoveKey;
  /**
   * AI-GENERATED DESCRIPTION: Whether Shift is held, which extends the
   * selection.
   */
  shift?: boolean;
  /** AI-GENERATED DESCRIPTION: The selection after the press. */
  expected: Selection;
  /**
   * AI-GENERATED DESCRIPTION: The range the selection should cover after the
   * press. Left out when it isn't checked.
   */
  range?: Range;
  /**
   * AI-GENERATED DESCRIPTION: What the press should announce. Left out when
   * it isn't checked.
   */
  announcement?: ExpectedAnnouncement;
}

/**
 * AI-GENERATED DESCRIPTION: A movement to check: contents, a starting
 * selection, and a series of move key presses, each with the selection it
 * should lead to. The contents never change. The input's tests run each
 * scenario, and the playground shows it as a demo to follow by hand.
 */
export interface Scenario {
  /**
   * AI-GENERATED DESCRIPTION: A unique id: the groups and the name joined
   * with " › ".
   */
  id: string;
  /**
   * AI-GENERATED DESCRIPTION: The groups the scenario is in, outermost
   * first.
   */
  groups: string[];
  /** AI-GENERATED DESCRIPTION: What the scenario checks. */
  name: string;
  /**
   * AI-GENERATED DESCRIPTION: The contents written out as text, for reading
   * the scenario without drawing it.
   */
  expression: string;
  /** AI-GENERATED DESCRIPTION: The contents, as a root strand. */
  root: Strand;
  /**
   * AI-GENERATED DESCRIPTION: The user preferences to move with. Each one
   * left out has its default value.
   */
  preferences?: Partial<Preferences>;
  /** AI-GENERATED DESCRIPTION: The starting selection. */
  start: Selection;
  /** AI-GENERATED DESCRIPTION: The key presses, in order. */
  steps: ScenarioStep[];
  /**
   * AI-GENERATED DESCRIPTION: What focusing the input at the start should
   * announce, which is the whole contents read aloud. Left out when it isn't
   * checked.
   */
  focus?: ExpectedAnnouncement;
  // Issue #79.
  /**
   * AI-GENERATED DESCRIPTION: Whether the screen reader suite also runs the
   * scenario on NVDA and VoiceOver. Only a small set, one for each main
   * behavior, is marked.
   */
  screenReader?: boolean;
}

/** The position at `gap` in the strand at the end of `path`. */
export function at(gap: number, ...path: PathStep[]): Position {
  return { path, gap };
}

/** A collapsed selection, just a caret, at `gap` in the strand at `path`. */
export function caret(gap: number, ...path: PathStep[]): Selection {
  return select(at(gap, ...path), at(gap, ...path));
}

/** A selection from `anchor` to `head`. */
export function select(anchor: Position, head: Position): Selection {
  return { anchor, head };
}

/** A range from gap `start` to gap `end` in the strand at `path`. */
export function range(
  start: number,
  end: number,
  direction: StrandRange["direction"],
  ...path: PathStep[]
): StrandRange {
  return { kind: "strand", path, start, end, direction };
}

/**
 * A slot range over some slots of one bead in the strand at `path`, each
 * written as a step into it from that strand, in reading order.
 */
export function slotRange(
  direction: SlotRangeDirection,
  slots: PathStep[],
  ...path: PathStep[]
): SlotRange {
  return {
    kind: "slots",
    path,
    bead: slots[0].bead,
    slots: slots.map(({ bead: _bead, ...address }) => address),
    direction,
  };
}

/** A step into a slot of the bead at index `beadIndex`. */
export function inSlot(beadIndex: number, slot: string): PathStep {
  return { bead: beadIndex, slot };
}

/** A step into a slot of an item in a row or column slot array. */
export function inItem(
  beadIndex: number,
  array: string,
  item: number,
  slot: string,
): PathStep {
  return { bead: beadIndex, array, item, slot };
}

/** A step into a slot of a cell in a grid. */
export function inCell(
  beadIndex: number,
  array: string,
  row: number,
  col: number,
  slot: string,
): PathStep {
  return { bead: beadIndex, array, row, col, slot };
}

/**
 * A step without Shift. After the selection, it takes the range to check
 * and what the step announces, in either order.
 */
const step =
  (key: MoveKey) =>
  (
    expected: Selection,
    ...checks: (Range | ExpectedAnnouncement)[]
  ): ScenarioStep => {
    const expectedRange = checks.find(
      (c): c is Range => typeof c === "object" && c !== null && "kind" in c,
    );
    const announcement = checks.find(
      (c): c is ExpectedAnnouncement =>
        c === null || typeof c === "string" || !("kind" in c),
    );
    return {
      key,
      expected,
      ...(expectedRange && { range: expectedRange }),
      ...(announcement !== undefined && { announcement }),
    };
  };
/**
 * A step with Shift held, which always checks the range, and what the step
 * announces when given.
 */
const shiftStep =
  (key: MoveKey) =>
  (
    expected: Selection,
    expectedRange: Range,
    announcement?: ExpectedAnnouncement,
  ): ScenarioStep => ({
    key,
    shift: true,
    expected,
    range: expectedRange,
    ...(announcement !== undefined && { announcement }),
  });
const left = step("ArrowLeft");
const right = step("ArrowRight");
const up = step("ArrowUp");
const down = step("ArrowDown");
const home = step("Home");
const end = step("End");
const shiftLeft = shiftStep("ArrowLeft");
const shiftRight = shiftStep("ArrowRight");
const shiftUp = shiftStep("ArrowUp");
const shiftDown = shiftStep("ArrowDown");
const shiftHome = shiftStep("Home");
const shiftEnd = shiftStep("End");

type Draft = Omit<Scenario, "id" | "groups"> & { groups?: string[] };

function group(name: string, drafts: Draft[]): Draft[] {
  return drafts.map((d) => ({ ...d, groups: [name, ...(d.groups ?? [])] }));
}

const readingOrder: Partial<Preferences> = {
  arrowMovementStyle: "reading-order",
};
const layoutStyle: Partial<Preferences> = { arrowMovementStyle: "layout" };

const drafts: Draft[] = [
  ...group("Left and Right over beads with no present slots", [
    {
      name: "Right moves one gap at a time through the root strand",
      screenReader: true,
      expression: "xy",
      root: chars("xy"),
      start: caret(0),
      steps: [right(caret(1), "x"), right(caret(2), "y")],
    },
    {
      name: "Left moves one gap at a time through the root strand",
      expression: "xy",
      root: chars("xy"),
      start: caret(2),
      steps: [left(caret(1), "y"), left(caret(0), "x")],
    },
    {
      name: "Right and Left move through a strand inside a slot",
      expression: "(ab)/()",
      root: [bead(fraction, {}, { numerator: chars("ab") })],
      start: caret(0, inSlot(0, "numerator")),
      steps: [
        right(caret(1, inSlot(0, "numerator")), "a"),
        right(caret(2, inSlot(0, "numerator")), "b"),
        left(caret(1, inSlot(0, "numerator")), "b"),
      ],
    },
    {
      name: "Right and Left move through a deeply nested strand",
      expression: "x + (√(ab))/()",
      root: [
        ...chars("x+"),
        bead(
          fraction,
          {},
          { numerator: [bead(radical, {}, { radicand: chars("ab") })] },
        ),
      ],
      start: caret(1, inSlot(2, "numerator"), inSlot(0, "radicand")),
      steps: [
        right(caret(2, inSlot(2, "numerator"), inSlot(0, "radicand")), "b"),
        left(caret(1, inSlot(2, "numerator"), inSlot(0, "radicand")), "b"),
        left(caret(0, inSlot(2, "numerator"), inSlot(0, "radicand")), "a"),
      ],
    },
    {
      name: "Right and Left move through a strand in a slot array item",
      expression: "{ ab if c",
      root: [
        bead(
          piecewise,
          { separator: "if" },
          { cases: [{ value: chars("ab"), condition: chars("c") }] },
        ),
      ],
      start: caret(1, inItem(0, "cases", 0, "value")),
      steps: [
        right(caret(2, inItem(0, "cases", 0, "value")), "b"),
        left(caret(1, inItem(0, "cases", 0, "value")), "b"),
        left(caret(0, inItem(0, "cases", 0, "value")), "a"),
      ],
    },
    {
      name: "Right and Left move through a strand in a grid cell",
      expression: "[ a  bc ]",
      root: [
        bead(
          matrix,
          {},
          { cells: [[{ entry: chars("a") }, { entry: chars("bc") }]] },
        ),
      ],
      start: caret(1, inCell(0, "cells", 0, 1, "entry")),
      steps: [
        right(caret(2, inCell(0, "cells", 0, 1, "entry")), "c"),
        left(caret(1, inCell(0, "cells", 0, 1, "entry")), "c"),
        left(caret(0, inCell(0, "cells", 0, 1, "entry")), "b"),
      ],
    },
    {
      name: "steps over a bead whose optional slots are all absent as one unit",
      expression: "x, a subsup with neither script, y",
      root: [...chars("x"), bead(subsup, {}), ...chars("y")],
      start: caret(1),
      steps: [right(caret(2)), left(caret(1))],
    },
  ]),

  ...group("Left and Right into and out of rows and columns", [
    {
      name: "entering an empty slot and moving to the next say it's blank",
      screenReader: true,
      expression: "x ()/() y",
      root: [...chars("x"), bead(fraction, {}, {}), ...chars("y")],
      preferences: readingOrder,
      start: caret(1),
      steps: [
        right(caret(0, inSlot(1, "numerator")), {
          verbose: "fraction, numerator, blank",
          brief: "numerator, blank",
          superbrief: "num, blank",
        }),
        right(caret(0, inSlot(1, "denominator")), {
          verbose: "denominator, blank",
          superbrief: "den, blank",
        }),
        right(caret(2), {
          verbose: "out of fraction",
          superbrief: "out",
        }),
      ],
    },
    {
      name: "entering a row from the left lands in its first present child",
      expression: "x √[n](a) y",
      root: [
        ...chars("x"),
        bead(radical, {}, { index: chars("n"), radicand: chars("a") }),
        ...chars("y"),
      ],
      start: caret(1),
      steps: [
        right(caret(0, inSlot(1, "index")), {
          verbose: "root, index",
          brief: "index",
        }),
      ],
    },
    {
      name: "entering a row from the right lands in its last present child",
      expression: "x √[n](a) y",
      root: [
        ...chars("x"),
        bead(radical, {}, { index: chars("n"), radicand: chars("a") }),
        ...chars("y"),
      ],
      start: caret(2),
      steps: [
        left(caret(1, inSlot(1, "radicand")), {
          verbose: "root, radicand",
          brief: "radicand",
        }),
      ],
    },
    {
      name: "entering a row from the left skips an absent optional slot",
      expression: "x √(ab) y",
      root: [
        ...chars("x"),
        bead(radical, {}, { radicand: chars("ab") }),
        ...chars("y"),
      ],
      start: caret(1),
      steps: [
        right(caret(0, inSlot(1, "radicand")), {
          verbose: "root, radicand",
          brief: "radicand",
        }),
      ],
    },
    {
      name: "entering a row from the right lands at the end of its last child",
      expression: "x √(ab) y",
      root: [
        ...chars("x"),
        bead(radical, {}, { radicand: chars("ab") }),
        ...chars("y"),
      ],
      start: caret(2),
      steps: [
        left(caret(2, inSlot(1, "radicand")), {
          verbose: "root, radicand",
          brief: "radicand",
        }),
      ],
    },
    {
      name: "entering a column from the left lands in its first present child",
      expression: "x (ab)/(c) y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: caret(1),
      steps: [
        right(caret(0, inSlot(1, "numerator")), {
          verbose: "fraction, numerator",
          brief: "numerator",
          superbrief: "num",
        }),
      ],
    },
    {
      name: "entering a column from the right also lands in its first present child",
      expression: "x (ab)/(c) y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: caret(2),
      steps: [
        left(caret(2, inSlot(1, "numerator")), {
          verbose: "fraction, numerator",
          brief: "numerator",
          superbrief: "num",
        }),
      ],
    },
    {
      name: "entering a column from the left skips an absent optional slot",
      expression: "x_(ab), with no superscript",
      root: [...chars("x"), bead(subsup, {}, { sub: chars("ab") })],
      start: caret(1),
      steps: [
        right(caret(0, inSlot(1, "sub")), {
          verbose: "script, subscript",
          brief: "subscript",
          superbrief: "sub",
        }),
      ],
    },
    {
      name: "entering a column from the right skips an absent optional slot",
      expression: "x_(ab), with no superscript",
      root: [...chars("x"), bead(subsup, {}, { sub: chars("ab") })],
      start: caret(2),
      steps: [
        left(caret(2, inSlot(1, "sub")), {
          verbose: "script, subscript",
          brief: "subscript",
          superbrief: "sub",
        }),
      ],
    },
    {
      name: "entering a row that starts with a column from the left enters the column",
      expression: "⁴₂He",
      root: [
        bead(
          prescript,
          {},
          { presup: chars("4"), presub: chars("2"), base: chars("He") },
        ),
      ],
      start: caret(0),
      steps: [
        right(caret(0, inSlot(0, "presup")), {
          verbose: "prescript, presuperscript",
          brief: "presuperscript",
          superbrief: "presup",
        }),
      ],
    },
    {
      name: "entering a row that starts with a column from the right lands in its last child",
      expression: "⁴₂He",
      root: [
        bead(
          prescript,
          {},
          { presup: chars("4"), presub: chars("2"), base: chars("He") },
        ),
      ],
      start: caret(1),
      steps: [
        left(caret(2, inSlot(0, "base")), {
          verbose: "prescript, base",
          brief: "base",
        }),
      ],
    },
    {
      name: "entering a prescript with only a presubscript lands in it from the left",
      expression: "₆C",
      root: [bead(prescript, {}, { presub: chars("6"), base: chars("C") })],
      start: caret(0),
      steps: [
        right(caret(0, inSlot(0, "presub")), {
          verbose: "prescript, presubscript",
          brief: "presubscript",
          superbrief: "presub",
        }),
      ],
    },
    {
      name: "Right and Left move between the present children of a row",
      expression: "√[n](ab)",
      root: [bead(radical, {}, { index: chars("n"), radicand: chars("ab") })],
      start: caret(1, inSlot(0, "index")),
      steps: [
        right(caret(0, inSlot(0, "radicand")), "radicand"),
        left(caret(1, inSlot(0, "index")), "index"),
      ],
    },
    {
      name: "Right past the end of a row leaves the bead",
      expression: "x √[n](ab) y",
      root: [
        ...chars("x"),
        bead(radical, {}, { index: chars("n"), radicand: chars("ab") }),
        ...chars("y"),
      ],
      start: caret(2, inSlot(1, "radicand")),
      steps: [right(caret(2), { verbose: "out of root", superbrief: "out" })],
    },
    {
      name: "Left past the start of a row leaves the bead",
      expression: "x √[n](ab) y",
      root: [
        ...chars("x"),
        bead(radical, {}, { index: chars("n"), radicand: chars("ab") }),
        ...chars("y"),
      ],
      start: caret(0, inSlot(1, "index")),
      steps: [left(caret(1), { verbose: "out of root", superbrief: "out" })],
    },
    {
      name: "Left from the start of a row skips an absent optional slot",
      expression: "x √(ab) y",
      root: [
        ...chars("x"),
        bead(radical, {}, { radicand: chars("ab") }),
        ...chars("y"),
      ],
      start: caret(0, inSlot(1, "radicand")),
      steps: [left(caret(1), { verbose: "out of root", superbrief: "out" })],
    },
    ...group(
      "Right and Left past either edge of a column child leave the column",
      [
        {
          name: "Right from the end of the numerator",
          start: caret(2, inSlot(1, "numerator")),
          steps: [
            right(caret(2), { verbose: "out of fraction", superbrief: "out" }),
          ],
        },
        {
          name: "Left from the start of the numerator",
          start: caret(0, inSlot(1, "numerator")),
          steps: [
            left(caret(1), { verbose: "out of fraction", superbrief: "out" }),
          ],
        },
        {
          name: "Right from the end of the denominator",
          start: caret(1, inSlot(1, "denominator")),
          steps: [
            right(caret(2), { verbose: "out of fraction", superbrief: "out" }),
          ],
        },
        {
          name: "Left from the start of the denominator",
          start: caret(0, inSlot(1, "denominator")),
          steps: [
            left(caret(1), { verbose: "out of fraction", superbrief: "out" }),
          ],
        },
      ].map((d) => ({
        ...d,
        expression: "x (ab)/(c) y",
        root: [
          ...chars("x"),
          bead(
            fraction,
            {},
            { numerator: chars("ab"), denominator: chars("c") },
          ),
          ...chars("y"),
        ],
      })),
    ),
    {
      name: "Right past the end of a superscript leaves the subsup",
      expression: "x^(a)_(b) y",
      root: [
        ...chars("x"),
        bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "sup")),
      steps: [right(caret(2), { verbose: "out of script", superbrief: "out" })],
    },
    {
      name: "Left past the start of a subscript leaves the subsup",
      expression: "x^(a)_(b) y",
      root: [
        ...chars("x"),
        bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
        ...chars("y"),
      ],
      start: caret(0, inSlot(1, "sub")),
      steps: [left(caret(1), { verbose: "out of script", superbrief: "out" })],
    },
    ...group(
      "leaving a nested group continues in the enclosing group",
      [
        {
          name: "Right from the end of the presuperscript enters the base at its start",
          start: caret(1, inSlot(1, "presup")),
          steps: [right(caret(0, inSlot(1, "base")), "base")],
        },
        {
          name: "Right from the end of the presubscript enters the base at its start",
          start: caret(1, inSlot(1, "presub")),
          steps: [right(caret(0, inSlot(1, "base")), "base")],
        },
        {
          name: "Left from the start of the base enters the scripts at the end of the presuperscript, then Left leaves the prescript",
          start: caret(0, inSlot(1, "base")),
          steps: [
            left(caret(1, inSlot(1, "presup")), {
              verbose: "presuperscript",
              superbrief: "presup",
            }),
            left(caret(0, inSlot(1, "presup")), "4"),
            left(caret(1), { verbose: "out of prescript", superbrief: "out" }),
          ],
        },
        {
          name: "Left from the start of the presubscript leaves the prescript",
          start: caret(0, inSlot(1, "presub")),
          steps: [
            left(caret(1), { verbose: "out of prescript", superbrief: "out" }),
          ],
        },
        {
          name: "Right from the end of the base leaves the prescript",
          start: caret(2, inSlot(1, "base")),
          steps: [
            right(caret(2), { verbose: "out of prescript", superbrief: "out" }),
          ],
        },
      ].map((d) => ({
        ...d,
        expression: "x ⁴₂He y",
        root: [
          ...chars("x"),
          bead(
            prescript,
            {},
            { presup: chars("4"), presub: chars("2"), base: chars("He") },
          ),
          ...chars("y"),
        ],
      })),
    ),
    {
      groups: ["leaving a nested group continues in the enclosing group"],
      name: "Left from the start of the base skips scripts that are all absent",
      expression: "x, a prescript with base a and no scripts, y",
      root: [
        ...chars("x"),
        bead(prescript, {}, { base: chars("a") }),
        ...chars("y"),
      ],
      start: caret(0, inSlot(1, "base")),
      steps: [
        left(caret(1), { verbose: "out of prescript", superbrief: "out" }),
      ],
    },
    {
      name: "Right from the end of a bead inside a slot puts the caret after it in that slot",
      expression: "√(a (b)/(c) d)",
      root: [
        bead(
          radical,
          {},
          {
            radicand: [
              ...chars("a"),
              bead(
                fraction,
                {},
                { numerator: chars("b"), denominator: chars("c") },
              ),
              ...chars("d"),
            ],
          },
        ),
      ],
      start: caret(1, inSlot(0, "radicand"), inSlot(1, "numerator")),
      steps: [
        right(caret(2, inSlot(0, "radicand")), {
          verbose: "out of fraction",
          superbrief: "out",
        }),
      ],
    },
    {
      name: "Left from the start of a bead inside a slot puts the caret before it in that slot",
      expression: "√(a (b)/(c) d)",
      root: [
        bead(
          radical,
          {},
          {
            radicand: [
              ...chars("a"),
              bead(
                fraction,
                {},
                { numerator: chars("b"), denominator: chars("c") },
              ),
              ...chars("d"),
            ],
          },
        ),
      ],
      start: caret(0, inSlot(0, "radicand"), inSlot(1, "denominator")),
      steps: [
        left(caret(1, inSlot(0, "radicand")), {
          verbose: "out of fraction",
          superbrief: "out",
        }),
      ],
    },
  ]),

  ...group("Left and Right through slot arrays", [
    ...group(
      "a grid",
      [
        {
          name: "entering from the left lands in the first row at its first cell",
          start: caret(1),
          steps: [
            right(caret(0, inCell(1, "cells", 0, 0, "entry")), {
              verbose: "matrix, row 1, column 1",
              brief: "row 1, column 1",
            }),
          ],
        },
        {
          name: "entering from the right lands in the first row at its last cell",
          start: caret(2),
          steps: [
            left(caret(2, inCell(1, "cells", 0, 1, "entry")), {
              verbose: "matrix, row 1, column 2",
              brief: "row 1, column 2",
            }),
          ],
        },
        {
          name: "Right and Left move between the cells of a row",
          start: caret(1, inCell(1, "cells", 1, 0, "entry")),
          steps: [
            right(caret(0, inCell(1, "cells", 1, 1, "entry")), {
              verbose: "row 2, column 2",
              brief: "column 2",
            }),
            left(caret(1, inCell(1, "cells", 1, 0, "entry")), {
              verbose: "row 2, column 1",
              brief: "column 1",
            }),
          ],
        },
        {
          name: "Right past the end of the first row leaves the bead",
          start: caret(2, inCell(1, "cells", 0, 1, "entry")),
          steps: [
            right(caret(2), { verbose: "out of matrix", superbrief: "out" }),
          ],
        },
        {
          name: "Right past the end of the last row leaves the bead",
          start: caret(1, inCell(1, "cells", 1, 1, "entry")),
          steps: [
            right(caret(2), { verbose: "out of matrix", superbrief: "out" }),
          ],
        },
        {
          name: "Left past the start of the first row leaves the bead",
          start: caret(0, inCell(1, "cells", 0, 0, "entry")),
          steps: [
            left(caret(1), { verbose: "out of matrix", superbrief: "out" }),
          ],
        },
        {
          name: "Left past the start of the last row leaves the bead",
          start: caret(0, inCell(1, "cells", 1, 0, "entry")),
          steps: [
            left(caret(1), { verbose: "out of matrix", superbrief: "out" }),
          ],
        },
      ].map((d) => ({
        ...d,
        expression: "x [ a  bc ; d  e ] y",
        root: [
          ...chars("x"),
          bead(
            matrix,
            {},
            {
              cells: [
                [{ entry: chars("a") }, { entry: chars("bc") }],
                [{ entry: chars("d") }, { entry: chars("e") }],
              ],
            },
          ),
          ...chars("y"),
        ],
      })),
    ),
    ...group(
      "a column of rows",
      [
        {
          name: "entering from the left lands in the first case at its value",
          start: caret(1),
          steps: [
            right(caret(0, inItem(1, "cases", 0, "value")), {
              verbose: "piecewise, case 1, value",
              brief: "case 1, value",
            }),
          ],
        },
        {
          name: "entering from the right lands in the first case at the end of its condition",
          start: caret(2),
          steps: [
            left(caret(1, inItem(1, "cases", 0, "condition")), {
              verbose: "piecewise, case 1, condition",
              brief: "case 1, condition",
              superbrief: "case 1, cond",
            }),
          ],
        },
        {
          name: "Right moves from the value to a present condition, and Left back",
          start: caret(1, inItem(1, "cases", 0, "value")),
          steps: [
            right(caret(0, inItem(1, "cases", 0, "condition")), {
              verbose: "case 1, condition",
              brief: "condition",
              superbrief: "cond",
            }),
            left(caret(1, inItem(1, "cases", 0, "value")), {
              verbose: "case 1, value",
              brief: "value",
            }),
          ],
        },
        {
          name: "Right from the value leaves the bead when the condition is absent",
          start: caret(2, inItem(1, "cases", 1, "value")),
          steps: [
            right(caret(2), { verbose: "out of piecewise", superbrief: "out" }),
          ],
        },
        {
          name: "Right from the end of a condition leaves the bead",
          start: caret(1, inItem(1, "cases", 0, "condition")),
          steps: [
            right(caret(2), { verbose: "out of piecewise", superbrief: "out" }),
          ],
        },
        {
          name: "Left from the start of a value leaves the bead",
          start: caret(0, inItem(1, "cases", 1, "value")),
          steps: [
            left(caret(1), { verbose: "out of piecewise", superbrief: "out" }),
          ],
        },
      ].map((d) => ({
        ...d,
        expression:
          "x { a if b ; cd } y, where the second case has no condition",
        root: [
          ...chars("x"),
          bead(
            piecewiseOptionalCond,
            { separator: "if" },
            {
              cases: [
                { value: chars("a"), condition: chars("b") },
                { value: chars("cd") },
              ],
            },
          ),
          ...chars("y"),
        ],
      })),
    ),
    {
      groups: ["a column of rows"],
      name: "entering from the right skips an absent condition in the first case",
      expression: "{ a ; b if c }, where the first case has no condition",
      root: [
        bead(
          piecewiseOptionalCond,
          { separator: "if" },
          {
            cases: [
              { value: chars("a") },
              { value: chars("b"), condition: chars("c") },
            ],
          },
        ),
      ],
      start: caret(1),
      steps: [
        left(caret(1, inItem(0, "cases", 0, "value")), {
          verbose: "piecewise, case 1, value",
          brief: "case 1, value",
        }),
      ],
    },
    ...group(
      "a rowArray",
      [
        {
          name: "entering from the left lands in its first item",
          start: caret(1),
          steps: [
            right(caret(0, inItem(1, "entries", 0, "entry")), {
              verbose: "tuple, entry 1",
              brief: "entry 1",
            }),
          ],
        },
        {
          name: "entering from the right lands in its last item",
          start: caret(2),
          steps: [
            left(caret(2, inItem(1, "entries", 1, "entry")), {
              verbose: "tuple, entry 2",
              brief: "entry 2",
            }),
          ],
        },
        {
          name: "Right and Left move between its items",
          start: caret(1, inItem(1, "entries", 0, "entry")),
          steps: [
            right(caret(0, inItem(1, "entries", 1, "entry")), "entry 2"),
            left(caret(1, inItem(1, "entries", 0, "entry")), "entry 1"),
          ],
        },
        {
          name: "Right past its end leaves the bead",
          start: caret(2, inItem(1, "entries", 1, "entry")),
          steps: [
            right(caret(2), { verbose: "out of tuple", superbrief: "out" }),
          ],
        },
        {
          name: "Left past its start leaves the bead",
          start: caret(0, inItem(1, "entries", 0, "entry")),
          steps: [
            left(caret(1), { verbose: "out of tuple", superbrief: "out" }),
          ],
        },
      ].map((d) => ({
        ...d,
        expression: "x (a, bc) y",
        root: [
          ...chars("x"),
          bead(
            tuple,
            {},
            { entries: [{ entry: chars("a") }, { entry: chars("bc") }] },
          ),
          ...chars("y"),
        ],
      })),
    ),
  ]),

  ...group(
    'Left and Right in reading order, with arrowMovementStyle "reading-order"',
    [
      ...group(
        "a fraction",
        [
          {
            name: "Right from the end of the numerator enters the denominator at its start, then Right leaves the bead",
            preferences: readingOrder,
            start: caret(2, inSlot(1, "numerator")),
            steps: [
              right(caret(0, inSlot(1, "denominator")), {
                verbose: "denominator",
                superbrief: "den",
              }),
              right(caret(1, inSlot(1, "denominator")), "c"),
              right(caret(2), {
                verbose: "out of fraction",
                superbrief: "out",
              }),
            ],
          },
          {
            name: "Left from the start of the denominator enters the numerator at its end, then Left leaves the bead",
            preferences: readingOrder,
            start: caret(0, inSlot(1, "denominator")),
            steps: [
              left(caret(2, inSlot(1, "numerator")), {
                verbose: "numerator",
                superbrief: "num",
              }),
              left(caret(1, inSlot(1, "numerator")), "b"),
              left(caret(0, inSlot(1, "numerator")), "a"),
              left(caret(1), { verbose: "out of fraction", superbrief: "out" }),
            ],
          },
          {
            name: 'with "layout", Right from the end of the numerator leaves the column',
            preferences: layoutStyle,
            start: caret(2, inSlot(1, "numerator")),
            steps: [
              right(caret(2), {
                verbose: "out of fraction",
                superbrief: "out",
              }),
            ],
          },
          {
            name: 'with "layout", Left from the start of the denominator leaves the column',
            preferences: layoutStyle,
            start: caret(0, inSlot(1, "denominator")),
            steps: [
              left(caret(1), { verbose: "out of fraction", superbrief: "out" }),
            ],
          },
        ].map((d) => ({
          ...d,
          expression: "x (ab)/(c) y",
          root: [
            ...chars("x"),
            bead(
              fraction,
              {},
              { numerator: chars("ab"), denominator: chars("c") },
            ),
            ...chars("y"),
          ],
        })),
      ),
      ...group("a subsup", [
        ...[
          {
            name: "Right from before the bead enters the subscript, which is read first",
            start: caret(1),
            steps: [
              right(caret(0, inSlot(1, "sub")), {
                verbose: "script, subscript",
                brief: "subscript",
                superbrief: "sub",
              }),
            ],
          },
          {
            name: "Left from after the bead enters the superscript, which is read last",
            start: caret(2),
            steps: [
              left(caret(1, inSlot(1, "sup")), {
                verbose: "script, superscript",
                brief: "superscript",
                superbrief: "sup",
              }),
            ],
          },
          {
            name: "with both scripts, Right moves from the subscript to the superscript, then leaves the bead",
            start: caret(1, inSlot(1, "sub")),
            steps: [
              right(caret(0, inSlot(1, "sup")), {
                verbose: "superscript",
                superbrief: "sup",
              }),
              right(caret(1, inSlot(1, "sup")), "a"),
              right(caret(2), { verbose: "out of script", superbrief: "out" }),
            ],
          },
          {
            name: "with both scripts, Left moves from the superscript to the subscript, then leaves the bead",
            start: caret(0, inSlot(1, "sup")),
            steps: [
              left(caret(1, inSlot(1, "sub")), {
                verbose: "subscript",
                superbrief: "sub",
              }),
              left(caret(0, inSlot(1, "sub")), "b"),
              left(caret(1), { verbose: "out of script", superbrief: "out" }),
            ],
          },
        ].map((d) => ({
          ...d,
          preferences: readingOrder,
          expression: "x^(a)_(b) y",
          root: [
            ...chars("x"),
            bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
            ...chars("y"),
          ],
        })),
        {
          name: "with only a superscript, Right from its end leaves the bead",
          preferences: readingOrder,
          expression: "x^(a) y",
          root: [
            ...chars("x"),
            bead(subsup, {}, { sup: chars("a") }),
            ...chars("y"),
          ],
          start: caret(1, inSlot(1, "sup")),
          steps: [
            right(caret(2), { verbose: "out of script", superbrief: "out" }),
          ],
        },
        {
          name: "with only a subscript, Left from its start leaves the bead",
          preferences: readingOrder,
          expression: "x_(a) y",
          root: [
            ...chars("x"),
            bead(subsup, {}, { sub: chars("a") }),
            ...chars("y"),
          ],
          start: caret(0, inSlot(1, "sub")),
          steps: [
            left(caret(1), { verbose: "out of script", superbrief: "out" }),
          ],
        },
      ]),
      ...group(
        "a grid",
        [
          {
            name: "Right from the end of a row's last cell enters the first cell of the next row",
            start: caret(2, inCell(1, "cells", 0, 1, "entry")),
            steps: [
              right(
                caret(0, inCell(1, "cells", 1, 0, "entry")),
                "row 2, column 1",
              ),
            ],
          },
          {
            name: "Left from the start of a row's first cell enters the last cell of the row above",
            start: caret(0, inCell(1, "cells", 1, 0, "entry")),
            steps: [
              left(
                caret(2, inCell(1, "cells", 0, 1, "entry")),
                "row 1, column 2",
              ),
            ],
          },
          {
            name: "Right past the last row leaves the bead",
            start: caret(1, inCell(1, "cells", 1, 1, "entry")),
            steps: [
              right(caret(2), { verbose: "out of matrix", superbrief: "out" }),
            ],
          },
          {
            name: "Left past the first row leaves the bead",
            start: caret(0, inCell(1, "cells", 0, 0, "entry")),
            steps: [
              left(caret(1), { verbose: "out of matrix", superbrief: "out" }),
            ],
          },
        ].map((d) => ({
          ...d,
          preferences: readingOrder,
          expression: "x [ a  bc ; d  e ] y",
          root: [
            ...chars("x"),
            bead(
              matrix,
              {},
              {
                cells: [
                  [{ entry: chars("a") }, { entry: chars("bc") }],
                  [{ entry: chars("d") }, { entry: chars("e") }],
                ],
              },
            ),
            ...chars("y"),
          ],
        })),
      ),
      ...group(
        "a column of rows",
        [
          {
            name: "Right moves through the cases in reading order",
            start: caret(1, inItem(1, "cases", 0, "condition")),
            steps: [
              right(caret(0, inItem(1, "cases", 1, "value")), "case 2, value"),
              right(caret(1, inItem(1, "cases", 1, "value")), "c"),
              right(caret(0, inItem(1, "cases", 2, "value")), {
                verbose: "case 3, value",
                brief: "case 3",
              }),
              right(caret(1, inItem(1, "cases", 2, "value")), "d"),
              right(caret(0, inItem(1, "cases", 2, "condition")), {
                verbose: "case 3, condition",
                brief: "condition",
                superbrief: "cond",
              }),
              right(caret(1, inItem(1, "cases", 2, "condition")), "e"),
              right(caret(2), {
                verbose: "out of piecewise",
                superbrief: "out",
              }),
            ],
          },
          {
            name: "Left moves through the cases in reverse reading order",
            start: caret(0, inItem(1, "cases", 2, "value")),
            steps: [
              left(caret(1, inItem(1, "cases", 1, "value")), {
                verbose: "case 2, value",
                brief: "case 2",
              }),
              left(caret(0, inItem(1, "cases", 1, "value")), "c"),
              left(caret(1, inItem(1, "cases", 0, "condition")), {
                verbose: "case 1, condition",
                superbrief: "case 1, cond",
              }),
              left(caret(0, inItem(1, "cases", 0, "condition")), "b"),
              left(caret(1, inItem(1, "cases", 0, "value")), {
                verbose: "case 1, value",
                brief: "value",
              }),
              left(caret(0, inItem(1, "cases", 0, "value")), "a"),
              left(caret(1), {
                verbose: "out of piecewise",
                superbrief: "out",
              }),
            ],
          },
        ].map((d) => ({
          ...d,
          preferences: readingOrder,
          expression:
            "x { a if b ; c ; d if e } y, where the second case has no condition",
          root: [
            ...chars("x"),
            bead(
              piecewiseOptionalCond,
              { separator: "if" },
              {
                cases: [
                  { value: chars("a"), condition: chars("b") },
                  { value: chars("c") },
                  { value: chars("d"), condition: chars("e") },
                ],
              },
            ),
            ...chars("y"),
          ],
        })),
      ),
      ...group("a column nested in a row", [
        ...[
          {
            name: "Right moves from the presuperscript to the presubscript, then to the base",
            start: caret(1, inSlot(1, "presup")),
            steps: [
              right(caret(0, inSlot(1, "presub")), {
                verbose: "presubscript",
                superbrief: "presub",
              }),
              right(caret(1, inSlot(1, "presub")), "2"),
              right(caret(0, inSlot(1, "base")), "base"),
            ],
          },
          {
            name: "Left moves from the presubscript to the presuperscript, then out of the prescript",
            start: caret(0, inSlot(1, "presub")),
            steps: [
              left(caret(1, inSlot(1, "presup")), {
                verbose: "presuperscript",
                superbrief: "presup",
              }),
              left(caret(0, inSlot(1, "presup")), "4"),
              left(caret(1), {
                verbose: "out of prescript",
                superbrief: "out",
              }),
            ],
          },
          {
            name: "Left from the start of the base enters the scripts at the end of the presubscript",
            start: caret(0, inSlot(1, "base")),
            steps: [
              left(caret(1, inSlot(1, "presub")), {
                verbose: "presubscript",
                superbrief: "presub",
              }),
            ],
          },
        ].map((d) => ({
          ...d,
          preferences: readingOrder,
          expression: "x ⁴₂He y",
          root: [
            ...chars("x"),
            bead(
              prescript,
              {},
              { presup: chars("4"), presub: chars("2"), base: chars("He") },
            ),
            ...chars("y"),
          ],
        })),
        {
          name: "with only a presuperscript, Right from its end skips the absent presubscript and enters the base",
          preferences: readingOrder,
          expression: "⁴He",
          root: [
            bead(prescript, {}, { presup: chars("4"), base: chars("He") }),
          ],
          start: caret(1, inSlot(0, "presup")),
          steps: [right(caret(0, inSlot(0, "base")), "base")],
        },
      ]),
      {
        name: "leaving a bead inside a slot still puts the caret beside it",
        preferences: readingOrder,
        expression: "(x^(a)_(b))/(c)",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: [
                ...chars("x"),
                bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
              ],
              denominator: chars("c"),
            },
          ),
        ],
        start: caret(1, inSlot(0, "numerator"), inSlot(1, "sup")),
        steps: [
          right(caret(2, inSlot(0, "numerator")), {
            verbose: "out of script",
            superbrief: "out",
          }),
        ],
      },
      ...group(
        "entering a bead from the right lands at the end of its last present slot in reading order",
        [
          {
            name: "a fraction, at the end of the denominator",
            expression: "x (ab)/(c) y",
            root: [
              ...chars("x"),
              bead(
                fraction,
                {},
                { numerator: chars("ab"), denominator: chars("c") },
              ),
              ...chars("y"),
            ],
            start: caret(2),
            steps: [
              left(caret(1, inSlot(1, "denominator")), {
                verbose: "fraction, denominator",
                brief: "denominator",
                superbrief: "den",
              }),
              left(caret(0, inSlot(1, "denominator")), "c"),
              left(caret(2, inSlot(1, "numerator")), {
                verbose: "numerator",
                superbrief: "num",
              }),
            ],
          },
          {
            name: "a subsup, at the end of the superscript",
            expression: "x^(a)_(b) y",
            root: [
              ...chars("x"),
              bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
              ...chars("y"),
            ],
            start: caret(2),
            steps: [
              left(caret(1, inSlot(1, "sup")), {
                verbose: "script, superscript",
                brief: "superscript",
                superbrief: "sup",
              }),
            ],
          },
          {
            name: "a sum, at the end of the upper limit",
            expression: "x Σ_(i)^(n) y",
            root: [
              ...chars("x"),
              bead(sum, {}, { upper: chars("n"), lower: chars("i") }),
              ...chars("y"),
            ],
            start: caret(2),
            steps: [
              left(caret(1, inSlot(1, "upper")), {
                verbose: "sum, upper limit",
                brief: "upper limit",
                superbrief: "upper",
              }),
            ],
          },
          {
            name: "a grid, at the end of the last row's last cell",
            expression: "x [ a  bc ; d  e ] y",
            root: [
              ...chars("x"),
              bead(
                matrix,
                {},
                {
                  cells: [
                    [{ entry: chars("a") }, { entry: chars("bc") }],
                    [{ entry: chars("d") }, { entry: chars("e") }],
                  ],
                },
              ),
              ...chars("y"),
            ],
            start: caret(2),
            steps: [
              left(caret(1, inCell(1, "cells", 1, 1, "entry")), {
                verbose: "matrix, row 2, column 2",
                brief: "row 2, column 2",
              }),
            ],
          },
          {
            name: "a column of rows, at the end of the last case's condition",
            expression:
              "x { a if b ; c ; d if e } y, where the second case has no condition",
            root: [
              ...chars("x"),
              bead(
                piecewiseOptionalCond,
                { separator: "if" },
                {
                  cases: [
                    { value: chars("a"), condition: chars("b") },
                    { value: chars("c") },
                    { value: chars("d"), condition: chars("e") },
                  ],
                },
              ),
              ...chars("y"),
            ],
            start: caret(2),
            steps: [
              left(caret(1, inItem(1, "cases", 2, "condition")), {
                verbose: "piecewise, case 3, condition",
                brief: "case 3, condition",
                superbrief: "case 3, cond",
              }),
            ],
          },
          {
            name: "a column of rows, at the end of the last case's value when it has no condition",
            expression:
              "x { a if b ; cd } y, where the second case has no condition",
            root: [
              ...chars("x"),
              bead(
                piecewiseOptionalCond,
                { separator: "if" },
                {
                  cases: [
                    { value: chars("a"), condition: chars("b") },
                    { value: chars("cd") },
                  ],
                },
              ),
              ...chars("y"),
            ],
            start: caret(2),
            steps: [
              left(caret(2, inItem(1, "cases", 1, "value")), {
                verbose: "piecewise, case 2, value",
                brief: "case 2, value",
              }),
            ],
          },
        ].map((d) => ({ ...d, preferences: readingOrder })),
      ),
    ],
  ),

  ...group('Left and Right with arrowMovementStyle "layout", the default', [
    {
      name: "Right from before a subsup enters the superscript, at the top of its column",
      expression: "x^(a)_(b) y",
      root: [
        ...chars("x"),
        bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
        ...chars("y"),
      ],
      start: caret(1),
      steps: [
        right(caret(0, inSlot(1, "sup")), {
          verbose: "script, superscript",
          brief: "superscript",
          superbrief: "sup",
        }),
        right(caret(1, inSlot(1, "sup")), "a"),
        right(caret(2), { verbose: "out of script", superbrief: "out" }),
      ],
    },
    {
      name: "Left from after a subsup enters the superscript too",
      expression: "x^(a)_(b) y",
      root: [
        ...chars("x"),
        bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
        ...chars("y"),
      ],
      preferences: layoutStyle,
      start: caret(2),
      steps: [
        left(caret(1, inSlot(1, "sup")), {
          verbose: "script, superscript",
          brief: "superscript",
          superbrief: "sup",
        }),
      ],
    },
  ]),

  ...group(
    "Left and Right collapse a slot range to its edges in reading order",
    [
      ...[
        { name: 'with "layout"', preferences: layoutStyle },
        { name: 'with "reading-order"', preferences: readingOrder },
      ]
        .flatMap(({ name, preferences }) => [
          {
            name: `${name}, Left collapses to the start of the subscript, which is read first`,
            preferences,
            start: select(at(1, inSlot(1, "sup")), at(0, inSlot(1, "sub"))),
            steps: [left(caret(0, inSlot(1, "sub")), "unselected")],
          },
          {
            name: `${name}, Right collapses to the end of the superscript, which is read last`,
            preferences,
            start: select(at(0, inSlot(1, "sub")), at(0, inSlot(1, "sup"))),
            steps: [right(caret(1, inSlot(1, "sup")), "unselected")],
          },
        ])
        .map((d) => ({
          ...d,
          expression: "x^(a)_(b) y",
          root: [
            ...chars("x"),
            bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
            ...chars("y"),
          ],
        })),
    ],
  ),

  ...group(
    'Shift+Left and Shift+Right with arrowMovementStyle "reading-order"',
    [
      {
        name: "Shift+Right from the end of a subscript follows reading order up into the superscript, then out of the bead",
        expression: "x^(a)_(b) y",
        root: [
          ...chars("x"),
          bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
          ...chars("y"),
        ],
        preferences: readingOrder,
        start: caret(1, inSlot(1, "sub")),
        steps: [
          shiftRight(
            select(at(1, inSlot(1, "sub")), at(1, inSlot(1, "sup"))),
            slotRange({ vertical: "btt" }, [
              inSlot(1, "sub"),
              inSlot(1, "sup"),
            ]),
            {
              verbose: "subscript and superscript selected",
              superbrief: "sub and sup selected",
            },
          ),
          shiftRight(
            select(at(1, inSlot(1, "sub")), at(2)),
            range(1, 2, "ltr"),
            "script selected",
          ),
        ],
      },
      {
        name: "Shift+Left from the start of a superscript follows reading order down into the subscript",
        expression: "x^(a)_(b) y",
        root: [
          ...chars("x"),
          bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
          ...chars("y"),
        ],
        preferences: readingOrder,
        start: caret(0, inSlot(1, "sup")),
        steps: [
          shiftLeft(
            select(at(0, inSlot(1, "sup")), at(0, inSlot(1, "sub"))),
            slotRange({ vertical: "ttb" }, [
              inSlot(1, "sub"),
              inSlot(1, "sup"),
            ]),
            {
              verbose: "subscript and superscript selected",
              superbrief: "sub and sup selected",
            },
          ),
          shiftLeft(
            select(at(0, inSlot(1, "sup")), at(1)),
            range(1, 2, "rtl"),
            "script selected",
          ),
        ],
      },
      {
        name: "Shift+Right out of the anchor's cell goes to the next cell in reading order, then keeps to rows (ADR 0006)",
        expression: "[ a  b ; c  d ]",
        root: [
          bead(
            matrix,
            {},
            {
              cells: [
                [{ entry: chars("a") }, { entry: chars("b") }],
                [{ entry: chars("c") }, { entry: chars("d") }],
              ],
            },
          ),
        ],
        preferences: readingOrder,
        start: caret(1, inCell(0, "cells", 0, 1, "entry")),
        steps: [
          shiftRight(
            select(
              at(1, inCell(0, "cells", 0, 1, "entry")),
              at(1, inCell(0, "cells", 1, 0, "entry")),
            ),
            slotRange({ horizontal: "rtl", vertical: "ttb" }, [
              inCell(0, "cells", 0, 0, "entry"),
              inCell(0, "cells", 0, 1, "entry"),
              inCell(0, "cells", 1, 0, "entry"),
              inCell(0, "cells", 1, 1, "entry"),
            ]),
            "rows 1 to 2, columns 1 to 2 selected",
          ),
          shiftRight(
            select(
              at(1, inCell(0, "cells", 0, 1, "entry")),
              at(1, inCell(0, "cells", 1, 1, "entry")),
            ),
            slotRange({ horizontal: "ltr", vertical: "ttb" }, [
              inCell(0, "cells", 0, 1, "entry"),
              inCell(0, "cells", 1, 1, "entry"),
            ]),
            "column 1 unselected",
          ),
          shiftRight(
            select(at(1, inCell(0, "cells", 0, 1, "entry")), at(1)),
            range(0, 1, "ltr"),
            "matrix selected",
          ),
        ],
      },
      {
        name: 'with "layout", Shift+Right from the end of a subscript leaves the column and selects the bead',
        expression: "x^(a)_(b) y",
        root: [
          ...chars("x"),
          bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
          ...chars("y"),
        ],
        start: caret(1, inSlot(1, "sub")),
        steps: [
          shiftRight(
            select(at(1, inSlot(1, "sub")), at(2)),
            range(1, 2, "ltr"),
            "script selected",
          ),
        ],
      },
    ],
  ),

  ...group("Up and Down", [
    ...group(
      "between the children of a column, keeping the horizontal position",
      [
        ...[
          {
            name: "Down, Right and Up keep the caret's position",
            start: caret(1, inSlot(1, "numerator")),
            steps: [
              down(caret(0, inSlot(1, "denominator")), {
                verbose: "denominator",
                superbrief: "den",
              }),
              right(caret(1, inSlot(1, "denominator")), "e"),
              up(caret(2, inSlot(1, "numerator")), {
                verbose: "numerator",
                superbrief: "num",
              }),
            ],
          },
          {
            name: "Down from the end of the numerator lands at the end of the denominator, and Up from its start at the matching gap",
            start: caret(4, inSlot(1, "numerator")),
            steps: [
              down(caret(2, inSlot(1, "denominator")), {
                verbose: "denominator",
                superbrief: "den",
              }),
              home(caret(0, inSlot(1, "denominator")), {
                verbose: "start of denominator",
                superbrief: "start of den",
              }),
              up(caret(1, inSlot(1, "numerator")), {
                verbose: "numerator",
                superbrief: "num",
              }),
            ],
          },
        ].map((d) => ({
          ...d,
          expression: "x (abcd)/(ef) y, with ef centered under abcd",
          root: [
            ...chars("x"),
            bead(
              fraction,
              {},
              { numerator: chars("abcd"), denominator: chars("ef") },
            ),
            ...chars("y"),
          ],
        })),
        {
          name: "a tie between two gaps goes to the later one",
          expression: "x (ab)/(c) y, with c centered under ab",
          root: [
            ...chars("x"),
            bead(
              fraction,
              {},
              { numerator: chars("ab"), denominator: chars("c") },
            ),
            ...chars("y"),
          ],
          start: caret(1, inSlot(1, "numerator")),
          steps: [
            down(caret(1, inSlot(1, "denominator")), {
              verbose: "denominator",
              superbrief: "den",
            }),
            up(caret(2, inSlot(1, "numerator")), {
              verbose: "numerator",
              superbrief: "num",
            }),
          ],
        },
        {
          name: "an empty numerator counts as its middle",
          expression: "x ()/(ab) y",
          root: [
            ...chars("x"),
            bead(fraction, {}, { denominator: chars("ab") }),
            ...chars("y"),
          ],
          start: caret(0, inSlot(1, "numerator")),
          steps: [
            down(caret(1, inSlot(1, "denominator")), {
              verbose: "denominator",
              superbrief: "den",
            }),
            home(caret(0, inSlot(1, "denominator")), {
              verbose: "start of denominator",
              superbrief: "start of den",
            }),
            up(caret(0, inSlot(1, "numerator")), {
              verbose: "numerator, blank",
              superbrief: "num, blank",
            }),
          ],
        },
        {
          name: "between a sum's upper and lower limits",
          expression: "Σ_(ijk)^(n) a, with n centered over ijk",
          root: [
            bead(sum, {}, { upper: chars("n"), lower: chars("ijk") }),
            ...chars("a"),
          ],
          start: caret(0, inSlot(0, "upper")),
          steps: [
            down(caret(1, inSlot(0, "lower")), {
              verbose: "lower limit",
              superbrief: "lower",
            }),
            up(caret(0, inSlot(0, "upper")), {
              verbose: "upper limit",
              superbrief: "upper",
            }),
          ],
        },
        {
          name: "between a superscript and a subscript",
          expression: "x^(a)_(b)",
          root: [
            ...chars("x"),
            bead(subsup, {}, { sup: chars("a"), sub: chars("b") }),
          ],
          start: caret(0, inSlot(1, "sup")),
          steps: [
            down(caret(0, inSlot(1, "sub")), {
              verbose: "subscript",
              superbrief: "sub",
            }),
            right(caret(1, inSlot(1, "sub")), "b"),
            up(caret(1, inSlot(1, "sup")), {
              verbose: "superscript",
              superbrief: "sup",
            }),
          ],
        },
      ],
    ),
    ...group("into and out of nested beads", [
      {
        name: "a bead with no present slots counts as 1 wide",
        expression: "(▢▢y)/(abc), where each ▢ is a subsup with neither script",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: [bead(subsup, {}), bead(subsup, {}), ...chars("y")],
              denominator: chars("abc"),
            },
          ),
        ],
        start: caret(2, inSlot(0, "numerator")),
        steps: [
          down(caret(2, inSlot(0, "denominator")), {
            verbose: "denominator",
            superbrief: "den",
          }),
        ],
      },
      {
        name: "Down lands inside the base of an accent",
        expression: "(abc)/(x̂y z), where the hat covers xy",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: chars("abc"),
              denominator: [
                bead(accent, { style: "hat" }, { base: chars("xy") }),
                ...chars("z"),
              ],
            },
          ),
        ],
        start: caret(1, inSlot(0, "numerator")),
        steps: [
          down(caret(1, inSlot(0, "denominator"), inSlot(0, "base")), {
            verbose: "denominator, accent, base",
            brief: "denominator, base",
            superbrief: "den, base",
          }),
        ],
      },
      ...[
        {
          name: "Down from the numerator lands under the caret, with the denominator centered",
          start: caret(3, inSlot(2, "numerator")),
          steps: [
            down(caret(0, inSlot(2, "denominator")), {
              verbose: "denominator",
              superbrief: "den",
            }),
            up(caret(3, inSlot(2, "numerator")), {
              verbose: "numerator",
              superbrief: "num",
            }),
          ],
        },
        {
          name: "Up from the end of the denominator lands inside the radicand",
          start: caret(2, inSlot(2, "denominator")),
          steps: [
            up(caret(3, inSlot(2, "numerator"), inSlot(3, "radicand")), {
              verbose: "numerator, root, radicand",
              brief: "numerator, radicand",
              superbrief: "num, radicand",
            }),
          ],
        },
      ].map((d) => ({
        ...d,
        expression: "x = (-b ± √(b² - 4ac))/(2a)",
        root: [
          ...chars("x="),
          bead(
            fraction,
            {},
            {
              numerator: [
                ...chars("-b±"),
                bead(
                  radical,
                  {},
                  {
                    radicand: [
                      ...chars("b"),
                      bead(subsup, {}, { sup: chars("2") }),
                      ...chars("-4ac"),
                    ],
                  },
                ),
              ],
              denominator: chars("2a"),
            },
          ),
        ],
      })),
      {
        name: "Down lands in the numerator of a fraction below, then Down again in its denominator",
        expression: "(abcd)/(d (ef)/(g) h)",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: chars("abcd"),
              denominator: [
                ...chars("d"),
                bead(
                  fraction,
                  {},
                  { numerator: chars("ef"), denominator: chars("g") },
                ),
                ...chars("h"),
              ],
            },
          ),
        ],
        start: caret(2, inSlot(0, "numerator")),
        steps: [
          down(caret(1, inSlot(0, "denominator"), inSlot(1, "numerator")), {
            verbose: "denominator, fraction, numerator",
            brief: "denominator, numerator",
            superbrief: "den, num",
          }),
          down(caret(1, inSlot(0, "denominator"), inSlot(1, "denominator")), {
            verbose: "denominator",
            superbrief: "den",
          }),
        ],
      },
      {
        name: "Up lands in the denominator of a fraction above",
        expression: "(d (ef)/(gh) i)/(abcd)",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: [
                ...chars("d"),
                bead(
                  fraction,
                  {},
                  { numerator: chars("ef"), denominator: chars("gh") },
                ),
                ...chars("i"),
              ],
              denominator: chars("abcd"),
            },
          ),
        ],
        start: caret(2, inSlot(0, "denominator")),
        steps: [
          up(caret(1, inSlot(0, "numerator"), inSlot(1, "denominator")), {
            verbose: "numerator, fraction, denominator",
            brief: "numerator, denominator",
            superbrief: "num, den",
          }),
        ],
      },
      {
        name: "Down lands in the first row of a grid below",
        expression: "(abcd)/([ ef  gh ; ij  kl ])",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: chars("abcd"),
              denominator: [
                bead(
                  matrix,
                  {},
                  {
                    cells: [
                      [{ entry: chars("ef") }, { entry: chars("gh") }],
                      [{ entry: chars("ij") }, { entry: chars("kl") }],
                    ],
                  },
                ),
              ],
            },
          ),
        ],
        start: caret(3, inSlot(0, "numerator")),
        steps: [
          down(
            caret(
              1,
              inSlot(0, "denominator"),
              inCell(0, "cells", 0, 1, "entry"),
            ),
            {
              verbose: "denominator, matrix, row 1, column 2",
              brief: "denominator, row 1, column 2",
              superbrief: "den, row 1, column 2",
            },
          ),
        ],
      },
      {
        name: "Up lands in the last row of a grid above",
        expression: "([ ab  cd ; ef  gh ])/(ijkl)",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: [
                bead(
                  matrix,
                  {},
                  {
                    cells: [
                      [{ entry: chars("ab") }, { entry: chars("cd") }],
                      [{ entry: chars("ef") }, { entry: chars("gh") }],
                    ],
                  },
                ),
              ],
              denominator: chars("ijkl"),
            },
          ),
        ],
        start: caret(1, inSlot(0, "denominator")),
        steps: [
          up(
            caret(1, inSlot(0, "numerator"), inCell(0, "cells", 1, 0, "entry")),
            {
              verbose: "numerator, matrix, row 2, column 1",
              brief: "numerator, row 2, column 1",
              superbrief: "num, row 2, column 1",
            },
          ),
        ],
      },
    ]),
    ...group("into and out of rows", [
      {
        name: "Down from the quotient can land in the divisor, and Up returns",
        expression:
          "a long division with quotient q over divisor de and dividend f",
        root: [
          bead(
            longDivision,
            {},
            {
              quotient: chars("q"),
              divisor: chars("de"),
              dividend: chars("f"),
            },
          ),
        ],
        start: caret(0, inSlot(0, "quotient")),
        steps: [
          down(caret(1, inSlot(0, "divisor")), "divisor"),
          up(caret(0, inSlot(0, "quotient")), {
            verbose: "quotient",
            superbrief: "quot",
          }),
        ],
      },
      {
        name: "a tie between the end of one slot and the start of the next goes to the later",
        expression:
          "a long division with quotient q over divisor de and dividend f",
        root: [
          bead(
            longDivision,
            {},
            {
              quotient: chars("q"),
              divisor: chars("de"),
              dividend: chars("f"),
            },
          ),
        ],
        start: caret(1, inSlot(0, "quotient")),
        steps: [down(caret(0, inSlot(0, "dividend")), "dividend")],
      },
    ]),
    ...group("through slot arrays", [
      ...group(
        "a grid",
        [
          {
            name: "Down stays in the same column, keeping the caret's position",
            start: caret(
              1,
              inSlot(0, "denominator"),
              inCell(0, "cells", 0, 0, "entry"),
            ),
            steps: [
              down(
                caret(
                  2,
                  inSlot(0, "denominator"),
                  inCell(0, "cells", 1, 0, "entry"),
                ),
                { verbose: "row 2, column 1", brief: "row 2" },
              ),
            ],
          },
          {
            name: "Up stays in the same column, keeping the caret's position",
            start: caret(
              1,
              inSlot(0, "denominator"),
              inCell(0, "cells", 1, 1, "entry"),
            ),
            steps: [
              up(
                caret(
                  0,
                  inSlot(0, "denominator"),
                  inCell(0, "cells", 0, 1, "entry"),
                ),
                { verbose: "row 1, column 2", brief: "row 1" },
              ),
            ],
          },
          {
            name: "Up from the first row passes outward",
            start: caret(
              0,
              inSlot(0, "denominator"),
              inCell(0, "cells", 0, 1, "entry"),
            ),
            steps: [
              up(caret(1, inSlot(0, "numerator")), {
                verbose: "out of matrix, numerator",
                superbrief: "out, num",
              }),
            ],
          },
          {
            name: "Down from the last row stays put when nothing is below",
            start: caret(
              0,
              inSlot(0, "denominator"),
              inCell(0, "cells", 1, 0, "entry"),
            ),
            steps: [
              down(
                caret(
                  0,
                  inSlot(0, "denominator"),
                  inCell(0, "cells", 1, 0, "entry"),
                ),
                "bottom",
              ),
            ],
          },
        ].map((d) => ({
          ...d,
          expression:
            "(a)/([ ab  c ; defg  hij ]) x, with columns aligned and cells centered in them",
          root: [
            bead(
              fraction,
              {},
              {
                numerator: chars("a"),
                denominator: [
                  bead(
                    matrix,
                    {},
                    {
                      cells: [
                        [{ entry: chars("ab") }, { entry: chars("c") }],
                        [{ entry: chars("defg") }, { entry: chars("hij") }],
                      ],
                    },
                  ),
                ],
              },
            ),
            ...chars("x"),
          ],
        })),
      ),
      {
        groups: ["a grid"],
        name: "Up from a numerator in the lower row moves to the same column of the row above",
        expression: "[ a  bcd ; d  (e)/(f) ]",
        root: [
          bead(
            matrix,
            {},
            {
              cells: [
                [{ entry: chars("a") }, { entry: chars("bcd") }],
                [
                  { entry: chars("d") },
                  {
                    entry: [
                      bead(
                        fraction,
                        {},
                        { numerator: chars("e"), denominator: chars("f") },
                      ),
                    ],
                  },
                ],
              ],
            },
          ),
        ],
        start: caret(
          0,
          inCell(0, "cells", 1, 1, "entry"),
          inSlot(0, "numerator"),
        ),
        steps: [
          up(caret(1, inCell(0, "cells", 0, 1, "entry")), {
            verbose: "out of fraction, row 1, column 2",
            brief: "out of fraction, row 1",
            superbrief: "out, row 1",
          }),
        ],
      },
      ...group(
        "a column of rows",
        [
          {
            name: "Down and Up from a condition move to the next case's condition",
            start: caret(1, inItem(0, "cases", 2, "condition")),
            steps: [
              down(caret(0, inItem(0, "cases", 3, "condition")), {
                verbose: "case 4, condition",
                brief: "case 4",
              }),
              up(caret(1, inItem(0, "cases", 2, "condition")), {
                verbose: "case 3, condition",
                brief: "case 3",
              }),
            ],
          },
          {
            name: "Down from a condition into a case with no condition lands in its value",
            start: caret(1, inItem(0, "cases", 0, "condition")),
            steps: [
              down(caret(1, inItem(0, "cases", 1, "value")), "case 2, value"),
            ],
          },
          {
            name: "Up from a condition into a case with no condition lands in its value",
            start: caret(0, inItem(0, "cases", 2, "condition")),
            steps: [
              up(caret(0, inItem(0, "cases", 1, "value")), "case 2, value"),
            ],
          },
          {
            name: "Down from a value moves to the next case's value",
            start: caret(1, inItem(0, "cases", 2, "value")),
            steps: [
              down(caret(1, inItem(0, "cases", 3, "value")), {
                verbose: "case 4, value",
                brief: "case 4",
              }),
            ],
          },
          {
            name: "Up from a value moves to the previous case's value",
            start: caret(1, inItem(0, "cases", 1, "value")),
            steps: [
              up(caret(1, inItem(0, "cases", 0, "value")), {
                verbose: "case 1, value",
                brief: "case 1",
              }),
            ],
          },
          {
            name: "Up from the first case stays put when nothing is above",
            start: caret(1, inItem(0, "cases", 0, "value")),
            steps: [up(caret(1, inItem(0, "cases", 0, "value")), "top")],
          },
          {
            name: "Down from the last case stays put when nothing is below",
            start: caret(0, inItem(0, "cases", 3, "condition")),
            steps: [
              down(caret(0, inItem(0, "cases", 3, "condition")), "bottom"),
            ],
          },
        ].map((d) => ({
          ...d,
          expression:
            "{ a if b ; c ; d if ef ; gh if i }, where the second case has no condition and cases are centered",
          root: [
            bead(
              piecewiseOptionalCond,
              { separator: "if" },
              {
                cases: [
                  { value: chars("a"), condition: chars("b") },
                  { value: chars("c") },
                  { value: chars("d"), condition: chars("ef") },
                  { value: chars("gh"), condition: chars("i") },
                ],
              },
            ),
          ],
        })),
      ),
    ]),
    ...group("passing outward", [
      ...[
        {
          name: "Down from a superscript with no subscript passes to the enclosing column",
          start: caret(0, inSlot(0, "numerator"), inSlot(1, "sup")),
          steps: [
            down(caret(0, inSlot(0, "denominator")), {
              verbose: "out of script, denominator",
              superbrief: "out, den",
            }),
          ],
        },
        {
          name: "Down from the radicand of a row passes to the enclosing column",
          start: caret(0, inSlot(0, "numerator"), inSlot(2, "radicand")),
          steps: [
            down(caret(2, inSlot(0, "denominator")), {
              verbose: "out of root, denominator",
              superbrief: "out, den",
            }),
          ],
        },
        {
          name: "Down from the index of a row passes to the enclosing column",
          start: caret(0, inSlot(0, "numerator"), inSlot(2, "index")),
          steps: [
            down(caret(1, inSlot(0, "denominator")), {
              verbose: "out of root, denominator",
              superbrief: "out, den",
            }),
          ],
        },
      ].map((d) => ({
        ...d,
        expression: "(x^(a) √[n](b))/(cd), with cd centered",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: [
                ...chars("x"),
                bead(subsup, {}, { sup: chars("a") }),
                bead(radical, {}, { index: chars("n"), radicand: chars("b") }),
              ],
              denominator: chars("cd"),
            },
          ),
        ],
      })),
      {
        name: "Up from a bead in the denominator passes to the enclosing column",
        expression: "(ab)/(√(cd))",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: chars("ab"),
              denominator: [bead(radical, {}, { radicand: chars("cd") })],
            },
          ),
        ],
        start: caret(1, inSlot(0, "denominator"), inSlot(0, "radicand")),
        steps: [
          up(caret(1, inSlot(0, "numerator")), {
            verbose: "out of root, numerator",
            superbrief: "out, num",
          }),
        ],
      },
      {
        name: "Down from a prescript's presubscript passes outward, past the prescript's row",
        expression: "(₂He)/(b), with b centered",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: [
                bead(prescript, {}, { presub: chars("2"), base: chars("He") }),
              ],
              denominator: chars("b"),
            },
          ),
        ],
        start: caret(1, inSlot(0, "numerator"), inSlot(0, "presub")),
        steps: [
          down(caret(0, inSlot(0, "denominator")), {
            verbose: "out of prescript, denominator",
            superbrief: "out, den",
          }),
        ],
      },
      {
        name: "Down from a superscript inside a root passes out of both, naming each, innermost first",
        expression: "(√(x^(a)))/(b), with b centered",
        root: [
          bead(
            fraction,
            {},
            {
              numerator: [
                bead(
                  radical,
                  {},
                  {
                    radicand: [
                      ...chars("x"),
                      bead(subsup, {}, { sup: chars("a") }),
                    ],
                  },
                ),
              ],
              denominator: chars("b"),
            },
          ),
        ],
        start: caret(
          1,
          inSlot(0, "numerator"),
          inSlot(0, "radicand"),
          inSlot(1, "sup"),
        ),
        steps: [
          down(caret(1, inSlot(0, "denominator")), {
            verbose: "out of script, out of root, denominator",
            superbrief: "out, out, den",
          }),
        ],
      },
    ]),
    ...group("with nowhere to go, by default", [
      ...[
        {
          name: "Up and Down in the root strand leave the caret where it is",
          start: caret(2),
          steps: [up(caret(2), "top"), down(caret(2), "bottom")],
        },
        {
          name: "Up and Down from a radicand that no column encloses leave the caret where it is",
          start: caret(1, inSlot(1, "radicand")),
          steps: [
            up(caret(1, inSlot(1, "radicand")), "top"),
            down(caret(1, inSlot(1, "radicand")), "bottom"),
          ],
        },
      ].map((d) => ({
        ...d,
        expression: "x √[n](a) y^(b)",
        root: [
          ...chars("x"),
          bead(radical, {}, { index: chars("n"), radicand: chars("a") }),
          ...chars("y"),
          bead(subsup, {}, { sup: chars("b") }),
        ],
      })),
      ...[
        {
          name: "Up from the numerator of a fraction leaves the caret where it is",
          start: caret(1, inSlot(1, "numerator")),
          steps: [up(caret(1, inSlot(1, "numerator")), "top")],
        },
        {
          name: "Down from the denominator of a fraction leaves the caret where it is",
          start: caret(0, inSlot(1, "denominator")),
          steps: [down(caret(0, inSlot(1, "denominator")), "bottom")],
        },
      ].map((d) => ({
        ...d,
        expression: "x (a)/(b) y",
        root: [
          ...chars("x"),
          bead(
            fraction,
            {},
            { numerator: chars("a"), denominator: chars("b") },
          ),
          ...chars("y"),
        ],
      })),
      {
        name: "Up and Down in an empty input leave the caret unchanged",
        expression: "(empty)",
        root: [],
        start: caret(0),
        steps: [up(caret(0), "top"), down(caret(0), "bottom")],
      },
    ]),
    ...group(
      "with nowhere to go, with the user's upDownToEdges preference on",
      [
        ...[
          {
            name: "Up and Down in the root strand go to its start and end",
            start: caret(2),
            steps: [up(caret(0), "start"), down(caret(4), "end")],
          },
          {
            name: "Up from a radicand that nothing handles goes to the start of the root strand",
            start: caret(1, inSlot(1, "radicand")),
            steps: [up(caret(0), "start")],
          },
          {
            name: "Down from an index that nothing handles goes to the end of the root strand",
            start: caret(0, inSlot(1, "index")),
            steps: [down(caret(4), "end")],
          },
          {
            name: "Down from a superscript with no subscript goes to the end of the root strand",
            start: caret(0, inSlot(3, "sup")),
            steps: [down(caret(4), "end")],
          },
          {
            name: "Up from a superscript goes to the start of the root strand",
            start: caret(1, inSlot(3, "sup")),
            steps: [up(caret(0), "start")],
          },
        ].map((d) => ({
          ...d,
          expression: "x √[n](a) y^(b)",
          root: [
            ...chars("x"),
            bead(radical, {}, { index: chars("n"), radicand: chars("a") }),
            ...chars("y"),
            bead(subsup, {}, { sup: chars("b") }),
          ],
        })),
        ...[
          {
            name: "Up from the numerator of a fraction goes to the start of the input",
            start: caret(1, inSlot(1, "numerator")),
            steps: [up(caret(0), "start")],
          },
          {
            name: "Down from the denominator of a fraction goes to the end of the input",
            start: caret(0, inSlot(1, "denominator")),
            steps: [down(caret(3), "end")],
          },
        ].map((d) => ({
          ...d,
          expression: "x (a)/(b) y",
          root: [
            ...chars("x"),
            bead(
              fraction,
              {},
              { numerator: chars("a"), denominator: chars("b") },
            ),
            ...chars("y"),
          ],
        })),
        {
          name: "Up and Down in an empty input leave the caret unchanged",
          expression: "(empty)",
          root: [],
          start: caret(0),
          steps: [up(caret(0), "top"), down(caret(0), "bottom")],
        },
      ].map((d) => ({ ...d, preferences: { upDownToEdges: true } })),
    ),
  ]),

  ...group("Home and End", [
    ...[
      {
        name: "Home and End in the root strand go to its start and end",
        start: caret(1),
        steps: [home(caret(0), "start"), end(caret(3), "end")],
      },
      {
        name: "Home and End inside a slot go to the start and end of its strand",
        start: caret(1, inSlot(1, "denominator"), inSlot(2, "sup")),
        steps: [
          home(caret(0, inSlot(1, "denominator"), inSlot(2, "sup")), {
            verbose: "start of superscript",
            superbrief: "start of sup",
          }),
          right(caret(1, inSlot(1, "denominator"), inSlot(2, "sup")), "d"),
          end(caret(2, inSlot(1, "denominator"), inSlot(2, "sup")), {
            verbose: "end of superscript",
            superbrief: "end of sup",
          }),
        ],
      },
      {
        name: "Home at the start of a slot's strand goes to the start of the root strand",
        start: caret(0, inSlot(1, "denominator"), inSlot(2, "sup")),
        steps: [home(caret(0), "start")],
      },
      {
        name: "pressing End twice goes to the end of the slot's strand, then of the root strand",
        start: caret(0, inSlot(1, "denominator"), inSlot(2, "sup")),
        steps: [
          end(caret(2, inSlot(1, "denominator"), inSlot(2, "sup")), {
            verbose: "end of superscript",
            superbrief: "end of sup",
          }),
          end(caret(3), "end"),
        ],
      },
      {
        name: "Home at the start and End at the end of the root strand leave the caret unchanged",
        start: caret(0),
        steps: [
          home(caret(0), "start"),
          end(caret(3), "end"),
          end(caret(3), "end"),
        ],
      },
    ].map((d) => ({
      ...d,
      expression: "x a/(b c^(de)) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          {
            numerator: chars("a"),
            denominator: [
              ...chars("bc"),
              bead(subsup, {}, { sup: chars("de") }),
            ],
          },
        ),
        ...chars("y"),
      ],
    })),
    {
      name: "Home and End inside a slot array go to the start and end of the slot's strand",
      expression: "[ab]",
      root: [bead(matrix, {}, { cells: [[{ entry: chars("ab") }]] })],
      start: caret(1, inCell(0, "cells", 0, 0, "entry")),
      steps: [
        home(
          caret(0, inCell(0, "cells", 0, 0, "entry")),
          "start of row 1, column 1",
        ),
        right(caret(1, inCell(0, "cells", 0, 0, "entry")), "a"),
        end(
          caret(2, inCell(0, "cells", 0, 0, "entry")),
          "end of row 1, column 1",
        ),
      ],
    },
    ...[
      {
        name: "Home in an empty slot goes to the start of the root strand",
        steps: [home(caret(0), "start")],
      },
      {
        name: "End in an empty slot goes to the end of the root strand",
        steps: [end(caret(3), "end")],
      },
    ].map((d) => ({
      ...d,
      expression: "x ()/() y",
      root: [...chars("x"), bead(fraction, {}), ...chars("y")],
      start: caret(0, inSlot(1, "denominator")),
    })),
    {
      name: "Home and End in an empty input leave the caret unchanged",
      expression: "(empty)",
      root: [],
      start: caret(0),
      steps: [home(caret(0), "start"), end(caret(0), "end")],
    },
  ]),

  ...group("the edges of the input", [
    {
      name: "Left at the start of the input leaves the caret unchanged",
      screenReader: true,
      expression: "xy",
      root: chars("xy"),
      start: caret(0),
      steps: [left(caret(0), "start")],
    },
    {
      name: "Right at the end of the input leaves the caret unchanged",
      expression: "xy",
      root: chars("xy"),
      start: caret(2),
      steps: [right(caret(2), "end")],
    },
    {
      name: "Left and Right in an empty input leave the caret unchanged",
      expression: "(empty)",
      root: [],
      start: caret(0),
      steps: [left(caret(0), "start"), right(caret(0), "end")],
    },
  ]),

  ...group("Shift+Left and Shift+Right within a strand", [
    {
      name: "Shift+Right extends the selection over one bead at a time",
      expression: "xyz",
      root: chars("xyz"),
      start: caret(0),
      steps: [
        shiftRight(select(at(0), at(1)), range(0, 1, "ltr"), "x selected"),
        shiftRight(select(at(0), at(2)), range(0, 2, "ltr"), "y selected"),
      ],
    },
    {
      name: "Shift+Left extends the selection backward",
      expression: "xyz",
      root: chars("xyz"),
      start: caret(3),
      steps: [
        shiftLeft(select(at(3), at(2)), range(2, 3, "rtl"), "z selected"),
        shiftLeft(select(at(3), at(1)), range(1, 3, "rtl"), "y selected"),
      ],
    },
    {
      name: "Shift+Left after Shift+Right shrinks the selection",
      expression: "xyz",
      root: chars("xyz"),
      start: caret(0),
      steps: [
        shiftRight(select(at(0), at(1)), range(0, 1, "ltr"), "x selected"),
        shiftRight(select(at(0), at(2)), range(0, 2, "ltr"), "y selected"),
        shiftLeft(select(at(0), at(1)), range(0, 1, "ltr"), "y unselected"),
      ],
    },
    {
      name: "turning back past the anchor flips the direction",
      expression: "xyz",
      root: chars("xyz"),
      start: caret(1),
      steps: [
        shiftRight(select(at(1), at(2)), range(1, 2, "ltr"), "y selected"),
        shiftLeft(caret(1), range(1, 1, "ltr"), "y unselected"),
        shiftLeft(select(at(1), at(0)), range(0, 1, "rtl"), "x selected"),
        shiftRight(caret(1), range(1, 1, "ltr"), "x unselected"),
        shiftRight(select(at(1), at(2)), range(1, 2, "ltr"), "y selected"),
      ],
    },
    {
      name: "Shift presses from a caret at an edge of the input say the edge",
      expression: "xy",
      root: chars("xy"),
      start: caret(2),
      steps: [
        shiftRight(caret(2), range(2, 2, "ltr"), "end"),
        shiftEnd(caret(2), range(2, 2, "ltr"), "end"),
        shiftDown(caret(2), range(2, 2, "ltr"), "bottom"),
      ],
    },
    {
      name: "Shift+Left and Shift+Home at the start of the input say start",
      expression: "xy",
      root: chars("xy"),
      start: caret(0),
      steps: [
        shiftLeft(caret(0), range(0, 0, "ltr"), "start"),
        shiftHome(caret(0), range(0, 0, "ltr"), "start"),
        shiftUp(caret(0), range(0, 0, "ltr"), "top"),
      ],
    },
    {
      name: "Shift+Left and Shift+Right stop at the edges of the input",
      expression: "xy",
      root: chars("xy"),
      start: caret(1),
      steps: [
        shiftRight(select(at(1), at(2)), range(1, 2, "ltr"), "y selected"),
        shiftRight(select(at(1), at(2)), range(1, 2, "ltr"), "end"),
        shiftLeft(caret(1), range(1, 1, "ltr"), "y unselected"),
        shiftLeft(select(at(1), at(0)), range(0, 1, "rtl"), "x selected"),
        shiftLeft(select(at(1), at(0)), range(0, 1, "rtl"), "start"),
      ],
    },
  ]),

  ...group("Shift+Left and Shift+Right over beads off the anchor's path", [
    {
      name: "Shift+Right selects a whole fraction in one press",
      focus: {
        verbose: "x StartFraction a Over b EndFraction y",
        brief: "x StartFrac a Over b EndFrac y",
        superbrief: "x Frac a Over b EndFrac y",
      },
      screenReader: true,
      expression: "x a/b y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
        ...chars("y"),
      ],
      start: caret(1),
      steps: [
        shiftRight(select(at(1), at(2)), range(1, 2, "ltr"), {
          verbose: "StartFraction a Over b EndFraction selected",
          brief: "StartFrac a Over b EndFrac selected",
          superbrief: "Frac a Over b EndFrac selected",
        }),
        shiftRight(select(at(1), at(3)), range(1, 3, "ltr"), "y selected"),
      ],
    },
    {
      name: "Shift+Left selects a whole bead with slots in one press",
      expression: "x √(ab) y",
      root: [
        ...chars("x"),
        bead(radical, {}, { radicand: chars("ab") }),
        ...chars("y"),
      ],
      start: caret(2),
      steps: [
        shiftLeft(select(at(2), at(1)), range(1, 2, "rtl"), {
          verbose: "StartRoot a b EndRoot selected",
          superbrief: "Root a b EndRoot selected",
        }),
        shiftLeft(select(at(2), at(0)), range(0, 2, "rtl"), "x selected"),
      ],
    },
    {
      name: "Shift+Right selects a whole matrix in one press",
      expression: "x [ a  b ] y",
      root: [
        ...chars("x"),
        bead(
          matrix,
          {},
          { cells: [[{ entry: chars("a") }, { entry: chars("b") }]] },
        ),
        ...chars("y"),
      ],
      start: caret(1),
      steps: [
        shiftRight(select(at(1), at(2)), range(1, 2, "ltr"), {
          verbose:
            "Start 1 By 2 Matrix 1st Row 1st Column a 2nd Column b EndMatrix selected",
          superbrief:
            "1 By 2 Matrix 1st Row 1st Column a 2nd Column b EndMatrix selected",
        }),
      ],
    },
    {
      name: "steps over a bead nested in the anchor's own slot",
      expression: "(a √b c)/()",
      root: [
        bead(
          fraction,
          {},
          {
            numerator: [
              ...chars("a"),
              bead(radical, {}, { radicand: chars("b") }),
              ...chars("c"),
            ],
          },
        ),
      ],
      start: caret(1, inSlot(0, "numerator")),
      steps: [
        shiftRight(
          select(at(1, inSlot(0, "numerator")), at(2, inSlot(0, "numerator"))),
          range(1, 2, "ltr", inSlot(0, "numerator")),
          {
            verbose: "StartRoot b EndRoot selected",
            superbrief: "Root b EndRoot selected",
          },
        ),
        shiftRight(
          select(at(1, inSlot(0, "numerator")), at(3, inSlot(0, "numerator"))),
          range(1, 3, "ltr", inSlot(0, "numerator")),
          "c selected",
        ),
        shiftLeft(
          select(at(1, inSlot(0, "numerator")), at(2, inSlot(0, "numerator"))),
          range(1, 2, "ltr", inSlot(0, "numerator")),
          "c unselected",
        ),
        shiftLeft(
          caret(1, inSlot(0, "numerator")),
          range(1, 1, "ltr", inSlot(0, "numerator")),
          {
            verbose: "StartRoot b EndRoot unselected",
            superbrief: "Root b EndRoot unselected",
          },
        ),
      ],
    },
    {
      name: "steps over a fraction in reading order",
      expression: "x a/b y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
        ...chars("y"),
      ],
      preferences: readingOrder,
      start: caret(2),
      steps: [
        shiftLeft(select(at(2), at(1)), range(1, 2, "rtl"), {
          verbose: "StartFraction a Over b EndFraction selected",
          brief: "StartFrac a Over b EndFrac selected",
          superbrief: "Frac a Over b EndFrac selected",
        }),
      ],
    },
  ]),

  ...group("Shift+Left and Shift+Right out of slots", [
    {
      name: "Shift+Right past the end of a numerator selects the whole fraction",
      expression: "x (ab)/c y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "numerator")),
      steps: [
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(2, inSlot(1, "numerator"))),
          range(1, 2, "ltr", inSlot(1, "numerator")),
          "b selected",
        ),
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(2)),
          range(1, 2, "ltr"),
          "fraction selected",
        ),
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(3)),
          range(1, 3, "ltr"),
          "y selected",
        ),
      ],
    },
    {
      name: "Shift+Left past the start of a numerator selects the whole fraction",
      expression: "x (ab)/c y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: caret(0, inSlot(1, "numerator")),
      steps: [
        shiftLeft(
          select(at(0, inSlot(1, "numerator")), at(1)),
          range(1, 2, "rtl"),
          "fraction selected",
        ),
        shiftLeft(
          select(at(0, inSlot(1, "numerator")), at(0)),
          range(0, 2, "rtl"),
          "x selected",
        ),
      ],
    },
    {
      name: "Shift+Left grows the selection outward one level at a time",
      expression: "x √(a b^(cd))",
      root: [
        ...chars("x"),
        bead(
          radical,
          {},
          {
            radicand: [...chars("a"), bead(subsup, {}, { sup: chars("cd") })],
          },
        ),
      ],
      start: caret(1, inSlot(1, "radicand"), inSlot(1, "sup")),
      steps: [
        shiftLeft(
          select(
            at(1, inSlot(1, "radicand"), inSlot(1, "sup")),
            at(0, inSlot(1, "radicand"), inSlot(1, "sup")),
          ),
          range(0, 1, "rtl", inSlot(1, "radicand"), inSlot(1, "sup")),
          "c selected",
        ),
        shiftLeft(
          select(
            at(1, inSlot(1, "radicand"), inSlot(1, "sup")),
            at(1, inSlot(1, "radicand")),
          ),
          range(1, 2, "rtl", inSlot(1, "radicand")),
          "script selected",
        ),
        shiftLeft(
          select(
            at(1, inSlot(1, "radicand"), inSlot(1, "sup")),
            at(0, inSlot(1, "radicand")),
          ),
          range(0, 2, "rtl", inSlot(1, "radicand")),
          "a selected",
        ),
        shiftLeft(
          select(at(1, inSlot(1, "radicand"), inSlot(1, "sup")), at(1)),
          range(1, 2, "rtl"),
          "root selected",
        ),
        shiftLeft(
          select(at(1, inSlot(1, "radicand"), inSlot(1, "sup")), at(0)),
          range(0, 2, "rtl"),
          "x selected",
        ),
      ],
    },
    {
      name: "Shift+Right comes back into the beads that hold the anchor",
      expression: "x √(a b^(cd))",
      root: [
        ...chars("x"),
        bead(
          radical,
          {},
          {
            radicand: [...chars("a"), bead(subsup, {}, { sup: chars("cd") })],
          },
        ),
      ],
      start: select(at(1, inSlot(1, "radicand"), inSlot(1, "sup")), at(0)),
      steps: [
        shiftRight(
          select(at(1, inSlot(1, "radicand"), inSlot(1, "sup")), at(1)),
          range(1, 2, "rtl"),
          "x unselected",
        ),
        shiftRight(
          select(
            at(1, inSlot(1, "radicand"), inSlot(1, "sup")),
            at(0, inSlot(1, "radicand")),
          ),
          range(0, 2, "rtl", inSlot(1, "radicand")),
          {
            verbose: "root unselected, a Superscript c d selected",
            brief: "root unselected, a Sup c d selected",
          },
        ),
        shiftRight(
          select(
            at(1, inSlot(1, "radicand"), inSlot(1, "sup")),
            at(1, inSlot(1, "radicand")),
          ),
          range(1, 2, "rtl", inSlot(1, "radicand")),
          "a unselected",
        ),
        shiftRight(
          select(
            at(1, inSlot(1, "radicand"), inSlot(1, "sup")),
            at(0, inSlot(1, "radicand"), inSlot(1, "sup")),
          ),
          range(0, 1, "rtl", inSlot(1, "radicand"), inSlot(1, "sup")),
          "script unselected, c selected",
        ),
        shiftRight(
          caret(1, inSlot(1, "radicand"), inSlot(1, "sup")),
          range(1, 1, "ltr", inSlot(1, "radicand"), inSlot(1, "sup")),
          "c unselected",
        ),
      ],
    },
    {
      name: "Shift+Right moves into the denominator in reading order",
      expression: "x a/b y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
        ...chars("y"),
      ],
      preferences: readingOrder,
      start: caret(1, inSlot(1, "numerator")),
      steps: [
        shiftRight(
          select(
            at(1, inSlot(1, "numerator")),
            at(1, inSlot(1, "denominator")),
          ),
          slotRange({ vertical: "ttb" }, [
            inSlot(1, "numerator"),
            inSlot(1, "denominator"),
          ]),
          {
            verbose: "numerator and denominator selected",
            superbrief: "num and den selected",
          },
        ),
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(2)),
          range(1, 2, "ltr"),
          "fraction selected",
        ),
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(3)),
          range(1, 3, "ltr"),
          "y selected",
        ),
      ],
    },
  ]),

  ...group("Shift+Up and Shift+Down between sibling slots", [
    {
      name: "Shift+Down from a numerator selects both slots of the fraction",
      expression: "x (ab)/(cd) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          { numerator: chars("ab"), denominator: chars("cd") },
        ),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "numerator")),
      steps: [
        shiftDown(
          select(
            at(1, inSlot(1, "numerator")),
            at(1, inSlot(1, "denominator")),
          ),
          slotRange({ vertical: "ttb" }, [
            inSlot(1, "numerator"),
            inSlot(1, "denominator"),
          ]),
          {
            verbose: "numerator and denominator selected",
            superbrief: "num and den selected",
          },
        ),
        shiftUp(
          caret(1, inSlot(1, "numerator")),
          range(1, 1, "ltr", inSlot(1, "numerator")),
          {
            verbose: "numerator and denominator unselected",
            superbrief: "num and den unselected",
          },
        ),
      ],
    },
    {
      name: "Shift+Up from a denominator selects both slots of the fraction bottom to top",
      expression: "x (ab)/(cd) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          { numerator: chars("ab"), denominator: chars("cd") },
        ),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "denominator")),
      steps: [
        shiftUp(
          select(
            at(1, inSlot(1, "denominator")),
            at(1, inSlot(1, "numerator")),
          ),
          slotRange({ vertical: "btt" }, [
            inSlot(1, "numerator"),
            inSlot(1, "denominator"),
          ]),
          {
            verbose: "numerator and denominator selected",
            superbrief: "num and den selected",
          },
        ),
      ],
    },
    {
      name: "Shift+Down between cells of a matrix selects one of its columns",
      expression: "x [ a  b ; c  d ] y",
      root: [
        ...chars("x"),
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: chars("a") }, { entry: chars("b") }],
              [{ entry: chars("c") }, { entry: chars("d") }],
            ],
          },
        ),
        ...chars("y"),
      ],
      start: caret(1, inCell(1, "cells", 0, 0, "entry")),
      steps: [
        shiftDown(
          select(
            at(1, inCell(1, "cells", 0, 0, "entry")),
            at(1, inCell(1, "cells", 1, 0, "entry")),
          ),
          slotRange({ horizontal: "ltr", vertical: "ttb" }, [
            inCell(1, "cells", 0, 0, "entry"),
            inCell(1, "cells", 1, 0, "entry"),
          ]),
          "rows 1 to 2, column 1 selected",
        ),
      ],
    },
    {
      name: "Shift+Up between cells of a matrix selects one of its columns bottom to top",
      expression: "x [ a  b ; c  d ] y",
      root: [
        ...chars("x"),
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: chars("a") }, { entry: chars("b") }],
              [{ entry: chars("c") }, { entry: chars("d") }],
            ],
          },
        ),
        ...chars("y"),
      ],
      start: caret(0, inCell(1, "cells", 1, 1, "entry")),
      steps: [
        shiftUp(
          select(
            at(0, inCell(1, "cells", 1, 1, "entry")),
            at(0, inCell(1, "cells", 0, 1, "entry")),
          ),
          slotRange({ horizontal: "ltr", vertical: "btt" }, [
            inCell(1, "cells", 0, 1, "entry"),
            inCell(1, "cells", 1, 1, "entry"),
          ]),
          "rows 1 to 2, column 2 selected",
        ),
      ],
    },
    {
      name: "Shift+Down from one case to the next selects both cases",
      expression: "{ a if b ; c if d",
      root: [
        bead(
          piecewise,
          { separator: "if" },
          {
            cases: [
              { value: chars("a"), condition: chars("b") },
              { value: chars("c"), condition: chars("d") },
            ],
          },
        ),
      ],
      start: caret(1, inItem(0, "cases", 0, "value")),
      steps: [
        shiftDown(
          select(
            at(1, inItem(0, "cases", 0, "value")),
            at(1, inItem(0, "cases", 1, "value")),
          ),
          slotRange({ vertical: "ttb" }, [
            inItem(0, "cases", 0, "value"),
            inItem(0, "cases", 0, "condition"),
            inItem(0, "cases", 1, "value"),
            inItem(0, "cases", 1, "condition"),
          ]),
          "cases 1 to 2 selected",
        ),
      ],
    },
  ]),

  ...group("Shift+Up and Shift+Down", [
    {
      name: "Shift+Down lands only on gaps that don't go into beads off the anchor's path",
      expression: "x (ab)/(√(cde)) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          {
            numerator: chars("ab"),
            denominator: [bead(radical, {}, { radicand: chars("cde") })],
          },
        ),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "numerator")),
      steps: [
        shiftDown(
          select(
            at(1, inSlot(1, "numerator")),
            at(1, inSlot(1, "denominator")),
          ),
          slotRange({ vertical: "ttb" }, [
            inSlot(1, "numerator"),
            inSlot(1, "denominator"),
          ]),
          {
            verbose: "numerator and denominator selected",
            superbrief: "num and den selected",
          },
        ),
      ],
    },
    {
      name: "Shift+Down out of a script goes into the denominator, and Shift+Up comes back",
      expression: "x (a^2)/(cd) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          {
            numerator: [...chars("a"), bead(subsup, {}, { sup: chars("2") })],
            denominator: chars("cd"),
          },
        ),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "numerator"), inSlot(1, "sup")),
      steps: [
        shiftDown(
          select(
            at(1, inSlot(1, "numerator"), inSlot(1, "sup")),
            at(2, inSlot(1, "denominator")),
          ),
          slotRange({ vertical: "ttb" }, [
            inSlot(1, "numerator"),
            inSlot(1, "denominator"),
          ]),
          {
            verbose: "numerator and denominator selected",
            superbrief: "num and den selected",
          },
        ),
        shiftUp(
          select(
            at(1, inSlot(1, "numerator"), inSlot(1, "sup")),
            at(2, inSlot(1, "numerator")),
          ),
          range(1, 2, "ltr", inSlot(1, "numerator")),
          "squared selected",
        ),
      ],
    },
    {
      name: "Shift+Down where no column takes the move leaves the selection unchanged",
      expression: "xyz",
      root: chars("xyz"),
      start: select(at(0), at(2)),
      steps: [shiftDown(select(at(0), at(2)), range(0, 2, "ltr"), "bottom")],
    },
    {
      name: "Shift+Down and Shift+Up go to the edges of the input when Up and Down go to the edges",
      expression: "xyz",
      root: chars("xyz"),
      preferences: { upDownToEdges: true },
      start: caret(1),
      steps: [
        shiftDown(select(at(1), at(3)), range(1, 3, "ltr"), "y z selected"),
        shiftUp(
          select(at(1), at(0)),
          range(0, 1, "rtl"),
          "y z unselected, x selected",
        ),
      ],
    },
  ]),

  ...group("Shift moves while the head is in another slot from the anchor", [
    {
      name: "Shift+Right after Shift+Down selects the bead, then the next bead",
      expression: "x (ab)/(cd) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          { numerator: chars("ab"), denominator: chars("cd") },
        ),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "numerator")),
      steps: [
        shiftDown(
          select(
            at(1, inSlot(1, "numerator")),
            at(1, inSlot(1, "denominator")),
          ),
          slotRange({ vertical: "ttb" }, [
            inSlot(1, "numerator"),
            inSlot(1, "denominator"),
          ]),
          {
            verbose: "numerator and denominator selected",
            superbrief: "num and den selected",
          },
        ),
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(2)),
          range(1, 2, "ltr"),
          "fraction selected",
        ),
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(3)),
          range(1, 3, "ltr"),
          "y selected",
        ),
      ],
    },
    {
      name: "Shift+Left after Shift+Down selects the bead, then the previous bead",
      expression: "x (ab)/(cd) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          { numerator: chars("ab"), denominator: chars("cd") },
        ),
        ...chars("y"),
      ],
      start: select(
        at(1, inSlot(1, "numerator")),
        at(1, inSlot(1, "denominator")),
      ),
      steps: [
        shiftLeft(
          select(at(1, inSlot(1, "numerator")), at(1)),
          range(1, 2, "rtl"),
          "fraction selected",
        ),
        shiftLeft(
          select(at(1, inSlot(1, "numerator")), at(0)),
          range(0, 2, "rtl"),
          "x selected",
        ),
      ],
    },
    {
      name: "Shift+Left back into the bead goes into the anchor's slot",
      expression: "x (ab)/(cd) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          { numerator: chars("ab"), denominator: chars("cd") },
        ),
        ...chars("y"),
      ],
      start: select(at(1, inSlot(1, "denominator")), at(2)),
      steps: [
        shiftLeft(
          select(
            at(1, inSlot(1, "denominator")),
            at(2, inSlot(1, "denominator")),
          ),
          range(1, 2, "ltr", inSlot(1, "denominator")),
          "fraction unselected, d selected",
        ),
      ],
    },
    {
      name: "Shift+Left into a matrix lands in the anchor's row, at the right",
      expression: "[ a b c ; d e f ] y",
      root: [
        bead(
          matrix,
          {},
          {
            cells: ["abc", "def"].map((row) =>
              [...row].map((c) => ({ entry: chars(c) })),
            ),
          },
        ),
        ...chars("y"),
      ],
      start: select(at(0, inCell(0, "cells", 1, 1, "entry")), at(1)),
      steps: [
        shiftLeft(
          select(
            at(0, inCell(0, "cells", 1, 1, "entry")),
            at(0, inCell(0, "cells", 1, 2, "entry")),
          ),
          slotRange({ horizontal: "ltr", vertical: "ttb" }, [
            inCell(0, "cells", 1, 1, "entry"),
            inCell(0, "cells", 1, 2, "entry"),
          ]),
          "matrix unselected, row 2, columns 2 to 3 selected",
        ),
      ],
    },
    {
      name: "Shift+Down into a matrix lands in the anchor's column, in the top row",
      expression: "(abc)/[ d e f ; g h i ]",
      root: [
        bead(
          fraction,
          {},
          {
            numerator: chars("abc"),
            denominator: [
              bead(
                matrix,
                {},
                {
                  cells: ["def", "ghi"].map((row) =>
                    [...row].map((c) => ({ entry: chars(c) })),
                  ),
                },
              ),
            ],
          },
        ),
      ],
      start: select(
        at(0, inSlot(0, "denominator"), inCell(0, "cells", 1, 1, "entry")),
        at(1, inSlot(0, "numerator")),
      ),
      steps: [
        shiftDown(
          select(
            at(0, inSlot(0, "denominator"), inCell(0, "cells", 1, 1, "entry")),
            at(0, inSlot(0, "denominator"), inCell(0, "cells", 0, 1, "entry")),
          ),
          slotRange(
            { horizontal: "ltr", vertical: "btt" },
            [
              inCell(0, "cells", 0, 1, "entry"),
              inCell(0, "cells", 1, 1, "entry"),
            ],
            inSlot(0, "denominator"),
          ),
          "rows 1 to 2, column 2 selected",
        ),
      ],
    },
    {
      name: "Shift+Left into a row of slots lands in the slot nearest that side",
      expression: "√[n](a) y",
      root: [
        bead(radical, {}, { index: chars("n"), radicand: chars("a") }),
        ...chars("y"),
      ],
      start: select(at(0, inSlot(0, "index")), at(1)),
      steps: [
        shiftLeft(
          select(at(0, inSlot(0, "index")), at(0, inSlot(0, "radicand"))),
          slotRange({ horizontal: "ltr" }, [
            inSlot(0, "index"),
            inSlot(0, "radicand"),
          ]),
          "root unselected, index and radicand selected",
        ),
      ],
    },
    {
      name: "Shift+arrows grow and shrink a rectangle of a grid",
      expression: "[ a b c ; d e f ; g h i ]",
      root: [
        bead(
          matrix,
          {},
          {
            cells: ["abc", "def", "ghi"].map((row) =>
              [...row].map((c) => ({ entry: chars(c) })),
            ),
          },
        ),
      ],
      start: caret(0, inCell(0, "cells", 0, 0, "entry")),
      steps: [
        shiftRight(
          select(
            at(0, inCell(0, "cells", 0, 0, "entry")),
            at(1, inCell(0, "cells", 0, 0, "entry")),
          ),
          range(0, 1, "ltr", inCell(0, "cells", 0, 0, "entry")),
          "a selected",
        ),
        shiftRight(
          select(
            at(0, inCell(0, "cells", 0, 0, "entry")),
            at(1, inCell(0, "cells", 0, 1, "entry")),
          ),
          slotRange({ horizontal: "ltr", vertical: "ttb" }, [
            inCell(0, "cells", 0, 0, "entry"),
            inCell(0, "cells", 0, 1, "entry"),
          ]),
          "row 1, columns 1 to 2 selected",
        ),
        shiftDown(
          select(
            at(0, inCell(0, "cells", 0, 0, "entry")),
            at(1, inCell(0, "cells", 1, 1, "entry")),
          ),
          slotRange({ horizontal: "ltr", vertical: "ttb" }, [
            inCell(0, "cells", 0, 0, "entry"),
            inCell(0, "cells", 0, 1, "entry"),
            inCell(0, "cells", 1, 0, "entry"),
            inCell(0, "cells", 1, 1, "entry"),
          ]),
          "row 2 selected",
        ),
        shiftRight(
          select(
            at(0, inCell(0, "cells", 0, 0, "entry")),
            at(1, inCell(0, "cells", 1, 2, "entry")),
          ),
          slotRange({ horizontal: "ltr", vertical: "ttb" }, [
            inCell(0, "cells", 0, 0, "entry"),
            inCell(0, "cells", 0, 1, "entry"),
            inCell(0, "cells", 0, 2, "entry"),
            inCell(0, "cells", 1, 0, "entry"),
            inCell(0, "cells", 1, 1, "entry"),
            inCell(0, "cells", 1, 2, "entry"),
          ]),
          "column 3 selected",
        ),
        shiftLeft(
          select(
            at(0, inCell(0, "cells", 0, 0, "entry")),
            at(0, inCell(0, "cells", 1, 1, "entry")),
          ),
          slotRange({ horizontal: "ltr", vertical: "ttb" }, [
            inCell(0, "cells", 0, 0, "entry"),
            inCell(0, "cells", 0, 1, "entry"),
            inCell(0, "cells", 1, 0, "entry"),
            inCell(0, "cells", 1, 1, "entry"),
          ]),
          "column 3 unselected",
        ),
        shiftUp(
          select(
            at(0, inCell(0, "cells", 0, 0, "entry")),
            at(0, inCell(0, "cells", 0, 1, "entry")),
          ),
          slotRange({ horizontal: "ltr", vertical: "ttb" }, [
            inCell(0, "cells", 0, 0, "entry"),
            inCell(0, "cells", 0, 1, "entry"),
          ]),
          "row 2 unselected",
        ),
        shiftLeft(
          select(
            at(0, inCell(0, "cells", 0, 0, "entry")),
            at(1, inCell(0, "cells", 0, 0, "entry")),
          ),
          range(0, 1, "ltr", inCell(0, "cells", 0, 0, "entry")),
          "a selected",
        ),
      ],
    },
    {
      name: "Shift+Right past the last column selects the whole matrix, then the next bead",
      expression: "[ a b ; c d ] y",
      root: [
        bead(
          matrix,
          {},
          {
            cells: ["ab", "cd"].map((row) =>
              [...row].map((c) => ({ entry: chars(c) })),
            ),
          },
        ),
        ...chars("y"),
      ],
      start: select(
        at(0, inCell(0, "cells", 0, 0, "entry")),
        at(0, inCell(0, "cells", 0, 1, "entry")),
      ),
      steps: [
        shiftRight(
          select(at(0, inCell(0, "cells", 0, 0, "entry")), at(1)),
          range(0, 1, "ltr"),
          "matrix selected",
        ),
        shiftRight(
          select(at(0, inCell(0, "cells", 0, 0, "entry")), at(2)),
          range(0, 2, "ltr"),
          "y selected",
        ),
      ],
    },
    {
      name: "Shift+Right moves through a row of items one item at a time",
      expression: "(a, b, c) y",
      root: [
        bead(
          tuple,
          {},
          { entries: [..."abc"].map((c) => ({ entry: chars(c) })) },
        ),
        ...chars("y"),
      ],
      start: caret(1, inItem(0, "entries", 0, "entry")),
      steps: [
        shiftRight(
          select(
            at(1, inItem(0, "entries", 0, "entry")),
            at(1, inItem(0, "entries", 1, "entry")),
          ),
          slotRange({ horizontal: "ltr" }, [
            inItem(0, "entries", 0, "entry"),
            inItem(0, "entries", 1, "entry"),
          ]),
          "entries 1 to 2 selected",
        ),
        shiftRight(
          select(
            at(1, inItem(0, "entries", 0, "entry")),
            at(1, inItem(0, "entries", 2, "entry")),
          ),
          slotRange({ horizontal: "ltr" }, [
            inItem(0, "entries", 0, "entry"),
            inItem(0, "entries", 1, "entry"),
            inItem(0, "entries", 2, "entry"),
          ]),
          "entry 3 selected",
        ),
        shiftRight(
          select(at(1, inItem(0, "entries", 0, "entry")), at(1)),
          range(0, 1, "ltr"),
          "tuple selected",
        ),
        shiftRight(
          select(at(1, inItem(0, "entries", 0, "entry")), at(2)),
          range(0, 2, "ltr"),
          "y selected",
        ),
      ],
    },
    {
      name: "Shift+Right from part of a column selects the whole bead",
      expression: "{ a ; b ; c",
      root: [
        bead(
          system,
          {},
          { equations: [..."abc"].map((c) => ({ equation: chars(c) })) },
        ),
      ],
      start: caret(1, inItem(0, "equations", 0, "equation")),
      steps: [
        shiftDown(
          select(
            at(1, inItem(0, "equations", 0, "equation")),
            at(1, inItem(0, "equations", 1, "equation")),
          ),
          slotRange({ vertical: "ttb" }, [
            inItem(0, "equations", 0, "equation"),
            inItem(0, "equations", 1, "equation"),
          ]),
          "rows 1 to 2 selected",
        ),
        shiftRight(
          select(at(1, inItem(0, "equations", 0, "equation")), at(1)),
          range(0, 1, "ltr"),
          "system selected",
        ),
      ],
    },
    {
      name: "Shift+End from another slot goes to the end of the strand holding the bead",
      expression: "x (ab)/(cd) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          { numerator: chars("ab"), denominator: chars("cd") },
        ),
        ...chars("y"),
      ],
      start: select(
        at(1, inSlot(1, "numerator")),
        at(1, inSlot(1, "denominator")),
      ),
      steps: [
        shiftEnd(
          select(at(1, inSlot(1, "numerator")), at(3)),
          range(1, 3, "ltr"),
          { verbose: "fraction, y selected", brief: "selected to end" },
        ),
        shiftHome(
          select(at(1, inSlot(1, "numerator")), at(0)),
          range(0, 2, "rtl"),
          { verbose: "y unselected, x selected", brief: "selected to start" },
        ),
      ],
    },
    {
      name: "Shift+End from another slot selects the bead and what follows it in its strand",
      expression: "((a b/c))/d y",
      root: [
        bead(
          fraction,
          {},
          {
            numerator: [
              ...chars("a"),
              bead(
                fraction,
                {},
                { numerator: chars("b"), denominator: chars("c") },
              ),
            ],
            denominator: chars("d"),
          },
        ),
        ...chars("y"),
      ],
      start: select(
        at(0, inSlot(0, "numerator"), inSlot(1, "numerator")),
        at(0, inSlot(0, "numerator"), inSlot(1, "denominator")),
      ),
      steps: [
        shiftEnd(
          select(
            at(0, inSlot(0, "numerator"), inSlot(1, "numerator")),
            at(2, inSlot(0, "numerator")),
          ),
          range(1, 2, "ltr", inSlot(0, "numerator")),
          { verbose: "fraction selected", brief: "selected to end" },
        ),
        shiftEnd(
          select(at(0, inSlot(0, "numerator"), inSlot(1, "numerator")), at(2)),
          range(0, 2, "ltr"),
          { verbose: "fraction, y selected", brief: "selected to end" },
        ),
      ],
    },
  ]),

  ...group("Shift+Home and Shift+End", [
    {
      name: "Shift+End goes on to the end of the input when the strand's end changes nothing",
      expression: "(a √b)/c y",
      root: [
        bead(
          fraction,
          {},
          {
            numerator: [
              ...chars("a"),
              bead(radical, {}, { radicand: chars("b") }),
            ],
            denominator: chars("c"),
          },
        ),
        ...chars("y"),
      ],
      start: select(
        at(0, inSlot(0, "numerator"), inSlot(1, "radicand")),
        at(1, inSlot(0, "numerator")),
      ),
      steps: [
        shiftEnd(
          select(at(0, inSlot(0, "numerator"), inSlot(1, "radicand")), at(2)),
          range(0, 2, "ltr"),
          { verbose: "fraction, y selected", brief: "selected to end" },
        ),
      ],
    },
    {
      name: "Shift+End extends to the end of the strand, then of the input",
      expression: "x (ab)/c y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "numerator")),
      steps: [
        shiftEnd(
          select(at(1, inSlot(1, "numerator")), at(2, inSlot(1, "numerator"))),
          range(1, 2, "ltr", inSlot(1, "numerator")),
          { verbose: "b selected", brief: "selected to end" },
        ),
        shiftEnd(
          select(at(1, inSlot(1, "numerator")), at(3)),
          range(1, 3, "ltr"),
          { verbose: "fraction, y selected", brief: "selected to end" },
        ),
      ],
    },
    {
      name: "Shift+Home extends to the start of the strand, then of the input",
      expression: "x (ab)/c y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: caret(1, inSlot(1, "numerator")),
      steps: [
        shiftHome(
          select(at(1, inSlot(1, "numerator")), at(0, inSlot(1, "numerator"))),
          range(0, 1, "rtl", inSlot(1, "numerator")),
          { verbose: "a selected", brief: "selected to start" },
        ),
        shiftHome(
          select(at(1, inSlot(1, "numerator")), at(0)),
          range(0, 2, "rtl"),
          { verbose: "x, fraction selected", brief: "selected to start" },
        ),
      ],
    },
    {
      name: "Shift+Home after Shift+End flips the selection to the other side",
      expression: "xyz",
      root: chars("xyz"),
      start: caret(1),
      steps: [
        shiftEnd(select(at(1), at(3)), range(1, 3, "ltr"), {
          verbose: "y z selected",
          brief: "selected to end",
        }),
        shiftHome(select(at(1), at(0)), range(0, 1, "rtl"), {
          verbose: "y z unselected, x selected",
          brief: "selected to start",
        }),
      ],
    },
    {
      name: "Shift+End at the end of the input leaves the selection unchanged",
      expression: "xyz",
      root: chars("xyz"),
      start: select(at(1), at(3)),
      steps: [shiftEnd(select(at(1), at(3)), range(1, 3, "ltr"), "end")],
    },
  ]),

  ...group("plain keys on a selection that isn't collapsed", [
    {
      name: "Left collapses to the start of the range",
      expression: "xyz",
      root: chars("xyz"),
      start: select(at(0), at(2)),
      steps: [left(caret(0), "unselected")],
    },
    {
      name: "Left and Right collapse to the range's edges whichever way it points",
      expression: "xyz",
      root: chars("xyz"),
      start: select(at(2), at(1)),
      steps: [right(caret(2), "unselected")],
    },
    {
      name: "Left and Right collapse to the edges of the range's strand",
      expression: "x (ab)/c y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: select(at(1, inSlot(1, "numerator")), at(3)),
      steps: [left(caret(1), "unselected")],
    },
    {
      name: "Right collapses past a bead the anchor is nested in",
      expression: "x (ab)/c y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: select(at(1, inSlot(1, "numerator")), at(0)),
      steps: [right(caret(2), "unselected")],
    },
    {
      name: "Up and Down move from the head, then collapse",
      expression: "x (ab)/(cd) y",
      root: [
        ...chars("x"),
        bead(
          fraction,
          {},
          { numerator: chars("ab"), denominator: chars("cd") },
        ),
        ...chars("y"),
      ],
      start: select(
        at(0, inSlot(1, "numerator")),
        at(1, inSlot(1, "denominator")),
      ),
      steps: [
        up(caret(1, inSlot(1, "numerator")), {
          verbose: "numerator",
          superbrief: "num",
        }),
      ],
    },
    {
      name: "Down where no column takes the move collapses at the head",
      expression: "xyz",
      root: chars("xyz"),
      start: select(at(0), at(2)),
      steps: [down(caret(2), "bottom")],
    },
    {
      name: "Home and End move from the head, then collapse",
      expression: "x (ab)/c y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
        ...chars("y"),
      ],
      start: select(at(1, inSlot(1, "numerator")), at(0)),
      steps: [end(caret(3), "end")],
    },
    {
      name: "Left collapses a slot range to the start of its first slot",
      expression: "[ a b c ; d e f ; g h i ]",
      root: [
        bead(
          matrix,
          {},
          {
            cells: ["abc", "def", "ghi"].map((row) =>
              [...row].map((c) => ({ entry: chars(c) })),
            ),
          },
        ),
      ],
      start: select(
        at(1, inCell(0, "cells", 2, 2, "entry")),
        at(0, inCell(0, "cells", 1, 1, "entry")),
      ),
      steps: [left(caret(0, inCell(0, "cells", 1, 1, "entry")), "unselected")],
    },
    {
      name: "Right collapses a slot range to the end of its last slot",
      expression: "[ a b c ; d e f ; g h i ]",
      root: [
        bead(
          matrix,
          {},
          {
            cells: ["abc", "def", "ghi"].map((row) =>
              [...row].map((c) => ({ entry: chars(c) })),
            ),
          },
        ),
      ],
      start: select(
        at(1, inCell(0, "cells", 2, 2, "entry")),
        at(0, inCell(0, "cells", 1, 1, "entry")),
      ),
      steps: [right(caret(1, inCell(0, "cells", 2, 2, "entry")), "unselected")],
    },
    {
      name: "Home moves from the head even when it's before the anchor",
      expression: "xyz",
      root: chars("xyz"),
      start: select(at(3), at(1)),
      steps: [home(caret(0), "start")],
    },
  ]),

  ...group("ranges with the anchor and head in different strands", [
    {
      name: "an anchor deeper than the head covers the bead that holds it",
      expression: "x a/b y",
      root: [
        ...chars("x"),
        bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
        ...chars("y"),
      ],
      start: select(at(1, inSlot(1, "numerator")), at(0)),
      steps: [
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(1)),
          range(1, 2, "rtl"),
          "x unselected",
        ),
        shiftRight(
          select(at(1, inSlot(1, "numerator")), at(0, inSlot(1, "numerator"))),
          range(0, 1, "rtl", inSlot(1, "numerator")),
          "fraction unselected, a selected",
        ),
      ],
    },
  ]),
];

/**
 * AI-GENERATED DESCRIPTION: Movements to check, each a set of contents, a
 * starting selection and a series of move key presses with the selection
 * and announcement each should lead to. The input's tests run them, and the
 * playground shows them as demos.
 */
export const scenarios: Scenario[] = drafts.map(({ groups = [], ...d }) => ({
  ...d,
  groups,
  id: [...groups, d.name].join(" › "),
}));
