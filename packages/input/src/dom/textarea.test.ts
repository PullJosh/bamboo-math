import { afterEach, describe, expect, test, vi } from "vitest";
import { commands, userEvent } from "vitest/browser";
import { createState, type Selection } from "../index.js";
import { bead, fraction, type Bead } from "@math-libraries/strands";
import { chars } from "../fixtures/index.js";
import { at, caret, inSlot } from "../fixtures/scenarios.js";
import { createInput } from "./index.js";
import { recordEvents } from "./events.test-helper.js";
import "./defaults.css";

// The command vitest.config.ts adds for text sent without key presses.
declare module "vitest/browser" {
  interface BrowserCommands {
    insertText: (text: string) => Promise<void>;
  }
}

// The hidden textarea that holds the input's focus (ADR 0013): what it holds
// (ADR 0015), where it sits (ADR 0020), and how moving its caret, as a touch
// screen reader's rotor swipe does, moves the input's caret.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** A text field, then an input holding `root` with `selection`. */
function mount(root: Bead[], selection: Selection) {
  const field = document.createElement("input");
  field.ariaLabel = "field";
  const element = document.createElement("div");
  element.style.width = "10em";
  element.style.fontSize = "24px";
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
  const textarea = element.querySelector("textarea")!;
  return { field, element, textarea, input, events };
}

const spare = "​".repeat(4);

/** Waits out the moment after focus when the textarea's caret is ignored. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

describe("what the textarea holds", () => {
  test("four zero-width spaces, unselected, with the caret between the second and third", async () => {
    const { field, textarea } = mount(chars("ab"), caret(1));
    field.focus();
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement).toBe(textarea);
    expect(textarea.value).toBe(spare);
    expect(textarea.selectionStart).toBe(2);
    expect(textarea.selectionEnd).toBe(2);
  });

  test("the same after every key press, taken or not", async () => {
    const { input, textarea } = mount(chars("ab"), caret(1));
    input.focus();
    // A space isn't taken, so the browser types it into the textarea.
    for (const keys of [
      "x",
      " ",
      "{ArrowLeft}",
      "{Shift>}{ArrowRight}{/Shift}",
      "{Backspace}",
      "/",
      "{End}",
    ]) {
      await userEvent.keyboard(keys);
      expect(textarea.value, keys).toBe(spare);
      expect([textarea.selectionStart, textarea.selectionEnd], keys).toEqual([
        2, 2,
      ]);
    }
  });
});

describe("where the textarea sits", () => {
  /** The element's padding box, inside its borders, in the viewport. */
  function paddingBox(element: HTMLElement) {
    const box = element.getBoundingClientRect();
    return {
      left: box.left + element.clientLeft,
      top: box.top + element.clientTop,
      width: element.clientWidth,
      height: element.clientHeight,
    };
  }

  /** Expects the textarea to cover the element's padding box. */
  function expectCovers(textarea: HTMLTextAreaElement, element: HTMLElement) {
    const box = textarea.getBoundingClientRect();
    const padding = paddingBox(element);
    expect(box.left).toBeCloseTo(padding.left, 0);
    expect(box.top).toBeCloseTo(padding.top, 0);
    expect(box.width).toBeCloseTo(padding.width, 0);
    expect(box.height).toBeCloseTo(padding.height, 0);
  }

  /**
   * Expects the textarea's own caret to be at the drawn caret, and as tall:
   * its text before the caret takes no width, so its caret sits at the top
   * left of its content box, one line, as tall as its font size, high.
   */
  function expectCaretLinedUp(
    textarea: HTMLTextAreaElement,
    element: HTMLElement,
  ) {
    const drawn = element
      .querySelector("[data-caret]")!
      .getBoundingClientRect();
    const box = textarea.getBoundingClientRect();
    const style = getComputedStyle(textarea);
    const left = box.left + textarea.clientLeft + parseFloat(style.paddingLeft);
    const top = box.top + textarea.clientTop + parseFloat(style.paddingTop);
    expect(left).toBeCloseTo(drawn.left, 0);
    expect(top).toBeCloseTo(drawn.top, 0);
    expect(parseFloat(style.fontSize)).toBeCloseTo(drawn.height, 0);
    expect(parseFloat(style.lineHeight)).toBeCloseTo(drawn.height, 0);
  }

  test("it covers the input, with its caret at the drawn caret", () => {
    const { element, textarea } = mount(chars("abc"), caret(2));
    expectCovers(textarea, element);
    expectCaretLinedUp(textarea, element);
  });

  test("its caret follows the drawn caret through moves and edits, into a fraction", async () => {
    const { element, textarea, input } = mount(
      [...chars("ab"), bead(fraction, {}, { numerator: chars("c") })],
      caret(0),
    );
    input.focus();
    for (const keys of [
      "{ArrowRight}",
      "x",
      "{ArrowRight}{ArrowRight}",
      "{ArrowRight}",
      "{ArrowDown}",
      "yz",
    ]) {
      await userEvent.keyboard(keys);
      expectCaretLinedUp(textarea, element);
    }
    expect(input.state.selection.head).toEqual(at(2, inSlot(3, "denominator")));
    expectCovers(textarea, element);
  });

  test("it follows the input when the input changes size", async () => {
    const { element, textarea } = mount(chars("abc"), caret(3));
    element.style.width = "6em";
    element.style.fontSize = "40px";
    // Its size follows at once, as a percentage; its caret once it's placed
    // again.
    await vi.waitFor(() => {
      expectCovers(textarea, element);
      expectCaretLinedUp(textarea, element);
    });
  });

  test("it sits under the drawn contents, so clicks on the math land on the math", () => {
    const { element, textarea } = mount(chars("ab"), caret(0));
    const drawn = element.querySelector("[data-root] > *")!;
    const box = drawn.getBoundingClientRect();
    const hit = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    expect(element.querySelector("[data-root]")!.contains(hit)).toBe(true);
    // Past the end of the math, but inside the input.
    const end = element.querySelector("[data-root]")!.getBoundingClientRect();
    expect(end.right + 20).toBeLessThan(element.getBoundingClientRect().right);
    const empty = document.elementFromPoint(
      end.right + 20,
      end.top + end.height / 2,
    );
    expect(empty).toBe(textarea);
  });
});

