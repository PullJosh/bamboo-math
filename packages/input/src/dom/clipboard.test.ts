import { afterEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
  createState,
  defaults,
  defineKeyHandler,
  definePlugin,
  textMode,
  type Selection,
} from "../index.js";
import { defaultLatex, latex } from "@bamboo-math/latex";
import { nemeth } from "@bamboo-math/nemeth";
import { plainText } from "@bamboo-math/plain-text";
import { bead, fraction, type Bead } from "@bamboo-math/strands";
import { beadsMimeType } from "../clipboard.js";
import { chars } from "../fixtures/index.js";
import { at, caret, inSlot, select } from "../fixtures/scenarios.js";
import { createInput } from "./index.js";
import { recordEvents } from "./events.test-helper.js";

// Copy, cut and paste go through the browser's own copy, cut and paste
// events, fired here by real Mod+C, Mod+X and Mod+V presses.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** A text field, then an input holding `root` with `selection`, focused. */
function mount(root: Bead[], selection: Selection) {
  const field = document.createElement("input");
  field.ariaLabel = "field";
  const element = document.createElement("span");
  document.body.append(field, element);
  const input = createInput(element, {
    state: { ...createState(root), selection },
  });
  const events = recordEvents(input);
  cleanups.push(() => {
    input.destroy();
    field.remove();
    element.remove();
  });
  input.focus();
  return { field, element, input, events };
}

/**
 * What each paste event carried, by type, so that a failed paste says what
 * the browser actually put on the clipboard.
 */
function recordPastes() {
  const pastes: Record<string, string | undefined>[] = [];
  const record = (event: ClipboardEvent) => {
    const data = event.clipboardData;
    const types = [...(data?.types ?? []), beadsMimeType, "text/plain"];
    pastes.push(Object.fromEntries(types.map((t) => [t, data?.getData(t)])));
  };
  document.addEventListener("paste", record, true);
  cleanups.push(() => document.removeEventListener("paste", record, true));
  return () => `pastes: ${JSON.stringify(pastes)}`;
}

describe("copy and paste", () => {
  test("copying a range and pasting it elsewhere in the input reproduces the beads", async () => {
    const { input, events } = mount(chars("ab"), select(at(0), at(2)));
    await userEvent.copy();
    expect(input.value).toEqual(chars("ab"));
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.paste();
    expect(input.value).toEqual(chars("abab"));
    expect(input.state.selection).toEqual(caret(4));
    expect(events).toHaveBeenLastCalledWith("selectionchange", input.state);
  });

  test("copying a block of slots and pasting it into another bead fills its slots", async () => {
    const half = bead(
      fraction,
      {},
      { numerator: chars("1"), denominator: chars("2") },
    );
    const { input } = mount(
      [half, bead(fraction)],
      select(at(0, inSlot(0, "numerator")), at(0, inSlot(0, "denominator"))),
    );
    const pastes = recordPastes();
    await userEvent.copy();
    input.state = {
      ...input.state,
      selection: caret(0, inSlot(1, "numerator")),
    };
    await userEvent.paste();
    expect(input.value, pastes()).toEqual([half, half]);
  });
});

describe("cut", () => {
  test("cutting removes the range and puts it on the clipboard", async () => {
    const { input, events } = mount(chars("abc"), select(at(0), at(2)));
    await userEvent.cut();
    expect(input.value).toEqual(chars("c"));
    expect(events).toHaveBeenLastCalledWith("selectionchange", input.state);
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.paste();
    expect(input.value).toEqual(chars("cab"));
  });
});

describe("a key handler that throws", () => {
  test("leaves the state, the history and the clipboard untouched", async () => {
    const { input, events } = mount(chars("ab"), select(at(0), at(2)));
    await userEvent.copy();
    const failingCut = defineKeyHandler({
      keys: "Mod+x",
      handle: (press, tx) => {
        if (!press.clipboard) return;
        tx.setClipboard({ "text/plain": "lost" });
        tx.delete();
        throw new Error("cut failed");
      },
    });
    const failing = definePlugin("failing", () => ({
      keyHandlers: [failingCut],
    }));
    input.plugins = [defaults(), failing()];
    const state = input.state;
    events.mockClear();
    // The error is thrown in the event listener, so it reaches the window.
    const errors: string[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.message);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    cleanups.push(() => window.removeEventListener("error", onError));
    await userEvent.cut();
    expect(errors).toEqual([expect.stringContaining("cut failed")]);
    expect(input.state).toBe(state);
    expect(events).not.toHaveBeenCalled();
    input.state = { ...state, selection: caret(2) };
    await userEvent.paste();
    expect(input.value).toEqual(chars("abab"));
  });
});

