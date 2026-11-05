import { afterEach, describe, expect, test } from "vitest";
import { fraction as fractionStruct } from "@math-libraries/structs";
import { userEvent } from "vitest/browser";
import {
  backspace,
  bead,
  char,
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultReaders,
  defaultRunReaders,
  caretAt,
  defineBead,
  defineBeadType,
  defineInputConfig,
  defineKeyHandler,
  definePlugin,
  definePreset,
  defineReader,
  fraction,
  fractionReader,
  readSlot,
  type InputState,
  type RunReader,
  matrix,
  optional,
  row,
  rowArray,
  slot as layoutSlot,
} from "../index.js";
import {
  createInput,
  defaultRenderers,
  type CreateInputOptions,
  defineRenderer,
  h,
  slot,
} from "./index.js";
import { chars } from "../fixtures/index.js";
import { recordEvents } from "./events.test-helper.js";
import { recordAnnouncements } from "./live-region.test-helper.js";
import "./defaults.css";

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
    readers: defaultReaders,
    runReaders: defaultRunReaders,
    ...options,
  });
  const events = recordEvents(input);
  cleanups.push(() => {
    input.destroy();
    before.remove();
    element.remove();
    after.remove();
  });
  return { before, element, after, input, events };
}

describe("focus and typing", () => {
  test("Tab from the element before focuses the input, and typing edits it", async () => {
    const { before, element, input, events } = mount();
    before.focus();
    await userEvent.keyboard("{Tab}");
    expect(element.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.tagName).toBe("TEXTAREA");
    await userEvent.keyboard("ab");
    expect(input.value).toEqual([
      { type: "char", properties: { value: "a" }, slots: {} },
      { type: "char", properties: { value: "b" }, slots: {} },
    ]);
    expect(events.mock.calls.map(([type]) => type)).toEqual([
      "input",
      "selectionchange",
      "input",
      "selectionchange",
    ]);
    expect(events).toHaveBeenLastCalledWith("selectionchange", input.state);
  });
});

const a = bead(char, { value: "a" });
const b = bead(char, { value: "b" });

describe("events", () => {
  test.each([
    {
      edit: "typing a char",
      keys: "c",
      types: ["input", "selectionchange"],
    },
    {
      edit: "Left",
      keys: "{ArrowLeft}",
      types: ["selectionchange"],
    },
    {
      edit: "Shift+Left",
      keys: "{Shift>}{ArrowLeft}{/Shift}",
      types: ["selectionchange"],
    },
    {
      edit: "Delete before a bead",
      keys: "{ArrowLeft}{ArrowLeft}{Delete}",
      types: ["selectionchange", "selectionchange", "input"],
    },
    {
      edit: "Right at the end",
      keys: "{ArrowRight}",
      types: [],
    },
  ])("$edit dispatches $types", async ({ keys, types }) => {
    const { events, input } = mount({ value: [a, b] });
    input.focus();
    await userEvent.keyboard(keys);
    expect(events.mock.calls.map(([type]) => type)).toEqual(types);
  });

  test("a listener is called once, however often it's added, until the function on returns is called", async () => {
    const { input } = mount();
    const states: InputState[] = [];
    const listener = (state: InputState) => states.push(state);
    input.on("input", listener);
    const stop = input.on("input", listener);
    input.focus();
    await userEvent.keyboard("a");
    stop();
    await userEvent.keyboard("b");
    expect(states.map((state) => state.root)).toEqual([[a]]);
  });

  test("destroying the input removes its listeners", async () => {
    const { input } = mount();
    const states: InputState[] = [];
    input.on("input", (state) => states.push(state));
    input.destroy();
    input.act((tx) => tx.insert([a]));
    expect(states).toEqual([]);
  });

  test("a listener that throws doesn't stop the others or the edit, and its error is reported", async () => {
    const { element, input } = mount();
    const errors: string[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.message);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    cleanups.push(() => window.removeEventListener("error", onError));
    const reported: string[] = [];
    input.on("input", () => {
      throw new Error("listener failed");
    });
    input.on("input", () => reported.push("input"));
    input.on("selectionchange", () => reported.push("selectionchange"));
    input.act((tx) => tx.insert([a]));
    expect(errors).toEqual([expect.stringContaining("listener failed")]);
    expect(reported).toEqual(["input", "selectionchange"]);
    expect(element.querySelector("[data-root]")?.textContent).toBe("a");
  });
});

