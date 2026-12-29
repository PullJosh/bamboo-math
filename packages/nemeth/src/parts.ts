import { toUnicodeBraille } from "@bamboo-math/braille";

// What Nemeth writers return, and how it becomes text. Much of Nemeth depends
// on everything around a symbol: which level it's at, how deep it's nested,
// and whether it starts a line. So writers say only what they write, as parts,
// and the text is worked out from the whole tree of them at the end.

/** The level of a script, as a path from the baseline: `^`, `;`, `^^` and so on. */
export type Level = string;

/** Part of what a Nemeth writer returns, besides plain cells. */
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

/** Part of what a Nemeth writer returns: Braille ASCII cells, or a mark. */
export type NemethPart = string | NemethMark;

/** What a Nemeth writer returns, and what its `write` returns for a slot. */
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
  private level: Level = "";
  /** A space to write if something it applies to follows. */
  private pending:
    | { kind: "comma" | "item" | "comparison" | "name"; level: Level }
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

  text(text: NemethText, level: Level): void {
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
  private prepare(level: Level, next = "", closing = false): void {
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

  private put(cells: string, level: Level, closing = false): void {
    this.prepare(level, cells, closing);
    this.minus = cells === "-";
    this.out += cells;
  }

  /** An indicator that opens something. */
  private open(cells: string, level: Level, closing = false): void {
    this.put(cells, level, closing);
    this.opened = true;
  }

  private mark(part: NemethMark, level: Level): void {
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
    level: Level,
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

  private rows(part: NemethMark & { kind: "rows" }, level: Level): void {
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