describe("clicking", () => {
  test("clicking empty space in the input focuses it, with the caret at the nearest gap", async () => {
    const { field, element, textarea, input } = mount(chars("ab"), caret(1));
    const end = element.querySelector("[data-root]")!.getBoundingClientRect();
    const position = {
      x: end.right + 20 - element.getBoundingClientRect().left,
      y: end.height / 2,
    };
    field.focus();
    await userEvent.click(element, { position });
    expect(document.activeElement).toBe(textarea);
    await settle();
    // Clicking again, long after focus, isn't taken as a swipe either.
    await userEvent.click(element, { position });
    await settle();
    // The click puts the caret at the end (ADR 0024), and the textarea's own
    // caret stays in the middle.
    expect(input.state.selection).toEqual(caret(2));
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([2, 2]);
  });

  test("clicking the math focuses the input", async () => {
    const { element, textarea } = mount(chars("ab"), caret(1));
    await userEvent.click(element.querySelector("[data-root] > *")!);
    expect(document.activeElement).toBe(textarea);
  });
});

describe("rotor swipes", () => {
  // VoiceOver on iOS moves the textarea's own caret by one character, or to
  // either end by word, and fires no `selectionchange` for it.

  /** Stops `selectionchange` reaching the input, as on iOS. */
  function withoutSelectionChange() {
    const stop = (event: Event) => event.stopImmediatePropagation();
    window.addEventListener("selectionchange", stop, true);
    cleanups.push(() =>
      window.removeEventListener("selectionchange", stop, true),
    );
  }

  test("moving the textarea's caret left moves the input's caret as Left does, and recenters", async () => {
    const { input, textarea, events } = mount(chars("abc"), caret(2));
    withoutSelectionChange();
    input.focus();
    await settle();
    textarea.setSelectionRange(1, 1);
    await expect.poll(() => input.state.selection).toEqual(caret(1));
    expect(events).toHaveBeenCalledExactlyOnceWith(
      "selectionchange",
      input.state,
    );
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([2, 2]);
    // By word, to the start: still one step.
    textarea.setSelectionRange(0, 0);
    await expect.poll(() => input.state.selection).toEqual(caret(0));
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([2, 2]);
  });

  test("moving it right moves the input's caret as Right does, into a fraction", async () => {
    const { input, textarea } = mount(
      [...chars("a"), bead(fraction, {}, { numerator: chars("c") })],
      caret(1),
    );
    withoutSelectionChange();
    input.focus();
    await settle();
    textarea.setSelectionRange(3, 3);
    await expect
      .poll(() => input.state.selection)
      .toEqual(caret(0, inSlot(1, "numerator")));
    textarea.setSelectionRange(4, 4);
    await expect
      .poll(() => input.state.selection)
      .toEqual(caret(1, inSlot(1, "numerator")));
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([2, 2]);
  });

  test("selecting in the textarea selects nothing, and recenters", async () => {
    const { input, textarea, events } = mount(chars("abc"), caret(2));
    withoutSelectionChange();
    input.focus();
    await settle();
    textarea.setSelectionRange(2, 3);
    await expect
      .poll(() => [textarea.selectionStart, textarea.selectionEnd])
      .toEqual([2, 2]);
    expect(input.state.selection).toEqual(caret(2));
    expect(events).not.toHaveBeenCalled();
  });

  test("a move just after focus isn't taken as a swipe, since WebKit moves the caret on Tab", async () => {
    const { input, textarea, events } = mount(chars("abc"), caret(2));
    input.focus();
    textarea.setSelectionRange(0, 0);
    await settle();
    expect(input.state.selection).toEqual(caret(2));
    expect(events).not.toHaveBeenCalled();
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([2, 2]);
  });

  test("a key the input doesn't handle moving the textarea's caret isn't taken as a swipe", async () => {
    const { input, textarea, events } = mount(chars("abc"), caret(2));
    input.focus();
    await settle();
    // Ctrl+Home (Cmd+Left on a Mac) isn't the input's, so the browser moves
    // the textarea's caret to its start, as a swipe by word would.
    await userEvent.keyboard("{Control>}{Home}{/Control}");
    textarea.setSelectionRange(0, 0);
    await settle();
    expect(input.state.selection).toEqual(caret(2));
    expect(events).not.toHaveBeenCalled();
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([2, 2]);
  });

  test("while the textarea doesn't have focus, its caret is left alone", async () => {
    const { input, textarea, events } = mount(chars("abc"), caret(2));
    textarea.setSelectionRange(1, 1);
    await settle();
    expect(input.state.selection).toEqual(caret(2));
    expect(events).not.toHaveBeenCalled();
  });
});

