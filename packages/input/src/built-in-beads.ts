import {
  char,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
  type Bead,
  type SlotAddressOf,
  type Strand,
} from "@math-libraries/beads";
import { defineBead } from "./define-bead.js";
import {
  barShape,
  beside,
  braceShape,
  bracketShape,
  cells,
  mark,
  radicalShape,
  stack,
} from "./drawing.js";
import {
  nestingDepth,
  ordinal,
  readSlot,
  type Speech,
  type Verbosity,
} from "./reading.js";
import { h, renderSlot, type ElementDescription } from "./renderer.js";

// The built-in bead definitions: every built-in bead type with how it's
// drawn and read aloud, defined with the same public `defineBead`, drawing
// helpers and reading helpers plugin authors use (ADR 0029). Their classes
// are styled by their plugins' stylesheets (`dom/fractions.css` and so on;
// `dom/renderers.css` has them all). The plain bead types are in `beads`, for
// servers that parse without drawing.
/**
 * The spoken names of symbols, by character: symbol names, not glyph names
 * ("minus", not "dash"). A char not listed here, such as a lowercase letter
 * or a digit, is said as it is.
 */
export const symbolNames: Readonly<Record<string, string>> = {
  "+": "plus",
  "-": "minus",
  "−": "minus",
  "±": "plus or minus",
  "∓": "minus or plus",
  "×": "times",
  "⋅": "times",
  "·": "times",
  "*": "times",
  "÷": "divided by",
  "/": "slash",
  "=": "equals",
  "≠": "not equals",
  "<": "less than",
  ">": "greater than",
  "≤": "less than or equals",
  "≥": "greater than or equals",
  "≈": "almost equals",
  "→": "right arrow",
  "∞": "infinity",
  "(": "left parenthesis",
  ")": "right parenthesis",
  "[": "left bracket",
  "]": "right bracket",
  "{": "left brace",
  "}": "right brace",
  "|": "vertical bar",
  ",": "comma",
  ";": "semicolon",
  ":": "colon",
  ".": "period",
  "!": "factorial",
  "%": "percent",
  "'": "prime",
  "′": "prime",
  "°": "degree",
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  ε: "epsilon",
  ζ: "zeta",
  η: "eta",
  θ: "theta",
  ι: "iota",
  κ: "kappa",
  λ: "lambda",
  μ: "mu",
  ν: "nu",
  ξ: "xi",
  ο: "omicron",
  π: "pi",
  ρ: "rho",
  σ: "sigma",
  τ: "tau",
  υ: "upsilon",
  φ: "phi",
  χ: "chi",
  ψ: "psi",
  ω: "omega",
};

/**
 * How a character is said: its symbol name, "cap" before a capital letter
 * ("cap X", "cap Delta"), or else the character itself.
 */
export function speakCharacter(value: string): string {
  const named = symbolNames[value];
  if (named) return named;
  const lower = value.toLowerCase();
  if (lower !== value) {
    const lowerName = symbolNames[lower];
    if (lowerName) {
      return `cap ${lowerName[0]!.toUpperCase()}${lowerName.slice(1)}`;
    }
    return `cap ${value}`;
  }
  return value;
}

/** "Nest", "NestTwice", "Nest3" … by depth past the first. */
function nestPrefix(depth: number): string {
  if (depth <= 1) return "";
  if (depth === 2) return "Nest";
  if (depth === 3) return "NestTwice";
  return `Nest${depth - 1}`;
}

function fractionWords(
  depth: number,
  verbosity: Verbosity,
): [start: string, over: string, end: string] {
  if (verbosity === "superbrief") {
    const nest = nestPrefix(depth);
    return [`${nest}Frac`, `${nest}Over`, `${nest}EndFrac`];
  }
  const word = verbosity === "verbose" ? "Fraction" : "Frac";
  return [
    `${"Start".repeat(depth)}${word}`,
    "Over".repeat(depth),
    `${"End".repeat(depth)}${word}`,
  ];
}

/** The digits a strand holds, or `undefined` if it holds anything else. */
function digitsIn(strand: Strand): string | undefined {
  let digits = "";
  for (const bead of strand) {
    const value = bead.type === "char" ? bead.properties.value : undefined;
    if (typeof value !== "string" || !/^\d$/.test(value)) return undefined;
    digits += value;
  }
  return digits === "" ? undefined : digits;
}

const ones = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const tens = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];
const ordinalOnes: Readonly<Record<number, string>> = {
  1: "first",
  2: "second",
  3: "third",
  5: "fifth",
  8: "eighth",
  9: "ninth",
  12: "twelfth",
};

