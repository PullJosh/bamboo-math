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
 * The built-in functions of `@bamboo-math/structs`, such as `sin`, which read
 * as the letters of their names. A name is found anywhere in a run of letters,
 * as in `2xsin(x)`, and a slash before one takes its whole call: `1/sin(x)`.
 * It has no writers, since the letters write themselves.
 */
export const functionsPlainText = definePlainTextPiece("functions", () => ({
  parselets: [functionParselet],
  words: Object.fromEntries(
    knownFunctions.map((name) => [name, "anywhere" as const]),
  ),
}));
