import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { joined } from "../write-shared.js";

/**
 * A set-builder in braces: its element, a bar, or a colon where its style
 * records one, then its bindings and conditions as a comma list, as in
 * `{2k|k∈ℤ}`. A binding without a domain is its variable alone.
 *
 * No built-in parselet reads a set-builder yet: the braces are read as a
 * finite set, which the bar doesn't parse in.
 */
export const setBuilderWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "setBuilder") return undefined;
    const bindings = node.bindings.map(({ variable, domain }) => [
      ...w.slot(variable),
      ...(domain
        ? [...chars("∈"), ...w.inline(domain, bindingPowers.sum)]
        : []),
    ]);
    const conditions = node.conditions.map((condition) =>
      w.inline(condition, bindingPowers.relation),
    );
    const separator = node.style?.separator === "colon" ? ":" : "|";
    return [
      ...chars("{"),
      ...w.inline(node.element, bindingPowers.relation),
      ...chars(separator),
      ...joined([...bindings, ...conditions], ","),
      ...chars("}"),
    ];
  },
};
