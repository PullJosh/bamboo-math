// A rough translator from beads to Nemeth or UEB, for the screen reader lab's
// braille mode: the hidden textarea holds the math as braille, the way
// Desmos's braille mode does, so a braille display shows it and its routing
// keys move the caret. It is a stand-in for trying the idea on real screen
// readers, not the input's translator: which rules it follows, and how
// faithfully, belongs to "Decide: how braille display users read and move
// through the input". Rules come from the research on the
// `research/nemeth-ueb-rules` branch.
//
// Besides the cells, it records a mark at every position: the cell the
// position sits before. A position's cell is where the display's cursor goes,
// and a routing key on a cell goes to the last position marked at or before
// it, so a cell with no bead of its own (a numeric indicator, a space, a
// baseline indicator) routes to the position just before it.

import {
  type Bead,
  type PathStep,
  type Position,
  type Strand,
} from "@math-libraries/input";

export const brailleChoices = [
  { id: "off", label: "Off (the textarea holds its placeholder)" },
  { id: "nemeth", label: "Nemeth" },
  { id: "ueb", label: "UEB" },
] as const;

export type BrailleCode = (typeof brailleChoices)[number]["id"];

export const cellsChoices = [
  { id: "ascii", label: "Braille ASCII (needs a computer braille table)" },
  { id: "unicode", label: "Unicode braille (U+2800…)" },
] as const;

export type Cells = (typeof cellsChoices)[number]["id"];

export const lookChoices = [
  {
    id: "braille",
    label: "Its braille, with the drawn math on hover (Desmos)",
  },
  { id: "math", label: "The drawn math" },
] as const;

export type Look = (typeof lookChoices)[number]["id"];

export const gridChoices = [
  { id: "rows", label: "Each row in its own brackets (6-dot)" },
  { id: "eight-dot", label: "Rows split by ⣍, MathCAT's (8-dot)" },
] as const;

export type Grid = (typeof gridChoices)[number]["id"];

export const integralChoices = [
  { id: "scripts", label: "Limits as scripts (GTM, Abraham)" },
  { id: "modified", label: "Limits above and below (as drawn)" },
] as const;

export type IntegralForm = (typeof integralChoices)[number]["id"];

export interface BrailleOptions {
  code: "nemeth" | "ueb";
  grid: Grid;
  integral: IntegralForm;
}

export interface Brailled {
  /** One Unicode braille character per cell. */
  cells: string;
  /** Every position's mark, in order: the cell it sits before. */
  marks: { index: number; position: Position }[];
}

/** North American Braille ASCII, indexed by dot pattern (dot 1 is bit 0). */
const brailleAscii =
  " a1b'k2l@cif/msp\"e3h9o6r^djg>ntq,*5<-u8v.%[$+x!&;:4\\0z7(_?w]#y)=";

/** Braille ASCII to Unicode braille. Characters already braille stay. */
function cellsOf(ascii: string): string {
  let out = "";
  for (const ch of ascii) {
    if (ch >= "⠀" && ch <= "⣿") {
      out += ch;
      continue;
    }
    const index = brailleAscii.indexOf(ch.toLowerCase());
    if (index < 0) throw new Error(`No braille cell for "${ch}"`);
    out += String.fromCharCode(0x2800 + index);
  }
  return out;
}

/** Unicode braille to lowercase Braille ASCII. 8-dot cells stay as they are. */
export function toBrailleAscii(cells: string): string {
  let out = "";
  for (const ch of cells) {
    const dots = ch.charCodeAt(0) - 0x2800;
    out += dots >= 0 && dots < 64 ? brailleAscii[dots] : ch;
  }
  return out;
}

export const positionKey = (position: Position) =>
  `${JSON.stringify(position.path)}|${position.gap}`;

/** The cell `position` sits before. */
export function cellAt(brailled: Brailled, position: Position): number {
  const key = positionKey(position);
  return brailled.marks.find((m) => positionKey(m.position) === key)!.index;
}

