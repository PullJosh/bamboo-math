import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  definePlugin,
  handleKeyPress,
  resolvePlugins,
  type InputState,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, integral, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";
import { caret, inSlot } from "../../fixtures/scenarios.js";

// The `integrals` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules (#68) and the words chosen in #74.

const { beadTypes } = resolvePlugins([defaults()]);
const config = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

describe("integral", () => {
  test.each([
    ["verbose", "integral Subscript 0 Superscript 1 Baseline x d x"],
    ["brief", "integral Sub 0 Sup 1 Base x d x"],
    ["superbrief", "integral Sub 0 Sup 1 Base x d x"],
  ] as const)(
    "its limits are scripts, the lower first, %s",
    (verbosity, expected) => {
      const both = bead(integral, {}, { lower: chars("0"), upper: chars("1") });
      expect(read([both, ...chars("xdx")], verbosity)).toBe(expected);
    },
  );

  test("only the limits that are there are read", () => {
    expect(
      read([bead(integral, {}, { lower: chars("R") }), ...chars("f")]),
    ).toBe("integral Subscript cap R Baseline f");
    expect(read([bead(integral), ...chars("f")])).toBe("integral f");
  });
});

// Typing `_` or `^` right after an integral sign gives it limits, as LaTeX
// writes them: `∫_0^1`. With neither, it stays indefinite.
describe("typing an integral's limits", () => {
  const keysConfig = resolvePlugins([defaults()]);

  function press(state: InputState, key: string): InputState | undefined {
    return handleKeyPress(state, { key }, keysConfig, { platform: "other" })
      ?.state;
  }

  function after(root: Strand, gap: number): InputState {
    return { ...createState(root), selection: caret(gap) };
  }

  test("_ right after the sign adds the lower limit and puts the caret in it", () => {
    const next = press(after([bead(integral), ...chars("f")], 1), "_");
    expect(next?.root).toEqual([
      bead(integral, {}, { lower: [] }),
      ...chars("f"),
    ]);
    expect(next?.selection).toEqual(caret(0, inSlot(0, "lower")));
  });

  test("^ right after the sign adds the upper limit and puts the caret in it", () => {
    const next = press(after([bead(integral)], 1), "^");
    expect(next?.root).toEqual([bead(integral, {}, { upper: [] })]);
    expect(next?.selection).toEqual(caret(0, inSlot(0, "upper")));
  });

  test("a limit already there keeps its contents, and the caret goes to its end", () => {
    const withLower = bead(integral, {}, { lower: chars("0") });
    const next = press(after([withLower], 1), "_");
    expect(next?.root).toEqual([withLower]);
    expect(next?.selection).toEqual(caret(1, inSlot(0, "lower")));
  });

  test("the other limit is added beside the one already there", () => {
    const withLower = bead(integral, {}, { lower: chars("0") });
    const next = press(after([withLower], 1), "^");
    expect(next?.root).toEqual([
      bead(integral, {}, { lower: chars("0"), upper: [] }),
    ]);
    expect(next?.selection).toEqual(caret(0, inSlot(0, "upper")));
  });

  test("away from the sign, _ and ^ still make scripts", () => {
    const next = press(after([bead(integral), ...chars("x")], 2), "^");
    expect(next?.root[0]).toEqual(bead(integral));
    expect(next?.root[2]?.type).toBe("subsup");
  });

  test("Backspace in an empty limit takes it away, leaving an indefinite integral", () => {
    const opened = press(after([bead(integral)], 1), "_")!;
    const next = press(opened, "Backspace");
    expect(next?.root).toEqual([bead(integral)]);
  });
});
