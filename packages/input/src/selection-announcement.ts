import type { AnnouncementInput, Words } from "./announcement.js";
import {
  sameAddress,
  samePath,
  samePosition,
  strandAt,
  type SlotAddress,
} from "./position.js";
import {
  rangeOf,
  sameCoverage,
  type Range,
  type SlotRange,
  type StrandRange,
} from "./range.js";
import type { SlotNames } from "./reading.js";
import type { MoveKey } from "./selection.js";
import type { InputState } from "./state.js";

// The default announcement when a selection is made, changed or dropped
// (#74): how the range changed, never where the head or anchor is.

/**
 * What a transaction that leaves or makes a selection says, or `undefined`
 * when the range covers what it covered before and no move key was pressed.
 */
export function selectionAnnouncement(
  input: AnnouncementInput,
  words: Words,
): string | undefined {
  const { before, after, actions, config, verbosity } = input;
  const last = actions.at(-1);
  if (collapsed(after) && last?.action !== "move") {
    // Dropped by something other than a move key, such as Tab.
    const to = after.selection.head;
    const jump =
      last?.action === "select" &&
      !samePosition(before.selection.head, to) &&
      to.path.length > 0;
    // A jump says only where it lands, as from a caret.
    return jump ? words.jump(to) : "unselected";
  }
  if (last?.action === "move" && !last.shift) {
    // Left and Right collapse the selection where it was; the other keys
    // move on from the head, and say only the move.
    if (last.key === "ArrowLeft" || last.key === "ArrowRight") {
      return "unselected";
    }
    return words.move(before.selection.head, after.selection.head, last.key);
  }
  const was = rangeOf(before.root, before.selection, config);
  const now = rangeOf(after.root, after.selection, config);
  if (sameCoverage(was, now)) {
    // A Shift move that can't change the range is at an edge (ADR 0006).
    return last?.action === "move" ? edgeWord(last.key) : undefined;
  }
  if (verbosity !== "verbose") {
    if (last?.action === "move" && last.key === "Home") {
      return "selected to start";
    }
    if (last?.action === "move" && last.key === "End") {
      return "selected to end";
    }
  }
  const all = after.root.length;
  if (
    last?.action === "select" &&
    now.kind === "strand" &&
    now.path.length === 0 &&
    now.start === 0 &&
    now.end === all
  ) {
    return verbosity === "verbose"
      ? `${words.read(after.root, 0, all)} selected`
      : "all selected";
  }
  return new Change(input, words).between(was, now);
}

/**
 * What a move that can't go further says: "start" or "end", or "top" or
 * "bottom" for Up and Down (#74).
 */
export function edgeWord(key: MoveKey): string {
  return {
    ArrowLeft: "start",
    ArrowRight: "end",
    ArrowUp: "top",
    ArrowDown: "bottom",
    Home: "start",
    End: "end",
  }[key];
}

function collapsed(state: InputState): boolean {
  return samePosition(state.selection.anchor, state.selection.head);
}

/** The words for a change from one range to another. */
class Change {
  constructor(
    private readonly input: AnnouncementInput,
    private readonly words: Words,
  ) {}

  between(was: Range, now: Range): string | undefined {
    if (
      was.kind === "strand" &&
      now.kind === "strand" &&
      samePath(was.path, now.path)
    ) {
      return this.alongStrand(was, now);
    }
    if (
      was.kind === "slots" &&
      now.kind === "slots" &&
      samePath(was.path, now.path) &&
      was.bead === now.bead
    ) {
      return this.amongSlots(was, now);
    }
    // Out to a strand holding the bead the range was in: that bead is
    // covered whole now, so it's named rather than read.
    if (now.kind === "strand" && holds(now, was)) {
      return selected(this.around(now, was));
    }
    // Back into a bead the range covered whole.
    if (was.kind === "strand" && holds(was, now)) {
      return joined(unselected(this.around(was, now)), this.covering(now));
    }
    // Between a strand range and a slot range: what the range now covers.
    return this.covering(now) ?? unselected([this.cover(was)]);
  }

  /** "x selected", or `undefined` for an empty range. */
  private covering(range: Range): string | undefined {
    return isEmpty(range) ? undefined : selected([this.cover(range)]);
  }

  /** What a range covers, read aloud or named slot by slot. */
  private cover(range: Range): string {
    if (range.kind === "strand") {
      const strand = strandAt(this.input.after.root, range.path);
      return this.words.read(strand, range.start, range.end);
    }
    return this.slots(range, range.slots).join(", ");
  }

  /** The beads gained and lost along one strand. */
  private alongStrand(was: StrandRange, now: StrandRange): string | undefined {
    const strand = strandAt(this.input.after.root, now.path);
    const read = ([start, end]: [number, number]) =>
      this.words.read(strand, start, end);
    const lost = outside(was, now).map(read);
    const gained = outside(now, was).map(read);
    return joined(unselected(lost), selected(gained));
  }

  /**
   * The parts of `outer` around the bead that holds `inner`: the beads before
   * it read aloud, the bead's name, then the beads after it.
   */
  private around(outer: StrandRange, inner: Range): string[] {
    const { bead } = beadHolding(inner, outer.path.length);
    const strand = strandAt(this.input.after.root, outer.path);
    const name = this.input.readers[strand[bead]!.type]!.name;
    const parts: string[] = [];
    if (outer.start < bead) {
      parts.push(this.words.read(strand, outer.start, bead));
    }
    parts.push(name);
    if (bead + 1 < outer.end) {
      parts.push(this.words.read(strand, bead + 1, outer.end));
    }
    return parts;
  }

