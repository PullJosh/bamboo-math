import {
  bead,
  char,
  strandAt,
  type PathStep,
  type Position,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import { samePosition } from "./strand-helpers.js";
import { caretAt, updateStrand } from "./edit.js";
import type { Snapshot } from "./state.js";

/** A value that counts as no match when a shorthand's `test` returns it. */
type NoMatch = false | 0 | "" | null | undefined;

/**
 * It's one of:
 *
 * - A string, such as `"sqrt"`. The characters must match exactly, including
 *   their case.
 * - A list of beads, for matching structures such as a fraction. A bead is one
 *   character or structure. Everything inside each bead must match too.
 * - An object, `{ length, test }`, for matching a pattern. `test` is a function
 *   that receives the last `length` beads before the caret. It returns `false`,
 *   or anything falsy, if they don't match. If they do, it returns `true`, or a
 *   value to pass on to `replace`.
 */
export type ShorthandMatch<Details = true> =
  | string
  | readonly Bead[]
  | {
      length: number;
      test(beads: readonly Bead[]): Details | NoMatch;
    };

// ADR 0029: shorthands are removed by turning off their plugin.
/**
 * A `Shorthand` is text that turns into something else as soon as the user
 * finishes typing it, such as `sqrt` becoming a square root. Undo brings back
 * what was typed.
 *
 * Make one with {@link defineShorthand}, and give it to an input in the
 * `shorthands` of a plugin. To remove a built-in one, turn off the plugin it
 * comes from, as in `defaults({ greek: false })`.
 */
export interface Shorthand {
  /** What the user types to set it off. */
  match: ShorthandMatch<unknown>;
  /**
   * Returns the beads to put in place of what was typed.
   *
   * @param details - What the `test` function of `match` returned, or `true` if
   *   `match` is a string or a list of beads.
   */
  replace(details: unknown): readonly Bead[];
  /**
   * Where the caret goes afterward, such as inside a new square root. By
   * default it goes after the replacement. The position is relative to the
   * replacement: in `{ path: [{ bead: 0, slot: "radicand" }], gap: 0 }`,
   * `bead: 0` is the first bead of the replacement, and `gap: 0` is the start
   * of its `radicand` slot.
   */
  caret?: Position;
  // ADR 0022.
  /**
   * How to list the shorthand on the input's help screen. Without this, it
   * isn't listed.
   */
  help?: ShorthandHelp;
}

/** Says how a shorthand is listed on the help screen, next to what to type. */
export interface ShorthandHelp {
  /** What the shorthand makes, such as "Square root". */
  name: string;
  /**
   * The heading to list it under, such as the built-in `"Structures"`, or one
   * of your own.
   */
  section?:
    | "Editing"
    | "Moving"
    | "Structures"
    | "Preferences"
    | "Review"
    | (string & {});
}

/**
 * Creates a typing shortcut for a math input: text that turns into something
 * else as soon as the user finishes typing it. The built-in ones include `pi`
 * for π and `sqrt` for a square root.
 *
 * To use it in an input, add it to the `shorthands` of a plugin, as in the
 * example. If the user undoes the change, they get back exactly what they
 * typed.
 *
 * A shorthand can't be the beginning of another one in the same input, or the
 * input throws an error when it's made. For example, `in` and `int` can't both
 * be shorthands. The built-in ones count too.
 *
 * @param definition - What to look for and what to replace it with.
 *
 * @returns The shorthand, ready for a plugin's `shorthands`.
 *
 * @example
 * ```ts
 * import {
 *   defaults,
 *   definePlugin,
 *   defineShorthand,
 * } from "@bamboo-math/input";
 * import { bead, radical } from "@bamboo-math/strands";
 *
 * const reals = defineShorthand({
 *   match: "RR",
 *   replace: "ℝ",
 *   help: { name: "Real numbers", section: "Symbols" },
 * });
 *
 * const squareRoot = defineShorthand({
 *   match: "surd",
 *   replace: [bead(radical)],
 *   // Put the caret under the root sign.
 *   caret: { path: [{ bead: 0, slot: "radicand" }], gap: 0 },
 *   help: { name: "Square root", section: "Structures" },
 * });
 *
 * const myShorthands = definePlugin("acme/shorthands", () => ({
 *   shorthands: [reals, squareRoot],
 * }));
 *
 * const plugins = [defaults(), myShorthands()];
 * ```
 */
export function defineShorthand<Details = true>(definition: {
  /** What the user types to set it off. */
  match: ShorthandMatch<Details>;
  /**
   * What to put in its place. It's one of:
   *
   * - A string, such as `"π"`.
   * - A list of beads, such as `[bead(radical)]` for an empty square root. A
   *   new copy is used each time.
   * - A function that returns a list of beads. It receives what the `test`
   *   function of `match` returned.
   */
  replace: string | readonly Bead[] | ((details: Details) => readonly Bead[]);
  /**
   * Where the caret goes afterward, such as inside a new square root. By
   * default it goes after the replacement. The position is relative to the
   * replacement: in `{ path: [{ bead: 0, slot: "radicand" }], gap: 0 }`,
   * `bead: 0` is the first bead of the replacement, and `gap: 0` is the start
   * of its `radicand` slot.
   */
  caret?: Position;
  /**
   * How to list the shorthand on the input's help screen. Without this, it
   * isn't listed.
   */
  help?: ShorthandHelp;
}): Shorthand {
  const { match, replace, caret, help } = definition;
  return {
    match,
    replace:
      typeof replace === "string"
        ? () => charsOf(replace)
        : typeof replace === "function"
          ? (details) => replace(details as Details)
          : () => structuredClone(replace) as Bead[],
    ...(caret && { caret }),
    ...(help && { help }),
  };
}

function charsOf(text: string): Bead[] {
  return [...text].map((value) => bead(char, { value }));
}

/**
 * The exact beads a string or bead-list shorthand matches, or `undefined`
 * for one that matches with a function.
 */
export function exactBeads(shorthand: Shorthand): readonly Bead[] | undefined {
  const { match } = shorthand;
  if (typeof match !== "string") return "test" in match ? undefined : match;
  let beads = matchedChars.get(shorthand);
  if (!beads) matchedChars.set(shorthand, (beads = charsOf(match)));
  return beads;
}

/** The chars each string shorthand matches, made once. */
const matchedChars = new WeakMap<Shorthand, readonly Bead[]>();

/** How a shorthand reads in an error message. */
function describe(shorthand: Shorthand): string {
  const { match } = shorthand;
  return typeof match === "string"
    ? `the shorthand "${match}"`
    : "test" in match
      ? "a shorthand"
      : `the shorthand ${JSON.stringify(match)}`;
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
  const exact = shorthands.flatMap((shorthand) => {
    const beads = exactBeads(shorthand);
    return beads ? [{ shorthand, beads }] : [];
  });
  for (const [i, a] of exact.entries()) {
    for (const b of exact.slice(i + 1)) {
      const [short, long] = a.beads.length <= b.beads.length ? [a, b] : [b, a];
      if (startsWith(long.beads, short.beads)) {
        throw new Error(
          `${capitalize(describe(short.shorthand))} is a prefix of ${describe(long.shorthand)}, so it could never fire.`,
        );
      }
    }
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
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
    if (exactBeads(shorthand) && heldBack(completed, before, shorthands)) {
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
  const beads = exactBeads(shorthand);
  const { match } = shorthand;
  const length = beads?.length ?? (match as { length: number }).length;
  if (length === 0 || length > before.length) return undefined;
  const run = before.slice(before.length - length);
  if (typeof match !== "string" && "test" in match) {
    const details = match.test(run);
    return details ? { shorthand, length, details } : undefined;
  }
  return startsWith(run, beads!)
    ? { shorthand, length, details: true }
    : undefined;
}

function heldBack(
  completed: Completed,
  before: readonly Bead[],
  shorthands: readonly Shorthand[],
): boolean {
  return shorthands.some((other) => {
    const longer = exactBeads(other);
    if (!longer) return false;
    for (let k = completed.length + 1; k < longer.length; k++) {
      if (k > before.length) return false;
      if (startsWith(longer, before.slice(before.length - k))) return true;
    }
    return false;
  });
}

/**
 * The state with the shorthand that fires at its caret replaced, the
 * shorthand that fired, and where its replacement is: the beads from `start`
 * in the strand at `path`. `undefined` if none fires.
 */
export function applyShorthands<S extends Snapshot>(
  state: S,
  shorthands: readonly Shorthand[],
):
  | {
      state: S;
      shorthand: Shorthand;
      replaced: { path: PathStep[]; start: number; length: number };
    }
  | undefined {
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
    replaced: { path: [...path], start, length: replacement.length },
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
  const inserted = strandAt(after.root, head.path)[head.gap - 1]!;
  return copies(after.root, inserted) > copies(before, inserted);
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
