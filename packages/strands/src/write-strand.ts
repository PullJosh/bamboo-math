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
 * Turns one kind of math back into what a person would type. It's the opposite
 * of a parselet, which turns typed math into its meaning. You only need to
 * write one when you've added your own operator or notation, and want
 * {@link writeStrand} to be able to write it.
 *
 * Put it in the `writers` of a grammar piece, next to the parselet for the same
 * notation. See {@link defineGrammarPiece}.
 *
 * You don't add parentheses yourself. Your `write` function uses the helpers
 * `w.inline` and `w.slot` for the parts inside the node, and they add
 * parentheses where the order of operations needs them.
 *
 * @example
 * ```ts
 * import {
 *   bindingPowers,
 *   chars,
 *   type StructsWriter,
 * } from "@bamboo-math/strands";
 *
 * // Write the operator "mod" as `%`. In the order of operations, it goes
 * // after products and before sums.
 * const modPower = (bindingPowers.sum + bindingPowers.product) / 2;
 * const modWriter: StructsWriter = {
 *   bindingPower: modPower,
 *   write: (node, w) =>
 *     node.kind === "apply" && node.operator === "mod"
 *       ? [
 *           ...w.inline(node.args[0]!, modPower),
 *           ...chars("%"),
 *           // `a % b % c` means `(a % b) % c`, so another "mod" on the right
 *           // needs parentheses. Asking for a higher number adds them.
 *           ...w.inline(node.args[1]!, modPower + 1),
 *         ]
 *       : undefined,
 * };
 * ```
 */
export interface StructsWriter {
  /**
   * How tightly the written math holds together, on the scale of
   * {@link bindingPowers}. It's used to decide when your math needs parentheses
   * inside something else, as a sum does inside a product. Use the same number
   * as the operator's parselet, or a function if it depends on the node.
   *
   * Leave it out for something that never needs parentheses, such as a variable
   * or a square root.
   */
  readonly bindingPower?:
    number | ((node: Node, w: StructsWriteHelpers) => number);
  /**
   * Writes a node as beads, or returns `undefined` if this writer isn't for
   * that kind of node. The next writer is then tried.
   *
   * @param node The math to write.
   * @param w Helpers for writing the parts inside the node. Use them instead
   *   of writing those parts yourself.
   * @param context What names stand for, as given to {@link writeStrand}.
   */
  write(
    node: Node,
    w: StructsWriteHelpers,
    context: Context,
  ): Strand | undefined;
}

/**
 * Writes the parts inside the node that a {@link StructsWriter} is writing,
 * such as the two sides of an operator. You receive it as the second argument
 * of `write`. It finds the right writer for each part, and adds parentheses
 * where they're needed.
 */
export interface StructsWriteHelpers {
  /**
   * Writes a part next to other math, as in the terms of a sum. It adds
   * parentheses if the part doesn't hold together tightly enough. If the part
   * already has brackets recorded from when it was typed, those are kept and no
   * more are added.
   *
   * @param child The part to write, usually one of the node's own children.
   * @param minimum How tightly the part must hold together to go without
   *   parentheses, on the scale of {@link bindingPowers}. Usually it's your
   *   operator's own number.
   */
  inline(child: Node, minimum: number): Strand;
  /**
   * Writes a part that fills a slot by itself, such as a fraction's numerator.
   * It never needs added parentheses there.
   *
   * @param child The part to write, usually one of the node's own children.
   */
  slot(child: Node): Strand;
  /**
   * Tells you how tightly a part holds together once it's written, on the scale
   * of {@link bindingPowers}. It's `Infinity` for something that never needs
   * parentheses, such as a variable, or that already has brackets.
   *
   * @param child The part to check.
   */
  bindingPowerOf(child: Node): number;
}

/**
 * Reports a part of the math that {@link writeStrand} couldn't write, because
 * the grammar has no writer for it. With the default grammar, that only happens
 * with operators you've added yourself. To fix it, give the operator a
 * {@link StructsWriter}.
 */
export interface StrandWriteIssue {
  /** Always `"unwritable"`. */
  readonly kind: "unwritable";
  /**
   * Where the part is in the struct you passed, such as `["args", 1]` for the
   * second term of a sum. You can look it up with `nodeAt` from
   * `@bamboo-math/structs`. If a writer created the part itself, this is the
   * path of the node that writer was given.
   */
  readonly path: readonly PathStep[];
  /** The part that couldn't be written. */
  readonly node: Node;
}

/**
 * Holds what {@link writeStrand} wrote, and a list of anything it couldn't
 * write. Check that `issues` is empty before you rely on `result`.
 */
export interface StrandWriteResult {
  /**
   * The math as a strand, ready to put in a math input. Anything that couldn't
   * be written is missing from it, so `x + 1 mod 2` with no writer for "mod"
   * becomes just `x+`.
   */
  readonly result: Strand;
  /** The parts that couldn't be written. Empty when everything was. */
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
 * Turns a struct (an object describing what math means) into a strand (math as
 * a person would type it). Use it to show a computed answer in a math input.
 * It's the opposite of {@link parseStructs}.
 *
 * Parentheses are added where the order of operations needs them, so `2` times
 * `x+1` becomes `2(x+1)`. Details that the struct remembers about how it was
 * written, such as `0.5` instead of ½, are kept where possible.
 *
 * It doesn't throw when it can't write something. It leaves that part out and
 * lists it in `issues`. With the default grammar, every kind of struct and
 * every built-in operator can be written, so this only happens with operators
 * you've added yourself.
 *
 * Parsing the result with the same grammar usually gives back an equal struct,
 * but not always. Some math can be written and not parsed yet, such as limits,
 * derivatives, and unions of sets. Curly brackets used only for grouping become
 * parentheses, because typed braces mean a set.
 *
 * @param root The math to write.
 * @param writers The rules for writing each kind of math. For Bamboo's
 *   standard rules, use `resolveGrammar([defaultGrammar()]).writers`. The first
 *   one that can write a node is used.
 * @param context What the names in the math stand for. Pass the same one you
 *   use with {@link parseStructs}, or `{}` if you have nothing to declare.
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
 * // result → the same strand as chars("2(x+1)")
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
