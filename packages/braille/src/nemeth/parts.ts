import { toUnicodeBraille } from "../shared/cells.js";

// What Nemeth writers return, and how it becomes text. Much of Nemeth depends
// on everything around a symbol: which level it's at, how deep it's nested,
// and whether it starts a line. So writers say only what they write, as parts,
// and the text is worked out from the whole tree of them at the end.

/**
 * A `NemethLevel` says how far above or below the main line of the math
 * something stands in Nemeth braille. The main line is `""`, a superscript is
 * `"^"`, and a subscript is `";"`. They add up, so `"^^"` is a superscript on a
 * superscript.
 *
 * Nemeth marks each change of level with cells, and the format works those out
 * for you. No function you can call takes or returns a `NemethLevel`, so you're
 * unlikely to need it.
 */
export type NemethLevel = string;

/**
 * A `NemethMark` stands for a piece of Nemeth braille whose exact cells depend
 * on what's around it. For example, a fraction gets extra cells when there's
 * another fraction inside it. You only need marks if you're writing notation of
 * your own with {@link defineNemethPiece}, and even then, plain cells are often
 * enough.
 *
 * Say what you want with `kind`, and the format works out the cells. Where a
 * mark has `cells`, they're in Braille ASCII, which spells each braille cell as
 * a keyboard character. Numerators, limits and other math inside a mark are
 * what `write` returned for them.
 *
 * - `number`: digits, with at most one decimal point, such as `"12.5"`. The
 *   sign that starts a number is added where it's needed. Set `apart` to `true`
 *   if it follows a letter and isn't its subscript, since x₁ is written `x1`.
 * - `point`: a decimal point with no digit after it.
 * - `comparison`: a sign such as = or <, with its spaces.
 * - `ellipsis`: the three dots of 1, …, n, with their spaces.
 * - `comma`: a comma, and a space if something follows it. Set `inList` to
 *   `true` between the items of a list in brackets, where numbers don't need
 *   the sign that starts them.
 * - `space`: the space after a function's name. It's left out if nothing
 *   follows.
 * - `separator`: cells between two parts of a row, such as a value and its
 *   condition.
 * - `break`: keeps what's before it and after it from being read as one symbol.
 * - `scripts`: a subscript, a superscript or both, on what comes before.
 *   `short` leaves out the cell that starts a subscript, as in x₁. The format
 *   sets it for ordinary subscripts, so pass `false`.
 * - `modified`: a sign with something directly under it, over it or both, such
 *   as the limits of a sum.
 * - `fraction`: a numerator and a denominator. `mixed` is for the fraction of a
 *   mixed number, such as 2½.
 * - `radical`: a root, with its index if it has one.
 * - `rows`: the rows of a matrix or something like it, each between the cells
 *   `open` and `close`. `closed` says which rows get their closing cells:
 *   `"each"`, only the `"last"`, or `"none"`. With `"none"`, the last row still
 *   gets them if more math follows.
 * - `raw`: text to keep exactly as it is.
 * - `empty`: the sign for a place with nothing in it.
 */
export type NemethMark =
  /** A numeral. `apart` keeps it from being a subscript of what's before. */
  | { kind: "number"; cells: string; apart: boolean }
  /** A decimal point with no digit after it. */
  | { kind: "point" }
  | { kind: "comparison"; cells: string }
  | { kind: "ellipsis" }
  /** A comma. `inList` says whether it separates items between brackets. */
  | { kind: "comma"; inList: boolean }
  /** The space after a function's name, if something follows it. */
  | { kind: "space" }
  /** What's between two parts of a row. Its space returns to the baseline. */
  | { kind: "separator"; cells: string }
  /** Keeps what's before from running together with what's after. */
  | { kind: "break" }
  /**
   * Scripts on what's before them. `short` leaves out the subscript indicator,
   * as for the numeral in x₁, if they're on the baseline.
   */
  | {
      kind: "scripts";
      sub: NemethText | undefined;
      sup: NemethText | undefined;
      short: boolean;
    }
  /** A sign with limits directly under and over it. */
  | {
      kind: "modified";
      sign: NemethText;
      lower: NemethText | undefined;
      upper: NemethText | undefined;
    }
  | {
      kind: "fraction";
      numerator: NemethText;
      denominator: NemethText;
      /** Whether it's the fraction of a mixed number. */
      mixed: boolean;
    }
  | {
      kind: "radical";
      index: NemethText | undefined;
      radicand: NemethText;
    }
  /**
   * Rows of a grid, each between `open` and `close`, with a space between
   * rows and between a row's cells. Rows may have no closing cells: `closed`
   * says whether the last one gets them anyway, as it does in a script.
   */
  | {
      kind: "rows";
      rows: readonly (readonly NemethText[])[];
      open: string;
      close: string;
      closed: "each" | "last" | "none";
    }
  /** Text to keep exactly as it is. */
  | { kind: "raw"; text: string }
  /** The sign for an empty slot. */
  | { kind: "empty" };

