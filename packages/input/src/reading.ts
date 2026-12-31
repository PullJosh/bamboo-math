import {
  type BeadOf,
  type BeadType,
  type LayoutNode,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import {
  findArray,
  slotStrand,
  type ArrayNamesOf,
  type SlotAddressOf,
  type SlotNamesOf,
} from "./strand-helpers.js";
import type { Grammar, StructsParseResult } from "@bamboo-math/strands";
import type { Context } from "@bamboo-math/structs";
import type { NavigationConfig, ReadingConfig } from "./config.js";
import { beadType, navTree, readingOrder } from "./nav-tree.js";
import type { Verbosity } from "./preferences.js";

// Reading the contents aloud, MathSpeak-style, straight from the beads, with
// the readings that come with their bead types (ADR 0029). Bead readers
// return plain data, words with slot markers, as bead renderers do; the
// engine here fills each slot marker with
// its strand, says "blank" for an empty one, and says the script-level words
// that depend on what's around a bead.

// How much a reading says is the verbosity user preference.
export type { Verbosity };

/**
 * With `"superscript"`, "Superscript" is said before the slot, and "Baseline"
 * when the reading returns to the main line. `"subscript"` works the same way.
 * The exact words depend on what's around the slot, so leave them out of your
 * own.
 */
export type ScriptLevel = "superscript" | "subscript";

/**
 * Extra information for deciding how to say something, such as how much detail
 * the user wants. Bamboo passes it to a bead's `speech` function and to a
 * {@link RunReader}.
 */
export interface ReadingContext {
  /**
   * How much to say: `"verbose"`, `"brief"` or `"superbrief"`. Users choose
   * this for themselves.
   */
  verbosity: Verbosity;
  /**
   * The structures that the item being read is inside, outermost first, such as
   * a fraction. Empty when it's in the main line of math.
   */
  ancestors: readonly Bead[];
  /**
   * The rules the math is parsed with, if there are any. They know which names
   * have a meaning, so you can say a name as one word exactly when it's
   * understood as one.
   */
  readonly grammar?: Grammar;
  // Root ADR 0002.
  /**
   * What the names in the math stand for, such as which are functions, if the
   * app gave any. Without it, only well-known functions such as `sin` are
   * functions.
   */
  readonly structsContext?: Context;
  /**
   * What all of the math means, for when the words depend on it.
   * `parsed.result` is a struct, an object such as "x plus 1", or `undefined`
   * when the math is incomplete. `parsed` is missing when there's no grammar.
   * The work is done only if you read this.
   */
  readonly parsed?: StructsParseResult;
}

/**
 * Stands for the contents of one slot, such as a numerator, among the words for
 * a bead. Make one with {@link readSlot}.
 */
export interface SpeechSlotMarker<A extends SlotAddress = SlotAddress> {
  /** Always `"slot"`. */
  kind: "slot";
  /** Which slot to read. */
  address: A;
  /** Set when the slot is read as a superscript or subscript. */
  level?: ScriptLevel;
  /**
   * Whether the slot is a cell of a table, such as a matrix entry. When a cell
   * ends in an exponent, the input doesn't say "Baseline" after it.
   */
  cell?: boolean;
}

/**
 * Lists what a screen reader should say for one structure, such as a fraction,
 * in order. You write one when you make your own kind of structure with
 * {@link defineBead}: it's what the `speech` function in `read` returns.
 *
 * Each item is either words to say, such as `"end root"`, or {@link readSlot},
 * which says whatever the user typed in one of the structure's slots (the
 * places that hold math).
 *
 * A string can hold several words. Start one with a comma or semicolon to make
 * a pause: it's attached to the word before it, and screen readers pause there.
 *
 * @example
 * ```ts
 * import { readSlot, type Speech } from "@bamboo-math/input";
 *
 * // For a binomial coefficient, such as "binomial n choose k, end binomial".
 * export const speech: Speech = [
 *   "binomial",
 *   readSlot("top"),
 *   "choose",
 *   readSlot("bottom"),
 *   ", end binomial",
 * ];
 * ```
 */
export type Speech<A extends SlotAddress = SlotAddress> = readonly (
  string | SpeechSlotMarker<A>
)[];

/** The spoken names of one slot. */
export interface SlotNames {
  /** The slot's full name, such as "numerator". */
  name: string;
  /**
   * The name used at superbrief verbosity, such as
   * "num". Defaults to `name`.
   */
  short?: string;
}

/**
 * How the beads of one bead type are read aloud, as the engine reads them:
 * a bead type's reading (`BeadDefinition.read`) with every name it may
 * leave out filled in. Only the names are required; without `speech`, a
 * bead is read in a generic form built from them (see `genericSpeech`).
 */
export interface BeadReader<T extends BeadType = BeadType> {
  /** The bead's spoken name, such as "fraction". */
  name: string;
  /** The names of every slot, those in slot arrays' templates included. */
  slots: Readonly<Record<SlotNamesOf<T["layout"]>, SlotNames>>;
  /** The name of one item of each slot array, such as "row" or "case". */
  arrays: Readonly<Record<ArrayNamesOf<T["layout"]>, { item: string }>>;
  /** How one bead reads at a verbosity, with slot markers for its slots. */
  speech?: (
    bead: BeadOf<T>,
    context: ReadingContext,
  ) => Speech<SlotAddressOf<T["layout"]>>;
}

/**
 * What a bead reader is made from: a bead type's reading, as
 * `BeadDefinition.read`, its bead type unchecked.
 */
export interface Reading {
  name: string;
  slots?: Readonly<Record<string, SlotNames>>;
  arrays?: Readonly<Record<string, { item: string }>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- speech takes its bead type as a parameter
  speech?: (bead: any, context: ReadingContext) => Speech;
}

const readers = new WeakMap<Reading, BeadReader>();

/** The bead reader made from a bead type's reading. */
function readerFrom(reading: Reading): BeadReader {
  let reader = readers.get(reading);
  if (!reader) {
    reader = {
      name: reading.name,
      slots: reading.slots ?? {},
      arrays: reading.arrays ?? {},
      ...(reading.speech && { speech: reading.speech }),
    };
    readers.set(reading, reader);
  }
  return reader;
}

/**
 * The bead reader for the bead type named `type`, made from its reading in
 * the config. Throws if the config has no bead type by that name.
 */
export function readerOf(type: string, config: ReadingConfig): BeadReader {
  const definition = config.beadTypes.find(({ name }) => name === type);
  if (!definition) throw new Error(`Unknown bead type "${type}".`);
  return readerFrom(definition.read);
}

/**
 * What a {@link RunReader} returns: how many items it says, and the words for
 * them.
 */
export interface RunReading {
  /**
   * How many items the words cover, counting from the one at `start`. At least
   * 1. Reading goes on with the item after them.
   */
  length: number;
  /**
   * The words to say, in order. To have one of the items say itself, such as a
   * fraction, put {@link readRunBead} in its place.
   */
  speech: readonly (string | RunBeadMarker)[];
}

/**
 * Stands for one item that says itself, among the words from a
 * {@link RunReader}. Make one with {@link readRunBead}.
 */
export interface RunBeadMarker {
  /** Always `"bead"`. */
  kind: "bead";
  /**
   * Which item to read, counting from 0 at the first one the run reader covers.
   */
  offset: number;
}

/**
 * Lets one item say itself, in the middle of a phrase that you write for
 * several items. Use it in the `speech` of a {@link RunReader}, which controls
 * how neighboring items are said together.
 *
 * For example, Bamboo reads the typed number `3` followed by the fraction ⅝ as
 * "3 and five eighths". Its run reader writes the "3" and the "and", and uses
 * `readRunBead(1)` so that the fraction is said the way fractions usually are.
 *
 * @param offset - Which item to say, counting from 0 at the first one your run
 *   reader covers.
 *
 * @example
 * ```ts
 * import { readRunBead, type RunReader } from "@bamboo-math/input";
 * import { isChar } from "@bamboo-math/strands";
 *
 * // Says "~" as "not", then the item after it: "~x" is "not x".
 * export const not: RunReader = {
 *   read(strand, start) {
 *     const [sign, next] = strand.slice(start, start + 2);
 *     if (!sign || !next || !isChar("~")(sign)) return undefined;
 *     return { length: 2, speech: ["not", readRunBead(1)] };
 *   },
 * };
 * ```
 */
export function readRunBead(offset: number): RunBeadMarker {
  return { kind: "bead", offset };
}

/**
 * Controls how a screen reader says several neighboring items as one phrase.
 * For example, Bamboo uses a run reader to say `120` as one number instead of
 * "1, 2, 0", and another to say `sin` as "sine".
 *
 * Write your own when a sequence should be spoken differently from its
 * individual characters. By default, `...` is spoken as "period period period".
 * The run reader below says "dot dot dot" instead.
 *
 * Return `undefined` when your reader doesn't apply. Add it to an input through
 * a plugin's `runReaders` (see {@link definePlugin}). It changes only what is
 * spoken, not the math itself.
 *
 * At each item, Bamboo tries the input's run readers in order and uses the
 * first that applies, with those from later plugins first. If none applies, the
 * item is spoken on its own. Items spoken as one phrase also count as one for
 * the keys that move, select and delete a word at a time, such as Ctrl+Right
 * (Option+Right on a Mac).
 *
 * @example
 * ```ts
 * import { definePlugin, type RunReader } from "@bamboo-math/input";
 * import { isChar } from "@bamboo-math/strands";
 *
 * const ellipsis: RunReader = {
 *   read(strand, start) {
 *     const next = strand.slice(start, start + 3);
 *     if (next.length < 3 || !next.every(isChar("."))) return undefined;
 *     return { length: 3, speech: ["dot dot dot"] };
 *   },
 * };
 *
 * // Add this to an input's plugins: [defaults(), ellipses()]
 * export const ellipses = definePlugin("ellipses", () => ({
 *   runReaders: [ellipsis],
 * }));
 * ```
 */
export interface RunReader {
  /**
   * Decides whether a phrase starts at a given item, and if so, what to say for
   * it. Returns `undefined` when this reader has nothing to say there.
   *
   * @param strand - The line of math being read: a list of typed characters and
   *   structures. It can be only part of the line, such as when just the
   *   selection is read.
   * @param start - The index of the item to start from. Your phrase has to
   *   begin there, but you can look at the items before it to decide.
   * @param context - Extra information for deciding what to say, such as how
   *   much detail the user wants.
   * @returns How many items the phrase covers and the words to say, or
   *   `undefined`.
   */
  read(
    strand: readonly Bead[],
    start: number,
    context: ReadingContext,
  ): RunReading | undefined;
}

/**
 * Marks the place where a screen reader says what the user typed in one part of
 * a structure, such as a fraction's numerator. Use it among the words you write
 * in the `speech` of a structure you make with {@link defineBead}.
 *
 * If that part is empty, the screen reader says "blank" there. If it's an
 * optional part that isn't there, such as a root's index, nothing is said.
 *
 * @param address - Which slot to read. (A slot is a place in a structure that
 *   holds math.) Pass its name from the layout, such as `"numerator"`. For a
 *   slot in a list or grid of slots, pass an object that also says which item,
 *   or which row and column, such as
 *   `{ array: "cells", row: 0, col: 1, slot: "entry" }`.
 * @param options - How to read the slot. Most need no options.
 * @param options.level - Set this if the slot is a superscript or subscript.
 * @param options.cell - Pass `true` for a cell of a table, such as a matrix
 *   entry. When a cell ends in an exponent, the input then doesn't say
 *   "Baseline" after it.
 *
 * @example
 * ```ts
 * import { readSlot } from "@bamboo-math/input";
 *
 * // How a fraction is read: "StartFraction 1 Over x EndFraction".
 * const speech = [
 *   "StartFraction",
 *   readSlot("numerator"),
 *   "Over",
 *   readSlot("denominator"),
 *   "EndFraction",
 * ];
 * ```
 */
export function readSlot<const A extends SlotAddress | string>(
  address: A,
  options: { level?: ScriptLevel; cell?: boolean } = {},
): SpeechSlotMarker<A extends string ? { slot: A } : Extract<A, SlotAddress>> {
  return {
    kind: "slot",
    address: (typeof address === "string"
      ? { slot: address }
      : address) as never,
    ...(options.level && { level: options.level }),
    ...(options.cell && { cell: true }),
  };
}

/** Options for {@link readAloud}. */
export interface ReadAloudOptions {
  /** How much the reading says. */
  verbosity: Verbosity;
  /**
   * Returns the parse result of the contents, which
   * readers see as {@link ReadingContext.parsed}. It's called only if a
   * reader asks for it. Defaults to no parse result.
   */
  parsed?: () => StructsParseResult | undefined;
  /**
   * The structs context the contents are parsed
   * with, which decides which names are read as functions. Defaults to none,
   * so the known functions are used.
   */
  structsContext?: Context;
}

/**
 * Reads a strand aloud in the style of MathSpeak and
 * returns the words as one string.
 *
 * Beads are read with the config's run readers and bead types' readings. An
 * empty strand is read as "blank".
 *
 * @throws If a bead type's reading doesn't name one of its slots or slot
 *   arrays.
 */
export function readAloud(
  contents: Strand,
  config: ReadingConfig,
  options: ReadAloudOptions,
): string {
  checkReadings(config.beadTypes);
  const words: string[] = [];
  let spokenLevel: readonly ScriptLevel[] = [];
  // A bead's own level, when the bead starts after a script of another bead
  // and nothing has been said at its level yet. If its first word is in a
  // script of its own, its level is said first: "x Subscript a Baseline
  // Superscript b".
  let owedLevel: readonly ScriptLevel[] | undefined;

  // Every word is said at a level. When it differs from the level of the
  // last word said, the level's words go first: "Superscript" on entering a
  // script, its restatement on coming back to it, and "Baseline". So nothing
  // is said for a level the reading leaves at its very end.
  function say(word: string, level: readonly ScriptLevel[]): void {
    if (owedLevel && !sameLevel(level, owedLevel)) {
      words.push(levelWords(owedLevel, options.verbosity));
      spokenLevel = owedLevel;
    }
    owedLevel = undefined;
    if (!sameLevel(level, spokenLevel)) {
      words.push(levelWords(level, options.verbosity));
      spokenLevel = level;
    }
    words.push(word);
  }

  function readingContext(ancestors: readonly Bead[]): ReadingContext {
    const { verbosity, parsed, structsContext } = options;
    const { grammar } = config;
    const base = {
      verbosity,
      ancestors,
      ...(grammar && { grammar }),
      ...(structsContext && { structsContext }),
    };
    if (!parsed) return base;
    return {
      ...base,
      // A getter, so the contents are parsed only if a reader asks.
      get parsed() {
        return parsed();
      },
    };
  }

  function readStrand(
    strand: Strand,
    ancestors: readonly Bead[],
    level: readonly ScriptLevel[],
  ): void {
    if (strand.length === 0) {
      say("blank", level);
      return;
    }
    const context = readingContext(ancestors);
    let i = 0;
    while (i < strand.length) {
      const run = readRun(strand, i, context);
      if (run) {
        for (const part of run.speech) {
          if (typeof part === "string") say(part, level);
          else readBead(strand[i + part.offset]!, ancestors, level);
        }
        i += run.length;
      } else {
        readBead(strand[i]!, ancestors, level);
        i += 1;
      }
    }
  }

  function readRun(
    strand: Strand,
    start: number,
    context: ReadingContext,
  ): RunReading | undefined {
    for (const runReader of config.runReaders) {
      const run = runReader.read(strand, start, context);
      if (run && run.length > 0) return run;
    }
    return undefined;
  }

  function readBead(
    bead: Bead,
    ancestors: readonly Bead[],
    level: readonly ScriptLevel[],
  ): void {
    const reader = readerOf(bead.type, config);
    const context = readingContext(ancestors);
    const speech = reader.speech
      ? reader.speech(bead as never, context)
      : genericSpeech(bead, reader, config, options.verbosity);
    if (!owedLevel && !sameLevel(level, spokenLevel)) owedLevel = level;
    for (const part of speech) {
      if (typeof part === "string") {
        say(part, level);
        continue;
      }
      const strand = slotStrand(bead, part.address);
      if (strand === undefined) {
        throw new Error(
          `The bead reader for "${bead.type}" marks a slot the bead doesn't have: ${JSON.stringify(part.address)}.`,
        );
      }
      if (strand === null) continue;
      const inner = part.level ? [...level, part.level] : level;
      readStrand(strand, [...ancestors, bead], inner);
      if (part.cell) {
        // Back to the bead's level without saying it (rule 8.11).
        spokenLevel = level;
        owedLevel = undefined;
      }
    }
  }

  readStrand(contents, [], []);
  return joinWords(words);
}

/**
 * The generic form of a bead's speech, built from the names in its bead
 * type's reading and the bead's reading order: "Start absolute value, x, End
 * absolute value". With several slots, each slot's name goes before its
 * contents; a slot in a slot array is named by its item ("1st Case") or, in
 * a grid, its row and column ("1st Row 1st Column"), then by its own name if
 * the item has several slots. Superbrief drops "Start".
 */
export function genericSpeech(
  bead: Bead,
  reading: Reading,
  config: NavigationConfig,
  verbosity: Verbosity,
): Speech {
  const reader = readerFrom(reading);
  const layout = beadType(bead, config).layout;
  const slots = readingOrder(navTree(layout, bead.slots)).filter(
    (slot) => slot.strand !== null,
  );
  const named = slots.length > 1 || slots.some((s) => "array" in s.address);
  const speech: (string | SpeechSlotMarker)[] = [
    verbosity === "superbrief" ? reader.name : `Start ${reader.name}`,
  ];
  for (const { address } of slots) {
    if (named) {
      for (const label of slotLabels(address, reader, layout)) {
        speech.push(`, ${label}`);
      }
    }
    speech.push(",", { kind: "slot", address });
  }
  speech.push(`, End ${reader.name}`);
  return speech;
}

function slotLabels(
  address: SlotAddress,
  reader: BeadReader,
  layout: LayoutNode,
): string[] {
  const name = slotName(reader, address.slot, "verbose");
  if (!("array" in address)) return [name];
  const labels =
    "item" in address
      ? [`${ordinal(address.item + 1)} ${arrayItemName(reader, address.array)}`]
      : [`${ordinal(address.row + 1)} Row ${ordinal(address.col + 1)} Column`];
  const array = findArray(layout, address.array)!;
  if (namesIn(array.template).slots.length > 1) labels.push(name);
  return labels;
}

/**
 * A slot's name as announcements say it at a verbosity: its short name in
 * superbrief ("num"), when it has one, and its full name ("numerator")
 * otherwise.
 */
export function slotName(
  reader: BeadReader,
  slot: string,
  verbosity: Verbosity,
): string {
  const { name, short } = (reader.slots as Record<string, SlotNames>)[slot]!;
  return verbosity === "superbrief" ? (short ?? name) : name;
}

/** The name of one item of a slot array, such as "row" or "case". */
export function arrayItemName(reader: BeadReader, array: string): string {
  return (reader.arrays as Record<string, { item: string }>)[array]!.item;
}

/**
 * Writes `n` as an English ordinal in digits, such
 * as "1st", "12th" or "23rd".
 */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * The words for a script level, named from the baseline: "Superscript",
 * "Super Subscript", "Baseline"; brief and superbrief say "Sup", "Sup Sub",
 * "Base".
 */
function levelWords(
  level: readonly ScriptLevel[],
  verbosity: Verbosity,
): string {
  const verbose = verbosity === "verbose";
  if (level.length === 0) return verbose ? "Baseline" : "Base";
  return level
    .map((script, i) => {
      const up = script === "superscript";
      if (!verbose) return up ? "Sup" : "Sub";
      if (i < level.length - 1) return up ? "Super" : "Sub";
      return up ? "Superscript" : "Subscript";
    })
    .join(" ");
}

function sameLevel(
  a: readonly ScriptLevel[],
  b: readonly ScriptLevel[],
): boolean {
  return a.length === b.length && a.every((script, i) => script === b[i]);
}

function joinWords(words: readonly string[]): string {
  let text = "";
  for (const word of words) {
    if (text === "") text = word.replace(/^[,;]\s*/, "");
    else text += /^[,;]/.test(word) ? word : ` ${word}`;
  }
  return text;
}

/**
 * Counts how deeply beads of type `type` are nested
 * inside `bead`, counting `bead` itself, for readings such as MathSpeak's
 * "NestedStartFraction".
 *
 * The result is 1 when none of `bead`'s slots directly holds a bead of that
 * type, 2 when one does, and so on along the deepest chain. Only beads that
 * sit directly in a slot count, so a fraction inside a superscript inside a
 * fraction doesn't make the outer one nested. A bead that `options.counts`
 * rejects is skipped, as a fraction read "one half" doesn't count as nested.
 */
export function nestingDepth(
  bead: Bead,
  type: string,
  options: { counts?: (inner: Bead) => boolean } = {},
): number {
  let deepest = 0;
  for (const contents of Object.values(bead.slots)) {
    for (const strand of strandsIn(contents)) {
      for (const inner of strand) {
        if (inner.type === type && (options.counts?.(inner) ?? true)) {
          deepest = Math.max(deepest, nestingDepth(inner, type, options));
        }
      }
    }
  }
  return deepest + 1;
}

function strandsIn(contents: unknown): Strand[] {
  if (contents === null || !Array.isArray(contents)) return [];
  if (contents.length === 0 || isBead(contents[0])) return [contents as Strand];
  return (contents as unknown[]).flatMap((item) =>
    Array.isArray(item)
      ? item.flatMap((cell) => Object.values(cell as object).flatMap(strandsIn))
      : Object.values(item as object).flatMap(strandsIn),
  );
}

function isBead(value: unknown): boolean {
  return typeof value === "object" && value !== null && "type" in value;
}

const checkedReadings = new WeakSet<BeadType>();

/**
 * Throws if a bead type's reading leaves out the name of a slot or slot
 * array, as an untyped override can.
 */
export function checkReadings(
  beadTypes: readonly (BeadType & { read: Reading })[],
): void {
  for (const type of beadTypes) {
    if (checkedReadings.has(type)) continue;
    const reader = readerFrom(type.read);
    const { slots, arrays } = namesIn(type.layout);
    for (const slot of slots) {
      if (!Object.hasOwn(reader.slots, slot)) {
        throw new Error(
          `The reading of "${type.name}" has no name for slot "${slot}".`,
        );
      }
    }
    for (const array of arrays) {
      if (!Object.hasOwn(reader.arrays, array)) {
        throw new Error(
          `The reading of "${type.name}" has no item name for slot array "${array}".`,
        );
      }
    }
    checkedReadings.add(type);
  }
}

function namesIn(layout: LayoutNode): { slots: string[]; arrays: string[] } {
  const slots: string[] = [];
  const arrays: string[] = [];
  const visit = (node: LayoutNode): void => {
    switch (node.kind) {
      case "slot":
        slots.push(node.name);
        break;
      case "row":
      case "col":
        node.children.forEach(visit);
        break;
      default:
        arrays.push(node.name);
        visit(node.template);
    }
  };
  visit(layout);
  return { slots, arrays };
}
