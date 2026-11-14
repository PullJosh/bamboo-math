import {
  parseStructs,
  type Strand,
  type StructsParselet,
  type StructsParseResult,
} from "@math-libraries/strands";
import type { Context } from "@math-libraries/structs";
import type { InputConfig } from "./config.js";

// Parsing an input's contents into structs (#154), only when something asks
// for the result, and at most once for the same contents, parselets and
// structs context. Edits build new strands rather than changing old ones, so
// a root strand's identity stands for its contents.

const noContext: Context = {};

const cache = new WeakMap<
  Strand,
  WeakMap<readonly StructsParselet[], WeakMap<Context, StructsParseResult>>
>();

/**
 * An input's contents parsed with its config's parselets, passing
 * `structsContext` (the empty context by default) to every one of them, or
 * `undefined` when the config has no parselets. The same root strand,
 * parselets and structs context are parsed only once: asking again gives the
 * same result.
 */
export function parseContents(
  contents: Strand,
  config: Pick<InputConfig, "parselets">,
  structsContext: Context = noContext,
): StructsParseResult | undefined {
  const { parselets } = config;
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
