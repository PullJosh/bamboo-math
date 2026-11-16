import { defineLeafParselet } from "@math-libraries/parse";
import type { BeadType } from "../../bead-type.js";
import { consumeBead, type StructsParselet } from "../shared.js";

/**
 * Makes a parselet that declines a bead of any of `types` as `unsupported`,
 * for bead types structs has no kind for yet.
 */
export function defineUnsupportedBeadParselet(
  ...types: readonly BeadType[]
): StructsParselet {
  return defineLeafParselet({
    parse(reader) {
      if (!types.some((type) => consumeBead(reader, type))) return undefined;
      return reader.decline("unsupported");
    },
  });
}

/**
 * Makes a parselet that declines any bead as `unsupported` but a char or a
 * bead of one of the `claimed` bead types: a catch-all for the bead types a
 * grammar gives no meaning, such as `sum` until structs has a kind for it, or
 * a plugin's `acme/star` in a grammar without a piece for it.
 * `resolveGrammar` tries it after every other parselet, with the bead types
 * the grammar's pieces claim. The issue's range is the bead, which names its
 * type. A claimed bead that doesn't parse gets its own issue, and chars
 * nothing parses are left to the parser, as `unexpected`.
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