  /**
   * The slots gained and lost in one bead. In a grid, only the rows or the
   * columns that changed.
   */
  private amongSlots(was: SlotRange, now: SlotRange): string | undefined {
    const [a, b] = [grid(was.slots), grid(now.slots)];
    if (a && b) {
      for (const axis of ["row", "col"] as const) {
        const other = axis === "row" ? "col" : "row";
        if (!sameNumbers(a[other], b[other])) continue;
        const lost = a[axis].filter((n) => !b[axis].includes(n));
        const gained = b[axis].filter((n) => !a[axis].includes(n));
        const say = (ns: number[]) =>
          ns.length > 0
            ? [numbered(axis === "row" ? "row" : "column", ns)]
            : [];
        return joined(unselected(say(lost)), selected(say(gained)));
      }
      return selected([this.cover(now)]);
    }
    const missing = (from: SlotAddress[], other: SlotAddress[]) =>
      from.filter((slot) => !other.some((o) => sameAddress(o, slot)));
    const lost = missing(was.slots, now.slots);
    const gained = missing(now.slots, was.slots);
    return joined(
      unselected(lost.length > 0 ? this.slots(was, lost) : []),
      selected(gained.length > 0 ? this.slots(now, gained) : []),
    );
  }

  /**
   * Some slots of a slot range's bead, named: "numerator and denominator",
   * whole items of a slot array ("cases 1 to 2"), or a block of a grid
   * ("rows 1 to 2, columns 1 to 3").
   */
  private slots(range: SlotRange, slots: SlotAddress[]): string[] {
    const strand = strandAt(this.input.after.root, range.path);
    const reader = this.input.readers[strand[range.bead]!.type]!;
    const names: string[] = [];
    const parts: string[] = [];
    const arrays = new Map<string, SlotAddress[]>();
    for (const slot of slots) {
      if (!("array" in slot)) {
        const { name, short } = (reader.slots as Record<string, SlotNames>)[
          slot.slot
        ]!;
        names.push(
          this.input.verbosity === "superbrief" ? (short ?? name) : name,
        );
        continue;
      }
      arrays.set(slot.array, [...(arrays.get(slot.array) ?? []), slot]);
    }
    if (names.length > 0) parts.push(list(names));
    for (const [array, items] of arrays) {
      const cells = grid(items);
      if (cells) {
        parts.push(numbered("row", cells.row), numbered("column", cells.col));
        continue;
      }
      const item = (reader.arrays as Record<string, { item: string }>)[array]!
        .item;
      const numbers = items.map((slot) => ("item" in slot ? slot.item : 0));
      parts.push(numbered(item, numbers));
    }
    return parts;
  }
}

/** "x selected", or nothing with no parts. */
function selected(parts: string[]): string | undefined {
  return parts.length > 0 ? `${parts.join(", ")} selected` : undefined;
}

/** "x unselected", or nothing with no parts. */
function unselected(parts: string[]): string | undefined {
  return parts.length > 0 ? `${parts.join(", ")} unselected` : undefined;
}

/** The phrases said, joined, or `undefined` if none is. */
function joined(...phrases: (string | undefined)[]): string | undefined {
  const said = phrases.filter((p): p is string => p !== undefined);
  return said.length > 0 ? said.join(", ") : undefined;
}

function isEmpty(range: Range): boolean {
  return range.kind === "strand" && range.start === range.end;
}

/** The runs of gaps `a` covers that `b` doesn't, in one strand. */
function outside(a: StrandRange, b: StrandRange): [number, number][] {
  const runs: [number, number][] = [];
  if (a.start < Math.min(a.end, b.start)) {
    runs.push([a.start, Math.min(a.end, b.start)]);
  }
  if (Math.max(a.start, b.end) < a.end) {
    runs.push([Math.max(a.start, b.end), a.end]);
  }
  return runs;
}

/**
 * The step, at `depth`, into the bead a range lies in: for a slot range at
 * that depth, its bead.
 */
function beadHolding(range: Range, depth: number): { bead: number } {
  if (range.kind === "slots" && range.path.length === depth) {
    return { bead: range.bead };
  }
  return range.path[depth]!;
}

/** Whether strand range `outer` covers, whole, a bead that `inner` lies in. */
function holds(outer: StrandRange, inner: Range): boolean {
  const depth = outer.path.length;
  const deeper =
    inner.path.length > depth ||
    (inner.kind === "slots" && inner.path.length === depth);
  if (!deeper || !samePath(inner.path.slice(0, depth), outer.path)) {
    return false;
  }
  const { bead } = beadHolding(inner, depth);
  return outer.start <= bead && bead < outer.end;
}

/** The rows and columns of some grid cells, or `null` if they aren't cells. */
function grid(slots: SlotAddress[]): { row: number[]; col: number[] } | null {
  if (!slots.every((slot) => "row" in slot)) return null;
  const cells = slots as Extract<SlotAddress, { row: number }>[];
  const unique = (ns: number[]) => [...new Set(ns)].sort((a, b) => a - b);
  return {
    row: unique(cells.map((cell) => cell.row)),
    col: unique(cells.map((cell) => cell.col)),
  };
}

function sameNumbers(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((n, i) => n === b[i]);
}

/** "row 2", or "rows 1 to 3", from indices counted from 0. */
function numbered(item: string, indices: number[]): string {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const first = sorted[0]! + 1;
  const last = sorted.at(-1)! + 1;
  return first === last
    ? `${item} ${first}`
    : `${plural(item)} ${first} to ${last}`;
}

/** "rows", "entries", "boxes". */
function plural(item: string): string {
  if (/[^aeiou]y$/.test(item)) return `${item.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/.test(item)) return `${item}es`;
  return `${item}s`;
}

/** "a", "a and b", "a, b and c". */
function list(names: string[]): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
