import { afterEach, describe, expect, test } from "vitest";
import { add, integer, symbol, type Context } from "@math-libraries/structs";
import { typing } from "../index.js";
import {
  defaultGrammar,
  defineGrammarPiece,
  defaultNameParselet,
  type StructsParselet,
} from "@math-libraries/strands";
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";

// Parse results on a mounted input (#154): it parses its contents when
// something asks, at most once for the same contents.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function mount(options: Partial<CreateInputOptions> = {}) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, options);
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return input;
}

/**
 * A name parselet that notes the structs context of every call. The
 * number of calls shows when the contents are parsed again.
 */
function counting() {
  const contexts: Context[] = [];
  if (defaultNameParselet.kind !== "leaf") throw new Error("Not a leaf.");
  const { parse } = defaultNameParselet;
  const parselet: StructsParselet = {
    kind: "leaf",
    parse(reader) {
      contexts.push(reader.context);
      return parse(reader);
    },
  };
  // After defaultGrammar(), so it's tried first (ADR 0030).
  const counter = defineGrammarPiece("counter", () => ({
    parselets: [parselet],
  }));
  return { contexts, grammar: [defaultGrammar(), counter()] };
}

describe("the parse result", () => {
  test("with no grammar, nothing is parsed", () => {
    const input = mount({ grammar: null, value: chars("2+x") });
    expect(input.parsed).toBeUndefined();
  });

  test("with only plugins, it's parsed with defaultGrammar()", () => {
    const input = mount({ plugins: [typing()], value: chars("2+x") });
    expect(input.parsed?.result).toEqual(add(integer(2), symbol("x")));
  });

  test("setting the grammar to null stops parsing", () => {
    const input = mount({ value: chars("2+x") });
    input.grammar = null;
    expect(input.parsed).toBeUndefined();
  });

  test("with no options, it's the contents parsed with defaultGrammar()", () => {
    const input = mount({ value: chars("2+x") });
    expect(input.parsed?.result).toEqual(add(integer(2), symbol("x")));
  });

  test("it follows the contents as they change", () => {
    const input = mount({ value: chars("2+") });
    expect(input.parsed?.result).toBeUndefined();
    expect(input.parsed?.issues).not.toEqual([]);
    // An edit, made without depending on where focus is.
    input.act((tx) => {
      tx.select({ anchor: { path: [], gap: 2 }, head: { path: [], gap: 2 } });
      tx.insert(chars("x"));
    });
    expect(input.parsed?.result).toEqual(add(integer(2), symbol("x")));
    input.value = chars("7");
    expect(input.parsed?.result).toEqual(integer(7));
  });

  test("the same contents are parsed at most once", () => {
    const { contexts, grammar } = counting();
    // Without `defaults()`'s stylers, which read the parse on every draw,
    // nothing asks until the test does.
    const input = mount({ grammar, plugins: [typing()], value: chars("x") });
    expect(contexts).toEqual([]);
    const first = input.parsed;
    const calls = contexts.length;
    expect(calls).toBeGreaterThan(0);
    expect(input.parsed).toBe(first);
    expect(contexts).toHaveLength(calls);
  });

  test("the structs context given to the input reaches the parselets", () => {
    const { contexts, grammar } = counting();
    const structsContext: Context = {
      functions: [{ name: "f", parenthesesRequired: true }],
    };
    const input = mount({
      grammar,
      structsContext,
      value: chars("x"),
    });
    void input.parsed;
    expect(contexts.length).toBeGreaterThan(0);
    for (const context of contexts) expect(context).toBe(structsContext);
  });

  test("changing the structs context parses again with it", () => {
    const { contexts, grammar } = counting();
    const input = mount({ grammar, value: chars("x") });
    void input.parsed;
    const structsContext: Context = {
      functions: [{ name: "f", parenthesesRequired: true }],
    };
    input.structsContext = structsContext;
    void input.parsed;
    expect(contexts.at(-1)).toBe(structsContext);
  });
});
