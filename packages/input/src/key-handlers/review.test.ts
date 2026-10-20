import { describe, expect, test } from "vitest";
import {
  act,
  ariaKeyShortcuts,
  createState,
  cycleVerbosity,
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultReaders,
  defaultRunReaders,
  defineInputConfig,
  defineKeyHandler,
  handleKeyPress,
  readAll,
  readAllCommand,
  readCurrentSlot,
  readSelection,
  reviewKeyHandlers,
  reviewSection,
  showHelpKeyHandler,
  whereAmI,
  type InputConfig,
  type InputContext,
  type KeyPress,
} from "../index.js";
import { chars } from "../fixtures/index.js";

const reading = { readers: defaultReaders, runReaders: defaultRunReaders };

function configWith(keyHandlers: InputConfig["keyHandlers"]): InputConfig {
  return defineInputConfig({
    beadTypes: defaultBeadTypes,
    keyHandlers,
    shorthands: [],
  });
}

const config = configWith(defaultKeyHandlers);
const state = createState(chars("x+1"));

function pressIn(
  press: KeyPress,
  context: Omit<InputContext, "reading"> = { platform: "other" },
  inConfig = config,
) {
  return handleKeyPress(state, press, inConfig, { ...context, reading });
}

test("without reading in the context, a review command takes no action", () => {
  const readOnly = configWith(reviewKeyHandlers);
  const press = { key: "R", code: "KeyR", alt: true, shift: true };
  expect(
    handleKeyPress(state, press, readOnly, { platform: "other" }),
  ).toBeUndefined();
});

describe("review command keys", () => {
  test("match Alt+Shift+letter by the physical key elsewhere", () => {
    const result = pressIn({ key: "R", code: "KeyR", alt: true, shift: true });
    expect(result?.announcement).toBe("x plus 1");
    expect(result?.state.root).toBe(state.root);
  });

  test("match Option+Shift+letter by the physical key on a Mac", () => {
    // Option+Shift+R types "‰" on a US Mac keyboard.
    const result = pressIn(
      { key: "‰", code: "KeyR", alt: true, shift: true },
      { platform: "mac" },
    );
    expect(result?.announcement).toBe("x plus 1");
  });

  test("don't match the letter without Shift", () => {
    const result = pressIn({ key: "®", code: "KeyR", alt: true });
    expect(result?.announcement).not.toBe("x plus 1");
  });

  test("removing a review command's key handler frees its key", () => {
    const without = configWith(
      reviewKeyHandlers.filter((handler) => handler !== readAllCommand),
    );
    const press = { key: "‰", code: "KeyR", alt: true, shift: true };
    expect(pressIn(press, { platform: "mac" }, without)).toBeUndefined();
  });
});

describe("help keys", () => {
  const optionShiftH = { key: "Ó", code: "KeyH", alt: true, shift: true };
  const ctrlSlash = { key: "/", code: "Slash", ctrl: true };

  test("Alt/Option+Shift+H and Ctrl+/ show help, announcing nothing", () => {
    for (const [press, platform] of [
      [{ key: "H", code: "KeyH", alt: true, shift: true }, "other"],
      [optionShiftH, "mac"],
      [ctrlSlash, "other"],
      [ctrlSlash, "mac"],
    ] as const) {
      const result = pressIn(press, { platform });
      expect(result?.showHelp).toBe(true);
      expect(result?.announcement).toBeUndefined();
      expect(result?.state.root).toBe(state.root);
    }
  });

  test("removing the help key handler frees both keys", () => {
    const without = configWith(
      reviewKeyHandlers.filter((handler) => handler !== showHelpKeyHandler),
    );
    expect(pressIn(optionShiftH, { platform: "mac" }, without)).toBeUndefined();
    expect(pressIn(ctrlSlash, { platform: "mac" }, without)).toBeUndefined();
  });

  test("act shows help with tx.showHelp", () => {
    const result = act(state, config, { platform: "other", reading }, (tx) =>
      tx.showHelp(),
    );
    expect(result?.showHelp).toBe(true);
    expect(result?.announcement).toBeUndefined();
  });

  test("other key presses don't show help", () => {
    const result = pressIn({ key: "R", code: "KeyR", alt: true, shift: true });
    expect(result?.showHelp).toBeUndefined();
  });
});

describe("cycling verbosity", () => {
  const cycle = { key: "V", code: "KeyV", alt: true, shift: true };

  test("changes the verbosity to the next value and announces it", () => {
    const result = pressIn(cycle, {
      platform: "other",
      preferences: { verbosity: "verbose" },
    });
    expect(result?.preferences).toEqual({ verbosity: "brief" });
    expect(result?.announcement).toBe("brief");
    expect(result?.state.root).toBe(state.root);
  });

  test("goes back to the first value after the last", () => {
    const result = pressIn(cycle, {
      platform: "other",
      preferences: { verbosity: "superbrief" },
    });
    expect(result?.preferences).toEqual({ verbosity: "verbose" });
    expect(result?.announcement).toBe("verbose");
  });

  test("skips values the input doesn't allow", () => {
    const result = pressIn(cycle, {
      platform: "other",
      preferences: { verbosity: "verbose" },
      allowedPreferences: { verbosity: ["verbose", "superbrief"] },
    });
    expect(result?.preferences).toEqual({ verbosity: "superbrief" });
    expect(result?.announcement).toBe("superbrief");
  });

  test("does nothing when only one value is allowed", () => {
    const only = configWith([cycleVerbosity]);
    const result = pressIn(
      cycle,
      {
        platform: "other",
        preferences: { verbosity: "brief" },
        allowedPreferences: { verbosity: ["brief"] },
      },
      only,
    );
    expect(result).toBeUndefined();
  });
});

describe("ariaKeyShortcuts", () => {
  test("lists the review commands' keys, in config order", () => {
    expect(ariaKeyShortcuts(defaultKeyHandlers, "other")).toBe(
      "Alt+Shift+R Alt+Shift+W Alt+Shift+C Alt+Shift+E Alt+Shift+H Control+/",
    );
  });

  test("resolves each key handler's keys for the platform", () => {
    const review = { name: "speak", section: reviewSection };
    const handle = () => {};
    const keyHandlers = [
      defineKeyHandler({ keys: "Mod+Shift+k", help: review, handle }),
      defineKeyHandler({
        keys: { key: "Ctrl+ArrowRight", mac: "Alt+ArrowRight" },
        help: review,
        handle,
      }),
      defineKeyHandler({ keys: "Alt+Shift+KeyQ", handle }),
    ];
    expect(ariaKeyShortcuts(keyHandlers, "mac")).toBe(
      "Shift+Meta+K Alt+ArrowRight",
    );
    expect(ariaKeyShortcuts(keyHandlers, "other")).toBe(
      "Control+Shift+K Control+ArrowRight",
    );
  });
});

test("the readings behind the review commands are exported", () => {
  const options = { ...reading, verbosity: "superbrief" as const };
  expect(readAll(state, config, options)).toBe("x plus 1");
  expect(whereAmI(state, config, options)).toBe("start");
  expect(readCurrentSlot(state, config, options)).toBe("x plus 1");
  expect(readSelection(state, config, options)).toBe("nothing selected");
});
