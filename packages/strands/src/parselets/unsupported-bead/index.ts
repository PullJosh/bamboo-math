import { defineLeafParselet } from "@math-libraries/parse";
import { type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Makes a parselet that reports any bead as
 * `unsupported` unless it's a char or one of the `claimed` bead types.
 * {@link resolveGrammar} adds one as the grammar's last parselet, claiming
 * every bead type its pieces claim, so you rarely need to make one.
 *
 * The issue's range is the one bead, and its `beadType` names the type.
 * Claimed beads and chars that don't parse are left for other parselets to
 * report.
 */
export function defineUnclaimedBeadParselet(
  claimed: readonly string[],
): StructsParselet {
  return defineLeafParselet({
    parse(reader) {
      const taken = reader.consume(
        (bead) => bead.type !== "char" && !claimed.includes(bead.type),
      );
      if (taken === undefined) return undefined;
      return reader.decline("unsupported");
    },
  });
}
