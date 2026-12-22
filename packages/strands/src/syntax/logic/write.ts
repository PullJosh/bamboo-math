import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";

/**
 * How tightly `∨`, `∧` and `¬` bind: between a comma and a relation, so
 * `x>0∧y>0` joins two relations, each tighter than the one before, as
 * structs orders them.
 */
const step = (bindingPowers.relation - bindingPowers.comma) / 4;
const orBindingPower = bindingPowers.comma + step;
const andBindingPower = orBindingPower + step;
const notBindingPower = andBindingPower + step;

/** The signs, and binding powers, of `and` and `or`. */
const connectives: Partial<
  Record<string, { sign: string; bindingPower: number }>
> = {
  or: { sign: "∨", bindingPower: orBindingPower },
  and: { sign: "∧", bindingPower: andBindingPower },
};

/**
 * `and` and `or`, their sign between their operands, as `x>0∧y>0`. The words
 * a style may record would read as letters multiplied together, so the signs
 * are written for those too. No built-in parselet reads the signs yet.
 */
const connectiveWriter: StructsWriter = {
  bindingPower: (node) =>
    node.kind === "apply"
      ? (connectives[node.operator]?.bindingPower ?? orBindingPower)
      : orBindingPower,
  write(node, w) {
    if (node.kind !== "apply") return undefined;
    const connective = connectives[node.operator];
    if (!connective) return undefined;
    return node.args.flatMap((arg, i) => [
      ...(i === 0 ? [] : chars(connective.sign)),
      ...w.inline(arg, connective.bindingPower),
    ]);
  },
};

/**
 * `not`, as `¬` before its operand. A relation is bracketed, as `¬(x>0)`,
 * so the sign isn't taken for part of its left side.
 */
const notWriter: StructsWriter = {
  bindingPower: notBindingPower,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "not") return undefined;
    return [
      ...chars("¬"),
      ...w.inline(node.args[0]!, bindingPowers.relation + 1),
    ];
  },
};

/** The writers for logic. */
export const logicWriters: readonly StructsWriter[] = [
  connectiveWriter,
  notWriter,
];
