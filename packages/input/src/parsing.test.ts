import { describe, expect, test } from "vitest";
import { add, integer, symbol } from "@math-libraries/structs";
import {
  char,
  charReader,
  createState,
  defaults,
  defineReader,
  handleKeyPress,
  resolvePlugins,
  type Bead,
  type InputConfig,
  type InputContext,
  type StructsParseResult,
} from "./index.js";
import { caret, chars } from "./fixtures/index.js";

// Parse results in the input (#154): an input whose config has parselets
// parses its contents when something asks, and bead readers get the result
// on their reading context (ADR 0016).

/** Char readers that note the parse result each reading gets. */
function noting() {
  const seen: (StructsParseResult | undefined)[] = [];
  const reader = defineReader(char, {
    name: "character",
    slots: {},
    speech: (bead, context) => {
      seen.push(context.parsed);
      return charReader.speech!(bead, context);
    },
  });
  return { seen, readers: { char: reader } };
}

const builtIns = resolvePlugins([defaults()]);
const plain: InputConfig = {
  beadTypes: [char],
  keyHandlers: builtIns.keyHandlers,
  shorthands: [],
};
const parsing: InputConfig = { ...plain, parselets: builtIns.parselets };

function contextFor(reading: InputContext["reading"]): InputContext {
  return { platform: "other", reading };
}

/** A state holding `root`, with the caret at `gap` of the root strand. */
const at = (root: Bead[], gap: number) => ({
  ...createState(root),
  selection: caret(gap),
});

const readAll = { key: "R", code: "KeyR", alt: true, shift: true };

describe("bead readers", () => {
  test("with parselets, a bead reader sees the parse result of the contents", () => {
    const { seen, readers } = noting();
    const handled = handleKeyPress(
      createState(chars("2+x")),
      readAll,
      parsing,
      contextFor({ readers, runReaders: [] }),
    );
    expect(handled?.announcement).toBe("2 plus x");
    expect(seen).toHaveLength(3);
    for (const parsed of seen) {
      expect(parsed?.result).toEqual(add(integer(2), symbol("x")));
    }
  });

  test("with no parselets, a bead reader sees no parse result", () => {
    const { seen, readers } = noting();
    handleKeyPress(
      createState(chars("2+x")),
      readAll,
      plain,
      contextFor({ readers, runReaders: [] }),
    );
    expect(seen).toEqual([undefined, undefined, undefined]);
  });
});

describe("default announcements", () => {
  test("a bead reader reading what was typed sees the contents after the edit", () => {
    const { seen, readers } = noting();
    const handled = handleKeyPress(
      at(chars("2+"), 2),
      { key: "x" },
      parsing,
      contextFor({ readers, runReaders: [] }),
    );
    expect(handled?.announcement).toBe("x");
    expect(seen.map((parsed) => parsed?.result)).toEqual([
      add(integer(2), symbol("x")),
    ]);
  });

  test("a bead reader reading what was deleted sees the contents before the edit", () => {
    const { seen, readers } = noting();
    const handled = handleKeyPress(
      at(chars("2+x"), 3),
      { key: "Backspace" },
      parsing,
      contextFor({ readers, runReaders: [] }),
    );
    expect(handled?.announcement).toBe("x deleted");
    expect(seen.map((parsed) => parsed?.result)).toEqual([
      add(integer(2), symbol("x")),
    ]);
  });
});
