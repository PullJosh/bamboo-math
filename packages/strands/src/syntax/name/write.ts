import { isKnownFunction, logBase } from "@math-libraries/structs";
import { bead } from "../../bead-type.js";
import { subsup } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import {
  atomBindingPower,
  bracketed,
  isBareCall,
  joined,
} from "../write-shared.js";

/**
 * The characters constants are written with. No parselet reads the number
 * sets yet, so they read back as `unsupported`.
 */
const constantText: Partial<Record<string, string>> = {
  pi: "π",
  e: "e",
  i: "i",
  infinity: "∞",
  reals: "ℝ",
  complexes: "ℂ",
  rationals: "ℚ",
  integers: "ℤ",
  naturals: "ℕ",
};

/** A symbol, with its subscript, as `a₁`. */
const symbolWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "symbol") return undefined;
    if (!node.subscript) return chars(node.name);
    return [
      ...chars(node.name),
      bead(subsup, {}, { sub: w.slot(node.subscript) }),
    ];
  },
};

/**
 * `π`, `e`, `i`, `∞`, the number sets, as `ℝ`, and the name of a known
 * function, as `sin`.
 */
const constantWriter: StructsWriter = {
  write(node) {
    if (node.kind !== "constant") return undefined;
    const text =
      constantText[node.name] ??
      (isKnownFunction(node.name) ? node.name : undefined);
    return text === undefined ? undefined : chars(text);
  },
};

/**
 * A call, with parentheses or without them as its style records, where the
 * name reads up to its argument. A logarithm's base is written as a
 * subscript on its name, as in log₂(8), which the name parselet reads as
 * the second argument.
 */
const callWriter: StructsWriter = {
  // `sin x` reads on over an implicit product or a power after it.
  bindingPower: (node, w) =>
    isBareCall(node, w) ? bindingPowers.product : atomBindingPower,
  write(node, w) {
    if (node.kind !== "call") return undefined;
    const base = logBase(node);
    // A function that isn't a name, such as a lambda, is bracketed.
    const fn = w.inline(node.function, atomBindingPower);
    const name = base ? [...fn, bead(subsup, {}, { sub: w.slot(base) })] : fn;
    const args = (base ? [node.args[0]!] : node.args).map((arg) => w.slot(arg));
    if (isBareCall(node, w)) return [...name, ...args[0]!];
    return [...name, ...bracketed(joined(args, ","))];
  },
};

/** A power written on a function's name, as in sin²(x). */
const functionPowerWriter: StructsWriter = {
  bindingPower: bindingPowers.script,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "power") return undefined;
    const [base, exponent] = node.args;
    if (!node.style?.onFunction || base?.kind !== "call") return undefined;
    return [
      ...w.slot(base.function),
      bead(subsup, {}, { sup: w.slot(exponent!) }),
      ...bracketed(
        joined(
          base.args.map((arg) => w.slot(arg)),
          ",",
        ),
      ),
    ];
  },
};

/** The names grammar piece's writers. */
export const nameWriters: readonly StructsWriter[] = [
  symbolWriter,
  constantWriter,
  callWriter,
  functionPowerWriter,
];
