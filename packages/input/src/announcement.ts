import type { NavigationConfig, Platform } from "./config.js";
import { findArray, type LayoutNode } from "./layout.js";
import { beadType } from "./nav-tree.js";
import {
  sameAddress,
  samePath,
  samePosition,
  sharedDepth,
  strandAt,
  type PathStep,
  type Position,
} from "./position.js";
import {
  checkReaders,
  readAloud,
  type BeadReader,
  type BeadReaders,
  type RunReader,
  type SlotNames,
  type Verbosity,
} from "./reading.js";
import { rangeOf } from "./range.js";
import type { MoveKey } from "./selection.js";
import { edgeWord, selectionAnnouncement } from "./selection-announcement.js";
import type { SlotArrayRemoval } from "./slot-arrays.js";
import { presentSlots } from "./structure-edits.js";
import type { InputState } from "./state.js";
import type { Bead, Strand } from "./strand.js";

// The default announcement (ADR 0019): what a transaction says when its key
// handler announced nothing, worked out from the states before and after it
// (after any shorthand) and the actions it took. Wording follows #74.

/** One action a transaction took, as the default announcement sees it. */
export type TakenAction =
  | { action: "move"; key: MoveKey; shift: boolean }
  | { action: "select" }
  | {
      action: "edit";
      /** The `tx` method that took it, such as `"insert"`. */
      name: string;
      /** The slot removed, or the slot of the slot-array item removed. */
      slotPath?: readonly PathStep[];
      /** Which slot-array items were removed. */
      removal?: SlotArrayRemoval;
      /** The beads inserted. */
      beads?: readonly Bead[];
    }
  | { action: "other"; name: string };

/** Where a shorthand put its replacement: the beads it covers in a strand. */
export interface ShorthandReplacement {
  path: PathStep[];
  start: number;
  length: number;
}

/** What `defaultAnnouncement` works from. */
export interface AnnouncementInput {
  /** The state before the transaction. */
  before: InputState;
  /** The state after it, with any shorthand replaced. */
  after: InputState;
  /** The actions the transaction took, in order. */
  actions: readonly TakenAction[];
  /** Where a shorthand that fired put its replacement, if one did. */
  shorthand?: ShorthandReplacement;
  config: NavigationConfig;
  /** A bead reader for every bead type in the config, keyed by its name. */
  readers: BeadReaders;
  /** Run readers, in priority order. */
  runReaders: readonly RunReader[];
  verbosity: Verbosity;
  /** The platform, since typed characters are only said off Windows. */
  platform: Platform;
  /** The key pressed, when the transaction is a key press's. */
  key?: string;
}

/**
 * The default announcement for a transaction, or `undefined` when it has
 * nothing to say. Throws if a bead type in the config has no bead reader.
 */
export function defaultAnnouncement(
  input: AnnouncementInput,
): string | undefined {
  checkReaders(input.config, input.readers);
  const words = new Words(input);
  const { before, after, actions, shorthand } = input;
  if (shorthand) return words.shorthand(shorthand);
  const edit = words.edit();
  if (edit !== undefined) return edit;
  // Selections are announced by rules of their own.
  if (before.root !== after.root) return undefined;
  if (!collapsed(before) || !collapsed(after)) {
    return selectionAnnouncement(input, words);
  }
  const last = actions.at(-1);
  if (last?.action === "move") {
    // Shift with nowhere to go, from a caret: the edge it's at.
    if (last.shift) return edgeWord(last.key);
    return words.move(before.selection.head, after.selection.head, last.key);
  }
  if (last?.action === "select") {
    const from = before.selection.head;
    const to = after.selection.head;
    // Backspace and Delete in `move` mode move as Left and Right would.
    if (input.key === "Backspace" || input.key === "Delete") {
      const key = input.key === "Backspace" ? "ArrowLeft" : "ArrowRight";
      return words.move(from, to, key);
    }
    if (samePosition(from, to)) return undefined;
    // Within one strand, as the chunk keys move, what the caret crossed.
    if (samePath(from.path, to.path)) {
      const strand = strandAt(after.root, to.path);
      return words.read(
        strand,
        Math.min(from.gap, to.gap),
        Math.max(from.gap, to.gap),
      );
    }
    if (to.path.length === 0) return undefined;
    return words.jump(to);
  }
  return undefined;
}

