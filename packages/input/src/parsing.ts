import {
  parseStructs,
  type Strand,
  type StructsParselet,
  type StructsParseResult,
} from "@math-libraries/strands";
import { contextKey, type Context } from "@math-libraries/structs";
import type { InputConfig } from "./config.js";

// Parsing an input's contents into structs (#154) with its grammar, only
// when something asks for the result, and at most once for the same
// contents, grammar and structs context. Edits build new strands rather than
// changing old ones, so a root strand's identity stands for its contents. A
// structs context is keyed by what it says (`contextKey`), not by identity,
// so an app that builds an equal context on every render still shares parses.

const noContext: Context = {};

const cache = new WeakMap<
  Strand,
  WeakMap<readonly StructsParselet[], Map<string, StructsParseResult>>
>();

/** Each structs context's key, worked out once per context object. */
const contextKeys = new WeakMap<Context, string>();

function keyFor(context: Context): string {
  let key = contextKeys.get(context);
  if (key === undefined) contextKeys.set(context, (key = contextKey(context)));
  return key;
}

/**
 * An input's contents parsed with its config's grammar, passing
 * `structsContext` (the empty context by default) to every parselet, or
 * `undefined` when the config has no grammar. The same root strand, grammar
 * and structs context are parsed only once: asking again gives the same
 * result, even with a different context object that says the same things.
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
  if (!byContext) byParselets.set(parselets, (byContext = new Map()));
  const key = keyFor(structsContext);
  let parsed = byContext.get(key);
  if (!parsed) {
    parsed = parseStructs(contents, parselets, structsContext);
    byContext.set(key, parsed);
  }
  return parsed;
}
