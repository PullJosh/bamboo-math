import {
  toBrailleAscii,
  tokenizeBraille,
  toUnicodeBraille,
} from "@bamboo-math/braille";
import {
  defineFormat,
  type Bead,
  type FormatNames,
  type WrittenBead,
} from "@bamboo-math/strands";
import { textOf, type UebPart, type UebText } from "./parts.js";
import { symbols } from "./table.js";

/** What a UEB writer can say about a slot it writes. */
export interface UebSlotOptions {
  /**
   * Whether the slot ends where the next row of a grid with no closing brace
   * starts, so that a grid at the end of the slot needs one.
   */
  readonly beforeRow?: boolean;
}

/** UEB as a flat format, before it's given its pieces. */
export const uebFormat = defineFormat("ueb", {
  tokenize: tokenizeBraille,
  join,
  contents: (slots): UebText =>
    slots.length === 1
      ? slots[0]!
      : [
          { kind: "symbol", cells: '"<' },
          ...slots.flatMap((slot, i) => (i ? [...separator, ...slot] : slot)),
          { kind: "symbol", cells: '">' },
        ],
  unread: (text): UebText => [{ kind: "raw", text }],
  text: textOf,
  respell: toUnicodeBraille,
  otherSpelling: { name: "Braille ASCII", spell: toBrailleAscii },
});

const separator: UebText = [{ kind: "comma" }];

/**
 * Defines a piece of UEB, with the parselets that read a construct into beads
 * and the writers that write its beads back, and returns the piece's factory.
 * Call the factory to make the piece, even when it takes no options.
 *
 * Parselets read braille cells, each a token whose `value` is Braille ASCII.
 * Writers return a list of {@link UebPart}s: Braille ASCII cells, and what
 * `write` returns for the bead's slots. They leave out everything that depends
 * on what's around the bead, such as the grade 1 indicator between a number
 * and a letter, which the format adds.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import {
 *   defaultUeb,
 *   defineUebPiece,
 *   parseUebSlot,
 *   ueb,
 * } from "@bamboo-math/ueb";
 * import { take } from "@bamboo-math/braille";
 * import { bead, defineBeadType, row, slot } from "@bamboo-math/strands";
 *
 * const boxed = defineBeadType({
 *   name: "boxed",
 *   layout: row(slot("body")),
 * });
 *
 * // A square with something inside it is `$#d[<x"6#a>`.
 * const boxedUeb = defineUebPiece("boxed", () => ({
 *   parselets: [
 *     defineLeafParselet({
 *       parse(reader) {
 *         if (!take(reader, "$#d[<")) return undefined;
 *         const body = parseUebSlot(reader);
 *         if (!take(reader, ">")) return undefined;
 *         return [bead(boxed, {}, { body })];
 *       },
 *     }),
 *   ],
 *   writers: { boxed: (_, write) => ["$#d[<", ...write("body"), ">"] },
 * }));
 *
 * const format = ueb([defaultUeb(), boxedUeb()]);
 * const { result } = format.read('$#d[<x"6#a>');
 * ```
 */
export const defineUebPiece = uebFormat.definePiece;

/**
 * Defines a piece of UEB made of other pieces, in the order they're listed. Its
 * options have one key per piece: `false` leaves that piece out, and anything
 * else is passed to the piece's factory.
 */
export const defineUebPreset = uebFormat.definePreset;

/**
 * Defines a UEB writer for the beads of one bead type, so that the bead's
 * properties and the slots it writes are checked against the type.
 */
export const defineUebWriter = uebFormat.defineWriter;

const charOf = (bead: Bead | undefined) =>
  bead?.type === "char" ? (bead.properties.value as string) : undefined;

const isDigit = (bead: Bead | undefined) => /^\d$/.test(charOf(bead) ?? "");

/** The name that starts at `index`, of a function or a symbol, longest first. */
export function nameAt(
  letterAt: (index: number) => string | undefined,
  { functions, symbols: symbolNames }: FormatNames,
): { name: string; isFunction: boolean } | undefined {
  const starts = (name: string) =>
    [...name].every((letter, i) => letterAt(i) === letter);
  const longest = (names: readonly string[]) =>
    names
      .filter((name) => /^[A-Za-z]{2,}$/.test(name) && starts(name))
      .reduce((a, b) => (b.length > a.length ? b : a), "");
  const [symbol, name] = [longest(symbolNames), longest(functions)];
  if (symbol === "" && name === "") return undefined;
  return symbol.length >= name.length
    ? { name: symbol, isFunction: false }
    : { name, isFunction: true };
}

/** The beads whose limits scripts right after them would be. */
const operators = new Set(["sum", "product", "integral", "limit"]);

/**
 * Joins written beads, adding what depends on their neighbors: which digits
 * are one number, which letters are a name, and what keeps two symbols from
 * being read as another.
 */
function join(
  beads: readonly WrittenBead<UebText>[],
  { names, slot }: { names: FormatNames; slot: UebSlotOptions | undefined },
): UebText {
  if (beads.length === 0) return [{ kind: "empty" }];
  const parts: UebPart[] = [];
  const at = (i: number) => beads[i]?.bead;
  /** The symbols just before, if only those were written. */
  let plain: string[] = [];

  for (let i = 0; i < beads.length; i++) {
    const { bead, written } = beads[i]!;
    const value = charOf(bead);
    const before = plain;
    plain = [];

    const name =
      value !== undefined && nameAt((offset) => charOf(at(i + offset)), names);
    if (name) {
      const { name: letters, isFunction } = name;
      if (isFunction) parts.push({ kind: "name", letters });
      else {
        for (const letter of letters) {
          parts.push({ kind: "symbol", cells: symbols.cellsOf(letter)! });
        }
      }
      i += letters.length - 1;
      continue;
    }

    if (isDigit(bead) || (value === "." && isDigit(at(i + 1)))) {
      let digits = "";
      for (; i < beads.length; i++) {
        const next = charOf(at(i));
        if (!isDigit(at(i)) && !(next === "." && isDigit(at(i + 1)))) break;
        digits += next;
      }
      i--;
      parts.push({ kind: "number", digits });
      continue;
    }

    if (value !== undefined) {
      const cells = symbols.cellsOf(value);
      if (cells !== undefined) {
        const clashes = before.some((earlier, j) =>
          symbols.runTogether(
            earlier,
            [...before.slice(j + 1), cells].join(""),
          ),
        );
        if (clashes) parts.push({ kind: "break" });
        plain = clashes ? [cells] : [...before, cells];
      }
      parts.push(...written);
      continue;
    }

    // Right after other scripts or a sign with limits, these would join them.
    const last = at(i - 1)?.type ?? "";
    if (bead.type === "subsup" && (last === "subsup" || operators.has(last))) {
      parts.push({ kind: "break" });
    }
    const more = i < beads.length - 1 || slot?.beforeRow === true;
    parts.push(
      ...written.map((part) =>
        typeof part === "object" &&
        part.kind === "rows" &&
        part.closed === "none" &&
        more
          ? { ...part, closed: "last" as const }
          : part,
      ),
    );
  }
  return parts;
}
