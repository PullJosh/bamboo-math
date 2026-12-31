import {
  toBrailleAscii,
  tokenizeBraille,
  toUnicodeBraille,
} from "@bamboo-math/braille";
import {
  defineFormat,
  type Bead,
  type FormatNames,
  type Strand,
  type WrittenBead,
} from "@bamboo-math/strands";
import { textOf, type NemethPart, type NemethText } from "./parts.js";
import { comparisons, letters, plainSymbols } from "./table.js";

/**
 * These are the options you can pass when you write part of a structure as
 * Nemeth braille. A writer made with {@link defineNemethWriter} gets a `write`
 * function for the math inside its structure, and they're that function's
 * second argument. Most writers don't need any.
 */
export interface NemethSlotOptions {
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

/** Nemeth as a flat format, before it's given its pieces. */
export const nemethFormat = defineFormat("nemeth", {
  tokenize: tokenizeBraille,
  join,
  contents: (slots): NemethText =>
    slots.length === 1
      ? slots[0]!
      : [
          "(",
          ...slots.flatMap((slot, i) => (i ? [...separator, ...slot] : slot)),
          ")",
        ],
  unread: (text): NemethText => [{ kind: "raw", text }],
  text: textOf,
  respell: toUnicodeBraille,
  otherSpelling: { name: "Braille ASCII", spell: toBrailleAscii },
});

const separator: NemethText = [{ kind: "comma", inList: true }];

/**
 * Teaches the Nemeth braille format a new kind of notation. Use it when you've
 * made a type of math structure of your own, such as a bar over an expression,
 * and want it to work in braille. The notation Bamboo has built in is already
 * covered by {@link defaultNemeth}.
 *
 * Give it a name and a function that returns what the piece adds:
 *
 * - `parselets` are the rules that turn braille into your structure.
 * - `writers` turn your structure back into braille, with one function for each
 *   bead type. A bead is one item in a line of typed math, such as a character
 *   or a whole fraction, and its type is what kind of item it is.
 *
 * You get back a function that makes the piece. Call it, even if it takes no
 * options, and give the result to {@link nemeth}.
 *
 * Both halves work in Braille ASCII, which spells each braille cell as a
 * keyboard character, such as `?` for ⠹. A rule looks for cells with helpers
 * such as `take`, and reads the math inside with {@link parseNemethSlot}. A
 * writer returns a list of {@link NemethPart}s: cells, along with whatever
 * `write` returns for the math inside. Leave out anything that depends on
 * what's around your structure, such as the cell that ends a superscript. The
 * format adds it.
 *
 * @example
 * ```ts
 * import { take } from "@bamboo-math/braille";
 * import {
 *   defaultNemeth,
 *   defineNemethPiece,
 *   nemeth,
 *   parseNemethSlot,
 * } from "@bamboo-math/nemeth";
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import { bead, defineBeadType, row, slot } from "@bamboo-math/strands";
 *
 * const overline = defineBeadType({
 *   name: "overline",
 *   layout: row(slot("body")),
 * });
 *
 * // A bar over more than one symbol is `"x+1<:]`.
 * const overlineNemeth = defineNemethPiece("overline", () => ({
 *   parselets: [
 *     defineLeafParselet({
 *       parse(reader) {
 *         if (!take(reader, '"')) return undefined;
 *         const body = parseNemethSlot(reader);
 *         if (!take(reader, "<:]")) return undefined;
 *         return [bead(overline, {}, { body })];
 *       },
 *     }),
 *   ],
 *   writers: { overline: (_, write) => ['"', ...write("body"), "<:]"] },
 * }));
 *
 * const format = nemeth([defaultNemeth(), overlineNemeth()]);
 * const { result } = format.read('"x+1<:]');
 * ```
 */
export const defineNemethPiece = nemethFormat.definePiece;

/**
 * Bundles several kinds of Nemeth braille notation into one, so people can add
 * them all at once and turn off the ones they don't want. {@link defaultNemeth}
 * is made this way. Use it if you share a set of notation of your own.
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
 *   defineNemethPreset,
 *   fractionsNemeth,
 *   nemeth,
 *   scriptsNemeth,
 *   symbolsNemeth,
 * } from "@bamboo-math/nemeth";
 *
 * const basics = defineNemethPreset("basics", [
 *   symbolsNemeth,
 *   fractionsNemeth,
 *   scriptsNemeth,
 * ]);
 *
 * const everything = nemeth([basics()]);
 * const noFractions = nemeth([basics({ fractions: false })]);
 * ```
 */
export const defineNemethPreset = nemethFormat.definePreset;

/**
 * Helps TypeScript check a function that writes one kind of math structure as
 * Nemeth braille. The function works the same without it, but with it a
 * misspelled property or slot is a type error. A slot is a place inside a
 * structure that holds more math, such as a numerator.
 *
 * Pass the bead type, which says what kind of structure it is, and your
 * function. Your function gets the bead to write and a `write` function that
 * writes one of its slots, and returns a list of {@link NemethPart}s. Put the
 * result in the `writers` of {@link defineNemethPiece}, under the bead type's
 * name.
 *
 * @example
 * ```ts
 * import { defineNemethPiece, defineNemethWriter } from "@bamboo-math/nemeth";
 * import { defineBeadType, row, slot } from "@bamboo-math/strands";
 *
 * const overline = defineBeadType({
 *   name: "overline",
 *   layout: row(slot("body")),
 * });
 *
 * const overlineNemeth = defineNemethPiece("overline", () => ({
 *   writers: {
 *     overline: defineNemethWriter(overline, (_, write) => [
 *       '"',
 *       ...write("body"), // write("boddy") would be a type error
 *       "<:]",
 *     ]),
 *   },
 * }));
 * ```
 */
export const defineNemethWriter = nemethFormat.defineWriter;

const charOf = (bead: Bead | undefined) =>
  bead?.type === "char" ? (bead.properties.value as string) : undefined;

const isDigit = (bead: Bead | undefined) => /^\d$/.test(charOf(bead) ?? "");

const isDigits = (strand: Strand | null | undefined) =>
  !!strand?.length && strand.every(isDigit);

/** Whether a slot is one numeral, such as `12` or `1.5`. */
const isNumeral = (strand: Strand | null | undefined) =>
  /^(\d+(\.\d+)?|\.\d+)$/.test(
    (strand ?? []).map((bead) => charOf(bead) ?? " ").join(""),
  );

/** The name that starts at `index`, of a function or a symbol, longest first. */
export function nameAt(
  letterAt: (index: number) => string | undefined,
  { functions, symbols }: FormatNames,
): { name: string; isFunction: boolean } | undefined {
  const starts = (name: string) =>
    [...name].every((letter, i) => letterAt(i) === letter);
  const longest = (names: readonly string[]) =>
    names
      .filter((name) => /^[A-Za-z]{2,}$/.test(name) && starts(name))
      .reduce((a, b) => (b.length > a.length ? b : a), "");
  const [symbol, name] = [longest(symbols), longest(functions)];
  if (symbol === "" && name === "") return undefined;
  return symbol.length >= name.length
    ? { name: symbol, isFunction: false }
    : { name, isFunction: true };
}

/** Whether a strand has a sign of comparison or other punctuation in it. */
const isSplit = (strand: Strand): boolean =>
  strand.some((bead) => {
    const value = charOf(bead);
    if (value !== undefined) {
      return comparisons.cellsOf(value) !== undefined || /[;:?]/.test(value);
    }
    return isSplit(
      Object.values(bead.slots).flatMap((contents) =>
        ((contents ?? []) as object[])
          .flat()
          .flatMap((item) =>
            "type" in item ? [item as Bead] : Object.values(item).flat(),
          ),
      ) as Strand,
    );
  });

/**
 * The indexes of the commas that separate the items of an enclosed list, as
 * the code calls one: items between brackets, with no sign of comparison.
 */
function listCommas(strand: Strand): Set<number> {
  const inLists = new Set<number>();
  const open: { start: number; commas: number[] }[] = [];
  strand.forEach((bead, i) => {
    const value = charOf(bead) ?? "";
    if (/^[([{⟨]$/.test(value)) open.push({ start: i, commas: [] });
    else if (value === ",") open.at(-1)?.commas.push(i);
    else if (/^[)\]}⟩]$/.test(value)) {
      const list = open.pop();
      if (list?.commas.length && !isSplit(strand.slice(list.start, i))) {
        for (const index of list.commas) inLists.add(index);
      }
    }
  });
  return inLists;
}

/** The beads whose signs can have limits as scripts. */
const operators = new Set(["sum", "product", "integral", "limit"]);

/**
 * Joins written beads, adding what depends on their neighbors: which digits
 * are one numeral, the spaces after function names, and what keeps two symbols
 * from being read as another.
 */
function join(
  beads: readonly WrittenBead<NemethText>[],
  { names, slot }: { names: FormatNames; slot: NemethSlotOptions | undefined },
): NemethText {
  if (beads.length === 0) return [{ kind: "empty" }];
  const parts: NemethPart[] = [];
  const at = (i: number) => beads[i]?.bead;
  const inLists = listCommas(beads.map(({ bead }) => bead));
  /**
   * What a numeral right after would be to what's been written: a subscript,
   * as it is to a letter, or nothing.
   */
  let takesNumeral = false;
  /** Whether scripts right after would join ones that are there. */
  let hasScripts = false;
  /** The cells of the char just before, if it was written with only those. */
  let plain: string | undefined;
  /** Whether what was written ends in a function's name and its scripts. */
  let afterName = false;

  for (let i = 0; i < beads.length; i++) {
    const { bead, written } = beads[i]!;
    const value = charOf(bead);
    const before: {
      takesNumeral: boolean;
      hasScripts: boolean;
      plain: string | undefined;
      afterName: boolean;
    } = { takesNumeral, hasScripts, plain, afterName };
    takesNumeral = hasScripts = afterName = false;
    plain = undefined;

    if (bead.type === "subsup") {
      if (before.hasScripts) parts.push({ kind: "break" });
      const slots = bead.slots as Record<string, Strand | null>;
      const short = before.takesNumeral && isNumeral(slots.sub);
      parts.push(
        ...written.map((part) =>
          typeof part === "object" && part.kind === "scripts"
            ? { ...part, short }
            : part,
        ),
      );
      hasScripts = true;
      // A numeral after a short subscript would be more of it.
      takesNumeral = short && !slots.sup;
      afterName = before.afterName;
      if (afterName) parts.push({ kind: "space" });
      continue;
    }

    const name =
      value !== undefined && nameAt((offset) => charOf(at(i + offset)), names);
    if (name) {
      for (const letter of name.name) parts.push(letters.cellsOf(letter)!);
      i += name.name.length - 1;
      takesNumeral = true;
      afterName = name.isFunction;
      if (afterName && at(i + 1)?.type !== "subsup") {
        parts.push({ kind: "space" });
      }
      continue;
    }

    if (isDigit(bead) || (value === "." && isDigit(at(i + 1)))) {
      let digits = "";
      let dots = 0;
      for (; i < beads.length; i++) {
        const next = charOf(at(i));
        if (next === "." && isDigit(at(i + 1)) && dots === 0) dots++;
        else if (!isDigit(at(i))) break;
        digits += next;
      }
      i--;
      parts.push({ kind: "number", cells: digits, apart: before.takesNumeral });
      continue;
    }

    if (value === "," && inLists.has(i)) {
      parts.push({ kind: "comma", inList: true });
      continue;
    }

    if (value !== undefined) {
      const [only] = written;
      if (written.length === 1 && typeof only === "string") {
        const clashes =
          before.plain !== undefined &&
          plainSymbols.some((table) => table.runTogether(before.plain!, only));
        if (clashes) parts.push({ kind: "break" });
        plain = only;
      }
      const prime = value === "′" || value === "'";
      takesNumeral =
        letters.cellsOf(value) !== undefined || (prime && before.takesNumeral);
      parts.push(...written);
      continue;
    }

    if (
      bead.type === "fraction" &&
      isDigit(at(i - 1)) &&
      isDigits(bead.slots.numerator as Strand) &&
      isDigits(bead.slots.denominator as Strand)
    ) {
      parts.push(
        ...written.map((part) =>
          typeof part === "object" && part.kind === "fraction"
            ? { ...part, mixed: true }
            : part,
        ),
      );
      continue;
    }

    if (operators.has(bead.type)) {
      hasScripts = true;
      takesNumeral = Object.values(bead.slots).every((limit) => limit === null);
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