/** "third", "twelfth", "twentieth", "twenty fifth", for 3 to 99. */
function ordinalWord(n: number): string {
  if (n < 20) return ordinalOnes[n] ?? `${ones[n]}th`;
  const ten = tens[Math.floor(n / 10)]!;
  if (n % 10 === 0) return `${ten.slice(0, -1)}ieth`;
  return `${ten} ${ordinalWord(n % 10)}`;
}

/**
 * The words of a fraction MathSpeak reads with ordinals, "one half" or
 * "three twenty fifths": a numerator from 1 to 9 over a denominator from 2
 * to 99, each written in digits only. `undefined` for any other fraction.
 */
function numericFraction(bead: Bead): string | undefined {
  const numerator = digitsIn(bead.slots.numerator as Strand);
  const denominator = digitsIn(bead.slots.denominator as Strand);
  if (numerator === undefined || denominator === undefined) return undefined;
  if (!/^[1-9]$/.test(numerator) || !/^[1-9]\d?$/.test(denominator)) {
    return undefined;
  }
  const n = Number(numerator);
  const d = Number(denominator);
  if (d < 2) return undefined;
  const plural = n > 1;
  const part =
    d === 2
      ? plural
        ? "halves"
        : "half"
      : `${ordinalWord(d)}${plural ? "s" : ""}`;
  return `${ones[n]} ${part}`;
}

/** The words for an exponent of just 2 or 3: "squared", "cubed". */
function powerWord(strand: Strand | null): string | undefined {
  if (strand === null) return undefined;
  const digits = digitsIn(strand);
  if (digits === "2") return "squared";
  if (digits === "3") return "cubed";
  return undefined;
}

/** "Nested", "NestedTwice", "Nested3" … by depth past the first. */
function nestedPrefix(depth: number): string {
  return nestPrefix(depth).replace(/^Nest/, "Nested");
}

const limitSlots = {
  upper: { name: "upper limit", short: "upper" },
  lower: { name: "lower limit", short: "lower" },
};

/**
 * Speech for a sign with limits below and above, read as MathSpeak reads
 * stacked scripts: "sigma summation Underscript n equals 1 Overscript 10
 * Endscripts"; just the sign with neither.
 */
function underOver(
  sign: string,
  bead: { slots: { upper: Strand | null; lower: Strand | null } },
): Speech<{ slot: "upper" } | { slot: "lower" }> {
  const { upper, lower } = bead.slots;
  if (upper === null && lower === null) return [sign];
  return [
    sign,
    ...(lower === null ? [] : ["Underscript", readSlot("lower")]),
    ...(upper === null ? [] : ["Overscript", readSlot("upper")]),
    "Endscripts",
  ];
}

/** "StartLayout Enlarged left brace", "StartLayout" or "Layout". */
function layoutStart(verbosity: Verbosity): string {
  if (verbosity === "superbrief") return "Layout";
  if (verbosity === "brief") return "StartLayout";
  return "StartLayout Enlarged left brace";
}

/** The built-in bead types drawn as a sign with limits above and below. */
type BigOperator = typeof sum | typeof limit;

/**
 * A big operator: its upper limit, its sign and its lower limit, on the
 * sign's baseline, lowered by `drop` if given. Slot names are checked
 * against the big operators' layout, as a bead's `render` has them checked.
 */
function bigOperator(
  name: BigOperator["name"],
  sign: string,
  drop?: string,
): ElementDescription<SlotAddressOf<BigOperator["layout"]>> {
  return stack(
    [
      renderSlot("upper", { size: "script", class: `math-${name}-upper` }),
      h("span", { class: `math-${name}-sign` }, sign),
      renderSlot("lower", { size: "script", class: `math-${name}-lower` }),
    ],
    {
      baseline: { index: 1, at: "baseline" },
      raise: drop && `calc(-1 * var(--math-${name}-drop, ${drop}))`,
      class: `math-${name}`,
    },
  );
}

const piecewiseSeparators = { ",": ",", ";": ";", space: "", if: "if" };

/**
 * Draws a character as text.
 *
 * Reads a character by its symbol name, with "cap" for capitals.
 */
export const charBead = defineBead({
  ...char,
  render: (bead) => h("span", { class: "math-char" }, bead.properties.value),
  read: {
    name: "character",
    slots: {},
    speech: (bead) => [speakCharacter(bead.properties.value)],
  },
});

