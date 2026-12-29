import {
  defineJuxtapositionParselet,
  defineLeafParselet,
} from "@bamboo-math/parse";
import { defineLatexPiece } from "../format.js";
import {
  consumeEnvironmentName,
  isAwaitedCloser,
  isChar,
  isCommand,
  parseGroup,
  type LatexParselet,
} from "../reading.js";

/**
 * Tokens side by side write their beads side by side: this joins the strands
 * of everything else, in order. It's the only parselet that combines, so
 * LaTeX's structure, not binding power, decides what goes where, and what
 * the beads mean is left to parsing them.
 */
const sequenceParselet: LatexParselet = defineJuxtapositionParselet({
  bindingPower: 0,
  combine: (left, right) => [...left, ...right],
});

/**
 * A `{…}` group writes the beads inside it and none of its own: `{x+1}` is
 * the same beads as `x+1`, and `{}` writes none.
 */
const groupParselet: LatexParselet = defineLeafParselet({ parse: parseGroup });

/** A `}` with no `{` before it to pair with, as in `x}`. */
const unmatchedBraceParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    if (isAwaitedCloser(reader)) return undefined;
    if (reader.consume(isChar("}")) === undefined) return undefined;
    return reader.decline("unmatchedBracket");
  },
});

/** An environment no other parselet takes, such as `\begin{align}`. */
const unsupportedEnvironmentParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume(isCommand("begin")) === undefined) return undefined;
    const name = consumeEnvironmentName(reader);
    return reader.decline(name === undefined ? "unexpected" : "unsupported");
  },
});

/**
 * A command no other parselet takes, such as `\text` or `\mathbb`. `\end` and
 * `\\` are left alone, for the environment they belong to.
 */
const unsupportedCommandParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const command = reader.consume(
      (token) =>
        token.kind === "command" && token.name !== "end" && token.name !== "\\",
    );
    if (command === undefined) return undefined;
    return reader.decline("unsupported");
  },
});

/**
 * What holds LaTeX together: things written side by side, and `{…}` groups,
 * which write only the beads inside them. It also reports what no other piece
 * reads: a command or environment is `unsupported`, and a `}` with no `{` is an
 * `unmatchedBracket`. Without this piece, LaTeX with more than one part
 * doesn't read.
 */
export const groupsLatex = defineLatexPiece("groups", () => ({
  parselets: [
    groupParselet,
    sequenceParselet,
    { ...unmatchedBraceParselet, fallback: true },
    { ...unsupportedEnvironmentParselet, fallback: true },
    { ...unsupportedCommandParselet, fallback: true },
  ],
}));