describe("text that comes without a key press", () => {
  test("text the browser inserts, as dictation or a phone's keyboard does, is typed", async () => {
    const { input, textarea } = mount(chars("ab"), caret(2));
    input.focus();
    await commands.insertText("cd");
    expect(input.value).toEqual(chars("abcd"));
    expect(textarea.value).toBe(spare);
  });

  test("a deletion with no key press the input took is Backspace", async () => {
    const { input, textarea } = mount(chars("ab"), caret(2));
    input.focus();
    textarea.dispatchEvent(
      new InputEvent("input", { inputType: "deleteContentBackward" }),
    );
    expect(input.value).toEqual(chars("a"));
    expect(textarea.value).toBe(spare);
  });

  test("a composition is left in the textarea until it's finished, then typed once", async () => {
    const { input, textarea } = mount(chars("ab"), caret(2));
    input.focus();
    await settle();
    textarea.dispatchEvent(new CompositionEvent("compositionstart"));
    // The key press that starts it is the IME's, not a typed "c".
    const press = new KeyboardEvent("keydown", { key: "c", bubbles: true });
    Object.defineProperty(press, "keyCode", { value: 229 });
    textarea.dispatchEvent(press);
    textarea.setRangeText("c", 2, 2, "end");
    textarea.dispatchEvent(
      new InputEvent("input", {
        inputType: "insertCompositionText",
        data: "c",
        isComposing: true,
      }),
    );
    document.dispatchEvent(new Event("selectionchange"));
    // Longer than the textarea's selection is polled for.
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(input.value).toEqual(chars("ab"));
    expect(textarea.value).toBe(spare.slice(0, 2) + "c" + spare.slice(2));
    textarea.dispatchEvent(
      new CompositionEvent("compositionend", { data: "c" }),
    );
    // Firefox fires its last `input` after `compositionend`.
    textarea.dispatchEvent(
      new InputEvent("input", {
        inputType: "insertCompositionText",
        data: "c",
      }),
    );
    expect(input.value).toEqual(chars("abc"));
    expect(textarea.value).toBe(spare);
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([2, 2]);
  });

  test("a key press the input takes isn't typed again", async () => {
    const { input } = mount(chars("ab"), caret(2));
    input.focus();
    await userEvent.keyboard("c");
    expect(input.value).toEqual(chars("abc"));
  });
});
