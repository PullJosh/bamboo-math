import {
  parseStructs,
  type Strand,
  type StructsParselet,
  type StructsParseResult,
} from "@math-libraries/strands";
import type { Context } from "@math-libraries/structs";
import type { InputConfig } from "./config.js";

// Parsing an input's contents into structs (#154) with its grammar, only
// when something asks for the result, and at most once for the same
// contents, grammar and structs context. Edits build new strands rather than changing old ones, so
// a root strand's identity stands for its contents.

const noContext: Context = {};

const cache = new WeakMap<
  Strand,
  WeakMap<readonly StructsParselet[], WeakMap<Context, StructsParseResult>>
>();

/**
 * An input's contents parsed with its config's grammar, passing
 * `structsContext` (the empty context by default) to every parselet, or
 * `undefined` when the config has no grammar. The same root strand, grammar
 * and structs context are parsed only once: asking again gives the same
 * result.
 */
export function parseContents(
  contents: Strand,
  config: Pick<InputConfig, "grammar">,
  structsContext: Context = noContext,
): StructsParseResult | undefined {
  const parselets = config.grammar?.parselets;
  if (parselets === undefined) return undefined;
  let byParselets = cache.get(contents);
  if (!byParselets) cache.set(contents, (byParselets = new WeakMap()));
  let byContext = byParselets.get(parselets);
  if (!byContext) byParselets.set(parselets, (byContext = new WeakMap()));
  let parsed = byContext.get(structsContext);
  if (!parsed) {
    parsed = parseStructs(contents, parselets, structsContext);
    byContext.set(structsContext, parsed);
  }
  return parsed;
}
