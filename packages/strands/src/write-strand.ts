import {
  children,
  type Bracket,
  type Context,
  type Node,
  type PathStep,
} from "@bamboo-math/structs";
import { chars } from "./chars.js";
import type { Strand } from "./strand.js";

// Structs → beads: the strand someone would type to write a struct, so an
// input can show it. The mirror of `parseStructs`: grammar pieces carry
// writers beside their parselets, and this runs them (root ADR 0005). The
// core decides every bracket; writers only say how tightly what they write
// binds.

/**
 * Writes one kind of struct as beads, the mirror
 * of a parselet: a grammar piece carries writers for the structs its
 * parselets read, and {@link writeStrand} runs them.
 *
 * `write` returns the beads for `node`, or `undefined` to decline a node it
 * doesn't write, so the next writer is tried. It writes each child with
 * `w.inline` or `w.slot` rather than by itself, so the core can bracket the
 * child and say where an unwritten part is. It never adds brackets of its
 * own around a child: the core adds them from binding powers.
 *
 * @example
 * ```ts
 * import {
 *   bindingPowers,
 *   chars,
 *   type StructsWriter,
 * } from "@bamboo-math/strands";
 *
 * // `%` as an operator between sums and products, as its parselet reads it.
 * const modPower = (bindingPowers.sum + bindingPowers.product) / 2;
 * const modWriter: StructsWriter = {
 *   bindingPower: modPower,
 *   write: (node, w) =>
 *     node.kind === "apply" && node.operator === "mod"
 *       ? [
 *           ...w.inline(node.args[0]!, modPower),
 *           ...chars("%"),
 *           // Left-associative, so a mod on the right is bracketed.
 *           ...w.inline(node.args[1]!, modPower + 1),
 *         ]
 *       : undefined,
 * };
 * ```
 */
export interface StructsWriter {
  /**
   * How tightly what the writer writes binds, on
   * the scale of `bindingPowers`, or a function that works it out for the
   * node written. A node is bracketed where it's placed inline at a higher
   * minimum than this. Left out, the writer's result is an atom, which binds
   * tightest and is never bracketed.
   */
  readonly bindingPower?:
    number | ((node: Node, w: StructsWriteHelpers) => number);
  write(
    node: Node,
    w: StructsWriteHelpers,
    context: Context,
  ): Strand | undefined;
}

/**
 * What a {@link StructsWriter} writes its node's
 * children with. Each child is written by whichever writer writes it, with
 * its `style.grouped` brackets as recorded.
 */
export interface StructsWriteHelpers {
  /**
   * `child` written inline, in parentheses when it
   * binds looser than `minimum` and no recorded bracket already holds it.
   */
  inline(child: Node, minimum: number): Strand;
  /**
   * `child` written as the whole contents of a
   * slot, such as a fraction's numerator, which never needs parentheses.
   */
  slot(child: Node): Strand;
  /**
   * How tightly `child` binds as it's written:
   * `Infinity` for an atom, or for a child in recorded brackets.
   */
  bindingPowerOf(child: Node): number;
}

/**
 * A part of a struct that no writer writes,
 * from {@link writeStrand}.
 */
export interface StrandWriteIssue {
  readonly kind: "unwritable";
  /**
   * Where the part is in the struct written, as
   * `nodeAt` from `@bamboo-math/structs` reads a path. A part a writer
   * made for itself, rather than one of its node's children, has the path
   * of the node it was made from.
   */
  readonly path: readonly PathStep[];
  readonly node: Node;
}

/** What {@link writeStrand} returns. */
export interface StrandWriteResult {
  /**
   * The beads for the struct, with each part no
   * writer writes left out.
   */
  readonly result: Strand;
  /**
   * The parts no writer writes. Empty when the
   * whole struct was written.
   */
  readonly issues: readonly StrandWriteIssue[];
}

/**
 * The characters each bracket opens and closes with. Braces around anything
 * read back as a finite set, so curly brackets are written as parentheses:
 * the value reads back, and the braces are lost.
 */
const bracketText: Record<Bracket, [string, string]> = {
  round: ["(", ")"],
  square: ["[", "]"],
  curly: ["(", ")"],
};

