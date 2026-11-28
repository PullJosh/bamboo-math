import { describe, expect, test } from "vitest";
import { add, call, integer, symbol } from "@math-libraries/structs";
import {
  createState,
  defaults,
  definePlugin,
  handleKeyPress,
  resolvePlugins,
  type InputConfig,
} from "./index.js";
import { type InputContext } from "./config.js";
import {
  defaultGrammar,
  resolveGrammar,
  type Bead,
  type StructsParseResult,
} from "@math-libraries/strands";
import { charBead } from "./plugins/typing/index.js";
import { chars } from "./fixtures/index.js";
import { caret } from "./fixtures/scenarios.js";

// Parse results in the input (#154): an input whose config has a grammar
// parses its contents when something asks, and bead readers get the result
// on their reading context.

const builtIns = resolvePlugins([defaults()]);

/**
 * An input of chars only, with the built-in key handlers and, if `parses`,
 * the default grammar, and no run readers, whose chars are read by a reading that
 * notes the parse result each reading gets.
 */
function noting(parses: boolean) {
  const seen: (StructsParseResult | undefined)[] = [];
  const charsOnly = definePlugin("chars", () => ({
    beads: [charBead],
    keyHandlers: builtIns.keyHandlers,
  }));
  const plugged: InputConfig = resolvePlugins([charsOnly()], {
    char: {
      read: {
        ...charBead.read,
        speech: (bead, context) => {
          seen.push(context.parsed);
          return charBead.read.speech!(bead, context);
        },
      },
    },
  });
  const config: InputConfig = parses
    ? { ...plugged, grammar: resolveGrammar([defaultGrammar()]) }
    : plugged;
  return { seen, config };
}

const context: InputContext = { platform: "other", reading: true };

/** A state holding `root`, with the caret at `gap` of the root strand. */
const at = (root: Bead[], gap: number) => ({
  ...createState(root),
  selection: caret(gap),
});

const readAll = { key: "R", code: "KeyR", alt: true, shift: true };

describe("bead readers", () => {
  test("with a grammar, a bead reader sees the parse result of the contents", () => {
    const { seen, config } = noting(true);
    const handled = handleKeyPress(
      createState(chars("2+x")),
      readAll,
      config,
      context,
    );
    expect(handled?.announcement).toBe("2 plus x");
    expect(seen).toHaveLength(3);
    for (const parsed of seen) {
      expect(parsed?.result).toEqual(add(integer(2), symbol("x")));
    }
  });

  test("with no grammar, a bead reader sees no parse result", () => {
    const { seen, config } = noting(false);
    handleKeyPress(createState(chars("2+x")), readAll, config, context);
    expect(seen).toEqual([undefined, undefined, undefined]);
  });
});

describe("default announcements", () => {
  test("a bead reader reading what was typed sees the contents after the edit", () => {
    const { seen, config } = noting(true);
    const handled = handleKeyPress(
      at(chars("2+"), 2),
      { key: "x" },
      config,
      context,
    );
    expect(handled?.announcement).toBe("x");
    expect(seen.map((parsed) => parsed?.result)).toEqual([
      add(integer(2), symbol("x")),
    ]);
  });

  test("a bead reader reading what was deleted sees the contents before the edit", () => {
    const { seen, config } = noting(true);
    const handled = handleKeyPress(
      at(chars("2+x"), 3),
      { key: "Backspace" },
      config,
      context,
    );
    expect(handled?.announcement).toBe("x deleted");
    expect(seen.map((parsed) => parsed?.result)).toEqual([
      add(integer(2), symbol("x")),
    ]);
  });
});

describe("the parse cache", () => {
  /** The structs context declaring `names` as functions, built fresh. */
  const declaring = (...names: string[]): InputContext => ({
    ...context,
    structsContext: {
      functions: names.map((name) => ({ name, parenthesesRequired: true })),
    },
  });

  test("equal structs contexts share one parse of the same contents", () => {
    const { seen, config } = noting(true);
    const root = chars("f(x)");
    handleKeyPress(createState(root), readAll, config, declaring("f"));
    handleKeyPress(createState(root), readAll, config, declaring("f"));
    expect(seen).toHaveLength(8);
    for (const parsed of seen) expect(parsed).toBe(seen[0]);
  });

  test("a structs context that means something else parses again", () => {
    const { seen, config } = noting(true);
    const root = chars("f(x)");
    handleKeyPress(createState(root), readAll, config, declaring("f"));
    handleKeyPress(createState(root), readAll, config, declaring("g"));
    expect(seen[4]).not.toBe(seen[0]);
    expect(seen[0]?.result).toEqual(call(symbol("f"), symbol("x")));
    // With `g` declared instead, `f(x)` is `f` times `(x)`.
    expect(seen[4]?.result).toMatchObject({
      kind: "apply",
      operator: "multiply",
    });
  });
});
