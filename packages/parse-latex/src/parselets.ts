import { defineScope, type Parselet, type Reader } from "@math-libraries/parse";
import { bead, char, type Strand } from "@math-libraries/strands";
import type { LatexToken } from "./tokens.js";

/**
 * AI-GENERATED DESCRIPTION: A parselet that reads LaTeX tokens and builds the
 * strand of beads they write. LaTeX parselets ignore the parse's context, so
 * it's typed `unknown`.
 */
export type LatexParselet = Parselet<LatexToken, Strand, unknown>;

/** What a LaTeX parselet reads its tokens through. */
export type LatexReader = Reader<LatexToken, Strand, unknown>;

/** A test for `consume` that passes the command `\name` for any of `names`. */
export function isCommand(...names: string[]): (token: LatexToken) => boolean {
  return (token) => token.kind === "command" && names.includes(token.name);
}

/** A test for `consume` that passes the plain character `value`. */
export function isChar(value: string): (token: LatexToken) => boolean {
  return (token) => token.kind === "char" && token.value === value;
}

/** One char bead for each character of `text`. */
export function charBeads(text: string): Strand {
  return [...text].map((value) => bead(char, { value }));
}

/**
 * The closing token that an enclosing parselet is waiting for in what's being
 * parsed: the `}` of a `{…}` group, or the `]` of a root's index. Where it's
 * next, it belongs to that parselet, so it isn't an unmatched brace or a
 * square bracket.
 */
export const awaitedCloser = defineScope<"}" | "]" | undefined>(undefined);

/**
 * Parses what follows, up to the `closer` an enclosing parselet takes after
 * it, or the end, and returns its beads: none if the closer is next.
 */
export function parseUntil(
  reader: LatexReader,
  closer: "}" | "]" | undefined,
): Strand | undefined {
  const next = reader.peek();
  if (closer !== undefined && next !== undefined && isChar(closer)(next)) {
    return [];
  }
  return reader.withScope(awaitedCloser, closer, () =>
    reader.parseRight({ bindingPower: -Infinity }),
  );
}

/**
 * Parses a `{…}` group that's next, and returns the beads inside it, or
 * nothing if the next token isn't `{` or the inside doesn't parse. Braces in
 * LaTeX only group, so they write no beads of their own, and `{}` writes
 * none at all. A `{` without its `}` is an `unmatchedBracket`.
 */
export function parseGroup(reader: LatexReader): Strand | undefined {
  if (reader.consume(isChar("{")) === undefined) return undefined;
  const inner = parseUntil(reader, "}");
  if (inner === undefined) return declineUnclosed(reader);
  if (reader.consume(isChar("}")) === undefined) {
    return reader.decline("unmatchedBracket");
  }
  return inner;
}

/**
 * Parses the argument of a command or script that's next, as LaTeX reads one:
 * a `{…}` group, or else the one token after it, so `x^23` puts only the 2 in
 * the superscript and `\frac12` is ½. With no argument, at the end or before
 * a `}`, it's a `missingOperand`.
 */
export function parseArgument(reader: LatexReader): Strand | undefined {
  const next = reader.peek();
  if (next === undefined || isChar("}")(next)) {
    return reader.decline("missingOperand");
  }
  if (isChar("{")(next)) return parseGroup(reader);
  return reader.parseRight({ bindingPower: Infinity });
}

/**
 * Declines for a group whose inside didn't parse: if nothing follows, the
 * group has no `}`, and that's an `unmatchedBracket`. Otherwise what follows
 * didn't parse, and that's the issue.
 */
export function declineUnclosed(reader: LatexReader): undefined {
  return reader.peek() === undefined
    ? reader.decline("unmatchedBracket")
    : undefined;
}
