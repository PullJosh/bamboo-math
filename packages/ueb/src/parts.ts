import { toUnicodeBraille } from "@bamboo-math/braille";
import { numberCells, spacedSigns } from "./table.js";

/**
 * A `UebMark` stands for a piece of Unified English Braille (UEB) whose exact
 * cells depend on what's around it. For example, a superscript of more than one
 * symbol needs extra cells to show where it ends. You only need marks if you're
 * writing notation of your own with {@link defineUebPiece}, and even then,
 * plain cells are often enough.
 *
 * Say what you want with `kind`, and the format works out the cells. Where a
 * mark has cells of its own, they're in Braille ASCII, which spells each
 * braille cell as a keyboard character. Numerators, limits and other math
 * inside a mark are what `write` returned for them.
 *
 * - `symbol`: the cells of one symbol. Use this instead of a plain string for
 *   something that counts as one symbol, so that a superscript made of only
 *   that gets no grouping cells.
 * - `number`: digits and decimal points, such as `"12.5"`, as ordinary digits.
 *   The format turns them into cells.
 * - `comma`: a comma, and a space if something follows it. In a superscript or
 *   other script that has grouping cells, there's no space.
 * - `name`: the letters of a name such as `sin`, with a space where a letter is
 *   right beside them.
 * - `script`: something written after an `indicator`, such as `"9"` for a
 *   superscript or `"5"` for a subscript. If `contents` is more than one symbol
 *   or number, grouping cells go around it.
 * - `fraction`: a numerator and a denominator. If both are numbers, they're
 *   written in UEB's shorter form.
 * - `radical`: a root, with its index if it has one.
 * - `separator`: cells between two parts of a row, such as a value and its
 *   condition.
 * - `rows`: the rows of a matrix or something like it, each between the cells
 *   `open` and `close`. `closed` says which rows get their closing cells:
 *   `"each"`, only the `"last"`, or `"none"`. With `"none"`, the last row still
 *   gets them if more math follows.
 * - `break`: keeps what's before it and after it from being read as one symbol.
 * - `raw`: text to keep exactly as it is.
 * - `empty`: the sign for a place with nothing in it.
 */
export type UebMark =
  /** One symbol, which is an item by itself, so no brackets go around it. */
  | { kind: "symbol"; cells: string }
  /** Digits and decimal points, which are all one number. */
  | { kind: "number"; digits: string }
  | { kind: "comma" }
  /** The letters of a name, with a space where a letter is beside them. */
  | { kind: "name"; letters: string }
  /** An indicator, and one item it applies to, such as a superscript. */
  | { kind: "script"; indicator: string; contents: UebText }
  | { kind: "fraction"; numerator: UebText; denominator: UebText }
  | { kind: "radical"; index: UebText | undefined; radicand: UebText }
  /** What's between two parts of a row. */
  | { kind: "separator"; cells: string }
  /**
   * Rows on one line, each a list of cells with spaces between them. `closed`
   * says which rows have a closing bracket.
   */
  | {
      kind: "rows";
      rows: readonly (readonly UebText[])[];
      open: string;
      close: string;
      closed: "each" | "last" | "none";
    }
  /** Keeps what's before and after it from being read as one thing. */
  | { kind: "break" }
  /** Text that's kept as it is, whatever is around it. */
  | { kind: "raw"; text: string }
  /** A slot with nothing in it. */
  | { kind: "empty" };

/**
 * A `UebPart` is one item in the list you return when you write your own
 * notation as Unified English Braille (UEB), with {@link defineUebPiece}.
 *
 * Most are plain strings of braille cells, in Braille ASCII, which spells each
 * cell as a keyboard character, such as `"#"` for ⠼. The rest are
 * {@link UebMark}s, for things whose cells depend on what's around them, such
 * as numbers and fractions.
 */
export type UebPart = string | UebMark;

/**
 * A `UebText` is a stretch of Unified English Braille (UEB) that isn't finished
 * yet, as a list of {@link UebPart}s. When you write your own notation with
 * {@link defineUebPiece}, it's what your writer returns, and what `write` gives
 * you for the math inside. Since it's a list, spread it into yours:
 * `["$#d[<", ...write("body"), ">"]`.
 *
 * It stays a list until the whole expression is written, because in UEB the
 * cells for one thing can depend on what's around it.
 */
export type UebText = readonly UebPart[];

const openers = ['"<', ".<", "_<"];
const closers = ['">', ".>", "_>"];

const cellsOf = (part: UebPart | undefined): string =>
  typeof part === "object" && part.kind === "symbol" ? part.cells : "";

/**
 * Whether a text is what the guidelines call an item, so that an indicator
 * applies to all of it without grouping.
 */
function isItem(text: UebText): boolean {
  const [first] = text;
  if (text.length === 1) {
    if (typeof first === "string") return false;
    return /^(symbol|number|fraction|radical|empty)$/.test(first!.kind);
  }
  if (!openers.includes(cellsOf(first))) return false;
  // Brackets that match each other, and not only the ones inside them.
  let open = 0;
  for (let i = 0; i < text.length; i++) {
    const cells = cellsOf(text[i]);
    if (openers.includes(cells)) open++;
    if (closers.includes(cells)) open--;
    if (open === 0) return i === text.length - 1;
  }
  return false;
}

/** A slot that's one number, which a numeric fraction can have. */
const numberOf = (text: UebText): string | undefined => {
  const [only] = text;
  return text.length === 1 && typeof only === "object" && only.kind === "number"
    ? only.digits
    : undefined;
};

