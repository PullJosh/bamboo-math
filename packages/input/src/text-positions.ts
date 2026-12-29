import {
  bead,
  char,
  strandAt,
  unknownBeadType,
  unread,
  type Bead,
  type Format,
  type FormatOptions,
  type PathStep,
  type Position,
  type FormatReadResult,
  type Strand,
} from "@bamboo-math/strands";
import type { NavigationConfig } from "./config.js";
import { presentSlots } from "./structure-edits.js";
import { samePosition, slotStrand } from "./strand-helpers.js";
import { updateStrand } from "./edit.js";

// Where a caret in a text mode's text is among the beads the text reads as,
// and the other way around (ADR 0043).

/**
 * A character no format gives a meaning to, put at a caret to see where it
 * ends up.
 */
const marker = "\u{F8FE}";

/** A text, the beads it reads as, and where in it they came from. */
export interface ReadText {
  readonly text: string;
  readonly root: Strand;
  readonly sourceMap: FormatReadResult["sourceMap"];
}

/**
 * The position in the contents nearest a caret in their text. The text is read
 * again with a marker at the caret. Where that would change what's around it,
 * as in the middle of a command, it's the position whose place in the text is
 * nearest.
 */
export function positionAt(
  offset: number,
  { text, root, sourceMap }: ReadText,
  format: Format,
  options: FormatOptions,
  config: NavigationConfig,
): Position {
  const marked = text.slice(0, offset) + marker + text.slice(offset);
  const { result } = format.read(marked, { ...options, recover: true });
  const known = unknownBeadType(result, config.beadTypes) === undefined;
  const found = known && findMarker(result, config);
  if (found && lengthAt(result, found) === (lengthAt(root, found) ?? -1) + 1) {
    return found;
  }
  const ranges = rangesOf(sourceMap);
  let nearest: Position = { path: [], gap: 0 };
  let least = Infinity;
  for (const position of positionsIn(root, config)) {
    const at = offsetInRanges(position, root, ranges);
    if (at === undefined) continue;
    const distance = Math.abs(at - offset);
    if (distance < least) [nearest, least] = [position, distance];
  }
  return nearest;
}

/** The caret in the contents' text nearest a position in the contents. */
export function offsetOf(
  position: Position,
  { text, root, sourceMap }: ReadText,
  format: Format,
  options: FormatOptions,
  config: NavigationConfig,
): number {
  const known = offsetInRanges(position, root, rangesOf(sourceMap));
  if (known !== undefined) return known;
  // Nothing in an empty slot came from the text. If the text is how the format
  // writes the contents, writing them with something there shows the place.
  if (format.write(root, options).result === text) {
    const { path, gap } = position;
    const filled = updateStrand(root, path, (strand) => [
      ...strand.slice(0, gap),
      bead(char, { value: marker }),
      ...strand.slice(gap),
    ]);
    const { result: marked } = format.write(filled, options);
    let same = 0;
    while (same < text.length && marked[same] === text[same]) same++;
    return same;
  }
  // Otherwise, it's the first place in the text that is that position.
  for (let offset = 0; offset < text.length; offset++) {
    const at = positionAt(
      offset,
      { text, root, sourceMap },
      format,
      options,
      config,
    );
    if (samePosition(at, position)) return offset;
  }
  return text.length;
}

/** Where the marker is, unless it was read as part of something else. */
function findMarker(
  root: Strand,
  config: NavigationConfig,
): Position | undefined {
  for (const { strand, path } of strandsIn(root, config)) {
    const gap = strand.findIndex(
      ({ type, properties }) =>
        (type === char.name && properties.value === marker) ||
        (type === unread.name && properties.text === marker),
    );
    if (gap >= 0) return { path, gap };
  }
  return undefined;
}

function lengthAt(root: Strand, { path }: Position): number | undefined {
  let strand: Strand | null | undefined = root;
  for (const { bead: index, ...address } of path) {
    const holder: Bead | undefined = strand?.[index];
    strand = holder && slotStrand(holder, address);
  }
  return strand?.length;
}

/** Every strand in the contents, each before the ones inside it. */
function* strandsIn(
  strand: Strand,
  config: NavigationConfig,
  path: PathStep[] = [],
): Generator<{ strand: Strand; path: PathStep[] }> {
  yield { strand, path };
  for (const [index, holder] of strand.entries()) {
    for (const { address, strand: inside } of presentSlots(holder, config)) {
      yield* strandsIn(inside, config, [
        ...path,
        { bead: index, ...address } as PathStep,
      ]);
    }
  }
}

function* positionsIn(
  root: Strand,
  config: NavigationConfig,
): Generator<Position> {
  for (const { strand, path } of strandsIn(root, config)) {
    for (let gap = 0; gap <= strand.length; gap++) yield { path, gap };
  }
}

interface TextRange {
  start: number;
  end: number;
}

/**
 * The part of the text each bead came from. Beads that came from one thing
 * together, such as the letters of a LaTeX command, share it out.
 */
export function rangesOf(
  sourceMap: FormatReadResult["sourceMap"],
): ReadonlyMap<Bead, TextRange> {
  const all = [...sourceMap];
  for (const entry of all) all.push(...entry.parts);
  const ranges = new Map<Bead, TextRange>();
  // The entries inside an entry say more, so they go first.
  for (const { result, range } of all.reverse()) {
    const width = (range.end - range.start) / result.length;
    for (const [index, from] of result.entries()) {
      if (ranges.has(from)) continue;
      ranges.set(from, {
        start: Math.round(range.start + width * index),
        end: Math.round(range.start + width * (index + 1)),
      });
    }
  }
  return ranges;
}

function offsetInRanges(
  { path, gap }: Position,
  root: Strand,
  ranges: ReadonlyMap<Bead, TextRange>,
): number | undefined {
  const strand = strandAt(root, path);
  const before = strand[gap - 1];
  const after = strand[gap];
  return (
    (before && ranges.get(before)?.end) ?? (after && ranges.get(after)?.start)
  );
}
