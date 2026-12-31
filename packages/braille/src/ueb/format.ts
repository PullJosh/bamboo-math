import { toBrailleAscii, toUnicodeBraille } from "../shared/cells.js";
import { tokenizeBraille } from "../shared/tokens.js";
import {
  defineFormat,
  type Bead,
  type FormatNames,
  type WrittenBead,
} from "@bamboo-math/strands";
import { textOf, type UebPart, type UebText } from "./parts.js";
import { symbols } from "./table.js";

/**
 * These are the options you can pass when you write part of a structure as
 * Unified English Braille (UEB). A writer made with {@link defineUebWriter}
 * gets a `write` function for the math inside its structure, and they're that
 * function's second argument. Most writers don't need any.
 */
export interface UebSlotOptions {
  /**
   * Set this to `true` for math that can come right before the next entry or
   * row of something, as an entry of a matrix does.
   *
   * A system of equations or a piecewise function starts each row with a large
   * brace, and usually has no closing one. At the end of a row of something
   * else, it needs the closing brace, or the next row would look like more of
   * it. This adds it. Defaults to `false`.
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
 * Teaches the Unified English Braille (UEB) format a new kind of notation. Use
 * it when you've made a type of math structure of your own, such as a box
 * around an expression, and want it to work in braille. The notation Bamboo has
 * built in is already covered by {@link defaultUeb}.
 *
 * Give it a name and a function that returns what the piece adds:
 *
 * - `parselets` are the rules that turn braille into your structure.
 * - `writers` turn your structure back into braille, with one function for each
 *   bead type. A bead is one item in a line of typed math, such as a character
 *   or a whole fraction, and its type is what kind of item it is.
 *
 * You get back a function that makes the piece. Call it, even if it takes no
 * options, and give the result to {@link ueb}.
 *
 * Both halves work in Braille ASCII, which spells each braille cell as a
 * keyboard character, such as `#` for ⠼. A rule looks for cells with helpers
 * such as `take`, and reads the math inside with {@link parseUebSlot}. A writer
 * returns a list of {@link UebPart}s: cells, along with whatever `write`
 * returns for the math inside. Leave out anything that depends on what's around
 * your structure, such as the cell that keeps a letter apart from a number
 * before it. The format adds it.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import { bead, defineBeadType, row, slot } from "@bamboo-math/strands";
 * import {
 *   defaultUeb,
 *   defineUebPiece,
 *   parseUebSlot,
 *   take,
 *   ueb,
 * } from "@bamboo-math/braille";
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
 * Bundles several kinds of Unified English Braille (UEB) notation into one, so
 * people can add them all at once and turn off the ones they don't want.
 * {@link defaultUeb} is made this way. Use it if you share a set of notation of
 * your own.
 *
 * Give it a name and a list of the functions that make the pieces, without
 * calling them. If two pieces handle the same notation, the one later in the
 * list wins.
 *
 * You get back a function that makes the bundle. Its options have a key for
 * each piece, by the piece's name: `false` leaves that piece out, and an object
 * is passed on to the piece as its options.
 *
 * @example
 * ```ts
 * import {
 *   defineUebPreset,
 *   fractionsUeb,
 *   scriptsUeb,
 *   symbolsUeb,
 *   ueb,
 * } from "@bamboo-math/braille";
 *
 * const basics = defineUebPreset("basics", [
 *   symbolsUeb,
 *   fractionsUeb,
 *   scriptsUeb,
 * ]);
 *
 * const everything = ueb([basics()]);
 * const noScripts = ueb([basics({ scripts: false })]);
 * ```
 */
export const defineUebPreset = uebFormat.definePreset;

/**
 * Helps TypeScript check a function that writes one kind of math structure as
 * Unified English Braille (UEB). The function works the same without it, but
 * with it a misspelled property or slot is a type error. A slot is a place
 * inside a structure that holds more math, such as a numerator.
 *
 * Pass the bead type, which says what kind of structure it is, and your
 * function. Your function gets the bead to write and a `write` function that
 * writes one of its slots, and returns a list of {@link UebPart}s. Put the
 * result in the `writers` of {@link defineUebPiece}, under the bead type's
 * name.
 *
 * @example
 * ```ts
 * import { defineBeadType, row, slot } from "@bamboo-math/strands";
 * import { defineUebPiece, defineUebWriter } from "@bamboo-math/braille";
 *
 * const boxed = defineBeadType({
 *   name: "boxed",
 *   layout: row(slot("body")),
 * });
 *
 * const boxedUeb = defineUebPiece("boxed", () => ({
 *   writers: {
 *     boxed: defineUebWriter(boxed, (_, write) => [
 *       "$#d[<",
 *       ...write("body"), // write("boddy") would be a type error
 *       ">",
 *     ]),
 *   },
 * }));
 * ```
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
