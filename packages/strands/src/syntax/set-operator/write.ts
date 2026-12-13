import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";

/**
 * How tightly a union or a set difference binds: between a relation and a
 * sum, so `x∈A∪B` holds the union and `A∪B+1` doesn't. An intersection
 * binds a little tighter, as structs orders them.
 */
const unionBindingPower = (bindingPowers.relation + bindingPowers.sum) / 2;
const intersectionBindingPower = (unionBindingPower + bindingPowers.sum) / 2;

/** The signs, and binding powers, of the set operators. */
const setOperators: Partial<
  Record<string, { sign: string; bindingPower: number }>
> = {
  union: { sign: "∪", bindingPower: unionBindingPower },
  intersection: { sign: "∩", bindingPower: intersectionBindingPower },
  setDifference: { sign: "∖", bindingPower: unionBindingPower },
};

/**
 * A union, intersection or set difference, its sign between its operands,
 * as `A∪B`. A set difference is left-associative, so one on its right is
 * bracketed.
 *
 * No built-in parselet reads these signs yet.
 */
export const setOperatorWriter: StructsWriter = {
  bindingPower: (node) =>
    node.kind === "apply"
      ? (setOperators[node.operator]?.bindingPower ?? bindingPowers.sum)
      : bindingPowers.sum,
  write(node, w) {
    if (node.kind !== "apply") return undefined;
    const operator = setOperators[node.operator];
    if (!operator) return undefined;
    const { bindingPower, sign } = operator;
    return node.args.flatMap((arg, i) => {
      // The right operand of a difference is bracketed when it's another.
      const minimum =
        i > 0 && node.operator === "setDifference"
          ? bindingPower + 1
          : bindingPower;
      return [...(i === 0 ? [] : chars(sign)), ...w.inline(arg, minimum)];
    });
  },
};
