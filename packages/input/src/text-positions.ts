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
import { samePosition } from "./strand-helpers.js";
import { updateStrand } from "./edit.js";
import type { Selection } from "./selection.js";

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
 * again with a marker at the caret. Where that changes the contents in any
 * other way, as in the middle of a command, it's the position whose place in the text is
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
  if (found) {
    const { path, gap } = found;
    const without = updateStrand(result, path, (strand) =>
      strand.filter((_, index) => index !== gap),
    );
    if (JSON.stringify(without) === JSON.stringify(root)) return found;
  }
  const ranges = rangesOf(sourceMap);
  let nearest: Position = { path: [], gap: 0 };
  let least = Infinity;
  for (const position of positionsIn(root, config)) {
    const at = offsetInRanges(position, root, ranges);
    if (at === undefined || isInsideOne(position, root, ranges)) continue;
    const distance = Math.abs(at - offset);
    if (distance < least) [nearest, least] = [position, distance];
  }
  return nearest;
}

/**
 * What a selected run of the text is in the contents: the beads it came from.
 * A bead with slots counts as a whole when all its text is selected, or only
 * text that's in none of its slots, as `/` or `\frac` is. Otherwise it's what's
 * selected inside. It's `undefined` when the run is only text that no bead
 * came from, such as a space.
 *
 * Mapping each end on its own wouldn't do: the caret after the `2` in `1/2` is
 * after the whole fraction.
 */
export function selectionAt(
  { start, end }: TextRange,
  { root, sourceMap }: ReadText,
  config: NavigationConfig,
): Selection | undefined {
  const ranges = rangesOf(sourceMap);
  const select = (strand: Strand, path: PathStep[]): Selection | undefined => {
    const touched = strand.flatMap((from, index) => {
      const range = ranges.get(from);
      return range && range.start < end && range.end > start
        ? [{ from, index, range }]
        : [];
    });
    const [first] = touched;
    if (!first) return undefined;
    const isPart = start > first.range.start || end < first.range.end;
    if (touched.length === 1 && isPart) {
      const inside = presentSlots(first.from, config).flatMap(
        ({ address, strand: contents }) =>
          select(contents, [
            ...path,
            { bead: first.index, ...address } as PathStep,
          ]) ?? [],
      );
      if (inside.length > 0) {
        return { anchor: inside[0]!.anchor, head: inside.at(-1)!.head };
      }
    }
    return {
      anchor: { path, gap: first.index },
      head: { path, gap: touched.at(-1)!.index + 1 },
    };
  };
  return select(root, []);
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

export interface TextRange {
  start: number;
  end: number;
}

/**
 * The part of the text each bead came from. Beads that came from one thing
 * together, such as the letters of a LaTeX command, all have the whole of it,
 * unless there's a character for each.
 */
export function rangesOf(
  sourceMap: FormatReadResult["sourceMap"],
): ReadonlyMap<Bead, TextRange> {
  const all = [...sourceMap];
  for (const entry of all) all.push(...entry.parts);
  const ranges = new Map<Bead, TextRange>();
  // The entries inside an entry say more, so they go first. What they leave,
  // such as the script in `x^2`, came from the text between them.
  for (const { result, range } of all.reverse()) {
    for (let index = 0; index < result.length; index++) {
      if (ranges.has(result[index]!)) continue;
      const first = index;
      while (index + 1 < result.length && !ranges.has(result[index + 1]!)) {
        index++;
      }
      const start = ranges.get(result[first - 1]!)?.end ?? range.start;
      const end = ranges.get(result[index + 1]!)?.start ?? range.end;
      const beads = result.slice(first, index + 1);
      const shared = { start, end };
      const each = end - start === beads.length;
      for (const [offset, from] of beads.entries()) {
        ranges.set(
          from,
          each ? { start: start + offset, end: start + offset + 1 } : shared,
        );
      }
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

/** Whether a position is inside something that beads came from together. */
function isInsideOne(
  { path, gap }: Position,
  root: Strand,
  ranges: ReadonlyMap<Bead, TextRange>,
): boolean {
  const strand = strandAt(root, path);
  const [before, after] = [strand[gap - 1], strand[gap]];
  return !!before && !!after && ranges.get(before) === ranges.get(after);
}
