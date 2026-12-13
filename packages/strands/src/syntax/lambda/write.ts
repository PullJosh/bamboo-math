import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { bracketed, joined } from "../write-shared.js";

/**
 * An anonymous function, its parameters then `↦` and its body: `x↦x²`, or
 * `(x,y)↦x+y` for more than one parameter. It binds as loosely as a list,
 * so it's bracketed inside anything else.
 *
 * No built-in parselet reads `↦` yet.
 */
export const lambdaWriter: StructsWriter = {
  bindingPower: bindingPowers.comma,
  write(node, w) {
    if (node.kind !== "lambda") return undefined;
    const params = node.params.map((param) => w.slot(param));
    return [
      ...(params.length === 1 ? params[0]! : bracketed(joined(params, ","))),
      ...chars("↦"),
      ...w.inline(node.body, bindingPowers.relation),
    ];
  },
};
