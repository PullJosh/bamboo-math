import type { ParseResult } from "@bamboo-math/parse";
import { latex } from "@bamboo-math/latex";
import { plainText } from "@bamboo-math/plain-text";
import {
  bead,
  char,
  serializeLatex,
  serializePlainText,
  unknownBeadType,
  strandAt,
  type SlotArrayItem,
  type PathStep,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import { fillSlots, findArray, slotStrand } from "./strand-helpers.js";
import { functionsOf, type Context } from "@bamboo-math/structs";
import type { InputConfig, NavigationConfig } from "./config.js";
import { insert, setSlot, updateBead } from "./edit.js";
import { beadType } from "./nav-tree.js";
import { rangeOf, type SlotRange } from "./range.js";
import type { Snapshot } from "./state.js";

// Root ADR 0003.
/**
 * The contents of the clipboard, as strings keyed by
 * MIME type, the same shape `DataTransfer` uses.
 *
 * The input writes and reads three types: its own bead format, LaTeX and
 * `text/plain`. Other types pass through untouched.
 */
export type ClipboardContent = Readonly<Record<string, string>>;

/** The MIME type the input copies beads as, so they paste back losslessly. */
export const beadsMimeType = "application/x-math-beads+json";

/**
 * The MIME type the input copies LaTeX as, bare, with no `$` around it, as
 * Desmos and MathLive do.
 */
export const latexMimeType = "application/x-latex";

/** What pasted LaTeX is read with. */
const latexFormat = latex();
const plainTextFormat = plainText();

/**
 * The slots a slot range covers, copied out of a
 * bead with their contents and arrangement, as plain data.
 */
export interface Block {
  /** The name of the copied bead's bead type. */
  type: string;
  /**
   * The copied bead's properties, used when pasting
   * the block makes a new bead.
   */
  properties: Record<string, unknown>;
  /**
   * The covered slots in reading order. Addresses in
   * a slot array count items, rows and columns from the block's first one, so
   * the block can be pasted at any position in another array.
   */
  slots: { address: SlotAddress; strand: Strand }[];
}

/** What the input puts on the clipboard under `beadsMimeType`. */
type Copied = { beads: Bead[] } | { block: Block };

// Root ADR 0003.
/**
 * Works out what copying the selection puts on the
 * clipboard.
 *
 * The result has three entries. `application/x-math-beads+json` holds the
 * covered beads, or a {@link Block} for a slot range, and pastes back without
 * loss. `application/x-latex` holds bare LaTeX with no `$` delimiters, and
 * `text/plain` holds plain text, both written with the bead types'
 * serializers. A block is written as a bead of its bead type that holds only
 * the copied slots.
 *
 * Returns `undefined` when the selection is just a caret.
 *
 * @param structsContext - Decides which names the LaTeX writes as function
 *   names, along with the symbols the grammar declares.
 */
export function clipboardOf(
  state: Snapshot,
  config: NavigationConfig & Pick<InputConfig, "grammar">,
  structsContext?: Context,
): ClipboardContent | undefined {
  const range = rangeOf(state.root, state.selection, config);
  let copied: Copied;
  let written: Strand;
  if (range.kind === "strand") {
    if (range.start === range.end) return undefined;
    const beads = strandAt(state.root, range.path).slice(
      range.start,
      range.end,
    );
    copied = { beads };
    written = beads;
  } else {
    const block = blockOf(state.root, range);
    copied = { block };
    written = [beadOfBlock(block, config)];
  }
  const names = config.grammar && {
    functions: functionsOf(structsContext).map(({ name }) => name),
    symbols: config.grammar.names.symbols,
  };
  return {
    [beadsMimeType]: JSON.stringify(copied),
    [latexMimeType]: serializeLatex(written, config.beadTypes, {
      ...(names && { names }),
    }),
    "text/plain": serializePlainText(written, config.beadTypes),
  };
}

/**
 * A bead of a block's bead type that holds only its slots, at their places
 * counted from its first, with any others empty.
 */
function beadOfBlock(block: Block, config: NavigationConfig): Bead {
  const type = config.beadTypes.find((t) => t.name === block.type)!;
  let made: Bead = {
    type: block.type,
    properties: block.properties,
    slots: fillSlots(type.layout, {}),
  };
  for (const { address, strand } of block.slots) {
    const grown = growTo(made, address, config);
    if (grown) made = setSlot(grown, address, strand);
  }
  return made;
}

/** Where a block's first slot lands in a slot array. */
interface Origin {
  row: number;
  col: number;
  item: number;
}

function blockOf(root: Strand, range: SlotRange): Block {
  const source = strandAt(root, range.path)[range.bead];
  const least = (key: keyof Origin) =>
    Math.min(
      ...range.slots.map((a) => (a as Partial<Origin>)[key] ?? Infinity),
    );
  const origin = { row: least("row"), col: least("col"), item: least("item") };
  return {
    type: source.type,
    properties: source.properties,
    slots: range.slots.map((address) => ({
      address: moved(address, origin, -1),
      strand: slotStrand(source, address)!,
    })),
  };
}

/** The address moved by `origin`, forward (1) or back (-1). */
function moved(
  address: SlotAddress,
  origin: Origin,
  sign: 1 | -1,
): SlotAddress {
  if ("row" in address) {
    return {
      ...address,
      row: address.row + sign * origin.row,
      col: address.col + sign * origin.col,
    };
  }
  if ("item" in address) {
    return { ...address, item: address.item + sign * origin.item };
  }
  return address;
}

/**
 * Pastes clipboard content at the selection. Beads the input copied are
 * inserted as `insert` does, and so is LaTeX under `latexMimeType`, read into
 * beads with `@bamboo-math/latex`, and plain text, read with `@bamboo-math/plain-text`, each
 * when it reads whole into bead types the input has. Plain text that doesn't
 * is inserted as chars, one per character, leaving out whitespace. A block
 * overwrites whole slots of the nearest
 * bead of its bead type that holds the selection, starting at the slot the
 * head is in, or the first slot of a slot range, and the bead's slot arrays
 * grow to fit as far as their maximums allow. Elsewhere, a block from a slot
 * array becomes a new bead of its type. Returns `undefined` when there's
 * nothing to paste, or a block that can't be pasted here.
 */
export function pasteClipboard<S extends Snapshot>(
  state: S,
  content: ClipboardContent,
  config: NavigationConfig,
): S | undefined {
  const copied = parse(content[beadsMimeType], config);
  if (copied && "block" in copied) {
    return pasteBlock(state, copied.block, config);
  }
  const beads =
    copied?.beads ??
    readBeads(content[latexMimeType], latexFormat.read, config) ??
    plainTextBeads(content["text/plain"] ?? "", config);
  if (beads.length === 0) return undefined;
  return insert(state, beads, config);
}

/**
 * Copied beads or a block, or `undefined` if `json` isn't something the input
 * copied or holds a bead type the input doesn't have.
 */
function parse(
  json: string | undefined,
  config: NavigationConfig,
): Copied | undefined {
  if (json === undefined) return undefined;
  let copied: unknown;
  try {
    copied = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (typeof copied !== "object" || copied === null) return undefined;
  if ("beads" in copied && Array.isArray(copied.beads)) {
    const beads = copied.beads as Bead[];
    if (unknownBeadType(beads, config.beadTypes) === undefined) {
      return { beads };
    }
  }
  const block = (copied as { block?: Block }).block;
  if (
    typeof block?.type === "string" &&
    Array.isArray(block.slots) &&
    block.slots.every((slot) => Array.isArray(slot?.strand))
  ) {
    const beads = [
      { type: block.type, properties: {}, slots: {} },
      ...block.slots.flatMap((slot) => slot.strand),
    ];
    if (unknownBeadType(beads, config.beadTypes) === undefined) {
      return { block };
    }
  }
  return undefined;
}

/**
 * The beads `text` reads into with `read`, or `undefined` if there's none, it
 * doesn't read whole, or it reads into a bead type the input doesn't have.
 */
function readBeads(
  text: string | undefined,
  read: (text: string) => Pick<ParseResult<Strand>, "result">,
  config: NavigationConfig,
): Bead[] | undefined {
  if (text === undefined) return undefined;
  const { result } = read(text);
  if (!result || result.length === 0) return undefined;
  if (unknownBeadType(result, config.beadTypes) !== undefined) {
    return undefined;
  }
  return [...result];
}

/**
 * The longest plain text read as math. Anything longer isn't one expression,
 * and could nest deeper than a page can draw.
 */
const longestPlainMath = 1000;

/** The beads plain text reads into as math, or else its characters. */
function plainTextBeads(text: string, config: NavigationConfig): Bead[] {
  const math =
    text.length <= longestPlainMath
      ? readBeads(text, plainTextFormat.read, config)
      : undefined;
  return math ?? charsOf(text);
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function charsOf(text: string): Bead[] {
  return [...graphemes.segment(text)]
    .map(({ segment }) => segment)
    .filter((segment) => !/^\s+$/.test(segment))
    .map((value) => bead(char, { value }));
}

function pasteBlock<S extends Snapshot>(
  state: S,
  block: Block,
  config: NavigationConfig,
): S | undefined {
  const range = rangeOf(state.root, state.selection, config);
  const path =
    range.kind === "strand"
      ? range.path
      : [...range.path, { bead: range.bead, ...range.slots[0] } as PathStep];
  for (let depth = path.length - 1; depth >= 0; depth--) {
    const outer = path.slice(0, depth);
    const { bead: index, ...address } = path[depth];
    if (strandAt(state.root, outer)[index].type !== block.type) continue;
    return overwrite(
      state,
      outer,
      index,
      block,
      originOf(address as Partial<Origin>),
      config,
    );
  }
  // Outside any bead of its type, a block from a slot array becomes a new
  // bead, which starts at its minimum size. A block of fixed slots, even ones
  // within a single item, pastes only into a bead of its type.
  const items = new Set(
    block.slots.map(({ address }) =>
      "row" in address
        ? `${address.row},${address.col}`
        : "item" in address
          ? `${address.item}`
          : "",
    ),
  );
  if (items.size < 2) return undefined;
  const type = config.beadTypes.find((t) => t.name === block.type)!;
  const fresh: Bead = {
    type: block.type,
    properties: block.properties,
    slots: fillSlots(type.layout, {}),
  };
  const inserted = insert(state, [fresh], config);
  const { path: at, gap } = inserted.selection.head;
  return overwrite(inserted, at, gap - 1, block, originOf({}), config);
}

function originOf(address: Partial<Origin>): Origin {
  return {
    row: address.row ?? 0,
    col: address.col ?? 0,
    item: address.item ?? 0,
  };
}

/**
 * Writes a block into the bead at `index` in the strand at `path`, starting
 * at `origin`, and selects the slots written: from the start of the first to
 * the end of the last. Slots past a slot array's maximum are left out, and
 * `undefined` is returned if that leaves none.
 */
function overwrite<S extends Snapshot>(
  state: S,
  path: PathStep[],
  index: number,
  block: Block,
  origin: Origin,
  config: NavigationConfig,
): S | undefined {
  const written: { address: SlotAddress; length: number }[] = [];
  const root = updateBead(state.root, path, index, (target) => {
    for (const slot of block.slots) {
      const address = moved(slot.address, origin, 1);
      const grown = growTo(target, address, config);
      if (!grown) continue;
      target = setSlot(grown, address, slot.strand);
      written.push({ address, length: slot.strand.length });
    }
    return target;
  });
  const first = written[0];
  const last = written.at(-1);
  if (!first || !last) return undefined;
  const into = (address: SlotAddress) => [
    ...path,
    { bead: index, ...address } as PathStep,
  ];
  return {
    ...state,
    root,
    selection: {
      anchor: { path: into(first.address), gap: 0 },
      head: { path: into(last.address), gap: last.length },
    },
  };
}

/**
 * The bead with its slot array grown, with empty items, rows or columns, so
 * that it has a slot at `address`, or `undefined` if that would take it past
 * its maximum.
 */
function growTo(
  target: Bead,
  address: SlotAddress,
  config: NavigationConfig,
): Bead | undefined {
  if (!("array" in address)) return target;
  const array = findArray(beadType(target, config).layout, address.array);
  if (!array) return undefined;
  const blank = () => fillSlots(array.template, {}) as SlotArrayItem;
  const contents = target.slots[address.array];
  if (array.kind === "grid" && "row" in address) {
    if (array.maxRows !== null && address.row >= array.maxRows)
      return undefined;
    if (array.maxCols !== null && address.col >= array.maxCols)
      return undefined;
    let rows = contents as SlotArrayItem[][];
    const cols = Math.max(rows[0]?.length ?? 0, address.col + 1);
    rows = rows.map((r) => [
      ...r,
      ...Array.from({ length: cols - r.length }, blank),
    ]);
    while (rows.length <= address.row) {
      rows = [...rows, Array.from({ length: cols }, blank)];
    }
    return { ...target, slots: { ...target.slots, [address.array]: rows } };
  }
  if (array.kind !== "grid" && "item" in address) {
    if (array.max !== null && address.item >= array.max) return undefined;
    const items = contents as SlotArrayItem[];
    const added = Array.from(
      { length: Math.max(0, address.item + 1 - items.length) },
      blank,
    );
    return {
      ...target,
      slots: { ...target.slots, [address.array]: [...items, ...added] },
    };
  }
  return undefined;
}
