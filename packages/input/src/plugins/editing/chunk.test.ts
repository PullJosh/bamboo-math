import { describe, expect, test } from "vitest";
import { defaultFunctions } from "@math-libraries/structs";
import {
  createState,
  defaults,
  definePlugin,
  handleKeyPress,
  resolvePlugins,
  type InputState,
  type Platform,
  type RunReader,
  type Selection,
} from "../../index.js";
import { type InputContext } from "../../config.js";
import { type KeyPress } from "../../key-press.js";
import { bead, fraction } from "@math-libraries/strands";
import { chunkKeyHandlers, moveByChunk } from "./chunk.js";
import { clipboardKeyHandlers } from "./clipboard.js";
import { deleteKeyHandlers } from "./delete.js";
import { moveKeyHandlers } from "./move.js";
import { selectAll } from "./select-all.js";
import { slotArrayKeyHandlers } from "./slot-arrays.js";
import { undoKeyHandlers } from "./undo.js";
import { replace } from "../../compose.js";
import { chars } from "../../fixtures/index.js";
import { caret, inSlot } from "../../fixtures/scenarios.js";
import { withDefaultGrammar } from "../../fixtures/plugin.js";

const config = withDefaultGrammar(resolvePlugins([defaults()]));

/**
 * The defaults with `runReaders` in place of the built-in run readers, which
 * the `screenReader` plugin brings.
 */
function withRunReaders(runReaders: readonly RunReader[]) {
  return withDefaultGrammar(
    resolvePlugins([
      defaults({ screenReader: false }),
      definePlugin("runs", () => ({ runReaders }))(),
    ]),
  );
}

function context(platform: Platform): InputContext {
  return { platform, reading: true };
}

function state(root: InputState["root"], selection: Selection): InputState {
  return { ...createState(root), selection };
}

/** The chunk key for a plain key on a platform: Option on a Mac, else Ctrl. */
function chunk(press: KeyPress, platform: Platform): KeyPress {
  return platform === "mac"
    ? { ...press, alt: true }
    : { ...press, ctrl: true };
}

describe("at a strand's edge", () => {
  // x, then 1/y, then 2: "x (1)/(y) 2"
  const root = [
    ...chars("x"),
    bead(fraction, {}, { numerator: chars("1"), denominator: chars("y") }),
    ...chars("2"),
  ];
  const edges: [string, Selection][] = [
    ["the input's start", caret(0)],
    ["the input's end", caret(3)],
    ["a numerator's start", caret(0, inSlot(1, "numerator"))],
    ["a numerator's end", caret(1, inSlot(1, "numerator"))],
    ["a denominator's start", caret(0, inSlot(1, "denominator"))],
    ["a denominator's end", caret(1, inSlot(1, "denominator"))],
  ];
  const keys: [string, KeyPress][] = [
    ["Left", { key: "ArrowLeft" }],
    ["Right", { key: "ArrowRight" }],
    ["Shift+Left", { key: "ArrowLeft", shift: true }],
    ["Shift+Right", { key: "ArrowRight", shift: true }],
    ["Backspace", { key: "Backspace" }],
    ["Delete", { key: "Delete" }],
  ];

  for (const platform of ["mac", "other"] as const) {
    for (const [edge, selection] of edges) {
      for (const [name, plain] of keys) {
        test(`on ${platform}, the chunk key for ${name} at ${edge} does what ${name} does`, () => {
          const from = state(root, selection);
          expect(
            handleKeyPress(
              from,
              chunk(plain, platform),
              config,
              context(platform),
            ),
          ).toEqual(handleKeyPress(from, plain, config, context(platform)));
        });
      }
    }
  }
});

describe("run readers", () => {
  const from = state(chars("120xy"), caret(0));
  const right = { key: "ArrowRight", ctrl: true };

  test("without run readers, every chunk is one bead", () => {
    const moved = handleKeyPress(
      from,
      right,
      withRunReaders([]),
      context("other"),
    );
    expect(moved).toMatchObject({ state: { selection: caret(1) } });
    expect(moved?.announcement).toBe("1");
  });

  test("a custom run reader list changes where chunks end", () => {
    /** Reads "xy" as one, as "ex why". */
    const xy: RunReader = {
      read(strand, start) {
        const value = (i: number) => strand[start + i]?.properties.value;
        return value(0) === "x" && value(1) === "y"
          ? { length: 2, speech: ["ex why"] }
          : undefined;
      },
    };
    const at3 = state(chars("120xy"), caret(3));
    const withXy = withRunReaders([xy]);
    const moved = handleKeyPress(at3, right, withXy, context("other"));
    expect(moved).toMatchObject({ state: { selection: caret(5) } });
    expect(moved?.announcement).toBe("ex why");
    // Without the number reader, the digits are chunks of their own.
    expect(
      handleKeyPress(from, right, withXy, context("other"))?.state.selection,
    ).toEqual(caret(1));
  });

  test("the structs context's functions decide how runs of letters split", () => {
    const lcmx = state(chars("lcmx"), caret(0));
    const plain = handleKeyPress(lcmx, right, config, context("other"));
    expect(plain).toMatchObject({ state: { selection: caret(1) } });
    const structsContext = {
      functions: [
        ...defaultFunctions,
        { name: "lcm", parenthesesRequired: false },
      ],
    };
    const declared = handleKeyPress(lcmx, right, config, {
      ...context("other"),
      structsContext,
    });
    expect(declared).toMatchObject({ state: { selection: caret(3) } });
    expect(declared?.announcement).toBe("lcm");
  });

  test("key handlers find them in the transaction's config", () => {
    const never: RunReader = { read: () => undefined };
    let seen: unknown;
    const spy = definePlugin("spy", () => ({
      keyHandlers: [
        {
          handle: (_press, tx) => {
            seen = tx.config.runReaders;
          },
        },
      ],
    }));
    handleKeyPress(
      from,
      { key: "q" },
      resolvePlugins([
        defaults({ screenReader: false }),
        definePlugin("runs", () => ({ runReaders: [never] }))(),
        spy(),
      ]),
      context("other"),
    );
    expect(seen).toEqual([never]);
  });
});

test("removing a chunk key handler frees its keys", () => {
  const editing = definePlugin("editing", () => ({
    keyHandlers: [
      ...moveKeyHandlers,
      ...chunkKeyHandlers.filter((h) => h !== moveByChunk),
      ...undoKeyHandlers,
      selectAll,
      ...clipboardKeyHandlers,
      ...slotArrayKeyHandlers,
      ...deleteKeyHandlers,
    ],
  }));
  const without = resolvePlugins([defaults(), replace(editing())]);
  expect(
    handleKeyPress(
      state(chars("12"), caret(0)),
      { key: "ArrowRight", ctrl: true },
      without,
      context("other"),
    ),
  ).toBe(undefined);
});

test("Alt+Left and Alt+Right are left alone off a Mac, where they go back and forward", () => {
  for (const key of ["ArrowLeft", "ArrowRight"]) {
    expect(
      handleKeyPress(
        state(chars("12"), caret(1)),
        { key, alt: true },
        config,
        context("other"),
      ),
    ).toBe(undefined);
  }
});