/**
 * Draws a numerator over a bar over a denominator. The baseline is the
 * bottom of the numerator, the top of the bar, raised so the bar's middle
 * is on the math axis.
 *
 * Reads a fraction as MathSpeak does: "StartFraction 1 Over x EndFraction",
 * brief "StartFrac … EndFrac", superbrief "Frac … EndFrac". A fraction with
 * fractions directly inside it repeats its markers once per level of the
 * deepest nesting: "StartStartFraction … OverOver … EndEndFraction", in
 * superbrief "NestFrac … NestOver … NestEndFrac". A small fraction of digits
 * is read with an ordinal, "one half", "three fifths", at every verbosity,
 * and doesn't count as nested.
 */
export const fractionBead = defineBead({
  ...fraction,
  render: () =>
    stack(
      [
        renderSlot("numerator", {
          size: "fraction",
          class: "math-fraction-numerator",
        }),
        mark(barShape),
        renderSlot("denominator", {
          size: "fraction",
          class: "math-fraction-denominator",
        }),
      ],
      {
        baseline: { index: 0, at: "below" },
        raise: "calc(0.5ex + var(--math-input-mark-thickness) / 2)",
        class: "math-fraction",
      },
    ),
  read: {
    name: "fraction",
    slots: {
      numerator: { name: "numerator", short: "num" },
      denominator: { name: "denominator", short: "den" },
    },
    speech: (bead, { verbosity }) => {
      const numeric = numericFraction(bead);
      if (numeric) return [numeric];
      const depth = nestingDepth(bead, "fraction", {
        counts: (inner) => numericFraction(inner) === undefined,
      });
      const [start, over, end] = fractionWords(depth, verbosity);
      return [start, readSlot("numerator"), over, readSlot("denominator"), end];
    },
  },
});

/**
 * Draws a superscript over a subscript, on the subscript's baseline,
 * lowered. A lone superscript is anchored by its bottom and a lone subscript
 * by its top, as TeX does, so tall scripts clear the base. The offsets are
 * fixed: a subsup can't see the bead before it, so it can't clear a tall
 * base.
 *
 * Reads scripts at their script levels, the subscript first: "x Superscript
 * n", "cap T Subscript n Superscript 2"; the engine says "Baseline" and the
 * nested level words. A superscript of just 2 or 3, with no subscript, is
 * "squared" or "cubed".
 */
export const subsupBead = defineBead({
  ...subsup,
  render: (bead) => {
    const { sup, sub } = bead.slots;
    const options = { align: "start", class: "math-subsup" } as const;
    if (sup && sub) {
      return stack(
        [
          renderSlot("sup", { size: "script", class: "math-subsup-sup" }),
          renderSlot("sub", { size: "script", class: "math-subsup-sub" }),
        ],
        {
          ...options,
          baseline: { index: 1, at: "baseline" },
          raise: "calc(-1 * var(--math-subsup-drop, 0.55ex))",
        },
      );
    }
    if (sub) {
      return stack(
        [renderSlot("sub", { size: "script", class: "math-subsup-sub" })],
        {
          ...options,
          baseline: { index: 0, at: "above" },
          raise: "var(--math-subscript-raise, 0.8ex)",
        },
      );
    }
    // With neither script, there's nothing to draw.
    if (!sup) return h("span", { class: "math-subsup" });
    return stack(
      [renderSlot("sup", { size: "script", class: "math-subsup-sup" })],
      {
        ...options,
        baseline: { index: 0, at: "below" },
        raise: "var(--math-superscript-raise, 0.5ex)",
      },
    );
  },
  read: {
    name: "script",
    slots: {
      sup: { name: "superscript", short: "sup" },
      sub: { name: "subscript", short: "sub" },
    },
    speech: (bead) => {
      const power = bead.slots.sub === null && powerWord(bead.slots.sup);
      if (power) return [power];
      return [
        readSlot("sub", { level: "subscript" }),
        readSlot("sup", { level: "superscript" }),
      ];
    },
  },
});

/**
 * Draws a radical sign beside the radicand, which gives the baseline, with
 * the index tucked into the sign's crook.
 *
 * Reads a root as MathSpeak does: "StartRoot x EndRoot", with an index
 * "RootIndex 3 StartRoot x EndRoot" (never "cube root"); superbrief "Root …
 * EndRoot" and "Index 3 Root …". A root with roots directly inside it is
 * nested by the deepest: verbose "NestedStartRoot … NestedEndRoot", brief
 * "NestStartRoot", superbrief "NestRoot".
 */