function collapsed(state: InputState): boolean {
  return samePosition(state.selection.anchor, state.selection.head);
}

/** The words announcements are made of, at one verbosity. */
export class Words {
  private readonly root: Strand;
  constructor(private readonly input: AnnouncementInput) {
    this.root = input.after.root;
  }

  private get verbosity(): Verbosity {
    return this.input.verbosity;
  }

  /**
   * The beads from `start` to `end` of a strand read aloud, as whole-expression
   * reading reads them. Run readers see the whole strand, so a minus is
   * "negative" or "minus" by what comes before it, but only take runs that
   * end within the beads read.
   */
  read(strand: Strand, start: number, end: number): string {
    const { readers, runReaders } = this.input;
    const slice = strand.slice(start, end);
    return readAloud(slice, this.input.config, {
      readers,
      runReaders: runReaders.map((runReader) =>
        within(runReader, strand, slice, start),
      ),
      verbosity: this.verbosity,
    });
  }

  /** What a move from `from` to `to` by `key` says. */
  move(from: Position, to: Position, key: MoveKey): string {
    if (key === "Home" || key === "End") {
      return this.edge(to, key === "Home" ? "start" : "end");
    }
    if (samePosition(from, to)) {
      return {
        ArrowLeft: "start",
        ArrowRight: "end",
        ArrowUp: "top",
        ArrowDown: "bottom",
      }[key];
    }
    // Up and Down only reach the root strand when they go to its edges.
    if ((key === "ArrowUp" || key === "ArrowDown") && to.path.length === 0) {
      return this.edge(to, key === "ArrowUp" ? "start" : "end");
    }
    const depth = sharedDepth(from.path, to.path);
    if (depth === from.path.length && depth === to.path.length) {
      const strand = strandAt(this.root, to.path);
      const start = Math.min(from.gap, to.gap);
      return this.read(strand, start, Math.max(from.gap, to.gap));
    }
    const parts: string[] = [];
    const left = from.path.slice(depth);
    const entered = to.path.slice(depth);
    const across =
      left.length > 0 &&
      entered.length > 0 &&
      left[0]!.bead === entered[0]!.bead;
    // Out of each bead left, innermost first, but not the one the move stays
    // in, going from slot to slot.
    for (let i = left.length - 1; i >= (across ? 1 : 0); i--) {
      const bead = this.beadAt(from.path.slice(0, depth + i), left[i]!, true);
      parts.push(
        this.verbosity === "superbrief" ? "out" : `out of ${bead.name}`,
      );
    }
    for (const [i, step] of entered.entries()) {
      const outer = to.path.slice(0, depth + i);
      parts.push(
        i === 0 && across
          ? this.between(outer, left[0]!, step)
          : this.enter(outer, step),
      );
    }
    if (entered.length > 0 && strandAt(this.root, to.path).length === 0) {
      parts.push("blank");
    }
    return parts.join(", ");
  }

  /** What a jump to `to`, as Tab makes, says: the slot it lands in. */
  jump(to: Position): string {
    const step = to.path.at(-1)!;
    const outer = to.path.slice(0, -1);
    const blank = strandAt(this.root, to.path).length === 0;
    return [this.enter(outer, step), ...(blank ? ["blank"] : [])].join(", ");
  }

  /** What a shorthand's replacement says. */
  shorthand(replacement: ShorthandReplacement): string {
    const { head } = this.input.after.selection;
    const { path, start, length } = replacement;
    const inside =
      head.path.length > path.length &&
      sharedDepth(head.path, path) === path.length &&
      head.path[path.length]!.bead >= start &&
      head.path[path.length]!.bead < start + length;
    if (inside) return this.built(head);
    return this.read(strandAt(this.root, path), start, start + length);
  }

