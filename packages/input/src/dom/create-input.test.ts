import { afterEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
  bead,
  char,
  createState,
  defaultKeyHandlers,
  caretAt,
  defineBeadType,
  defineInputConfig,
  fraction,
  optional,
  row,
  rowArray,
  slot as layoutSlot,
} from "../index.js";
import {
  createInput,
  defaultRenderers,
  defineRenderer,
  h,
  slot,
} from "./index.js";

const config = defineInputConfig({
  beadTypes: [char, fraction],
  keyHandlers: defaultKeyHandlers,
  shorthands: [],
});

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/**
 * A text field, then an element with an input mounted in it, then another
 * text field. Text fields rather than buttons, since WebKit leaves buttons
 * out of the tab order, as Safari does by default.
 */
function mount(options: Partial<Parameters<typeof createInput>[1]> = {}) {
  const before = document.createElement("input");
  before.ariaLabel = "before";
  const element = document.createElement("span");
  const after = document.createElement("input");
  after.ariaLabel = "after";
  document.body.append(before, element, after);
  const input = createInput(element, {
    config,
    renderers: defaultRenderers,
    ...options,
  });
  cleanups.push(() => {
    input.destroy();
    before.remove();
    element.remove();
    after.remove();
  });
  return { before, element, after, input };
}

describe("focus and typing", () => {
  test("Tab from the element before focuses the input, and typing edits it", async () => {
    const onChange = vi.fn();
    const { before, element, input } = mount({ onChange });
    before.focus();
    await userEvent.keyboard("{Tab}");
    expect(element.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.tagName).toBe("TEXTAREA");
    await userEvent.keyboard("ab");
    expect(input.value).toEqual([
      { type: "char", properties: { value: "a" }, slots: {} },
      { type: "char", properties: { value: "b" }, slots: {} },
    ]);
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith(input.state);
  });
});

const a = bead(char, { value: "a" });
const b = bead(char, { value: "b" });

/** The slot element the caret is in, or the root strand's element. */
function caretStrand(element: HTMLElement) {
  return element.querySelector("[data-caret]")?.parentElement;
}

describe("Tab", () => {
  test("moves between a fraction's slots, then out to the next element", async () => {
    const { before, element, after } = mount({
      state: createState([a, bead(fraction)]),
    });
    before.focus();
    await userEvent.keyboard("{Tab}");
    expect(caretStrand(element)?.hasAttribute("data-root")).toBe(true);
    await userEvent.keyboard("{Tab}");
    expect(caretStrand(element)?.getAttribute("data-slot")).toBe("numerator");
    await userEvent.keyboard("{Tab}");
    expect(caretStrand(element)?.getAttribute("data-slot")).toBe("denominator");
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement).toBe(after);
  });

  test("Shift+Tab does the same backwards", async () => {
    const { before, element, after } = mount({ value: [a, bead(fraction)] });
    after.focus();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(element.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(caretStrand(element)?.getAttribute("data-slot")).toBe("denominator");
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(caretStrand(element)?.getAttribute("data-slot")).toBe("numerator");
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(document.activeElement).toBe(before);
  });
});

