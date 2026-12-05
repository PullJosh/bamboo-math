import { defineLeafParselet } from "@math-libraries/parse";
import { system, type Relation } from "@math-libraries/structs";
import { system as systemBead } from "../../bead-types.js";
import { isBead, parseSlot, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads a {@link system} bead as a system of the
 * relations on its lines. When a line parses but isn't a relation, such as
 * `2`, the whole bead is reported as a `notARelation` issue.
 */
export const systemParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(systemBead));
    if (taken === undefined) return undefined;
    const lines = taken.slots.equations.map((_, item) =>
      parseSlot(reader, taken, { array: "equations", item, slot: "equation" }),
    );
    if (lines.some((line) => line === undefined)) return undefined;
    const relations = lines.filter(
      (line): line is Relation => line?.kind === "relation",
    );
    if (relations.length < lines.length) return reader.decline("notARelation");
    return system(...relations);
  },
});