/** The position a routing key on cell `index` goes to. */
export function routeTo(brailled: Brailled, index: number): Position {
  let found = brailled.marks[0]!.position;
  for (const mark of brailled.marks) {
    if (mark.index > index) break;
    found = mark.position;
  }
  return found;
}

type Level = ("sup" | "sub")[];

interface Context {
  path: PathStep[];
  level: Level;
  /** How many radicals this strand is inside (Nemeth's order prefixes). */
  radicals: number;
  /** The strand is followed by a space, so no baseline indicator is needed. */
  spacedAfter: boolean;
  /** Nothing follows the strand, so no level indicator is needed after it. */
  endsLine: boolean;
}

const isDigit = (bead: Bead | undefined) =>
  bead?.type === "char" && /^[0-9]$/.test(String(bead.properties.value));
const isLetter = (bead: Bead | undefined) =>
  bead?.type === "char" && /^[a-zA-Z]$/.test(String(bead.properties.value));
const allDigits = (strand: Strand) =>
  strand.length > 0 && strand.every((bead) => isDigit(bead));

const nemethSymbols: Record<string, string> = {
  "+": "+",
  "-": "-",
  "−": "-",
  "*": "@*",
  "×": "@*",
  "·": "*",
  "/": "_/",
  "(": "(",
  ")": ")",
  "[": "@(",
  "]": "@)",
  "{": ".(",
  "}": ".)",
  "|": "\\",
  ",": ",",
  ".": ".",
  "!": "&",
  "'": "'",
  π: ".p",
  θ: ".?",
  α: ".a",
  β: ".b",
  "∞": ",=",
  " ": " ",
};
/** Nemeth comparison signs, which are spaced on both sides. */
const nemethComparisons: Record<string, string> = {
  "=": ".k",
  "<": '"k',
  ">": ".1",
  "≤": '"k:',
  "≥": ".1:",
  "≠": "/.k",
  "→": "$o",
};

const uebSymbols: Record<string, string> = {
  "+": '"6',
  "-": '"-',
  "−": '"-',
  "*": '"8',
  "×": '"8',
  "·": '"4',
  "/": "_/",
  "=": '"7',
  "<": "@<",
  ">": "@>",
  "≤": "_@<",
  "≥": "_@>",
  "≠": '"7@/',
  "→": "\\o",
  "(": '"<',
  ")": '">',
  "[": ".<",
  "]": ".>",
  "{": "_<",
  "}": "_>",
  "|": "_\\",
  ",": "1",
  ".": "4",
  "!": "6",
  "'": "7",
  π: ".p",
  θ: ".?",
  α: ".a",
  β: ".b",
  "∞": "#=",
  " ": " ",
};

