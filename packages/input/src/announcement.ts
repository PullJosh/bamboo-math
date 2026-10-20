import type { NavigationConfig } from "./config.js";
import { findArray, type LayoutNode } from "./layout.js";
import { beadType } from "./nav-tree.js";
import {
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
import type { MoveKey } from "./selection.js";
import { edgeWord, selectionAnnouncement } from "./selection-announcement.js";
import type { InputState } from "./state.js";
import type { Bead, Strand } from "./strand.js";

// The default announcement (ADR 0019): what a transaction says when its key
// handler announced nothing, worked out from the states before and after it
// (after any shorthand) and the actions it took. Wording follows #74.

/** One action a transaction took, as the default announcement sees it. */
export type TakenAction =
  | { action: "move"; key: MoveKey; shift: boolean }
  | { action: "select" }
  | { action: "edit" }
  | { action: "other" };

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
  // Edits and selections are announced by rules of their own.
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
    if (inside) return this.jump(head);
    return this.read(strandAt(this.root, path), start, start + length);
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
