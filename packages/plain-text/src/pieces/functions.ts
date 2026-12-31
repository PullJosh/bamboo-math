import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, chars, subsup, type Strand } from "@bamboo-math/strands";
import { isKnownFunction, knownFunctions } from "@bamboo-math/structs";
import { definePlainTextPiece } from "../format.js";
import { isGroupNext, isScript, type PlainTextParselet } from "../reading.js";
import { parseScripts } from "./scripts.js";

/**
 * The name of a function, with its scripts and the group after it, so that
 * `1/sin(x)` has all of `sin(x)` in its denominator.
 */
const functionParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const name = reader.consume(
      ({ kind, value }) => kind === "word" && isKnownFunction(value),
    );
    if (name === undefined) return undefined;
    const letters = chars(name.value);
    const next = reader.peek();
    let scripts: Strand = [];
    if (next && isScript(next)) {
      const parsed = parseScripts(reader);
      if (parsed === undefined) return undefined;
      scripts = [bead(subsup, {}, parsed)];
    }
    if (!isGroupNext(reader)) return [...letters, ...scripts];
    const group = reader.parseRight({
      bindingPower: Infinity,
      juxtaposed: true,
    });
    return group && [...letters, ...scripts, ...group];
  },
});

/**
 * Recognizes function names such as `sin` when it reads plain text, so that
 * `1/sin(x)` has all of `sin(x)` under the line. It's part of
 * {@link defaultPlainText}, which {@link plainText} uses by default, so you
 * only need it if you're choosing the pieces yourself.
 *
 * It knows the functions built into `@bamboo-math/structs`. A name is found
 * even with other letters before it, as in `2xsin(x)`. Without parentheses, a
 * slash takes only the name: `1/sin x` is 1/sin, then x.
 *
 * A name is read as its separate letters, just as if someone had typed them, so
 * this piece has no part in writing. Letters are written the same way with or
 * without it.
 */
export const functionsPlainText = definePlainTextPiece("functions", () => ({
  parselets: [functionParselet],
  words: Object.fromEntries(
    knownFunctions.map((name) => [name, "anywhere" as const]),
  ),
}));
