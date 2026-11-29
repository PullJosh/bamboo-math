import {
  type BeadOf,
  type BeadType,
  type LayoutNode,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@math-libraries/strands";
import {
  findArray,
  slotStrand,
  type ArrayNamesOf,
  type SlotAddressOf,
  type SlotNamesOf,
} from "./strand-helpers.js";
import type { Grammar, StructsParseResult } from "@math-libraries/strands";
import type { Context } from "@math-libraries/structs";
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
 * AI-GENERATED DESCRIPTION: The script level a slot is read at, one deeper
 * than the bead it's in. Pass it to {@link readSlot}.
 *
 * A bead reader only declares the level. The input says the level words
 * itself, such as "Superscript", "Super Subscript" and "Baseline", because
 * they depend on what's around the bead.
 */
export type ScriptLevel = "superscript" | "subscript";

/**
 * AI-GENERATED DESCRIPTION: What a bead reader's `speech` and a
 * {@link RunReader} are given besides the beads they read.
 */
export interface ReadingContext {
  /** AI-GENERATED DESCRIPTION: How much the reading should say. */
  verbosity: Verbosity;
  /**
   * AI-GENERATED DESCRIPTION: The beads the bead being read is nested in,
   * outermost first. Empty at the top level.
   */
  ancestors: readonly Bead[];
  /**
   * AI-GENERATED DESCRIPTION: The grammar the contents are parsed with, if
   * any. Run readers use its names to find names in runs of letters, so a
   * name is read the way it parses.
   */
  readonly grammar?: Grammar;
  // Root ADR 0002.
  /**
   * AI-GENERATED DESCRIPTION: The structs context the contents are parsed
   * with, if any. Run readers take function names from it. Without one, the
   * known functions are used.
   */
  readonly structsContext?: Context;
  /**
   * AI-GENERATED DESCRIPTION: The parse result of the whole contents, for a
   * reading that depends on what the math means. Present only when the input
   * has a grammar. The contents are parsed the first time this is read, so a
   * reader that doesn't use it costs nothing.
   */
  readonly parsed?: StructsParseResult;
}

/**
 * AI-GENERATED DESCRIPTION: Marks where one of a bead's slots is read in its
 * {@link Speech}. Make one with {@link readSlot}.
 *
 * The slot's contents are read at the marker. An empty slot is read as
 * "blank" and an absent optional slot is skipped.
 */
export interface SpeechSlotMarker<A extends SlotAddress = SlotAddress> {
  /** AI-GENERATED DESCRIPTION: Always `"slot"`. */
  kind: "slot";
  /** AI-GENERATED DESCRIPTION: The slot to read. */
  address: A;
  /**
   * AI-GENERATED DESCRIPTION: The script level to read the slot at, if it's a
   * script.
   */
  level?: ScriptLevel;
  /**
   * AI-GENERATED DESCRIPTION: Whether the slot is a table cell, such as a
   * matrix entry. A cell never ends with "Baseline" (MathSpeak rule 8.11):
   * the reading after it goes on at the bead's own level.
   */
  cell?: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: What a bead reader's `speech` returns: words, with
 * {@link readSlot} markers where slots are read.
 *
 * A string can hold several words, such as "Start absolute value". A string
 * that starts with a comma or semicolon is attached to the word before it
 * without a space, which a screen reader reads as a pause.
 */
export type Speech<A extends SlotAddress = SlotAddress> = readonly (
  string | SpeechSlotMarker<A>
)[];

/** AI-GENERATED DESCRIPTION: The spoken names of one slot. */
export interface SlotNames {
  /** AI-GENERATED DESCRIPTION: The slot's full name, such as "numerator". */
  name: string;
  /**
   * AI-GENERATED DESCRIPTION: The name used at superbrief verbosity, such as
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

/** AI-GENERATED DESCRIPTION: How a {@link RunReader} reads the run it matched. */
export interface RunReading {
  /**
   * AI-GENERATED DESCRIPTION: How many beads the run covers, counting from
   * the start the reader was given. Must be at least 1.
   */
  length: number;
  /**
   * AI-GENERATED DESCRIPTION: The words the run is read as. A
   * {@link readRunBead} marker reads one bead of the run with its own bead
   * reader.
   */
  speech: readonly (string | RunBeadMarker)[];
}

/**
 * AI-GENERATED DESCRIPTION: Marks where one bead of a run is read with its own
 * bead reader. Make one with {@link readRunBead}.
 */
export interface RunBeadMarker {
  /** AI-GENERATED DESCRIPTION: Always `"bead"`. */
  kind: "bead";
  /** AI-GENERATED DESCRIPTION: The bead's index, counted from the run's start. */
  offset: number;
}

/**
 * AI-GENERATED DESCRIPTION: Marks where the bead at `offset` from a run's
 * start is read with its own bead reader, inside what a {@link RunReader}
 * returns.
 *
 * A mixed number reader uses it to read "3 and five eighths": it says the
 * whole part and "and" itself, then lets the fraction bead read itself.
 */
export function readRunBead(offset: number): RunBeadMarker {
  return { kind: "bead", offset };
}

/**
 * AI-GENERATED DESCRIPTION: Reads a run of beads in one strand as a whole,
 * such as a run of digits read as a number.
 *
 * At each bead, the first run reader in the input's list that matches reads
 * the run. When none matches, the bead is read with its own bead reader. A
 * run reader only changes how beads are read, never the contents.
 */
export interface RunReader {
  /**
   * AI-GENERATED DESCRIPTION: Reads the run that starts at `start` in
   * `strand`, or returns `undefined` when no run starts there. It may look at
   * beads before `start` to decide.
   */
  read(
    strand: readonly Bead[],
    start: number,
    context: ReadingContext,
  ): RunReading | undefined;
}

/**
 * AI-GENERATED DESCRIPTION: Marks where a slot is read in a bead reader's
 * {@link Speech}.
 *
 * Pass the slot's name, or its full slot address for a slot inside a slot
 * array. `level` reads the slot as a superscript or subscript. `cell` marks a
 * table cell, which never ends with "Baseline".
 *
 * @example
 * ```ts
 * import { readSlot } from "@math-libraries/input";
 *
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

/** AI-GENERATED DESCRIPTION: Options for {@link readAloud}. */
export interface ReadAloudOptions {
  /** AI-GENERATED DESCRIPTION: How much the reading says. */
  verbosity: Verbosity;
  /**
   * AI-GENERATED DESCRIPTION: Returns the parse result of the contents, which
   * readers see as {@link ReadingContext.parsed}. It's called only if a
   * reader asks for it. Defaults to no parse result.
   */
  parsed?: () => StructsParseResult | undefined;
  /**
   * AI-GENERATED DESCRIPTION: The structs context the contents are parsed
   * with, which decides which names are read as functions. Defaults to none,
   * so the known functions are used.
   */
  structsContext?: Context;
}

/**
 * AI-GENERATED DESCRIPTION: Reads a strand aloud in the style of MathSpeak and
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
 * AI-GENERATED DESCRIPTION: Writes `n` as an English ordinal in digits, such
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
 * AI-GENERATED DESCRIPTION: Counts how deeply beads of type `type` are nested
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
