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

/** What a Nemeth writer can say about a slot it writes. */
export interface NemethSlotOptions {
  /**
   * Whether the slot ends where the next row of a grid with no closing brace
   * starts, so that a grid at the end of the slot needs one.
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
 * Defines a piece of Nemeth, with the parselets that read a construct into
 * beads and the writers that write its beads back, and returns the piece's
 * factory. Call the factory to make the piece, even when it takes no options.
 *
 * Parselets read braille cells, each a token whose `value` is Braille ASCII.
 * Writers return a list of {@link NemethPart}s: Braille ASCII cells, and what
 * `write` returns for the bead's slots. They leave out everything that depends
 * on what's around the bead, such as the return to the baseline after a
 * script, which the format adds.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import {
 *   defaultNemeth,
 *   defineNemethPiece,
 *   nemeth,
 *   parseNemethSlot,
 * } from "@bamboo-math/nemeth";
 * import { take } from "@bamboo-math/braille";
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
 * Defines a piece of Nemeth made of other pieces, in the order they're listed.
 * Its options have one key per piece: `false` leaves that piece out, and
 * anything else is passed to the piece's factory.
 */
export const defineNemethPreset = nemethFormat.definePreset;

/**
 * Defines a Nemeth writer for the beads of one bead type, so that the bead's
 * properties and the slots it writes are checked against the type.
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
