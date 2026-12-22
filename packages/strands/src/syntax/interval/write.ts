import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { joined } from "../write-shared.js";

/**
 * An interval in the brackets of its ends, as `[0,1)`, with an open end's
 * square bracket facing out, as `]0,1[`, where its style records that.
 *
 * `(0,1)` reads back as a point unless the brackets grammar piece's
 * `roundPair` is `"interval"`, and no parselet reads brackets facing out.
 */
export const intervalWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "interval") return undefined;
    const [open, close] =
      node.style?.openEnd === "outwardSquare" ? ["]", "["] : ["(", ")"];
    const ends = [node.lower, node.upper].map((end) =>
      w.inline(end, bindingPowers.sum),
    );
    return [
      ...chars(node.lowerClosed ? "[" : open!),
      ...joined(ends, ","),
      ...chars(node.upperClosed ? "]" : close!),
    ];
  },
};