/**
 * A `NemethPart` is one item in the list you return when you write your own
 * notation as Nemeth braille, with {@link defineNemethPiece}.
 *
 * Most are plain strings of braille cells, in Braille ASCII, which spells each
 * cell as a keyboard character, such as `"?"` for ⠹. The rest are
 * {@link NemethMark}s, for things whose cells depend on what's around them,
 * such as numbers and fractions.
 */
export type NemethPart = string | NemethMark;

/**
 * A `NemethText` is a stretch of Nemeth braille that isn't finished yet, as a
 * list of {@link NemethPart}s. When you write your own notation with
 * {@link defineNemethPiece}, it's what your writer returns, and what `write`
 * gives you for the math inside. Since it's a list, spread it into yours:
 * `['"', ...write("body"), "<:]"]`.
 *
 * It stays a list until the whole expression is written, because in Nemeth the
 * cells for one thing can depend on everything around it.
 */
export type NemethText = readonly NemethPart[];

/**
 * How deep simple fractions are inside a fraction, which says how many
 * capital indicators go before its own indicators. Those in scripts don't
 * count.
 */
function complexityOf(text: NemethText): number {
  let deepest = 0;
  for (const part of text) {
    if (typeof part === "string") continue;
    let inside: readonly (NemethText | undefined)[] = [];
    if (part.kind === "fraction") {
      deepest = Math.max(
        deepest,
        1 + complexityOf([...part.numerator, ...part.denominator]),
      );
    } else if (part.kind === "radical") inside = [part.radicand];
    else if (part.kind === "modified") inside = [part.lower, part.upper];
    else if (part.kind === "rows") inside = part.rows.flat();
    for (const slot of inside) {
      if (slot) deepest = Math.max(deepest, complexityOf(slot));
    }
  }
  return deepest;
}

class Writer {
  /** The text so far, in Braille ASCII. */
  out = "";
  /** Where the text has some that's kept as it is. */
  readonly kept: { start: number; text: string }[] = [];
  /** The level the text is at so far. */
  private level: NemethLevel = "";
  /** A space to write if something it applies to follows. */
  private pending:
    | { kind: "comma" | "item" | "comparison" | "name"; level: NemethLevel }
    | undefined;
  /** Whether an item of a list starts here, whose numeral has no indicator. */
  private item = false;
  /** Whether something that opens was just written, so no space goes here. */
  private opened = true;
  /** Whether a level indicator was just written. */
  private indicated = false;
  /** Whether a decimal point was just written. */
  private point = false;
  /** Whether a minus sign was just written. */
  private minus = false;
  /** How many radicals the text is inside. */
  private radicals = 0;

  text(text: NemethText, level: NemethLevel): void {
    for (const part of text) {
      if (typeof part === "string") {
        this.put(part, level, part.endsWith(")"));
        if (part.endsWith("(")) this.opened = true;
      } else this.mark(part, level);
    }
  }

  private space(): void {
    if (!this.out.endsWith(" ")) this.out += " ";
  }

