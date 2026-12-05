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