  /**
   * What an edit says, or `undefined` when it says nothing or isn't an edit:
   * undo and redo, the clipboard, and changes to the contents.
   */
  edit(): string | undefined {
    const { before, after, actions } = this.input;
    const verbose = this.verbosity === "verbose";
    const names = actions.flatMap((a) => ("name" in a ? [a.name] : []));
    const travel = [...names]
      .reverse()
      .find((n) => n === "undo" || n === "redo");
    if (travel) return this.travel(travel);
    if (names.includes("setClipboard")) {
      const word = names.includes("delete") ? "cut" : "copied";
      return verbose ? `${word} ${this.selected()}` : word;
    }
    if (before.root === after.root) return undefined;
    const { head } = after.selection;
    if (names.includes("paste")) {
      return ["pasted", ...this.whereCaret(head)].join(", ");
    }
    const removal = [...actions]
      .reverse()
      .find((a) => a.action === "edit" && a.slotPath !== undefined);
    if (removal?.action === "edit") return this.deleted(this.removed(removal));
    if (names.includes("unwrap")) {
      const { name } = this.changedBead();
      return verbose ? `${name} removed, contents kept` : `removed ${name}`;
    }
    if (
      names.includes("addOptionalSlot") ||
      names.includes("addSlotArrayItem")
    ) {
      return this.jump(head);
    }
    const inserted = [...actions]
      .reverse()
      .find((a) => a.action === "edit" && a.name === "insert");
    const beads = inserted?.action === "edit" ? inserted.beads : undefined;
    const typed = beads?.every((b: Bead) => b.type === "char");
    if (names.includes("wrap") || (beads && !typed)) {
      return head.path.length > 0 ? this.built(head) : undefined;
    }
    if (beads && typed && collapsed(after)) {
      // Screen readers on Windows echo typed characters themselves.
      if (this.input.platform === "windows") return undefined;
      const strand = strandAt(this.root, head.path);
      return this.read(strand, head.gap - beads.length, head.gap);
    }
    if (names.includes("delete")) {
      if (!collapsed(before)) return this.deleted(this.selected());
      const change = diff(before.root, after.root, this.input.config);
      return this.deleted(
        this.named(change.from, change.start, change.fromEnd, true),
      );
    }
    return undefined;
  }

  /** "x deleted" in verbose, "x" otherwise. */
  private deleted(what: string): string {
    return this.verbosity === "verbose" ? `${what} deleted` : what;
  }

  /**
   * What undo or redo says: verbose names the edit it took back or brought
   * back ("undo typing x 2", "undo paste"), brief and superbrief only
   * "undo" or "redo".
   */
  private travel(which: "undo" | "redo"): string {
    const { before, after } = this.input;
    if (before.root === after.root) return `nothing to ${which}`;
    if (this.verbosity !== "verbose") return which;
    if (before.history[which].at(-1)?.pasted) return `${which} paste`;
    // The edit as it was first made: from the contents without it to the
    // contents with it.
    const [without, made] =
      which === "undo" ? [after.root, before.root] : [before.root, after.root];
    const change = diff(without, made, this.input.config);
    const gone = change.fromEnd > change.start;
    const added = change.toEnd > change.start;
    if (!added) {
      return `${which} deleting ${this.named(change.from, change.start, change.fromEnd)}`;
    }
    const addedBeads = change.to.slice(change.start, change.toEnd);
    const what = addedBeads.every((b) => b.type === "char")
      ? `typing ${this.read(change.to, change.start, change.toEnd)}`
      : this.named(change.to, change.start, change.toEnd);
    return [
      `${which} ${what}`,
      ...(gone ? [this.read(change.from, change.start, change.fromEnd)] : []),
    ].join(", ");
  }

  /** What the selection before the transaction covered, read aloud. */
  private selected(): string {
    const { before, config } = this.input;
    const range = rangeOf(before.root, before.selection, config);
    if (range.kind === "strand") {
      const strand = strandAt(before.root, range.path);
      return this.read(strand, range.start, range.end);
    }
    return range.slots
      .map((address) => {
        const step = { bead: range.bead, ...address } as PathStep;
        const strand = strandAt(before.root, [...range.path, step]);
        return this.read(strand, 0, strand.length);
      })
      .join(", ");
  }

