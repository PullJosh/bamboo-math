import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { atomBindingPower } from "../write-shared.js";

/**
 * A factorial, its operand followed by `!`, as `n!`. The operand is
 * bracketed unless it's an atom, as in `(n+1)!`, `(x²)!` and `(n!)!`, which
 * `n!!` would read as the double factorial.
 */
export const factorialWriter: StructsWriter = {
  bindingPower: bindingPowers.script,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "factorial") {
      return undefined;
    }
    return [...w.inline(node.args[0]!, atomBindingPower), ...chars("!")];
  },
};