export const radicalBead = defineBead({
  ...radical,
  render: () =>
    beside(
      [
        renderSlot("index", { size: "script", class: "math-radical-index" }),
        mark(radicalShape),
        renderSlot("radicand", { class: "math-radical-radicand" }),
      ],
      { class: "math-radical" },
    ),
  read: {
    name: "root",
    slots: {
      index: { name: "index", short: "index" },
      radicand: { name: "radicand", short: "radicand" },
    },
    speech: (bead, { verbosity }) => {
      const depth = nestingDepth(bead, "radical");
      const nest =
        verbosity === "verbose" ? nestedPrefix(depth) : nestPrefix(depth);
      const superbrief = verbosity === "superbrief";
      const speech: Speech<SlotAddressOf<typeof radical.layout>> = [
        `${nest}${superbrief ? "Root" : "StartRoot"}`,
        readSlot("radicand"),
        `${nest}EndRoot`,
      ];
      if (bead.slots.index === null) return speech;
      return [
        `${nest}${superbrief ? "Index" : "RootIndex"}`,
        readSlot("index"),
        ...speech,
      ];
    },
  },
});

/**
 * Draws a grid of entries between square brackets.
 *
 * Reads a matrix as MathSpeak does, naming every row and every column:
 * "Start 2 By 2 Matrix 1st Row 1st Column a 2nd Column b 2nd Row 1st Column
 * c 2nd Column d EndMatrix"; superbrief drops "Start". Column labels are
 * never dropped, even for simple cells. A cell never ends with "Baseline".
 */
export const matrixBead = defineBead({
  ...matrix,
  render: (bead) => {
    const { rows, cols } = bead.slots.cells;
    const entries = Array.from({ length: rows * cols }, (_, i) =>
      renderSlot(
        {
          array: "cells",
          row: Math.floor(i / cols),
          col: i % cols,
          slot: "entry",
        },
        { class: "math-matrix-entry" },
      ),
    );
    return beside(
      [
        mark(bracketShape),
        cells(entries, { columns: cols, class: "math-matrix-cells" }),
        mark(bracketShape, { side: "end" }),
      ],
      { class: "math-matrix" },
    );
  },
  read: {
    name: "matrix",
    slots: { entry: { name: "entry", short: "entry" } },
    arrays: { cells: { item: "cell" } },
    speech: (bead, { verbosity }) => {
      const rows = bead.slots.cells;
      const size = `${rows.length} By ${rows[0]?.length ?? 0} Matrix`;
      const speech: Speech<SlotAddressOf<typeof matrix.layout>>[number][] = [
        verbosity === "superbrief" ? size : `Start ${size}`,
      ];
      rows.forEach((rowCells, row) => {
        speech.push(`${ordinal(row + 1)} Row`);
        rowCells.forEach((_, col) => {
          speech.push(
            `${ordinal(col + 1)} Column`,
            readSlot(
              { array: "cells", row, col, slot: "entry" },
              { cell: true },
            ),
          );
        });
      });
      speech.push("EndMatrix");
      return speech;
    },
  },
});

/**
 * Draws a summation sign with its limits above and below.
 *
 * Reads a sum as MathSpeak does, with its limits as Underscript and
 * Overscript: "sigma summation Underscript n equals 1 Overscript 10
 * Endscripts", at every verbosity.
 */
export const sumBead = defineBead({
  ...sum,
  render: () => bigOperator("sum", "∑", "0.35em"),
  read: {
    name: "sum",
    slots: limitSlots,
    speech: (bead) => underOver("sigma summation", bead),
  },
});

/**
 * Draws a narrowed integral sign, lowered, with its limits beside it, as
 * MathQuill does. The limits hang on an empty line on the baseline: the
 * upper raised in it, by the sign's top, and the lower below it, tucked
 * under the sign. Neither limit moves the other, unless the upper reaches
 * below the line.
 *
 * Reads an integral with its limits as scripts, as screen reader users hear
 * them elsewhere (#74): "integral Subscript 0 Superscript 1 Baseline x", the
 * lower limit first.
 */
