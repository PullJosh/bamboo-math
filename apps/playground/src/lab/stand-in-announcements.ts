// Rough announcements for the screen reader lab, made up from the edit the
// input just applied. They stand in until the input announces edits itself,
// so the lab has something realistic to deliver. Their wording is not a
// decision: that belongs to "Decide: what the input announces for each kind
// of edit".

import {
  samePath,
  strandAt,
  type Bead,
  type InputState,
  type PathStep,
  type Position,
} from "@math-libraries/input";

const symbolNames: Record<string, string> = {
  "+": "plus",
  "-": "minus",
  "−": "minus",
  "*": "times",
  "×": "times",
  "·": "dot",
  "/": "slash",
  "=": "equals",
  "<": "less than",
  ">": "greater than",
  "≤": "less than or equal to",
  "≥": "greater than or equal to",
  "(": "open paren",
  ")": "close paren",
  "[": "open bracket",
  "]": "close bracket",
  "{": "open brace",
  "}": "close brace",
  "|": "vertical bar",
  ",": "comma",
  ".": "point",
  "!": "factorial",
  "'": "prime",
  π: "pi",
  θ: "theta",
  "∞": "infinity",
};

const beadNames: Record<string, string> = {
  fraction: "fraction",
  subsup: "script",
  radical: "root",
  matrix: "matrix",
  sum: "sum",
  integral: "integral",
  limit: "limit",
  piecewise: "piecewise",
  system: "system",
};

const slotNames: Record<string, string> = {
  numerator: "numerator",
  denominator: "denominator",
  sup: "superscript",
  sub: "subscript",
  index: "index",
  radicand: "radicand",
  upper: "upper limit",
  lower: "lower limit",
  value: "value",
  condition: "condition",
  equation: "equation",
};

/** How a character sounds on its own: "cap X", "plus", "7". */
function speakChar(value: string): string {
  if (symbolNames[value]) return symbolNames[value];
  if (/^[A-Z]$/.test(value)) return `cap ${value}`;
  return value;
}

function speakBead(bead: Bead): string {
  if (bead.type === "char") return speakChar(String(bead.properties.value));
  return beadNames[bead.type] ?? bead.type;
}

/** The name of the slot a path step enters: "numerator", "row 1 column 2". */
function speakSlot(step: PathStep): string {
  if ("row" in step) return `row ${step.row + 1} column ${step.col + 1}`;
  const name = slotNames[step.slot] ?? step.slot;
  if ("item" in step) {
    const item = step.array === "cases" ? "case" : "line";
    return `${item} ${step.item + 1}, ${name}`;
  }
  return name;
}

function beadAt(state: InputState, path: readonly PathStep[], index: number) {
  return strandAt(state.root, path)[index];
}

function isEmptyAt(state: InputState, position: Position): boolean {
  return strandAt(state.root, position.path).length === 0;
}

/** Where the caret is now, relative to where it was. */
function speakMove(before: InputState, after: InputState): string {
  const from = before.selection.head;
  const to = after.selection.head;
  const parts: string[] = [];
  if (samePath(from.path, to.path)) {
    if (from.gap === to.gap) return to.gap === 0 ? "start" : "end";
    const crossed = beadAt(after, to.path, Math.min(from.gap, to.gap));
    if (Math.abs(from.gap - to.gap) === 1 && crossed) {
      parts.push(speakBead(crossed));
    }
  } else if (to.path.length > from.path.length) {
    // Into a bead.
    const step = to.path[to.path.length - 1]!;
    const bead = beadAt(after, to.path.slice(0, -1), step.bead)!;
    parts.push(speakBead(bead), speakSlot(step));
  } else if (to.path.length < from.path.length) {
    // Out of a bead.
    const step = from.path[to.path.length]!;
    const bead = beadAt(after, to.path, step.bead);
    parts.push(`out of ${bead ? speakBead(bead) : "structure"}`);
  } else {
    // Into another slot of the same bead.
    parts.push(speakSlot(to.path[to.path.length - 1]!));
  }
  if (isEmptyAt(after, to)) parts.push("empty");
  return parts.join(", ");
}

/**
 * A rough announcement for the edit from `before` to `after`, made by the key
 * press: `key` is as in `KeyboardEvent.key`, or "paste", "cut" or "copy".
 */
export function standInAnnouncement(
  before: InputState,
  after: InputState,
  press: { key: string; shift: boolean; ctrlOrMeta: boolean },
): string {
  const { key, shift, ctrlOrMeta } = press;
  const selected =
    !samePath(after.selection.anchor.path, after.selection.head.path) ||
    after.selection.anchor.gap !== after.selection.head.gap;

  if (ctrlOrMeta && key.toLowerCase() === "z") return shift ? "redo" : "undo";
  if (ctrlOrMeta && key.toLowerCase() === "y") return "redo";
  if (ctrlOrMeta && key.toLowerCase() === "a") return "all selected";
  if (key === "copy") return "copied";
  if (key === "cut") return "cut";
  if (key === "paste") return "pasted";

  if (before.root === after.root) {
    const move = speakMove(before, after);
    return selected ? `${move}, selected` : move;
  }

  if (key === "Backspace" || key === "Delete") {
    const from = before.selection.head;
    const index = key === "Backspace" ? from.gap - 1 : from.gap;
    const gone = beadAt(before, from.path, index);
    return gone ? `deleted ${speakBead(gone)}` : "deleted";
  }

  // A key that made a structure and moved into it, like "/" or "^", is
  // announced by where the caret went, not by the key.
  if (after.selection.head.path.length > before.selection.head.path.length) {
    return speakMove(before, after);
  }
  return key.length === 1 ? speakChar(key) : key;
}