const bracketed = (strand: Strand, bracket: Bracket): Strand => {
  const [open, close] = bracketText[bracket];
  return [...chars(open), ...strand, ...chars(close)];
};

/** A node written, with how tightly it binds as written. */
interface Written {
  readonly strand: Strand;
  readonly bindingPower: number;
}

/**
 * Writes `root` as the beads someone would type
 * for it, so an input can show a struct, the mirror of `parseStructs`. Each
 * node is written by the first of `writers` that writes it, as
 * `resolveGrammar` puts them in order: pass `grammar.writers`. Parsing the
 * result with the same grammar's parselets gives back an equal struct in
 * the ordinary cases.
 *
 * Each node is written as its style records where that reads back, and the
 * default way where it records nothing. Its `style.grouped` brackets are
 * written as recorded, curly ones as parentheses, since braces read back as
 * a set. Parentheses are added only where a node binds looser than where
 * it's placed.
 *
 * A part no writer writes is left out, and `issues` says where it was.
 *
 * With the default grammar, it writes numbers, approximate numbers,
 * symbols, `π`, `e`, `i`, `∞` and the number sets, sums and differences,
 * negatives, `±`, products, quotients, powers, roots, absolute values,
 * the sign function, factorials, function calls, tuples, relations, `and`,
 * `or` and `not`, systems, intervals, finite sets, set-builders, unions,
 * intersections and differences of sets, matrices, vectors, lambdas,
 * integrals, limits and derivatives: every kind of node, and every built-in
 * operator. An operator that a context adds needs a writer of its own. Not
 * all of these read back: a piece's doc says which it doesn't parse.
 *
 * @example
 * ```ts
 * import { add, integer, multiply } from "@bamboo-math/structs";
 * import {
 *   defaultGrammar,
 *   resolveGrammar,
 *   writeStrand,
 * } from "@bamboo-math/strands";
 *
 * const grammar = resolveGrammar([defaultGrammar()]);
 * const { result } = writeStrand(
 *   multiply(integer(2), add("x", integer(1))),
 *   grammar.writers,
 *   {},
 * );
 * // result → the chars of 2(x+1)
 * ```
 */
export function writeStrand(
  root: Node,
  writers: readonly StructsWriter[],
  context: Context,
): StrandWriteResult {
  /** `node` written, with any parts no writer writes added to `issues`. */
  const write = (
    node: Node,
    path: readonly PathStep[],
    issues: StrandWriteIssue[],
  ): Written => {
    const w = helpers(node, path, issues);
    for (const writer of writers) {
      // A writer that declines takes back any issues its children added.
      const before = issues.length;
      const strand = writer.write(node, w, context);
      if (strand === undefined) {
        issues.length = before;
        continue;
      }
      const grouped = node.style?.grouped ?? [];
      if (grouped.length > 0) {
        // Each pair of brackets, the first outermost.
        return {
          strand: grouped.reduceRight(bracketed, strand),
          bindingPower: Infinity,
        };
      }
      const { bindingPower = Infinity } = writer;
      return {
        strand,
        bindingPower:
          typeof bindingPower === "number"
            ? bindingPower
            : bindingPower(node, w),
      };
    }
    issues.push({ kind: "unwritable", path, node });
    return { strand: [], bindingPower: Infinity };
  };

  /** The helpers for writing `node`'s children. */
  const helpers = (
    node: Node,
    path: readonly PathStep[],
    issues: StrandWriteIssue[],
  ): StructsWriteHelpers => {
    /** The path to `child`, or `node`'s own when it isn't one of its children. */
    const pathTo = (child: Node): readonly PathStep[] => {
      const found = children(node).find(([c]) => c === child);
      return found ? [...path, ...found[1]] : path;
    };
    return {
      inline(child, minimum) {
        const { strand, bindingPower } = write(child, pathTo(child), issues);
        return bindingPower < minimum ? bracketed(strand, "round") : strand;
      },
      slot: (child) => write(child, pathTo(child), issues).strand,
      // Written aside, so a peek adds no issues.
      bindingPowerOf: (child) => write(child, pathTo(child), []).bindingPower,
    };
  };

  const issues: StrandWriteIssue[] = [];
  const { strand } = write(root, [], issues);
  return { result: strand, issues };
}
