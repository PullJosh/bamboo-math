import { describe, expect, test } from "vitest";
import {
  bead,
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultReaders,
  defaultRunReaders,
  defineInputConfig,
  fraction,
  handleKeyPress,
  moveByChunk,
  type InputContext,
  type InputState,
  type KeyPress,
  type Platform,
  type RunReader,
  type Selection,
} from "../index.js";
import { caret, chars, inSlot } from "../fixtures/index.js";

const config = defineInputConfig({
  beadTypes: defaultBeadTypes,
  keyHandlers: defaultKeyHandlers,
  shorthands: [],
});

function context(
  platform: Platform,
  runReaders: readonly RunReader[] = defaultRunReaders,
): InputContext {
  return { platform, reading: { readers: defaultReaders, runReaders } };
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
    const moved = handleKeyPress(from, right, config, context("other", []));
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
    const moved = handleKeyPress(at3, right, config, context("other", [xy]));
    expect(moved).toMatchObject({ state: { selection: caret(5) } });
    expect(moved?.announcement).toBe("ex why");
    // Without the number reader, the digits are chunks of their own.
    expect(
      handleKeyPress(from, right, config, context("other", [xy]))?.state
        .selection,
    ).toEqual(caret(1));
  });

  test("key handlers find them on the transaction", () => {
    const runReaders = [...defaultRunReaders];
    let seen: unknown;
    handleKeyPress(
      from,
      { key: "q" },
      {
        ...config,
        keyHandlers: [
          {
            handle: (_press, tx) => {
              seen = tx.reading?.runReaders;
            },
          },
        ],
      },
      context("other", runReaders),
    );
    expect(seen).toBe(runReaders);
  });
});

test("removing a chunk key handler frees its keys", () => {
  const without = {
    ...config,
    keyHandlers: config.keyHandlers.filter((h) => h !== moveByChunk),
  };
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
