import { spellRational } from "@math-libraries/structs";
import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { numberBindingPower } from "../write-shared.js";

/** A rational written as an integer, as `−3`. */
export const integerWriter: StructsWriter = {
  bindingPower: numberBindingPower,
  write(node) {
    if (node.kind !== "rational") return undefined;
    const spelling = spellRational(node);
    if (spelling.notation !== "integer") return undefined;
    return chars(`${spelling.negative ? "−" : ""}${spelling.digits}`);
  },
};
