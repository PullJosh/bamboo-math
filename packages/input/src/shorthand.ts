import { bead, type BeadType } from "./bead-type.js";
import { char } from "./bead-types.js";
import { caretAt, updateStrand } from "./edit.js";
import { samePosition, strandAt, type Position } from "./position.js";
import type { Snapshot } from "./state.js";
import type { Bead, Strand } from "./strand.js";

/** A value that counts as no match when a shorthand's `test` returns it. */
type NoMatch = false | 0 | "" | null | undefined;

/**
 * What a shorthand matches, in the beads just before the caret:
 *
 * - a string: a run of char beads, one per character, matched exactly (so
 *   case-sensitively)
 * - a list of beads, compared deeply, slot contents and all
 * - `{ length, test }`: `test` gets the `length` beads just before the caret
 *   and returns a falsy value for no match, or `true` or details for a match.
 *   The details are passed to the shorthand's `replace`.
 */
export type ShorthandMatch<Details = true> =
  | string
  | readonly Bead[]
  | {
      length: number;
      test(beads: readonly Bead[]): Details | NoMatch;
    };

/**
 * A run of beads that, as soon as the user finishes typing it, is replaced
 * with something else. Make one with `defineShorthand`.
 */
export interface Shorthand {
  /** Unique among the input's shorthands. Filter by it to remove one. */
  name: string;
  /** The bead types the shorthand may create. Each must be in the config. */
  beadTypes: readonly BeadType[];
  /**
   * What the shorthand matches. A string or a list of beads, normalized to
   * the exact beads to match.
   */
  match:
    | { beads: readonly Bead[] }
    | { length: number; test(beads: readonly Bead[]): unknown };
  /** The beads that replace a match, given its details. */
  replace(details: unknown): readonly Bead[];
  /**
   * Where the caret lands, relative to the replacement: a path whose first
   * step counts beads from the start of the replacement, and a gap. After
   * the replacement when omitted.
   */
  caret?: Position;
}

/**
 * Defines a shorthand. `match` is a string, a list of beads, or a function
 * over the last few beads (see `ShorthandMatch`). `replace` is a string of
 * chars, a list of beads, or a function of the match's details returning
 * beads. `caret` says where the caret lands in the replacement, as a position
 * relative to it: `{ path: [{ bead: 0, slot: "radicand" }], gap: 0 }` puts it
 * at the start of the first bead's radicand. It lands after the replacement
 * when omitted.
 */
export function defineShorthand<Details = true>(definition: {
  name: string;
  match: ShorthandMatch<Details>;
  replace: string | readonly Bead[] | ((details: Details) => readonly Bead[]);
  caret?: Position;
  beadTypes: readonly BeadType[];
}): Shorthand {
  const { name, match, replace, caret, beadTypes } = definition;
  return {
    name,
    beadTypes,
    match:
      typeof match === "string"
        ? { beads: charsOf(match) }
        : "test" in match
          ? match
          : { beads: match },
    replace:
      typeof replace === "string"
        ? () => charsOf(replace)
        : typeof replace === "function"
          ? (details) => replace(details as Details)
          : () => structuredClone(replace) as Bead[],
    ...(caret && { caret }),
  };
}

function charsOf(text: string): Bead[] {
  return [...text].map((value) => bead(char, { value }));
}

/** Whether two values are deeply equal, as plain data. */
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return (
    aKeys.length === bKeys.length &&
    aKeys.every((key) =>
      equal(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
      ),
    )
  );
}

function startsWith(beads: readonly Bead[], prefix: readonly Bead[]): boolean {
  return (
    prefix.length <= beads.length && prefix.every((b, i) => equal(b, beads[i]))
  );
}

/**
 * Throws if one string or bead-list shorthand is a prefix of another (or the
 * same), since the shorter could never fire (ADR 0008).
 */
export function checkShorthandPrefixes(shorthands: readonly Shorthand[]): void {
  const exact = shorthands.filter((s) => "beads" in s.match);
  for (const [i, a] of exact.entries()) {
    for (const b of exact.slice(i + 1)) {
      const [short, long] =
        beadsOf(a).length <= beadsOf(b).length ? [a, b] : [b, a];
      if (startsWith(beadsOf(long), beadsOf(short))) {
        throw new Error(
          `The shorthand "${short.name}" is a prefix of the shorthand "${long.name}", so it could never fire.`,
        );
      }
    }
  }
}

