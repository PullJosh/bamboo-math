import { defineInfixParselet, defineLeafParselet } from "@math-libraries/parse";
import {
  lambda,
  limit as limitOf,
  setBuilder,
  type Node,
  type SymbolNode,
} from "@math-libraries/structs";
import { limit } from "../bead-types.js";
import { defineGrammarPiece } from "../grammar.js";
import {
  bindingPowers,
  isBead,
  isChar,
  parseSlot,
  type StructsParselet,
} from "../parselets/shared.js";

// The default grammar writes no lambdas, limits or set-builders, so tests of
// what binds a symbol write them with these parselets, made only for tests.

/** `x↦body` and `(x, y)↦body`: a lambda of its parameters. */
const mapsToParselet: StructsParselet = defineInfixParselet({
  bindingPower: bindingPowers.comma + 5,
  associativity: "right",
  parse(reader, left) {
    if (!reader.consume(isChar("↦"))) return undefined;
    const params =
      left.kind === "tuple" && left.elements.every((e) => e.kind === "symbol")
        ? (left.elements as SymbolNode[])
        : left.kind === "symbol"
          ? [left]
          : undefined;
    if (params === undefined) return undefined;
    const body = reader.parseRight();
    return body && lambda(params, body);
  },
});

/** A limit bead with `x=0` below it, then its body: x approaching 0. */
const limitParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(limit));
    const approach = taken && parseSlot(reader, taken, { slot: "lower" });
    if (approach?.kind !== "relation") return undefined;
    const [variable, point] = approach.operands as [Node, Node];
    if (variable.kind !== "symbol") return undefined;
    const body = reader.parseRight();
    return body && limitOf(body, variable, point);
  },
});

/** `{x : condition}`: the set of `x` for which the condition holds. */
const setBuilderParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    if (!reader.consume(isChar("{"))) return undefined;
    const element = reader.parseRight({ bindingPower: bindingPowers.comma });
    if (element?.kind !== "symbol") return undefined;
    if (!reader.consume(isChar(":"))) return undefined;
    const condition = reader.parseRight();
    if (!condition || !reader.consume(isChar("}"))) return undefined;
    return setBuilder(element, [element], [condition]);
  },
});

/**
 * AI-GENERATED DESCRIPTION: A grammar piece for tests that reads lambdas
 * (`x↦body`), limits (a limit bead with `x=0` below it) and set-builders
 * (`{x : condition}`), which the default grammar doesn't read yet. Put it
 * after `defaultGrammar()` so its parselets are tried first. It exists to
 * test what binds a symbol; its notation isn't meant for users.
 */
export const bindersGrammar = defineGrammarPiece("binders", () => ({
  beadTypes: ["limit"],
  parselets: [setBuilderParselet, limitParselet, mapsToParselet],
}));