describe("key presses", () => {
  test("a key press carries the physical key from the keydown", () => {
    const presses: unknown[] = [];
    const { element } = mount({
      config: defineInputConfig({
        beadTypes: [char],
        keyHandlers: [
          defineKeyHandler({
            keys: "Alt+Shift+KeyR",
            handle: (press, tx) => {
              presses.push(press);
              tx.select(tx.state.selection);
            },
          }),
        ],
        shorthands: [],
      }),
      platform: "mac",
    });
    // Mounting presses every key handler's keys on an empty input, looking
    // for the help key.
    presses.length = 0;
    // Option+Shift+R on a Mac types "‰".
    const keydown = new KeyboardEvent("keydown", {
      key: "‰",
      code: "KeyR",
      altKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    element.querySelector("textarea")!.dispatchEvent(keydown);
    expect(presses).toEqual([
      expect.objectContaining({ key: "‰", code: "KeyR" }),
    ]);
    expect(keydown.defaultPrevented).toBe(true);
  });
});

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
    const { before, input, events } = mount();
    before.focus();
    await userEvent.keyboard("ab/");
    expect(input.value).toEqual([]);
    expect(events).not.toHaveBeenCalled();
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
      if (child !== textarea && !child.hasAttribute("aria-live")) {
        expect(child.getAttribute("aria-hidden")).toBe("true");
      }
    }
  });

  test("the textarea lists no keys in aria-keyshortcuts (#139)", () => {
    // Screen readers read every listed key on focus. The help hint names the
    // help key, and the help screen lists the rest.
    const { element } = mount({ platform: "mac" });
    const textarea = element.querySelector("textarea")!;
    expect(textarea.getAttribute("aria-description")).toBe(
      "Option Shift H for math commands",
    );
    expect(textarea.hasAttribute("aria-keyshortcuts")).toBe(false);
  });

  test("setting the label relabels the textarea, keeping focus", () => {
    const { element, input } = mount({ label: "Answer" });
    const textarea = element.querySelector("textarea")!;
    input.focus();
    input.label = "Final answer";
    expect(input.label).toBe("Final answer");
    expect(textarea.getAttribute("aria-label")).toBe("Final answer");
    expect(document.activeElement).toBe(textarea);
    input.label = undefined;
    expect(textarea.hasAttribute("aria-label")).toBe(false);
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
    const root = element.querySelector("[data-root]")!;
    const drawnFraction = root.querySelector(
      ':scope > [data-bead="fraction"]',
    )!;
    expect(drawnFraction.classList).toContain("math-fraction");
    expect(
      drawnFraction.querySelector('[data-slot="numerator"]')!.innerHTML,
    ).toBe('<span class="math-char" data-bead="char">a</span>');
    const denominator = drawnFraction.querySelector(
      '[data-slot="denominator"]',
    )!;
    expect(denominator.hasAttribute("data-empty")).toBe(true);
    expect(denominator.childNodes).toHaveLength(0);
    expect(root.lastElementChild!.hasAttribute("data-caret")).toBe(true);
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
      readers: {
        ...defaultReaders,
        noted: defineReader(noted, {
          name: "note",
          slots: { body: { name: "body" }, note: { name: "note" } },
        }),
      },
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
    defineRenderer(char, (character) => h("span", character.properties.val));
    // A slot array's slots are placed by their address.
    const vector = defineBeadType({
      name: "vector",
      layout: rowArray("entries", layoutSlot("entry")),
    });
    defineRenderer(vector, (vectorBead) =>
      h(
        "span",
        ...Array.from({ length: vectorBead.slots.entries }, (_, item) =>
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
  test("setting the value to the root strand last reported does nothing", async () => {
    const { input, events } = mount();
    input.focus();
    await userEvent.keyboard("ab{ArrowLeft}");
    const state = input.state;
    input.value = events.mock.lastCall![1].root;
    expect(input.state).toBe(state);
  });

  test("the root strand last reported does nothing even after the state was set from code", async () => {
    const { input, events } = mount();
    input.focus();
    await userEvent.keyboard("ab");
    const state = createState([c]);
    input.state = state;
    input.value = events.mock.lastCall![1].root;
    expect(input.state).toBe(state);
  });

  test("setting the value to a root strand that wasn't reported replaces the contents, even if the input holds it", () => {
    const { input } = mount();
    const root = [a, b];
    input.state = {
      root,
      selection: caretAt({ path: [], gap: 0 }),
      history: { undo: [createState([a])], redo: [] },
    };
    input.value = root;
    expect(input.state).toEqual({
      root,
      selection: caretAt({ path: [], gap: 2 }),
      history: { undo: [], redo: [] },
    });
  });

  test("setting another value replaces the contents, puts the caret at the end and clears the history, without events", async () => {
    const { element, input, events } = mount();
    input.focus();
    await userEvent.keyboard("a");
    events.mockClear();
    input.value = [b, a];
    expect(input.state).toEqual({
      root: [b, a],
      selection: caretAt({ path: [], gap: 2 }),
      history: { undo: [], redo: [] },
    });
    expect(element.querySelector("[data-root]")?.textContent).toBe("ba");
    expect(events).not.toHaveBeenCalled();
  });

  test("setting the state replaces it, without events", () => {
    const { element, input, events } = mount();
    const state = createState([a, b]);
    input.state = state;
    expect(input.state).toBe(state);
    expect(input.value).toBe(state.root);
    expect(drawn(element)).toBe(
      '<span data-caret=""></span>' +
        '<span class="math-char" data-bead="char">a</span>' +
        '<span class="math-char" data-bead="char">b</span>',
    );
    expect(events).not.toHaveBeenCalled();
  });

  test("with no value or state, the input starts empty", () => {
    const { element, input } = mount();
    expect(input.state).toEqual(createState([]));
    expect(
      element.querySelector("[data-root]")?.hasAttribute("data-empty"),
    ).toBe(true);
  });
});

describe("act", () => {
  test("takes actions as the user would: it redraws, dispatches events and is undone with Mod+Z", async () => {
    const { element, input, events } = mount({ value: [a] });
    input.act((tx) => tx.insert([b]));
    expect(input.value).toEqual([a, b]);
    expect(element.querySelector("[data-root]")?.textContent).toBe("ab");
    expect(events.mock.calls).toEqual([
      ["input", input.state],
      ["selectionchange", input.state],
    ]);
    input.focus();
    await userEvent.keyboard("{Control>}z{/Control}{Meta>}z{/Meta}");
    expect(input.value).toEqual([a]);
  });

  test("taking no action changes nothing and dispatches no events", () => {
    const { input, events } = mount({ value: [a] });
    const state = input.state;
    input.act(() => {});
    expect(input.state).toBe(state);
    expect(events).not.toHaveBeenCalled();
  });

  test("a throw leaves the state and history untouched, and dispatches no events", () => {
    const { element, input, events } = mount({ value: [a] });
    const state = input.state;
    expect(() =>
      input.act((tx) => {
        tx.insert([b]);
        throw new Error("failed");
      }),
    ).toThrow("failed");
    expect(input.state).toBe(state);
    expect(element.querySelector("[data-root]")?.textContent).toBe("a");
    expect(events).not.toHaveBeenCalled();
  });

  test("setClipboard throws", () => {
    const { input } = mount();
    expect(() =>
      input.act((tx) => tx.setClipboard({ "text/plain": "x" })),
    ).toThrow(/can't write to the clipboard/);
  });
});

describe("bead readers", () => {
  const boxed = defineBeadType({ name: "boxed", layout: layoutSlot("body") });
  const boxedReader = defineReader(boxed, {
    name: "box",
    slots: { body: { name: "body" } },
  });
  const withBoxed = { ...config, beadTypes: [char, fraction, boxed] };
  const boxedRenderers = {
    ...defaultRenderers,
    boxed: defineRenderer(boxed, () => h("span", slot("body"))),
  };

  test("a bead type with no bead reader throws, naming the bead type", () => {
    expect(() =>
      mount({ config: withBoxed, renderers: boxedRenderers }),
    ).toThrow(`There's no bead reader for bead type "boxed".`);
  });

  test("a bead reader for each bead type mounts the input", () => {
    const { input } = mount({
      config: withBoxed,
      renderers: boxedRenderers,
      readers: { ...defaultReaders, boxed: boxedReader },
    });
    expect(input.readers.boxed).toBe(boxedReader);
  });

  test("setting a config with a bead type that has no bead reader throws", () => {
    const { input } = mount({ renderers: boxedRenderers });
    expect(() => {
      input.config = withBoxed;
    }).toThrow(`There's no bead reader for bead type "boxed".`);
    expect(input.config).toBe(config);
  });

  test("setting readers that are missing one throws", () => {
    const { input } = mount();
    expect(() => {
      input.readers = { char: defaultReaders.char };
    }).toThrow(`There's no bead reader for bead type "fraction".`);
    expect(input.readers).toBe(defaultReaders);
  });

  test("readers and run readers can be set", () => {
    const { input } = mount();
    const readers = { char: defaultReaders.char, fraction: fractionReader };
    const runReaders: RunReader[] = [{ read: () => undefined }];
    input.readers = readers;
    input.runReaders = runReaders;
    expect(input.readers).toBe(readers);
    expect(input.runReaders).toBe(runReaders);
  });

  test("key presses and act are read with the input's current readers", async () => {
    // Moving across a char announces it, read by its bead reader.
    const heard: string[] = [];
    const listening = (label: string) =>
      defineReader(char, {
        name: "character",
        slots: {},
        speech: (character) => {
          heard.push(`${label} ${character.properties.value}`);
          return [character.properties.value];
        },
      });
    const { input } = mount({
      value: [a, b],
      readers: { ...defaultReaders, char: listening("first") },
    });
    input.focus();
    // Focus reads the whole expression.
    expect(heard).toEqual(["first a", "first b"]);
    heard.length = 0;
    await userEvent.keyboard("{ArrowLeft}");
    expect(heard).toEqual(["first b"]);

    input.readers = { ...defaultReaders, char: listening("second") };
    input.act((tx) => tx.move("ArrowLeft"));
    expect(heard).toEqual(["first b", "second a"]);
  });
});

describe("bead types defined with defineBead", () => {
  const boxed = defineBead({
    name: "acme/boxed",
    layout: layoutSlot("body"),
    render: () => h("span", { class: "acme-boxed" }, "[", slot("body"), "]"),
    read: {
      name: "box",
      slots: { body: { name: "contents" } },
      speech: () => ["box", readSlot("body"), "end box"],
    },
  });
  const withBoxed = { ...config, beadTypes: [char, fraction, boxed] };

  test("are drawn and read by their own render and read, with no renderer or reader in the records", async () => {
    const { element, input } = mount({
      config: withBoxed,
      value: [bead(boxed, {}, { body: [a] })],
    });
    expect(element.querySelector(".acme-boxed")?.textContent).toBe("[a]");
    const recorder = recordAnnouncements(element);
    // Focus reads the whole expression, by the bead's speech.
    input.focus();
    expect(await recorder.last()).toBe("box a end box");
    // Moving in says the bead's and the slot's names.
    input.act((tx) => tx.move("ArrowLeft"));
    expect(await recorder.last()).toBe("box, contents");
  });

  test("can be in a config set on a mounted input", () => {
    const { element, input } = mount();
    input.config = withBoxed;
    input.value = [bead(boxed, {}, { body: [a] })];
    expect(element.querySelector(".acme-boxed")?.textContent).toBe("[a]");
  });
});

describe("plugins", () => {
  const star = defineBead({
    name: "acme/star",
    render: () => h("span", { class: "acme-star" }, "★"),
    read: { name: "star" },
  });
  const starKey = defineKeyHandler({
    keys: "*",
    handle: (_press, tx) => tx.insert([bead(star)]),
  });
  const twinkle: RunReader = {
    read: (strand, start) =>
      strand[start]?.type === star.name
        ? { length: 1, speech: ["twinkle"] }
        : undefined,
  };
  const stars = definePlugin("acme/star", () => ({
    beads: [star],
    keyHandlers: [starKey],
    runReaders: [twinkle],
  }));
  const moon = defineBead({
    name: "acme/moon",
    render: () => h("span", { class: "acme-moon" }, "☾"),
    read: { name: "moon" },
  });
  const moons = definePlugin("acme/moon", () => ({ beads: [moon] }));
  // Stars with no run reader, so read by their bead reading.
  const quietStars = definePlugin("acme/star", () => ({ beads: [star] }));

  /** An element with an input mounted in it from `options`. */
  function mountPlugins(options: CreateInputOptions) {
    const element = document.createElement("span");
    document.body.append(element);
    const input = createInput(element, options);
    cleanups.push(() => {
      input.destroy();
      element.remove();
    });
    return { element, input };
  }

  test("an input made from a plugin list has only those plugins' pieces", async () => {
    const plugins = [stars()];
    const { element, input } = mountPlugins({ plugins });
    expect(input.plugins).toBe(plugins);
    expect(input.config).toMatchObject({
      beadTypes: [star],
      keyHandlers: [starKey],
      shorthands: [],
      parselets: [],
      runReaders: [twinkle],
    });
    input.focus();
    // Nothing types a character: there's no plugin for it.
    await userEvent.keyboard("a*");
    expect(input.value).toEqual([bead(star)]);
    expect(element.querySelector(".acme-star")?.textContent).toBe("★");
  });

  test("an input made from a plugin list reads with the plugins' run readers", async () => {
    const { element, input } = mountPlugins({
      plugins: [stars()],
      value: [bead(star)],
    });
    const recorder = recordAnnouncements(element);
    input.focus();
    expect(await recorder.last()).toBe("twinkle");
  });

  test("setting plugins replaces the whole list", () => {
    const { element, input } = mountPlugins({ plugins: [stars()] });
    const plugins = [moons()];
    input.plugins = plugins;
    expect(input.plugins).toBe(plugins);
    expect(input.config).toMatchObject({
      beadTypes: [moon],
      keyHandlers: [],
      runReaders: [],
    });
    input.value = [bead(moon)];
    expect(element.querySelector(".acme-moon")?.textContent).toBe("☾");
  });

  test("an input made from a config has no plugin list", () => {
    expect(mountPlugins({ config }).input.plugins).toBe(undefined);
  });

  test("throws when given both plugins and a config", () => {
    expect(() => mountPlugins({ plugins: [stars()], config })).toThrow(
      /plugins or a config, not both/,
    );
  });

  test("draws and reads with its overrides, after the plugins' own", async () => {
    const french = definePlugin("french", () => ({
      overrides: { "acme/star": { read: { name: "étoile" } } },
    }));
    const { element, input } = mountPlugins({
      plugins: [quietStars(), french()],
      overrides: {
        "acme/star": { render: () => h("span", { class: "acme-star" }, "*") },
      },
      value: [bead(star)],
    });
    expect(input.overrides).toEqual({ "acme/star": expect.any(Object) });
    expect(element.querySelector(".acme-star")?.textContent).toBe("*");
    const recorder = recordAnnouncements(element);
    input.focus();
    expect(await recorder.last()).toBe("Start étoile, End étoile");
  });

  test("setting overrides redraws and rereads with them", async () => {
    const { element, input } = mountPlugins({
      plugins: [quietStars()],
      value: [bead(star)],
    });
    const overrides = {
      "acme/star": {
        render: () => h("span", { class: "acme-star" }, "*"),
        read: { name: "étoile" },
      },
    };
    input.overrides = overrides;
    expect(input.overrides).toBe(overrides);
    expect(element.querySelector(".acme-star")?.textContent).toBe("*");
    const recorder = recordAnnouncements(element);
    input.focus();
    expect(await recorder.last()).toBe("Start étoile, End étoile");
  });

  test("setting plugins keeps the overrides", () => {
    const { element, input } = mountPlugins({
      plugins: [moons()],
      overrides: {
        "acme/moon": { render: () => h("span", { class: "acme-moon" }, ")") },
      },
    });
    input.plugins = [moons(), stars()];
    input.value = [bead(moon)];
    expect(element.querySelector(".acme-moon")?.textContent).toBe(")");
  });

  test("throws on an override of a bead type no plugin defines, and keeps the old ones", () => {
    const { input } = mountPlugins({ plugins: [stars()] });
    expect(() => {
      input.overrides = { "acme/starr": { read: { name: "x" } } };
    }).toThrow(/Did you mean "acme\/star"\?/);
    expect(input.overrides).toBe(undefined);
  });

  test("throws when given overrides with a config", () => {
    expect(() =>
      mountPlugins({ config, overrides: { char: { read: { name: "x" } } } }),
    ).toThrow(/Overrides need plugins/);
  });

  test("overrides alone apply to defaults()", () => {
    const element = document.createElement("span");
    document.body.append(element);
    const input = createInput(element, {
      overrides: {
        fraction: {
          render: () =>
            h(
              "span",
              { class: "ratio" },
              slot("numerator"),
              slot("denominator"),
            ),
        },
      },
      value: [bead(fraction, {}, { numerator: [], denominator: [] })],
    });
    cleanups.push(() => {
      input.destroy();
      element.remove();
    });
    expect(input.plugins?.map(({ name }) => name)).toEqual(["defaults"]);
    expect(element.querySelector(".ratio")).not.toBe(null);
    expect(() =>
      createInput(document.createElement("span"), {
        // @ts-expect-error: defaults() defines no bead type "fractoin"
        overrides: { fractoin: { read: { name: "ratio" } } },
      }),
    ).toThrow(/fractoin/);
  });

  test("infers override keys from the plugin list", () => {
    const element = document.createElement("span");
    const sky = definePreset("sky", [stars, moons]);
    expect(() =>
      createInput(element, {
        plugins: [sky()],
        overrides: {
          "acme/moon": { read: { name: "lune" } },
          // @ts-expect-error: no plugin defines a bead type "acme/sun"
          "acme/sun": { read: { name: "soleil" } },
        },
      }),
    ).toThrow(/acme\/sun/);
  });
});

/** The built-in readers, given explicitly. */
const builtInReaders = {
  readers: defaultReaders,
  runReaders: defaultRunReaders,
};

describe("defaults", () => {
  /** An element with an input mounted in it from the readers and `options`. */
  function mountWith(options: Partial<CreateInputOptions> = {}) {
    const element = document.createElement("span");
    document.body.append(element);
    const input = createInput(element, { ...builtInReaders, ...options });
    cleanups.push(() => {
      input.destroy();
      element.remove();
    });
    return input;
  }

  test('createInput("#math") gives a working input made from defaults()', async () => {
    const element = document.createElement("span");
    element.id = "math";
    document.body.append(element);
    const input = createInput("#math");
    cleanups.push(() => {
      input.destroy();
      element.remove();
    });
    expect(input.plugins?.map(({ name }) => name)).toEqual(["defaults"]);
    input.focus();
    await userEvent.keyboard("1/2");
    expect(input.value).toEqual([
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
    ]);
    expect(element.querySelector(".math-fraction")).not.toBe(null);
    expect(input.parsed?.result).toEqual(fractionStruct(1, 2));
  });

  test("bead types, key handlers and shorthands left out of the config are the defaults", () => {
    const input = mountWith({ config: { shorthands: [] } });
    expect(input.config).toEqual({
      beadTypes: defaultBeadTypes,
      keyHandlers: defaultKeyHandlers,
      shorthands: [],
    });
  });

  test("a config with all three lists is used as it is", () => {
    expect(mountWith({ config }).config).toBe(config);
  });
});

describe("selector", () => {
  test("a selector mounts the input in the first element that matches it", () => {
    const first = document.createElement("span");
    first.className = "math";
    const second = document.createElement("span");
    second.className = "math";
    document.body.append(first, second);
    const input = createInput(".math", builtInReaders);
    cleanups.push(() => {
      input.destroy();
      first.remove();
      second.remove();
    });
    expect(input.element).toBe(first);
    expect(first.hasAttribute("data-math-input")).toBe(true);
    expect(second.hasAttribute("data-math-input")).toBe(false);
  });

  test("a selector no element matches throws, naming the selector", () => {
    expect(() => createInput("#nowhere", builtInReaders)).toThrow(/"#nowhere"/);
  });
});

describe("changing config and renderers", () => {
  test("setting the config redraws and keeps the selection", async () => {
    const { input } = mount({ value: [a, b] });
    input.focus();
    await userEvent.keyboard("{ArrowLeft}");
    const selection = input.state.selection;
    const keyHandlers = defaultKeyHandlers.filter(
      (handler) => handler !== backspace,
    );
    input.config = { ...config, keyHandlers };
    expect(input.state.selection).toBe(selection);
    await userEvent.keyboard("{Backspace}");
    expect(input.value).toEqual([a, b]);
  });

  test("setting the renderers redraws and keeps the selection", () => {
    const { element, input } = mount({ state: createState([a]) });
    const selection = input.state.selection;
    input.renderers = {
      ...defaultRenderers,
      char: defineRenderer(char, (character) =>
        h("b", character.properties.value),
      ),
    };
    expect(input.state.selection).toBe(selection);
    expect(drawn(element)).toBe(
      '<span data-caret=""></span><b data-bead="char">a</b>',
    );
  });
});

/**
 * What has `data-in-range`, in document order: each bead as its type and
 * text, each slot as its address.
 */
function marked(element: HTMLElement) {
  return [...element.querySelectorAll("[data-in-range]")].map((covered) =>
    covered.hasAttribute("data-slot")
      ? `slot ${covered.getAttribute("data-slot")}`
      : `${covered.getAttribute("data-bead")} ${covered.textContent}`,
  );
}

const c = bead(char, { value: "c" });

describe("range", () => {
  test("Shift+Arrow marks exactly the beads of a strand range in the root strand", async () => {
    const { element, input } = mount({ value: [a, b, c] });
    input.focus();
    await userEvent.keyboard("{Shift>}{ArrowLeft}{ArrowLeft}{/Shift}");
    expect(marked(element)).toEqual(["char b", "char c"]);
  });

  test("Shift+Arrow marks exactly the beads of a strand range in a nested strand", async () => {
    const { element, input } = mount({
      state: {
        root: [a, bead(fraction, {}, { numerator: [a, b, c] })],
        selection: caretAt({ path: [{ bead: 1, slot: "numerator" }], gap: 1 }),
        history: { undo: [], redo: [] },
      },
    });
    input.focus();
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(marked(element)).toEqual(["char b"]);
    // Out of the numerator, the range covers the fraction in the root strand.
    await userEvent.keyboard("{Shift>}{ArrowRight}{ArrowRight}{/Shift}");
    expect(marked(element)).toEqual(["fraction abc"]);
  });

  test("a selection across cells of a matrix marks exactly the cells of the slot range", async () => {
    const matrixRenderer = defineRenderer(matrix, (matrixBead) =>
      h(
        "span",
        ...Array.from({ length: matrixBead.slots.cells.rows }, (_r, rowIndex) =>
          h(
            "span",
            ...Array.from(
              { length: matrixBead.slots.cells.cols },
              (_c, colIndex) =>
                slot({
                  array: "cells",
                  row: rowIndex,
                  col: colIndex,
                  slot: "entry",
                }),
            ),
          ),
        ),
      ),
    );
    const cell = (entry: typeof a) => ({ entry: [entry] });
    const inCell = (rowIndex: number, colIndex: number) => [
      { bead: 0, array: "cells", row: rowIndex, col: colIndex, slot: "entry" },
    ];
    const { element, input } = mount({
      config: { ...config, beadTypes: [char, fraction, matrix] },
      renderers: { ...defaultRenderers, matrix: matrixRenderer },
      state: {
        root: [
          bead(
            matrix,
            {},
            {
              cells: [
                [cell(a), cell(b), cell(c)],
                [cell(a), cell(b), cell(c)],
                [cell(a), cell(b), cell(c)],
              ],
            },
          ),
        ],
        selection: caretAt({ path: inCell(0, 0), gap: 0 }),
        history: { undo: [], redo: [] },
      },
    });
    input.focus();
    await userEvent.keyboard("{Shift>}{ArrowRight}{ArrowRight}{/Shift}");
    expect(marked(element)).toEqual([
      "slot cells[0,0].entry",
      "slot cells[0,1].entry",
    ]);
    // A block of cells, set from code.
    input.state = {
      ...input.state,
      selection: {
        anchor: { path: inCell(0, 1), gap: 0 },
        head: { path: inCell(1, 2), gap: 1 },
      },
    };
    expect(marked(element)).toEqual([
      "slot cells[0,1].entry",
      "slot cells[0,2].entry",
      "slot cells[1,1].entry",
      "slot cells[1,2].entry",
    ]);
  });

  test("the base CSS gives the highlight a background, hidden when the input doesn't have focus", async () => {
    const { element, input } = mount({ value: [a, b] });
    input.focus();
    await userEvent.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    const background = (box: Element) => getComputedStyle(box).backgroundColor;
    const [unmarked] = element.querySelectorAll("[data-bead]");
    const highlight = element.querySelector("[data-highlight]")!;
    const focused = background(highlight);
    expect(focused).not.toBe(background(unmarked!));
    input.blur();
    expect(background(highlight)).toBe("rgba(0, 0, 0, 0)");
  });

  test("collapsing the selection removes every mark and the highlight", async () => {
    const { element, input } = mount({ value: [a, b, c] });
    input.focus();
    await userEvent.keyboard("{Shift>}{ArrowLeft}{ArrowLeft}{/Shift}");
    expect(element.querySelectorAll("[data-highlight]")).toHaveLength(1);
    await userEvent.keyboard("{ArrowLeft}");
    expect(marked(element)).toEqual([]);
    expect(element.querySelectorAll("[data-highlight]")).toHaveLength(0);
  });
});

describe("scrolling", () => {
  /**
   * Whether the caret is within the part of the element its contents show
   * in, inside its borders and scrollbars.
   */
  function caretVisible(element: HTMLElement) {
    const caret = element
      .querySelector("[data-caret]")!
      .getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const left = box.left + element.clientLeft;
    const top = box.top + element.clientTop;
    return (
      caret.left >= left - 1 &&
      caret.right <= left + element.clientWidth + 1 &&
      caret.top >= top - 1 &&
      caret.bottom <= top + element.clientHeight + 1
    );
  }

  test("in an input narrower than its contents, the caret stays in view at either end", async () => {
    const { element, input } = mount();
    element.style.width = "4em";
    input.focus();
    await userEvent.keyboard("abcabcabcabcabcabcabc");
    expect(element.scrollWidth).toBeGreaterThan(element.clientWidth);
    const scrolled = element.scrollLeft;
    expect(scrolled).toBeGreaterThan(0);
    expect(caretVisible(element)).toBe(true);
    await userEvent.keyboard("{Home}");
    expect(element.scrollLeft).toBeLessThan(scrolled);
    expect(caretVisible(element)).toBe(true);
    await userEvent.keyboard("{End}");
    expect(caretVisible(element)).toBe(true);
  });

  test("when the contents shrink, the hidden textarea doesn't hold the scroll area open", async () => {
    const { element, input } = mount();
    element.style.width = "4em";
    input.focus();
    await userEvent.keyboard("abcabcabcabcabcabcabc");
    expect(element.scrollLeft).toBeGreaterThan(0);
    await userEvent.keyboard("{Backspace}".repeat(18));
    // "abc" fits, so there's nothing left to scroll.
    expect(element.scrollWidth).toBe(element.clientWidth);
    expect(element.scrollLeft).toBe(0);
    expect(caretVisible(element)).toBe(true);
  });

  test("in an input shorter than its contents, the caret stays in view at either end", async () => {
    // A fraction drawn as a stack, so that nested fractions are tall.
    const stacked = defineRenderer(fraction, () =>
      h(
        "span",
        { style: "display: inline-block; vertical-align: middle" },
        slot("numerator", { style: "display: block" }),
        slot("denominator", { style: "display: block" }),
      ),
    );
    const { element, input } = mount({
      renderers: { ...defaultRenderers, fraction: stacked },
      value: [
        bead(
          fraction,
          {},
          {
            numerator: [
              bead(fraction, {}, { numerator: [a], denominator: [b] }),
            ],
            denominator: [c],
          },
        ),
      ],
    });
    Object.assign(element.style, { height: "2.5em", overflowY: "auto" });
    input.focus();
    // Into the inner numerator, at the top.
    await userEvent.keyboard("{Home}{ArrowRight}{ArrowRight}");
    expect(element.scrollHeight).toBeGreaterThan(element.clientHeight);
    expect(caretVisible(element)).toBe(true);
    // Down to the outer denominator, at the bottom.
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(caretStrand(element)?.textContent).toBe("c");
    expect(caretVisible(element)).toBe(true);
    const scrolled = element.scrollTop;
    expect(scrolled).toBeGreaterThan(0);
    // And back up to the top.
    await userEvent.keyboard(
      "{ArrowUp}{ArrowUp}{Home}{ArrowRight}{ArrowRight}",
    );
    expect(caretStrand(element)?.textContent).toBe("a");
    expect(element.scrollTop).toBeLessThan(scrolled);
    expect(caretVisible(element)).toBe(true);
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
