import {
  spellSumTerm,
  type Node,
  type RelationOperator,
} from "@bamboo-math/structs";
import { chars } from "../../chars.js";
import type { StructsWriteHelpers, StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import {
  isBareCall,
  joined,
  negativeBindingPower,
  readsOn,
  startsWithLetterOrBracket,
} from "../write-shared.js";

/** A sum, with each term after the first written with its joiner. */
const sumWriter: StructsWriter = {
  bindingPower: bindingPowers.sum,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "add") return undefined;
    return node.args.flatMap((term, i) => {
      if (i === 0) return w.inline(term, bindingPowers.sum);
      // A negative term is written as subtracting its opposite, which may be
      // negative itself, as in 3 − −2, and a ± term as `a ± b` (structs ADR
      // 0001).
      const spelling = spellSumTerm(term);
      const sign = { plus: "+", minus: "−", plusMinus: "±" }[spelling.joiner];
      const minimum =
        spelling.joiner === "plus" ? bindingPowers.sum : negativeBindingPower;
      return [...chars(sign), ...w.inline(spelling.term, minimum)];
    });
  },
};

/**
 * How tightly a product binds as written: like a negative when its first
 * factor is written as one, as in −2x, and like a product otherwise.
 */
const productBindingPower = (node: Node, w: StructsWriteHelpers): number =>
  node.kind === "apply" &&
  node.args[0] &&
  w.bindingPowerOf(node.args[0]) === negativeBindingPower
    ? negativeBindingPower
    : bindingPowers.product;

/**
 * A product, with `×` or `·` as its style records, or implicit, as by
 * default, where that reads unambiguously.
 */
const productWriter: StructsWriter = {
  bindingPower: productBindingPower,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "multiply") return undefined;
    const { args } = node;
    const sign = node.style?.sign;
    return args.flatMap((arg, i) => {
      const factor = w.inline(
        arg,
        i < args.length - 1 && readsOn(arg)
          ? bindingPowers.product + 1
          : i === 0
            ? negativeBindingPower
            : bindingPowers.product,
      );
      if (i === 0) return factor;
      if (sign === "times") return [...chars("×"), ...factor];
      if (sign === "dot") return [...chars("·"), ...factor];
      // `sin x` would read the factor after it as its argument.
      const before = args[i - 1]!;
      const implicit =
        startsWithLetterOrBracket(factor) &&
        !(isBareCall(before, w) && !before.style?.grouped);
      return implicit ? factor : [...chars("·"), ...factor];
    });
  },
};

/** A quotient with an obelus, which binds like a written product. */
const obelusWriter: StructsWriter = {
  bindingPower: productBindingPower,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "divide") return undefined;
    if (node.style?.notation !== "obelus") return undefined;
    const [left, right] = node.args;
    return [
      ...w.inline(
        left!,
        readsOn(left!) ? bindingPowers.product + 1 : negativeBindingPower,
      ),
      ...chars("÷"),
      ...w.inline(right!, bindingPowers.product + 1),
    ];
  },
};

/** A tuple written with no brackets, as a list: `1, 2`. */
const listWriter: StructsWriter = {
  bindingPower: bindingPowers.comma,
  write(node, w) {
    if (node.kind !== "tuple" || node.style?.brackets !== "none") {
      return undefined;
    }
    const elements = node.elements.map((e) => w.inline(e, bindingPowers.sum));
    return joined(elements, ",");
  },
};

/** The signs relations are written with, as the relation parselet reads them. */
const relationText: Record<RelationOperator, string> = {
  eq: "=",
  ne: "≠",
  lt: "<",
  le: "≤",
  gt: ">",
  ge: "≥",
};

/**
 * An equation, inequality or chain of them, as `1<x≤3`. A relation as an
 * operand of another is bracketed, so it isn't read as part of the chain.
 */
const relationWriter: StructsWriter = {
  bindingPower: bindingPowers.relation,
  write(node, w) {
    if (node.kind !== "relation") return undefined;
    return node.operands.flatMap((operand, i) => [
      ...(i === 0 ? [] : chars(relationText[node.operators[i - 1]!])),
      ...w.inline(operand, bindingPowers.relation + 1),
    ]);
  },
};

/** The infix operators' writers. */
export const infixOperatorWriters: readonly StructsWriter[] = [
  sumWriter,
  productWriter,
  obelusWriter,
  listWriter,
  relationWriter,
];
