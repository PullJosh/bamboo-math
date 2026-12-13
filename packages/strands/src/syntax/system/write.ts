import { bead } from "../../bead-type.js";
import { system } from "../../bead-types.js";
import type { StructsWriter } from "../../write-strand.js";

/** A system as a {@link system} bead, one relation on each line. */
export const systemWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "system") return undefined;
    return [
      bead(
        system,
        {},
        {
          equations: node.relations.map((relation) => ({
            equation: w.slot(relation),
          })),
        },
      ),
    ];
  },
};