  /**
   * Beads read aloud, except that a single bead with slots is only named
   * ("fraction"), or, with `onlyEmpty`, only when its slots are all empty.
   */
  private named(
    strand: Strand,
    start: number,
    end: number,
    onlyEmpty = false,
  ): string {
    const bead = strand[start];
    const empty =
      bead &&
      presentSlots(bead, this.input.config).every((s) => s.strand.length === 0);
    if (
      end - start === 1 &&
      bead &&
      bead.type !== "char" &&
      (!onlyEmpty || empty)
    ) {
      return this.input.readers[bead.type]!.name;
    }
    return this.read(strand, start, end);
  }

  /** The reader of the bead the transaction changed, as it was before. */
  private changedBead(): BeadReader {
    const { before, after, config, readers } = this.input;
    const change = diff(before.root, after.root, config);
    return readers[change.from[change.start]!.type]!;
  }

  /**
   * What an optional slot or slot-array item removed is called: the slot's
   * name ("index", superbrief its short name), or the item's ("case", "row",
   * "column").
   */
  private removed(action: Extract<TakenAction, { action: "edit" }>): string {
    const slotPath = action.slotPath!;
    const step = slotPath.at(-1)!;
    const reader = this.beadAt(slotPath.slice(0, -1), step, true);
    if (action.removal === "row") return "row";
    if (action.removal === "col") return "column";
    if (action.removal === "item" && "array" in step) {
      return (reader.arrays as Record<string, { item: string }>)[step.array]!
        .item;
    }
    const names = (reader.slots as Record<string, SlotNames>)[step.slot]!;
    return this.verbosity === "superbrief"
      ? (names.short ?? names.name)
      : names.name;
  }

  /**
   * Where a caret landed, as after a paste: "end", "end of numerator", or the
   * slot it's in; nothing in the middle of the root strand.
   */
  private whereCaret(at: Position): string[] {
    const strand = strandAt(this.root, at.path);
    if (at.gap === 0) return [this.edge(at, "start")];
    if (at.gap === strand.length) return [this.edge(at, "end")];
    const step = at.path.at(-1);
    if (!step) return [];
    return this.slotLabel(at.path.slice(0, -1), step);
  }

  /**
   * What building a structure says, with the caret in one of its slots: the
   * bead and the slot, as entering it ("fraction, denominator, blank"). Brief
   * and superbrief leave out the slot when it's the bead's only one ("root,
   * blank").
   */
  private built(at: Position): string {
    const outer = at.path.slice(0, -1);
    const step = at.path.at(-1)!;
    const bead = strandAt(this.root, outer)[step.bead]!;
    const only = presentSlots(bead, this.input.config).length === 1;
    const label =
      this.verbosity !== "verbose" && only ? [] : this.slotLabel(outer, step);
    const blank = strandAt(this.root, at.path).length === 0;
    const { name } = this.beadAt(outer, step);
    return [name, ...label, ...(blank ? ["blank"] : [])].join(", ");
  }

  /** "start of numerator", or "start" at the input's edge. */
  private edge(at: Position, which: "start" | "end"): string {
    const step = at.path.at(-1);
    if (!step) return which;
    const outer = at.path.slice(0, -1);
    return `${which} of ${this.slotLabel(outer, step).join(", ")}`;
  }

  /**
   * Entering a slot: verbose names the bead and the slot ("fraction,
   * numerator"), brief the slot, superbrief its short name.
   */
  private enter(outer: PathStep[], step: PathStep): string {
    const label = this.slotLabel(outer, step);
    if (this.verbosity !== "verbose") return label.join(", ");
    return [this.beadAt(outer, step).name, ...label].join(", ");
  }

