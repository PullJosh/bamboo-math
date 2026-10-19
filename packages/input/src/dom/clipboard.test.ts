import { afterEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
  bead,
  beadsMimeType,
  createState,
  defaultKeyHandlers,
  defineInputConfig,
  defineKeyHandler,
  char,
  fraction,
  type Bead,
  type Selection,
} from "../index.js";
import { at, caret, chars, inSlot, select } from "../fixtures/index.js";
import { createInput, defaultRenderers } from "./index.js";

// Copy, cut and paste go through the browser's own copy, cut and paste
// events, fired here by real Mod+C, Mod+X and Mod+V presses.

const config = defineInputConfig({
  beadTypes: [char, fraction],
  keyHandlers: defaultKeyHandlers,
  shorthands: [],
});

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
  const onChange = vi.fn();
  const input = createInput(element, {
    config,
    renderers: defaultRenderers,
    state: { ...createState(root), selection },
    onChange,
  });
  cleanups.push(() => {
    input.destroy();
    field.remove();
    element.remove();
  });
  input.focus();
  return { field, element, input, onChange };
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
    const { input, onChange } = mount(chars("ab"), select(at(0), at(2)));
    await userEvent.copy();
    expect(input.value).toEqual(chars("ab"));
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.paste();
    expect(input.value).toEqual(chars("abab"));
    expect(input.state.selection).toEqual(caret(4));
    expect(onChange).toHaveBeenLastCalledWith(input.state);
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
    const { input, onChange } = mount(chars("abc"), select(at(0), at(2)));
    await userEvent.cut();
    expect(input.value).toEqual(chars("c"));
    expect(onChange).toHaveBeenLastCalledWith(input.state);
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.paste();
    expect(input.value).toEqual(chars("cab"));
  });
});

describe("a key handler that throws", () => {
  test("leaves the state, the history and the clipboard untouched", async () => {
    const { input, onChange } = mount(chars("ab"), select(at(0), at(2)));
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
    input.config = {
      ...config,
      keyHandlers: [failingCut, ...config.keyHandlers],
    };
    const state = input.state;
    onChange.mockClear();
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
    expect(onChange).not.toHaveBeenCalled();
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

describe("focus", () => {
  test("with another field focused, copy, cut and paste leave the input alone and work in that field", async () => {
    const { field, input, onChange } = mount(chars("ab"), select(at(0), at(2)));
    field.value = "hello";
    field.focus();
    field.setSelectionRange(0, 2);
    await userEvent.cut();
    expect(field.value).toBe("llo");
    field.setSelectionRange(3, 3);
    await userEvent.paste();
    expect(field.value).toBe("llohe");
    expect(input.value).toEqual(chars("ab"));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("the hidden textarea", () => {
  test("has text selected when it's tabbed into, so that Safari enables copy and cut", async () => {
    const { field, element } = mount([], caret(0));
    const textarea = element.querySelector("textarea")!;
    field.focus();
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement).toBe(textarea);
    expect(textarea.value.length).toBeGreaterThan(0);
    expect(textarea.selectionStart).toBe(0);
    expect(textarea.selectionEnd).toBe(textarea.value.length);
  });

  test("copying or cutting with just a caret never puts its text on the clipboard", async () => {
    const { field, input } = mount(chars("ab"), caret(2));
    await userEvent.copy();
    await userEvent.cut();
    expect(input.value).toEqual(chars("ab"));
    field.focus();
    await userEvent.paste();
    expect(field.value).not.toContain("_");
  });

  test("what the browser types into it is cleared, so it never builds up", async () => {
    const { element } = mount([], caret(0));
    const textarea = element.querySelector("textarea")!;
    const before = textarea.value;
    // No key handler takes a space, so the browser types it.
    await userEvent.keyboard("   ");
    expect(textarea.value).toBe(before);
    expect(textarea.selectionStart).toBe(0);
    expect(textarea.selectionEnd).toBe(textarea.value.length);
    expect(textarea.value.length).toBeGreaterThan(0);
  });
});