describe("focus", () => {
  test("key presses while another element has focus never change the input", async () => {
    const onChange = vi.fn();
    const { before, input } = mount({ onChange });
    before.focus();
    await userEvent.keyboard("ab/");
    expect(input.value).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  test("focus() and blur() move focus to the input and away from it", () => {
    const { before, element, input } = mount();
    before.focus();
    input.focus();
    expect(element.contains(document.activeElement)).toBe(true);
    expect(element.matches(":focus-within")).toBe(true);
    expect(before.matches(":focus")).toBe(false);
    input.blur();
    expect(element.matches(":focus-within")).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  test("the textarea is labelled, and the drawn contents are hidden from assistive technology", () => {
    const { element } = mount({ label: "Answer" });
    const textarea = element.querySelector("textarea")!;
    expect(textarea.getAttribute("aria-label")).toBe("Answer");
    expect(textarea.getAttribute("aria-roledescription")).toBe("math input");
    expect(element.hasAttribute("data-math-input")).toBe(true);
    for (const child of element.children) {
      if (child !== textarea) {
        expect(child.getAttribute("aria-hidden")).toBe("true");
      }
    }
  });
});

/** The drawn contents, as HTML. */
function drawn(element: HTMLElement) {
  return element.querySelector("[data-root]")!.innerHTML;
}

describe("drawing", () => {
  test("char and fraction are drawn by their bead renderers, with the caret at the head's gap and empty slots marked", () => {
    const { element } = mount({
      value: [bead(fraction, {}, { numerator: [a] })],
    });
    expect(drawn(element)).toBe(
      '<span class="math-fraction" data-bead="fraction">' +
        '<span class="math-fraction-numerator" data-slot="numerator">' +
        '<span class="math-char" data-bead="char">a</span>' +
        "</span>" +
        '<span class="math-fraction-denominator" data-slot="denominator" data-empty="">' +
        "</span>" +
        "</span>" +
        '<span data-caret=""></span>',
    );
  });

  test("typing inside a bead doesn't redraw it", async () => {
    const { element, input } = mount({
      state: {
        root: [bead(fraction)],
        selection: caretAt({ path: [{ bead: 0, slot: "numerator" }], gap: 0 }),
        history: { undo: [], redo: [] },
      },
    });
    const drawnFraction = element.querySelector('[data-bead="fraction"]');
    input.focus();
    await userEvent.keyboard("x");
    expect(element.querySelector('[data-bead="fraction"]')).toBe(drawnFraction);
    expect(element.querySelector('[data-slot="numerator"]')?.textContent).toBe(
      "x",
    );
  });

  test("a bead renderer's slot attributes go on the slot, and an absent optional slot draws nothing", () => {
    const noted = defineBeadType({
      name: "noted",
      layout: row(layoutSlot("body"), optional("note")),
    });
    const notedRenderer = defineRenderer(noted, () =>
      h(
        "span",
        { class: "noted" },
        h("span", { class: "body-wrap" }, slot("body", { title: "b" })),
        slot("note"),
      ),
    );
    const { element } = mount({
      config: { ...config, beadTypes: [char, fraction, noted] },
      renderers: { ...defaultRenderers, noted: notedRenderer },
      value: [bead(noted)],
    });
    expect(drawn(element)).toBe(
      '<span class="noted" data-bead="noted">' +
        '<span class="body-wrap">' +
        '<span title="b" data-slot="body" data-empty=""></span>' +
        "</span>" +
        "</span>" +
        '<span data-caret=""></span>',
    );
  });

  test("bead renderers are type-checked against their bead type", () => {
    // @ts-expect-error: a fraction has no slot "numeratr".
    defineRenderer(fraction, () => h("span", slot("numeratr")));
    // @ts-expect-error: a char has no property "val".
    defineRenderer(char, (bead) => h("span", bead.properties.val));
    // A slot array's slots are placed by their address.
    const vector = defineBeadType({
      name: "vector",
      layout: rowArray("entries", layoutSlot("entry")),
    });
    defineRenderer(vector, (bead) =>
      h(
        "span",
        ...Array.from({ length: bead.slots.entries }, (_, item) =>
          slot({ array: "entries", item, slot: "entry" }),
        ),
      ),
    );
    defineRenderer(vector, () =>
      // @ts-expect-error: the entries array's slot is "entry".
      h("span", slot({ array: "entries", item: 0, slot: "entri" })),
    );
  });

  test("a missing bead renderer throws, naming the bead type", () => {
    expect(() => mount({ renderers: { char: defaultRenderers.char } })).toThrow(
      /"fraction"/,
    );
  });

  test("a bead renderer listed under another bead type's name throws", () => {
    expect(() =>
      mount({
        renderers: {
          char: defaultRenderers.char,
          fraction: defaultRenderers.char,
        },
      }),
    ).toThrow(/"fraction"/);
  });

  test("setting renderers that are missing one throws", () => {
    const { input } = mount();
    expect(() => {
      input.renderers = { char: defaultRenderers.char };
    }).toThrow(/"fraction"/);
  });
});

describe("state and value", () => {
  test("setting the value to the root strand it holds does nothing", async () => {
    const { input } = mount();
    input.focus();
    await userEvent.keyboard("ab{ArrowLeft}");
    const state = input.state;
    input.value = input.value;
    expect(input.state).toBe(state);
  });

  test("setting another value replaces the contents, puts the caret at the end and clears the history, without onChange", async () => {
    const onChange = vi.fn();
    const { element, input } = mount({ onChange });
    input.focus();
    await userEvent.keyboard("a");
    onChange.mockClear();
    input.value = [b, a];
    expect(input.state).toEqual({
      root: [b, a],
      selection: caretAt({ path: [], gap: 2 }),
      history: { undo: [], redo: [] },
    });
    expect(element.querySelector("[data-root]")?.textContent).toBe("ba");
    expect(onChange).not.toHaveBeenCalled();
  });

  test("setting the state replaces it, without onChange", () => {
    const onChange = vi.fn();
    const { element, input } = mount({ onChange });
    const state = createState([a, b]);
    input.state = state;
    expect(input.state).toBe(state);
    expect(input.value).toBe(state.root);
    expect(drawn(element)).toBe(
      '<span data-caret=""></span>' +
        '<span class="math-char" data-bead="char">a</span>' +
        '<span class="math-char" data-bead="char">b</span>',
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  test("with no value or state, the input starts empty", () => {
    const { element, input } = mount();
    expect(input.state).toEqual(createState([]));
    expect(
      element.querySelector("[data-root]")?.hasAttribute("data-empty"),
    ).toBe(true);
  });
});

describe("changing config and renderers", () => {
  test("setting the config redraws and keeps the selection", async () => {
    const { input } = mount({ value: [a, b] });
    input.focus();
    await userEvent.keyboard("{ArrowLeft}");
    const selection = input.state.selection;
    input.config = { ...config, options: { backspaceAndDelete: "delete" } };
    expect(input.state.selection).toBe(selection);
    await userEvent.keyboard("{Backspace}");
    expect(input.value).toEqual([b]);
  });

  test("setting the renderers redraws and keeps the selection", () => {
    const { element, input } = mount({ state: createState([a]) });
    const selection = input.state.selection;
    input.renderers = {
      ...defaultRenderers,
      char: defineRenderer(char, (bead) => h("b", bead.properties.value)),
    };
    expect(input.state.selection).toBe(selection);
    expect(drawn(element)).toBe(
      '<span data-caret=""></span><b data-bead="char">a</b>',
    );
  });
});

describe("destroy", () => {
  test("leaves the element with none of the input's children, attributes or listeners", () => {
    const { element, input } = mount({ value: [a, bead(fraction)] });
    input.destroy();
    expect(element.childNodes).toHaveLength(0);
    expect(element.attributes).toHaveLength(0);
    const press = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    element.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(false);
  });
});