describe("pasting from outside", () => {
  test("plain text copied from a text field is inserted as chars", async () => {
    const { field, input } = mount(chars("x"), caret(1));
    const pastes = recordPastes();
    field.value = "1 + 2";
    field.focus();
    field.select();
    await userEvent.copy();
    input.focus();
    await userEvent.paste();
    expect(input.value, pastes()).toEqual(chars("x1+2"));
  });
});

describe("the clipboard's formats", () => {
  test("can change while the input is in use", async () => {
    const { field, input } = mount(chars("π"), select(at(0), at(1)));
    input.clipboard = { "text/plain": latex() };
    await userEvent.copy();
    field.focus();
    await userEvent.paste();
    expect(field.value).toBe("\\pi");
    expect(input.config.clipboard).toBe(input.clipboard);
  });

  test("a bead type one can't write is warned about once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    cleanups.push(() => warn.mockRestore());
    const { input } = mount([], caret(0));
    expect(warn).not.toHaveBeenCalled();
    input.clipboard = {
      "text/plain": plainText(),
      "application/x-latex": latex([defaultLatex({ fractions: false })]),
    };
    input.plugins = [defaults()];
    expect(warn.mock.calls).toEqual([
      [
        `The bead type "fraction" from the plugin "fractions" has no writer ` +
          `for "latex", so only the contents of its beads are left when ` +
          `they're copied as application/x-latex. For each of those formats, ` +
          `add a piece with a writer for "fraction" to the plugin's ` +
          `formatPieces.`,
      ],
    ]);
  });
});

describe("focus", () => {
  test("with another field focused, copy, cut and paste leave the input alone and work in that field", async () => {
    const { field, input, events } = mount(chars("ab"), select(at(0), at(2)));
    field.value = "hello";
    field.focus();
    field.setSelectionRange(0, 2);
    await userEvent.cut();
    expect(field.value).toBe("llo");
    field.setSelectionRange(3, 3);
    await userEvent.paste();
    expect(field.value).toBe("llohe");
    expect(input.value).toEqual(chars("ab"));
    expect(events).not.toHaveBeenCalled();
  });
});

describe("the hidden textarea", () => {
  test("copying or cutting with just a caret never puts its text on the clipboard", async () => {
    const { field, input } = mount(chars("ab"), caret(2));
    await userEvent.copy();
    await userEvent.cut();
    expect(input.value).toEqual(chars("ab"));
    field.focus();
    await userEvent.paste();
    expect(field.value).not.toContain("\u200B");
  });

  test("what the browser types into it is cleared, so it never builds up", async () => {
    const { element } = mount([], caret(0));
    const textarea = element.querySelector("textarea")!;
    const before = textarea.value;
    // No key handler takes a space, so the browser types it.
    await userEvent.keyboard("   ");
    expect(textarea.value).toBe(before);
    expect(textarea.selectionStart).toBe(before.length / 2);
    expect(textarea.selectionEnd).toBe(before.length / 2);
  });
});

describe("a read-only input (ADR 0037)", () => {
  test("copying puts the range on the clipboard", async () => {
    const { input, field } = mount(chars("ab"), select(at(0), at(2)));
    input.readOnly = true;
    await userEvent.copy();
    field.focus();
    await userEvent.paste();
    expect(field.value).toBe("ab");
  });

  test("cutting copies nothing and leaves the contents as they are", async () => {
    const { input, field, events } = mount(chars("ab"), select(at(0), at(2)));
    input.readOnly = true;
    field.value = "x";
    field.focus();
    field.select();
    await userEvent.copy();
    input.focus();
    await userEvent.cut();
    expect(input.value).toEqual(chars("ab"));
    expect(events).not.toHaveBeenCalled();
    field.value = "";
    field.focus();
    await userEvent.paste();
    expect(field.value).toBe("x");
  });

  test("pasting leaves the contents as they are", async () => {
    const { input, field, events } = mount(chars("ab"), caret(1));
    input.readOnly = true;
    field.value = "x";
    field.focus();
    field.select();
    await userEvent.copy();
    input.focus();
    await userEvent.paste();
    expect(input.value).toEqual(chars("ab"));
    expect(events).not.toHaveBeenCalled();
  });
});

// Not with the tests of text modes, since all files share one clipboard.
test("a text mode's other spelling is copied by its key", async () => {
  const { field, element, input } = mount(chars("x+y"), caret(0));
  input.modes = [textMode("nemeth", { format: nemeth() })];
  input.focus();
  const text = element.querySelector<HTMLInputElement>("[data-bamboo-text]")!;
  expect(text.value).toBe("⠭⠬⠽");
  text.setSelectionRange(1, 1);
  await userEvent.keyboard("{Alt>}{Shift>}{o}{/Shift}{/Alt}");
  expect([text.selectionStart, text.selectionEnd]).toEqual([1, 1]);
  field.focus();
  await userEvent.paste();
  expect(field.value).toBe("x+y");
});