/** Translates `root` into braille, with a mark at every position. */
export function brailleOf(root: Strand, options: BrailleOptions): Brailled {
  const { code } = options;
  let out = "";
  const marks: Brailled["marks"] = [];
  /** UEB: the last cell was part of a number, so digits need no `#`. */
  let numeric = false;
  /** Nemeth: the next digit starts a line, as after a grid's opening. */
  let freshLine = false;

  const emit = (ascii: string, after: { numeric?: boolean } = {}) => {
    out += cellsOf(ascii);
    numeric = after.numeric ?? false;
    freshLine = false;
  };
  const mark = (path: PathStep[], gap: number) =>
    marks.push({ index: out.length, position: { path, gap } });

  const space = cellsOf(" ");
  const lineStart = (text: string) =>
    text === "" || text.endsWith(space) || text.endsWith("⣍");
  /** Nemeth's numeric indicator goes before a digit that starts a line. */
  const nemethNeedsNumeric = () =>
    freshLine ||
    lineStart(out) ||
    (out.endsWith(cellsOf("-")) && lineStart(out.slice(0, -1)));

  const levelIndicator = (level: Level) =>
    level.length === 0
      ? '"'
      : level.map((step) => (step === "sup" ? "^" : ";")).join("");

  /** Nemeth's fraction complexity: how deep fractions nest inside it. */
  const complexity = (strand: Strand): number => {
    let deepest = 0;
    for (const bead of strand) {
      if (bead.type === "subsup") continue;
      const inner = strandsOf(bead).reduce(
        (max, s) => Math.max(max, complexity(s)),
        0,
      );
      deepest = Math.max(deepest, bead.type === "fraction" ? inner + 1 : inner);
    }
    return deepest;
  };

  /** UEB: whether a script's contents are one item, needing no grouping. */
  const oneItem = (strand: Strand) =>
    strand.length === 0 ||
    allDigits(strand) ||
    (strand.length === 1 &&
      ["char", "fraction", "radical"].includes(strand[0]!.type));

  const placeholder = () => emit(code === "nemeth" ? "=" : "$#d");

  const walk = (strand: Strand, context: Context) => {
    const { path } = context;
    /** What goes before the next bead because of the one before it. */
    let pending: string | undefined;
    strand.forEach((bead, index) => {
      mark(path, index);
      const value = bead.type === "char" ? String(bead.properties.value) : "";
      const comparison = code === "nemeth" && value in nemethComparisons;
      if (pending !== undefined) {
        // A space or a comparison sign returns to the baseline by itself.
        if (!(comparison && pending === '"')) emit(pending);
        pending = undefined;
      }
      pending = writeBead(strand, index, context);
    });
    mark(path, strand.length);
    if (strand.length === 0) placeholder();
    if (
      pending !== undefined &&
      pending !== " " &&
      !context.endsLine &&
      !context.spacedAfter
    ) {
      emit(pending);
    }
  };

  const inSlot = (
    context: Context,
    step: PathStep,
    changes: Partial<Context> = {},
  ): Context => ({
    ...context,
    path: [...context.path, step],
    spacedAfter: false,
    endsLine: false,
    ...changes,
  });

  /** UEB: writes a script, limit or index, grouped unless it's one item. */
  const uebGroup = (strand: Strand, context: Context) => {
    if (oneItem(strand)) return walk(strand, context);
    emit("<");
    walk(strand, context);
    emit(">");
  };

  /** Writes one bead. Returns what the next bead needs before it, if any. */
  const writeBead = (
    strand: Strand,
    index: number,
    context: Context,
  ): string | undefined => {
    const bead = strand[index]!;
    const slots = bead.slots as Record<string, Strand | null>;
    const step = (slot: string): PathStep => ({ bead: index, slot });
    const nemeth = code === "nemeth";
    /** Nothing follows this bead, so its last slot ends the line. */
    const last = context.endsLine && index === strand.length - 1;

    switch (bead.type) {
      case "char": {
        const value = String(bead.properties.value);
        if (nemeth) {
          if (/^[0-9]$/.test(value)) {
            emit((nemethNeedsNumeric() ? "#" : "") + value);
          } else if (/^[a-z]$/.test(value)) emit(value);
          else if (/^[A-Z]$/.test(value)) emit("," + value.toLowerCase());
          else if (value in nemethComparisons) {
            emit((lineStart(out) ? "" : " ") + nemethComparisons[value] + " ");
          } else emit(nemethSymbols[value] ?? "@?");
          return undefined;
        }
        if (/^[0-9]$/.test(value)) {
          const letter = "jabcdefghi"[Number(value)]!;
          emit((numeric ? "" : "#") + letter, { numeric: true });
        } else if (/^[a-z]$/.test(value)) {
          emit((numeric && value <= "j" ? ";" : "") + value);
        } else if (/^[A-Z]$/.test(value)) emit("," + value.toLowerCase());
        else if (value === "." && numeric) emit("4", { numeric: true });
        else emit(uebSymbols[value] ?? "@?");
        return undefined;
      }

      case "fraction": {
        const numerator = slots.numerator!;
        const denominator = slots.denominator!;
        const digitsOnly = allDigits(numerator) && allDigits(denominator);
        if (nemeth) {
          const mixed = digitsOnly && isDigit(strand[index - 1]);
          const prefix = mixed ? "_" : ",".repeat(complexity([bead]) - 1);
          emit(prefix + "?");
          walk(numerator, inSlot(context, step("numerator")));
          emit((mixed ? "" : prefix) + "/");
          walk(denominator, inSlot(context, step("denominator")));
          emit(prefix + "#");
          return undefined;
        }
        if (digitsOnly) {
          numeric = false;
          walk(numerator, inSlot(context, step("numerator")));
          emit("/", { numeric: true });
          walk(denominator, inSlot(context, step("denominator")));
          return undefined;
        }
        emit("(");
        walk(numerator, inSlot(context, step("numerator")));
        emit("./");
        walk(denominator, inSlot(context, step("denominator")));
        emit(")");
        return undefined;
      }

      case "subsup": {
        const { level } = context;
        const { sub, sup } = slots;
        if (nemeth) {
          let shortcut = false;
          if (sub) {
            shortcut =
              level.length === 0 &&
              allDigits(sub) &&
              isLetter(strand[index - 1]);
            if (!shortcut) emit(levelIndicator([...level, "sub"]));
            walk(
              sub,
              inSlot(context, step("sub"), {
                level: shortcut ? level : [...level, "sub"],
                endsLine: last && !sup,
              }),
            );
          }
          if (sup) {
            emit(levelIndicator([...level, "sup"]));
            walk(
              sup,
              inSlot(context, step("sup"), {
                level: [...level, "sup"],
                endsLine: last,
              }),
            );
          }
          return shortcut && !sup ? undefined : levelIndicator(level);
        }
        if (sub) {
          emit("5");
          uebGroup(sub, inSlot(context, step("sub")));
        }
        if (sup) {
          emit("9");
          uebGroup(sup, inSlot(context, step("sup")));
        }
        return undefined;
      }

      case "radical": {
        const { index: rootIndex, radicand } = slots;
        if (nemeth) {
          const prefix = ".".repeat(context.radicals);
          if (rootIndex) {
            emit(prefix + "<");
            walk(rootIndex, inSlot(context, step("index")));
          }
          emit(prefix + ">");
          walk(
            radicand!,
            inSlot(context, step("radicand"), {
              radicals: context.radicals + 1,
            }),
          );
          emit(prefix + "]");
          return undefined;
        }
        emit("%");
        if (rootIndex) {
          emit("9");
          uebGroup(rootIndex, inSlot(context, step("index")));
        }
        walk(radicand!, inSlot(context, step("radicand")));
        emit("+");
        return undefined;
      }

      case "sum":
      case "limit":
      case "integral": {
        const { lower, upper } = slots;
        const sign = {
          sum: nemeth ? ".,s" : ",.s",
          limit: "lim",
          integral: "!",
        }[bead.type];
        const scripts =
          bead.type === "integral" && options.integral === "scripts";
        if (nemeth && scripts) {
          const { level } = context;
          emit(sign);
          if (lower) {
            emit(levelIndicator([...level, "sub"]));
            walk(
              lower,
              inSlot(context, step("lower"), {
                level: [...level, "sub"],
                endsLine: last && !upper,
              }),
            );
          }
          if (upper) {
            emit(levelIndicator([...level, "sup"]));
            walk(
              upper,
              inSlot(context, step("upper"), {
                level: [...level, "sup"],
                endsLine: last,
              }),
            );
          }
          return lower || upper ? levelIndicator(context.level) : undefined;
        }
        if (nemeth) {
          // A modified expression: the sign, then what's directly under and
          // over it, then the termination indicator.
          if (!lower && !upper) {
            emit(sign);
            return bead.type === "limit" ? " " : undefined;
          }
          emit('"' + sign);
          if (lower) {
            emit("%");
            walk(lower, inSlot(context, step("lower")));
          }
          if (upper) {
            emit("<");
            walk(upper, inSlot(context, step("upper")));
          }
          emit("]");
          return bead.type === "limit" ? " " : undefined;
        }
        emit(sign);
        if (lower) {
          emit(scripts ? "5" : ".5");
          uebGroup(lower, inSlot(context, step("lower")));
        }
        if (upper) {
          emit(scripts ? "9" : ".9");
          uebGroup(upper, inSlot(context, step("upper")));
        }
        return undefined;
      }

      case "matrix":
      case "piecewise":
      case "system": {
        writeGrid(bead, index, context);
        return undefined;
      }

      default: {
        // An unknown bead type: its slots in order, in grouping indicators.
        emit(nemeth ? "@<" : "<");
        for (const [name, slot] of Object.entries(slots)) {
          if (Array.isArray(slot) && slot.every((b) => "type" in b)) {
            walk(slot, inSlot(context, step(name)));
          }
        }
        emit(nemeth ? "@>" : ">");
        return undefined;
      }
    }
  };

  /** Matrices, piecewise functions and systems, on one line. */
  const writeGrid = (bead: Bead, index: number, context: Context) => {
    const nemeth = code === "nemeth";
    const eightDot = options.grid === "eight-dot";
    const rows: { step: PathStep; strand: Strand }[][] = [];
    let open: string;
    let close = "";
    let separator = " ";
    if (bead.type === "matrix") {
      open = nemeth ? "@,(" : ",.<";
      close = nemeth ? "@,)" : ",.>";
      const cells = bead.slots.cells as { entry: Strand }[][];
      cells.forEach((row, r) =>
        rows.push(
          row.map((cell, c) => ({
            step: {
              bead: index,
              array: "cells",
              row: r,
              col: c,
              slot: "entry",
            },
            strand: cell.entry,
          })),
        ),
      );
    } else {
      open = nemeth ? ".,(" : ",_<";
      const array = bead.type === "piecewise" ? "cases" : "equations";
      const items = bead.slots[array] as Record<string, Strand>[];
      const names =
        bead.type === "piecewise" ? ["value", "condition"] : ["equation"];
      if (bead.type === "piecewise") {
        const chosen = String(bead.properties.separator);
        separator = nemeth
          ? { if: " ,'if ", ",": ", ", ";": "_2 ", space: " " }[chosen]!
          : { if: " if ", ",": "1 ", ";": "2 ", space: " " }[chosen]!;
      }
      items.forEach((item, i) =>
        rows.push(
          names.map((slot) => ({
            step: { bead: index, array, item: i, slot },
            strand: item[slot]!,
          })),
        ),
      );
    }
    const between = eightDot ? " ⣍" : nemeth ? " " : "_ ";
    if (eightDot) emit(open);
    rows.forEach((row, r) => {
      if (r > 0) emit(between);
      if (!eightDot) emit(open);
      if (nemeth && bead.type === "matrix") freshLine = true;
      row.forEach((cell, c) => {
        if (c > 0) emit(separator);
        walk(cell.strand, {
          ...context,
          path: [...context.path, cell.step],
          spacedAfter: true,
          endsLine: false,
        });
      });
      if (!eightDot) emit(close);
    });
    if (eightDot) emit(close);
  };

  walk(root, {
    path: [],
    level: [],
    radicals: 0,
    spacedAfter: false,
    endsLine: true,
  });
  return { cells: out, marks };
}

/** Every slot's strand in a bead, slot arrays included. */
function strandsOf(bead: Bead): Strand[] {
  const out: Strand[] = [];
  const visit = (value: unknown) => {
    if (value === null || value === undefined) return;
    if (Array.isArray(value)) {
      if (
        value.every(
          (item) => item && typeof item === "object" && "type" in item,
        )
      ) {
        out.push(value as Strand);
      } else value.forEach(visit);
    } else if (typeof value === "object") Object.values(value).forEach(visit);
  };
  Object.values(bead.slots).forEach(visit);
  return out;
}
