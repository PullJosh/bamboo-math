import {
  defineJuxtapositionParselet,
  defineLeafParselet,
} from "@bamboo-math/parse";
import { defineLatexPiece } from "../format.js";
import {
  consumeEnvironmentName,
  endsReadCell,
  isAwaitedCloser,
  isChar,
  isCommand,
  parseGroup,
  type LatexParselet,
  type LatexReader,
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
    const brace = reader.consume(isChar("}"));
    if (brace === undefined) return undefined;
    return (
      reader.context.recovering?.unread(brace) ??
      reader.decline("unmatchedBracket")
    );
  },
});

/**
 * Takes the rest of the environment called `name`, up to its `\end`, unless it
 * has none.
 */
function skipToEnd(reader: LatexReader, name: string): void {
  const end = [isCommand("end"), ...["{", ...name, "}"].map(isChar)];
  let depth = 0;
  for (let offset = 0; ; offset++) {
    const token = reader.peek(offset);
    if (token === undefined) return;
    if (isCommand("begin")(token)) depth++;
    if (!isCommand("end")(token)) continue;
    if (depth > 0) {
      depth--;
      continue;
    }
    const isEnd = end.every((test, i) => {
      const next = reader.peek(offset + i);
      return next !== undefined && test(next);
    });
    if (!isEnd) return;
    for (let i = 0; i < offset + end.length; i++) reader.consume();
    return;
  }
}

/** An environment no other parselet takes, such as `\begin{align}`. */
const unsupportedEnvironmentParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const begin = reader.consume(isCommand("begin"));
    if (begin === undefined) return undefined;
    const name = consumeEnvironmentName(reader);
    const { recovering } = reader.context;
    if (recovering) {
      if (name !== undefined) skipToEnd(reader, name);
      return recovering.unread(begin, reader.peek(-1));
    }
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
    return (
      reader.context.recovering?.unread(command) ??
      reader.decline("unsupported")
    );
  },
});

/**
 * Any token nothing else reads, such as a stray `&`, while the format is
 * recovering. It leaves only what ends the argument or cell being read, so
 * whatever's around it always reads.
 */
const unreadTokenParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const { recovering } = reader.context;
    if (!recovering || isAwaitedCloser(reader) || endsReadCell(reader)) {
      return undefined;
    }
    const token = reader.consume();
    if (token === undefined) return undefined;
    if (isCommand("end")(token)) consumeEnvironmentName(reader);
    return recovering.unread(token, reader.peek(-1));
  },
});

/**
 * Lets {@link latex} parse more than one thing in a row, such as `x+1`, and
 * groups in braces, such as `{x+1}`. Nearly all LaTeX needs this piece, so if
 * you're choosing pieces yourself, include it. It's part of
 * {@link defaultLatex}.
 *
 * Braces only group things in LaTeX, so they aren't kept: `{x+1}` becomes the
 * same math as `x+1`. Braces that should be visible are written `\{` and `\}`,
 * and {@link symbolsLatex} handles those.
 *
 * This piece also reports LaTeX that no other piece handles. An unknown command
 * or environment is an `unsupported` issue, and a `}` with no `{` is an
 * `unmatchedBracket`.
 */
export const groupsLatex = defineLatexPiece("groups", () => ({
  parselets: [
    groupParselet,
    sequenceParselet,
    { ...unmatchedBraceParselet, fallback: true },
    { ...unsupportedEnvironmentParselet, fallback: true },
    { ...unsupportedCommandParselet, fallback: true },
    { ...unreadTokenParselet, fallback: true },
  ],
}));