function beadsOf(shorthand: Shorthand): readonly Bead[] {
  return (shorthand.match as { beads: readonly Bead[] }).beads;
}

/** A shorthand completed at the caret: what it replaces, and its details. */
interface Completed {
  shorthand: Shorthand;
  length: number;
  details: unknown;
}

/**
 * The shorthand that fires at the caret, if any (ADR 0008). Of the shorthands
 * the beads just before the caret complete, the longest wins, and ties go to
 * the earliest. A string or bead-list shorthand is held back when the beads
 * ending at the caret, its match included, are a proper prefix of a longer
 * string or bead-list shorthand.
 */
function completedAt(
  before: readonly Bead[],
  shorthands: readonly Shorthand[],
): Completed | undefined {
  let best: Completed | undefined;
  for (const shorthand of shorthands) {
    const completed = complete(shorthand, before);
    if (!completed) continue;
    if ("beads" in shorthand.match && heldBack(completed, before, shorthands)) {
      continue;
    }
    if (!best || completed.length > best.length) best = completed;
  }
  return best;
}

function complete(
  shorthand: Shorthand,
  before: readonly Bead[],
): Completed | undefined {
  const { match } = shorthand;
  const length = "beads" in match ? match.beads.length : match.length;
  if (length === 0 || length > before.length) return undefined;
  const run = before.slice(before.length - length);
  if ("beads" in match) {
    return startsWith(run, match.beads)
      ? { shorthand, length, details: true }
      : undefined;
  }
  const details = match.test(run);
  return details ? { shorthand, length, details } : undefined;
}

function heldBack(
  completed: Completed,
  before: readonly Bead[],
  shorthands: readonly Shorthand[],
): boolean {
  return shorthands.some((other) => {
    if (!("beads" in other.match)) return false;
    const longer = other.match.beads;
    for (let k = completed.length + 1; k < longer.length; k++) {
      if (k > before.length) return false;
      if (startsWith(longer, before.slice(before.length - k))) return true;
    }
    return false;
  });
}

/**
 * The state with the shorthand that fires at its caret replaced, and the
 * shorthand that fired, or `undefined` if none does.
 */
export function applyShorthands<S extends Snapshot>(
  state: S,
  shorthands: readonly Shorthand[],
): { state: S; shorthand: Shorthand } | undefined {
  const { anchor, head } = state.selection;
  if (!samePosition(anchor, head)) return undefined;
  const { path, gap } = head;
  const completed = completedAt(
    strandAt(state.root, path).slice(0, gap),
    shorthands,
  );
  if (!completed) return undefined;
  const { shorthand, length, details } = completed;
  const replacement = shorthand.replace(details);
  const start = gap - length;
  const root = updateStrand(state.root, path, (strand: Strand) => [
    ...strand.slice(0, start),
    ...replacement,
    ...strand.slice(gap),
  ]);
  const caret = shorthand.caret ?? { path: [], gap: replacement.length };
  const [first, ...rest] = caret.path;
  const position: Position = first
    ? {
        path: [...path, { ...first, bead: first.bead + start }, ...rest],
        gap: caret.gap,
      }
    : { path: [...path], gap: start + caret.gap };
  return {
    state: { ...state, root, selection: caretAt(position) },
    shorthand,
  };
}

/**
 * Whether an edit from `before` newly inserted the bead just before the
 * caret. Edits share the beads they leave alone, so the bead is new when the
 * edit left more copies of it, by identity, than there were: none, for a bead
 * made fresh, or one more, for a key handler that inserts the same bead
 * object again. Shorthands only run when it is.
 */
export function insertedBeforeCaret(before: Strand, after: Snapshot): boolean {
  if (before === after.root) return false;
  const { anchor, head } = after.selection;
  if (!samePosition(anchor, head) || head.gap === 0) return false;
  const bead = strandAt(after.root, head.path)[head.gap - 1]!;
  return copies(after.root, bead) > copies(before, bead);
}

/** How many times `target` appears, by identity, anywhere in the contents. */
function copies(strand: Strand, target: Bead): number {
  const visit = (value: unknown): number => {
    if (value === target) return 1;
    if (value === null || typeof value !== "object") return 0;
    if (Array.isArray(value)) return sum(value.map(visit));
    if ("slots" in value) return visit(Object.values((value as Bead).slots));
    // An item of a slot array: its slots, by name.
    return visit(Object.values(value));
  };
  return visit(strand);
}

function sum(numbers: number[]): number {
  return numbers.reduce((a, b) => a + b, 0);
}