/** Writes parts as Braille ASCII, keeping track of what was written before. */
class Writer {
  /** The text so far, in Braille ASCII. */
  out = "";
  /** Where the text has some that's kept as it is. */
  readonly kept: { start: number; text: string }[] = [];
  /** A space that comes only if something it belongs before does. */
  private pending: "comma" | "name" | undefined;
  /** Whether what was just written is a Latin letter. */
  private letter = false;
  /** How many grouping indicators this is inside. */
  private groups = 0;
  /** Whether a space here would end part of a row. */
  private tight = false;
  /** Whether part of a row starts here. */
  private starts = false;

  text(text: UebText): void {
    for (const part of text) this.part(part);
  }

  /** Writes what has to come before `next`, then `next`. */
  private put(next: string, { closing = false } = {}): void {
    const { pending } = this;
    this.pending = undefined;
    if (pending === "comma" && !closing && !this.groups) this.out += " ";
    // Only a small letter could be taken for more of the name.
    if (pending === "name" && /^[a-z]/.test(next)) this.out += " ";
    // In a number, these would be more of it.
    const inNumber = /#[a-j14/]*$/.test(this.out);
    if (inNumber && /^([a-j]|444)/.test(next)) this.out += ";";
    // The space before it would be the sign's, as in print.
    const isSign = spacedSigns.some((cells) => next.startsWith(cells));
    if (this.starts && isSign) this.out += ";";
    this.starts = false;
    this.letter = false;
    this.out += next;
  }

  private part(part: UebPart): void {
    if (typeof part === "string") return this.put(part);
    switch (part.kind) {
      case "symbol":
        this.put(part.cells, { closing: closers.includes(part.cells) });
        this.letter = /^,?[a-z]$/.test(part.cells);
        return;
      case "number":
        return this.put(`#${numberCells(part.digits)}`);
      case "comma":
        this.put("1", { closing: true });
        this.pending = "comma";
        return;
      case "name":
        // In a row, a space would end this part of it.
        if (this.letter && !this.pending) this.out += this.tight ? ";" : " ";
        this.put(part.letters);
        this.pending = "name";
        return;
      case "script":
        this.put(part.indicator, { closing: true });
        this.item(part.contents);
        return;
      case "fraction": {
        const numerator = numberOf(part.numerator);
        const denominator = numberOf(part.denominator);
        if (numerator !== undefined && denominator !== undefined) {
          return this.put(
            `#${numberCells(numerator)}/${numberCells(denominator)}`,
          );
        }
        this.put("(");
        this.slot(part.numerator);
        this.put("./", { closing: true });
        this.slot(part.denominator);
        this.put(")", { closing: true });
        return;
      }
      case "radical":
        this.put("%");
        if (part.index) {
          this.put("9");
          this.item(part.index);
          this.pending = undefined;
        } else if (startsWithScript(part.radicand)) this.out += ";";
        this.slot(part.radicand);
        this.put("+", { closing: true });
        return;
      case "separator": {
        // Otherwise, what's before it would take its space.
        const takesSpace =
          this.pending !== undefined ||
          spacedSigns.some((cells) => this.out.endsWith(cells));
        if (takesSpace && part.cells === " ") this.out += ";";
        this.pending = undefined;
        this.letter = false;
        this.out += part.cells;
        this.starts = part.cells === " ";
        return;
      }
      case "rows":
        return this.rows(part);
      case "break":
        this.out += ";";
        return;
      case "raw":
        this.put("");
        this.kept.push({ start: this.out.length, text: part.text });
        this.out += part.text;
        return;
      case "empty":
        return this.put("$#d:");
    }
  }

  /** Writes a slot inside indicators that say where it ends. */
  private slot(text: UebText): void {
    const { tight } = this;
    this.tight = false;
    this.text(text);
    this.tight = tight;
  }

  /** Writes what an indicator applies to, with grouping if it's needed. */
  private item(text: UebText): void {
    if (isItem(text)) this.text(text);
    else {
      this.put("<");
      this.groups++;
      this.slot(text);
      this.groups--;
      this.put(">", { closing: true });
    }
    this.pending = undefined;
    this.letter = false;
  }

  private rows(part: UebMark & { kind: "rows" }): void {
    const { groups, tight } = this;
    this.groups = 0;
    this.tight = true;
    part.rows.forEach((cells, row) => {
      if (row > 0) {
        this.pending = undefined;
        this.out += " ";
      }
      this.put(part.open);
      cells.forEach((cell, col) => {
        if (col > 0) this.part({ kind: "separator", cells: " " });
        this.text(cell);
      });
      const last = row === part.rows.length - 1;
      if (part.closed === "each" || (part.closed === "last" && last)) {
        this.put(part.close, { closing: true });
      }
    });
    this.groups = groups;
    this.tight = tight;
  }
}

/** Whether a script comes first, which after a radical would be its index. */
function startsWithScript([first]: UebText): boolean {
  return typeof first === "object" && first.kind === "script";
}

/** The finished text of parts, as Unicode braille. */
export function textOf(text: UebText): string {
  // An empty field is empty, unlike an empty slot.
  const [only] = text;
  if (text.length === 1 && typeof only === "object" && only.kind === "empty") {
    return "";
  }
  const writer = new Writer();
  writer.text(text);
  let result = "";
  let end = 0;
  for (const { start, text: kept } of writer.kept) {
    result += toUnicodeBraille(writer.out.slice(end, start)) + kept;
    end = start + kept.length;
  }
  return result + toUnicodeBraille(writer.out.slice(end));
}