  /**
   * Going from one slot of a bead to another: the new slot's name. Between
   * the items of a slot array, verbose names the item in full ("row 2,
   * column 1"), brief and superbrief only what changed ("row 2").
   */
  private between(outer: PathStep[], from: PathStep, to: PathStep): string {
    const label = this.slotLabel(outer, to);
    if (this.verbosity === "verbose" || !("array" in to)) {
      return label.join(", ");
    }
    const was = this.slotLabel(outer, from);
    return label.filter((part, i) => was[i] !== part).join(", ");
  }

  /**
   * The parts of a slot's name: its name ("numerator", superbrief "num"); in
   * a slot array its item ("case 2"), or its row and column in a grid, then
   * its name if the item has several slots.
   */
  private slotLabel(outer: PathStep[], step: PathStep): string[] {
    const reader = this.beadAt(outer, step);
    const names = (reader.slots as Record<string, SlotNames>)[step.slot]!;
    const name =
      this.verbosity === "superbrief"
        ? (names.short ?? names.name)
        : names.name;
    if (!("array" in step)) return [name];
    const bead = strandAt(this.root, outer)[step.bead]!;
    const layout = beadType(bead, this.input.config).layout;
    const several = slotCount(findArray(layout, step.array)!.template) > 1;
    const item =
      "item" in step
        ? [
            `${(reader.arrays as Record<string, { item: string }>)[step.array]!.item} ${step.item + 1}`,
          ]
        : [`row ${step.row + 1}`, `column ${step.col + 1}`];
    return several ? [...item, name] : item;
  }

  /** The bead reader of the bead a step goes into. */
  private beadAt(
    outer: PathStep[],
    step: PathStep,
    before = false,
  ): BeadReader {
    const root = before ? this.input.before.root : this.root;
    const bead: Bead = strandAt(root, outer)[step.bead]!;
    return this.input.readers[bead.type]!;
  }
}

/**
 * A run reader that reads within a whole strand: given `slice`, the part of
 * it from `offset`, it reads at the same place in the whole strand, taking
 * only runs that end within the slice. The strands inside the slice's beads
 * are read as they are.
 */
export function within(
  runReader: RunReader,
  strand: Strand,
  slice: Strand,
  offset: number,
): RunReader {
  return {
    read(read, start, context) {
      if (read !== slice) return runReader.read(read, start, context);
      const run = runReader.read(strand, offset + start, context);
      return run && start + run.length <= slice.length ? run : undefined;
    },
  };
}

export function slotCount(node: LayoutNode): number {
  switch (node.kind) {
    case "slot":
      return 1;
    case "row":
    case "col":
      return node.children.reduce((n, child) => n + slotCount(child), 0);
    default:
      return slotCount(node.template);
  }
}

/**
 * Where two contents differ: the beads from `start` to `fromEnd` of a strand
 * in the first became those from `start` to `toEnd` of the same strand in
 * the second. It's the deepest strand holding the whole change.
 */
interface Change {
  from: Strand;
  to: Strand;
  start: number;
  fromEnd: number;
  toEnd: number;
}

/**
 * Where `from` and `to` differ. Beads an edit leaves alone keep their
 * identity, so they're compared by it.
 */
function diff(from: Strand, to: Strand, config: NavigationConfig): Change {
  let start = 0;
  while (start < from.length && from[start] === to[start]) start++;
  let fromEnd = from.length;
  let toEnd = to.length;
  while (
    fromEnd > start &&
    toEnd > start &&
    from[fromEnd - 1] === to[toEnd - 1]
  ) {
    fromEnd--;
    toEnd--;
  }
  const [a, b] = [from[start], to[start]];
  if (fromEnd - start === 1 && toEnd - start === 1 && a!.type === b!.type) {
    // The same bead with one slot changed: look in that slot.
    const as = presentSlots(a!, config);
    const bs = presentSlots(b!, config);
    const same =
      as.length === bs.length &&
      as.every((slot, i) => sameAddress(slot.address, bs[i]!.address));
    const changed = as.flatMap((slot, i) =>
      slot.strand === bs[i]?.strand ? [] : [i],
    );
    if (same && changed.length === 1) {
      const i = changed[0]!;
      return diff(as[i]!.strand, bs[i]!.strand, config);
    }
  }
  return { from, to, start, fromEnd, toEnd };
}