  /**
   * Writes what has to come before `next` at `level`. `closing` says whether
   * it closes something, so that it isn't what a function is of.
   */
  private prepare(level: NemethLevel, next = "", closing = false): void {
    const { pending } = this;
    this.pending = undefined;
    this.item = pending?.kind === "item" || (this.item && this.minus);
    this.minus = false;
    if (pending?.kind === "comma" || pending?.kind === "item") {
      this.space();
      this.level = "";
    } else if (pending?.kind === "comparison") {
      if (!/^(\)|,$)/.test(next)) this.space();
    } else if (pending && !closing && pending.level === level) {
      // This space keeps the level of what's before it, scripts aside.
      this.space();
      this.level = level;
    }
    this.indicated = this.level !== level;
    if (this.indicated) this.out += level || '"';
    else if (this.point && !/^[\d ]/.test(next) && !this.out.endsWith(" ")) {
      this.out += level || '"';
    }
    this.level = level;
    this.point = false;
    this.opened = false;
  }

  private put(cells: string, level: NemethLevel, closing = false): void {
    this.prepare(level, cells, closing);
    this.minus = cells === "-";
    this.out += cells;
  }

  /** An indicator that opens something. */
  private open(cells: string, level: NemethLevel, closing = false): void {
    this.put(cells, level, closing);
    this.opened = true;
  }

  private mark(part: NemethMark, level: NemethLevel): void {
    switch (part.kind) {
      case "number": {
        this.prepare(level, part.cells);
        if (/(^|[ ]|@,\()-?$/.test(this.out)) {
          if (!this.item) this.out += "#";
        } else if (part.apart && level === "" && !this.indicated)
          this.out += '"';
        this.out += part.cells;
        return;
      }
      case "point":
        this.put(".", level);
        this.point = true;
        return;
      case "comma":
        if (level !== "") return this.put("[", level);
        // It returns to the baseline by itself.
        this.level = "";
        this.put(",", level, true);
        this.pending = { kind: part.inList ? "item" : "comma", level };
        return;
      case "comparison":
      case "ellipsis": {
        this.pending = undefined;
        if (!this.opened) {
          this.space();
          // The space before a comparison sign returns to the baseline.
          if (part.kind === "comparison") this.level = "";
        }
        this.put(part.kind === "comparison" ? part.cells : "'''", level);
        this.pending = { kind: "comparison", level };
        return;
      }
      case "space":
        this.pending ??= { kind: "name", level };
        return;
      case "separator":
        // Otherwise, a name or sign before it would take its space.
        if (this.pending && part.cells === " ") this.out += '"';
        this.pending = undefined;
        this.level = "";
        this.point = false;
        this.out += part.cells;
        return;
      case "break":
        // Returning to the level is enough to keep two things apart.
        this.prepare(level);
        if (!this.indicated) this.out += level || '"';
        this.indicated = true;
        return;
      case "scripts":
        return this.scripts(part, level);
      case "modified":
        // Above or below the baseline, the indicator before a modified
        // expression would be the one that returns to the baseline.
        this.put(level === "" ? '"' : "", level);
        this.text(part.sign, level);
        if (part.lower) {
          this.open("%", level, true);
          this.text(part.lower, level);
        }
        if (part.upper) {
          this.open("<", level, true);
          this.text(part.upper, level);
        }
        this.put("]", level, true);
        return;
      case "fraction": {
        const prefix = part.mixed ? "_" : ",".repeat(complexityOf([part]) - 1);
        this.open(`${prefix}?`, level);
        this.text(part.numerator, level);
        this.put(`${part.mixed ? "" : prefix}/`, level, true);
        this.text(part.denominator, level);
        this.put(`${prefix}#`, level, true);
        return;
      }
      case "radical": {
        const prefix = ".".repeat(this.radicals);
        if (part.index) {
          this.open(`${prefix}<`, level);
          this.text(part.index, level);
        }
        this.open(`${prefix}>`, level, part.index !== undefined);
        this.radicals++;
        this.text(part.radicand, level);
        this.radicals--;
        this.put(`${prefix}]`, level, true);
        return;
      }
      case "rows":
        return this.rows(part, level);
      case "raw":
        this.prepare(level);
        this.kept.push({ start: this.out.length, text: part.text });
        this.out += part.text;
        return;
      case "empty":
        return this.put("=", level);
    }
  }

  private scripts(
    { sub, sup, short }: NemethMark & { kind: "scripts" },
    level: NemethLevel,
  ): void {
    if (sub) {
      if (short && level === "" && this.level === "") {
        for (const part of sub) {
          if (typeof part === "object" && part.kind === "number") {
            this.out += part.cells;
          }
        }
      } else this.text(sub, `${level};`);
    }
    if (sup) this.text(sup, `${level}^`);
  }

  private rows(part: NemethMark & { kind: "rows" }, level: NemethLevel): void {
    part.rows.forEach((cells, row) => {
      if (row > 0) {
        this.pending = undefined;
        this.space();
        this.level = "";
      }
      this.open(part.open, row === 0 ? level : "");
      // The spaces return to the baseline, so a grid is always on its own.
      this.level = "";
      cells.forEach((cell, col) => {
        if (col > 0) {
          this.mark({ kind: "separator", cells: " " }, "");
          this.opened = true;
        }
        this.text(cell, "");
      });
      const last = row === part.rows.length - 1;
      const ends = part.closed === "last" || level !== "";
      if (part.closed === "each" || (ends && last)) {
        this.put(part.close, "", true);
      }
    });
    this.level = level;
  }
}

/** The finished text of parts, as Unicode braille. */
export function textOf(text: NemethText): string {
  // An empty field is empty, unlike an empty slot.
  const [only] = text;
  if (text.length === 1 && typeof only === "object" && only.kind === "empty") {
    return "";
  }
  const writer = new Writer();
  writer.text(text, "");
  let result = "";
  let end = 0;
  for (const { start, text: kept } of writer.kept) {
    result += toUnicodeBraille(writer.out.slice(end, start)) + kept;
    end = start + kept.length;
  }
  return result + toUnicodeBraille(writer.out.slice(end));
}
