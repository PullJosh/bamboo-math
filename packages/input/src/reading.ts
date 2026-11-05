import {
  findArray,
  slotStrand,
  type BeadOf,
  type BeadType,
  type ArrayNamesOf,
  type LayoutNode,
  type SlotAddressOf,
  type SlotNamesOf,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@math-libraries/beads";
import type { StructsParseResult } from "@math-libraries/beads";
import type { InputConfig, NavigationConfig } from "./config.js";
import { beadType, navTree, readingOrder } from "./nav-tree.js";
import type { Verbosity } from "./preferences.js";

// Reading the contents aloud, MathSpeak-style, straight from the beads
// (ADR 0016). Bead readers return plain data, words with slot markers, as
// bead renderers do (ADR 0012); the engine here fills each slot marker with
// its strand, says "blank" for an empty one, and says the script-level words
// that depend on what's around a bead.

// How much a reading says is the verbosity user preference.
export type { Verbosity };

/**
 * The level a slot is read at, declared on its slot marker. The engine says
 * the level words: "Superscript", "Super Superscript", the restatement after
 * a nested script, and "Baseline".
 */
export type ScriptLevel = "superscript" | "subscript";

/** What a bead reader's speech, or a run reader, is given beside the beads. */
export interface ReadingContext {
  verbosity: Verbosity;
  /** The beads the one being read is nested in, outermost first. */
  ancestors: readonly Bead[];
  /**
   * The parse result of the input's contents the beads being read are part
   * of, when the input parses them (its config has parselets), for readings
   * that need meaning. The contents are parsed when this is first read, not
   * before. Readers that ignore it are unchanged (ADR 0016).
   */
  readonly parsed?: StructsParseResult;
}

/**
 * Marks where one of a bead's slots is read. The engine reads the slot's
 * strand there, "blank" if it's empty, and nothing if the slot is absent.
 * With a `level`, the slot is read at that script level, one deeper than
 * the bead's own.
 */
export interface SpeechSlotMarker<A extends SlotAddress = SlotAddress> {
  kind: "slot";
  address: A;
  level?: ScriptLevel;
  /**
   * The slot is a cell of a table, such as a matrix entry. MathSpeak never
   * says "Baseline" at the end of a cell (rule 8.11): a script level left at
   * its end is dropped, and what follows is read at the bead's level.
   */
  cell?: boolean;
}

/**
 * What a bead reader's speech returns: words, and slot markers where its
 * slots are read. Each word is one string, which may hold spaces ("Start
 * absolute value"). A word that starts with a comma or semicolon is joined
 * to the word before it, as a pause.
 */
export type Speech<A extends SlotAddress = SlotAddress> = readonly (
  string | SpeechSlotMarker<A>
)[];

/** A slot's spoken names. */
export interface SlotNames {
  /** The slot's full name, such as "numerator". */
  name: string;
  /** A short name for superbrief announcements, such as "num". The full name by default. */
  short?: string;
}

/**
 * How the beads of one bead type are read aloud (see `defineReader`). Only
 * the names are required; without `speech`, a bead is read in a generic form
 * built from them (see `genericSpeech`).
 */
export interface BeadReader<T extends BeadType = BeadType> {
  /** The name of the bead type this bead reader reads. */
  beadType: T["name"];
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

/** Bead readers keyed by the name of the bead type each one reads. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- speech takes its bead type as a parameter, so a specific bead reader only fits here as BeadReader<any>
export type BeadReaders = Readonly<Record<string, BeadReader<any>>>;

/** How a run reader reads the run it matched. */
export interface RunReading {
  /** How many beads, from the start it was given, the run covers. At least 1. */
  length: number;
  /**
   * The words the run is read as, and markers (see `readRunBead`) where a
   * bead of the run is read by its own bead reader.
   */
  speech: readonly (string | RunBeadMarker)[];
}

/**
 * Marks where a bead in a run is read by its own bead reader, by its offset
 * from the run's start.
 */
export interface RunBeadMarker {
  kind: "bead";
  offset: number;
}

/**
 * Marks where the bead at `offset` from a run's start is read by its own
 * bead reader, as a mixed number reads its fraction: "3 and five eighths".
 */
export function readRunBead(offset: number): RunBeadMarker {
  return { kind: "bead", offset };
}

/**
 * Matches a run of beads in one strand and replaces how that run is read,
 * such as a run of digits read as a number. At each bead, the first run
 * reader in the list that matches takes the run; with none, the bead is
 * read by its bead reader.
 */
export interface RunReader {
  /**
   * Reads the run starting at `start` in `strand`, or returns `undefined` if
   * there's no run there. It may look at beads before `start`.
   */
  read(
    strand: readonly Bead[],
    start: number,
    context: ReadingContext,
  ): RunReading | undefined;
}

/**
 * The names a `defineReader` call takes. `arrays` is only needed when the
 * layout has slot arrays.
 */
type ReaderDefinition<T extends BeadType> = {
  name: string;
  slots: Record<SlotNamesOf<T["layout"]>, SlotNames>;
  speech?: BeadReader<T>["speech"];
} & ([ArrayNamesOf<T["layout"]>] extends [never]
  ? { arrays?: Record<string, never> }
  : { arrays: Record<ArrayNamesOf<T["layout"]>, { item: string }> });

/**
 * Defines how the beads of a bead type are read aloud: the bead's spoken
 * name, every slot's name (and optional short name), the name of each slot
 * array's items, and optionally a `speech` function. `speech` is given the
 * bead and a context (verbosity and ancestors) and returns words with slot
 * markers, built with `readSlot`. Slot names are checked against the bead
 * type.
 */
export function defineReader<T extends BeadType>(
  type: T,
  definition: ReaderDefinition<T>,
): BeadReader<T> {
  return {
    beadType: type.name,
    name: definition.name,
    slots: definition.slots,
    arrays: (definition.arrays ?? {}) as BeadReader<T>["arrays"],
    ...(definition.speech && { speech: definition.speech }),
  };
}

/**
 * Marks where a slot is read: by its name, or by its slot address for a slot
 * in a slot array. With `level`, the slot is read at that script level. With
 * `cell`, the slot is a table cell, with no "Baseline" at its end.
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

/** What `readAloud` reads with, and at which verbosity. */
export interface ReadAloudOptions {
  /** A bead reader for every bead type in the config, keyed by its name. */
  readers: BeadReaders;
  /**
   * Run readers, in priority order. By default, the config's, or none.
   */
  runReaders?: readonly RunReader[];
  verbosity: Verbosity;
  /**
   * Gives the parse result of the input's contents the beads being read are
   * part of, for `ReadingContext.parsed`. Called only when a bead reader or
   * run reader reads it. None by default.
   */
  parsed?: () => StructsParseResult | undefined;
}

/**
 * Reads a strand aloud, MathSpeak-style, at a verbosity, and returns the
 * words as one string. An empty strand is "blank". Throws if a bead type in
 * the config has no bead reader, or a bead reader is missing a name.
 */
export function readAloud(
  contents: Strand,
  config: NavigationConfig & Pick<InputConfig, "runReaders">,
  options: ReadAloudOptions,
): string {
  checkReaders(config, options.readers);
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
    const { verbosity, parsed } = options;
    if (!parsed) return { verbosity, ancestors };
    return {
      verbosity,
      ancestors,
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
    for (const runReader of options.runReaders ?? config.runReaders ?? []) {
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
    const reader = options.readers[bead.type]!;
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
 * The generic form of a bead's speech, built from its bead reader's names
 * and the bead's reading order: "Start absolute value, x, End absolute
 * value". With several slots, each slot's name goes before its contents; a
 * slot in a slot array is named by its item ("1st Case") or, in a grid, its
 * row and column ("1st Row 1st Column"), then by its own name if the item
 * has several slots. Superbrief drops "Start".
 */
export function genericSpeech(
  bead: Bead,
  reader: BeadReader,
  config: NavigationConfig,
  verbosity: Verbosity,
): Speech {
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

/** An English ordinal: 1st, 2nd, 3rd, 4th, 11th, 21st. */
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
 * The depth of nesting of beads of one bead type inside a bead, counting
 * the bead itself: 1 when no bead of that type is directly in its slots, 2
 * when one is, and so on, by the deepest. Only beads of that type sit
 * between the levels; any other bead stops the count, as a fraction inside a
 * superscript doesn't nest a fraction around it. With `counts`, a bead of
 * that type it rejects is skipped too, as a "one half" fraction doesn't
 * count as nested.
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

/**
 * Throws if a bead type in the config has no bead reader, if a bead reader
 * is listed under a name other than its bead type's, or if a bead reader
 * leaves out the name of a slot or slot array.
 */
export function checkReaders(
  config: NavigationConfig,
  readers: BeadReaders,
): void {
  for (const [name, reader] of Object.entries(readers)) {
    if (reader.beadType !== name) {
      throw new Error(
        `The bead reader for bead type "${reader.beadType}" is listed under "${name}".`,
      );
    }
  }
  for (const type of config.beadTypes) {
    const reader = readers[type.name];
    if (!reader || !Object.hasOwn(readers, type.name)) {
      throw new Error(`There's no bead reader for bead type "${type.name}".`);
    }
    const { slots, arrays } = namesIn(type.layout);
    for (const slot of slots) {
      if (!Object.hasOwn(reader.slots, slot)) {
        throw new Error(
          `The bead reader for "${type.name}" has no name for slot "${slot}".`,
        );
      }
    }
    for (const array of arrays) {
      if (!Object.hasOwn(reader.arrays, array)) {
        throw new Error(
          `The bead reader for "${type.name}" has no item name for slot array "${array}".`,
        );
      }
    }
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
