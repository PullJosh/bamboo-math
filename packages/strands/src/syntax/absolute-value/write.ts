import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bracketed } from "../write-shared.js";

/** An absolute value, in bars or as the function `abs` as its style records. */
export const absoluteValueWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "abs") return undefined;
    const inner = w.slot(node.args[0]!);
    return node.style?.notation === "function"
      ? [...chars("abs"), ...bracketed(inner)]
      : [...chars("|"), ...inner, ...chars("|")];
  },
};

/**
 * The sign function as `sgn(x)`. No name reads as it, so it reads back as
 * letters multiplied together.
 */
export const signWriter: StructsWriter = {
  write: (node, w) =>
    node.kind === "apply" && node.operator === "sign"
      ? [...chars("sgn"), ...bracketed(w.slot(node.args[0]!))]
      : undefined,
};