export const integralBead = defineBead({
  ...integral,
  render: (bead) => {
    const { upper, lower } = bead.slots;
    const sign = stack([h("span", { class: "math-integral-glyph" }, "∫")], {
      baseline: { index: 0, at: "baseline" },
      raise: "calc(-1 * var(--math-integral-drop, 0.32em))",
      align: "start",
      class: "math-integral-sign",
    });
    if (!upper && !lower) return beside([sign], { class: "math-integral" });
    const line = h(
      "span",
      { class: "math-integral-line" },
      "\u200b",
      ...(upper
        ? [
            renderSlot("upper", {
              size: "script",
              class: "math-integral-upper",
            }),
          ]
        : []),
    );
    const limits = stack(
      [
        line,
        renderSlot("lower", { size: "script", class: "math-integral-lower" }),
      ],
      {
        baseline: { index: 0, at: "baseline" },
        align: "start",
        class: "math-integral-limits",
      },
    );
    return beside([sign, limits], { class: "math-integral" });
  },
  read: {
    name: "integral",
    slots: limitSlots,
    speech: () => [
      "integral",
      readSlot("lower", { level: "subscript" }),
      readSlot("upper", { level: "superscript" }),
    ],
  },
});

/**
 * Draws "lim" with what's above and below it.
 *
 * Reads a limit as MathSpeak does: "limit Underscript x right arrow 0
 * Endscripts", at every verbosity.
 */
export const limitBead = defineBead({
  ...limit,
  render: () => bigOperator("limit", "lim"),
  read: {
    name: "limit",
    slots: limitSlots,
    speech: (bead) => underOver("limit", bead),
  },
});

/**
 * Draws a brace before a column of cases, each a value, the separator, and a
 * condition.
 *
 * Reads a piecewise function as a layout of cases: "StartLayout Enlarged
 * left brace, 1st Case, x squared, if, x less than 0, 2nd Case, x, if, x
 * greater than 0, EndLayout". Brief says "StartLayout" and superbrief
 * "Layout". Each case says "if" whatever separator is drawn.
 */
export const piecewiseBead = defineBead({
  ...piecewise,
  render: (bead) => {
    const separator = piecewiseSeparators[bead.properties.separator];
    const cases = Array.from({ length: bead.slots.cases }, (_, item) => [
      renderSlot(
        { array: "cases", item, slot: "value" },
        { class: "math-piecewise-value" },
      ),
      h("span", { class: "math-piecewise-separator" }, separator),
      renderSlot(
        { array: "cases", item, slot: "condition" },
        { class: "math-piecewise-condition" },
      ),
    ]).flat();
    return beside(
      [
        mark(braceShape, { class: "math-piecewise-brace" }),
        cells(cases, {
          columns: 3,
          align: "start",
          class: "math-piecewise-cases",
        }),
      ],
      { class: "math-piecewise" },
    );
  },
  read: {
    name: "piecewise",
    slots: {
      value: { name: "value", short: "value" },
      condition: { name: "condition", short: "cond" },
    },
    arrays: { cases: { item: "case" } },
    speech: (bead, { verbosity }) => {
      const speech: Speech<SlotAddressOf<typeof piecewise.layout>>[number][] = [
        layoutStart(verbosity),
      ];
      bead.slots.cases.forEach((_, item) => {
        speech.push(
          `, ${ordinal(item + 1)} Case`,
          ",",
          readSlot({ array: "cases", item, slot: "value" }, { cell: true }),
          ", if",
          ",",
          readSlot({ array: "cases", item, slot: "condition" }, { cell: true }),
        );
      });
      speech.push(", EndLayout");
      return speech;
    },
  },
});

/**
 * Draws a brace before a column of equations.
 *
 * Reads a system of equations as MathSpeak reads a layout of one column:
 * "StartLayout Enlarged left brace 1st Row x plus y equals 7 2nd Row x
 * minus y equals 1 EndLayout". Brief says "StartLayout" and superbrief
 * "Layout", as for a piecewise function.
 */
export const systemBead = defineBead({
  ...system,
  render: (bead) =>
    beside(
      [
        mark(braceShape, { class: "math-system-brace" }),
        cells(
          Array.from({ length: bead.slots.equations }, (_, item) =>
            renderSlot(
              { array: "equations", item, slot: "equation" },
              { class: "math-system-equation" },
            ),
          ),
          { columns: 1, align: "start", class: "math-system-equations" },
        ),
      ],
      { class: "math-system" },
    ),
  read: {
    name: "system",
    slots: { equation: { name: "equation", short: "eq" } },
    arrays: { equations: { item: "row" } },
    speech: (bead, { verbosity }) => {
      const speech: Speech<SlotAddressOf<typeof system.layout>>[number][] = [
        layoutStart(verbosity),
      ];
      bead.slots.equations.forEach((_, item) => {
        speech.push(
          `${ordinal(item + 1)} Row`,
          readSlot(
            { array: "equations", item, slot: "equation" },
            { cell: true },
          ),
        );
      });
      speech.push("EndLayout");
      return speech;
    },
  },
});
