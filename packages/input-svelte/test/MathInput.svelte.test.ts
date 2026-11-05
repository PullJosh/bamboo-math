import {
  char,
  charReader,
  defaultKeyHandlers,
  defaultReaders,
  defaultRunReaders,
  defineBead,
  defineInputConfig,
  definePlugin,
  editing,
  screenReader,
  typing,
  type BeadReaders,
  type MathPlugin,
  type UntypedOverrides,
  type InputConfig,
  type InputState,
  type Preferences,
  type RunReader,
  type Strand,
} from "@math-libraries/input";
import {
  defaultRenderers,
  defineRenderer,
  defineShowHelp,
  h,
  type BeadRenderers,
  type Input,
} from "@math-libraries/input/dom";
import { chars } from "@math-libraries/input/fixtures";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import MathInput from "../src/MathInput.svelte";

/** Typing and editing, made once. */
const plugins = [typing(), editing(), screenReader()];

const config: InputConfig = defineInputConfig({
  beadTypes: [char],
  keyHandlers: defaultKeyHandlers,
  shorthands: [],
});

let cleanup: (() => void) | undefined;

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  document.body.replaceChildren();
});

/** Mounts `MathInput` with the given props, between two text fields. */
function render(props: Record<string, unknown>) {
  const before = document.createElement("input");
  const target = document.createElement("div");
  const after = document.createElement("input");
  document.body.append(before, target, after);
  const component = mount(MathInput, {
    target,
    props: props as never,
  });
  flushSync();
  cleanup = () => unmount(component);
  const element = target.querySelector<HTMLElement>("[data-math-input]")!;
  return { before, after, element };
}

/**
 * A value to bind a prop to. A getter and a setter for it in the props are
 * what `bind:value={value.current}` compiles to.
 */
function bound<T>(initial: T): { current: T } {
  let current = $state.raw(initial);
  return {
    get current() {
      return current;
    },
    set current(next) {
      current = next;
    },
  };
}

/** Like `bound`, but held in deep `$state`, which wraps it in a proxy. */
function deeplyBound<T>(initial: T): { current: T } {
  let current = $state(initial);
  return {
    get current() {
      return current;
    },
    set current(next) {
      current = next;
    },
  };
}

/** The characters of a strand of char beads, as text. */
const text = (strand: Strand) =>
  strand.map((bead) => bead.properties.value).join("");

describe("bind:value", () => {
  test("typing into the input updates the bound value", async () => {
    const value = bound(chars("x"));
    const { before } = render({
      plugins,
      get value() {
        return value.current;
      },
      set value(next) {
        value.current = next;
      },
    });

    before.focus();
    await userEvent.keyboard("{Tab}ab");

    expect(text(value.current)).toBe("xab");
  });

  test("setting the bound value replaces the contents", async () => {
    const value = bound(chars("x"));
    const { before, element } = render({
      plugins,
      get value() {
        return value.current;
      },
      set value(next) {
        value.current = next;
      },
    });

    value.current = chars("yz");
    flushSync();

    expect(element.querySelector("[data-root]")!.textContent).toBe("yz");
    before.focus();
    await userEvent.keyboard("{Tab}{ArrowLeft}w");
    expect(text(value.current)).toBe("ywz");
  });

  test("the value the input reports, bound back to it, keeps the selection", async () => {
    const value = bound(chars("x"));
    const { before } = render({
      plugins,
      get value() {
        return value.current;
      },
      set value(next) {
        value.current = next;
      },
    });

    before.focus();
    await userEvent.keyboard("{Tab}ab{ArrowLeft}c");

    expect(text(value.current)).toBe("xacb");
  });

  test("a value bound to deep state keeps the selection too", async () => {
    // Deep `$state` wraps the reported root strand in a proxy.
    const value = deeplyBound(chars("x"));
    const { before } = render({
      plugins,
      get value() {
        return value.current;
      },
      set value(next) {
        value.current = next;
      },
    });

    before.focus();
    await userEvent.keyboard("{Tab}ab{ArrowLeft}c");

    expect(text(value.current)).toBe("xacb");
  });

  test("a value that isn't bound keeps the selection", async () => {
    const { before, element } = render({
      plugins,
      value: chars("x"),
    });

    before.focus();
    await userEvent.keyboard("{Tab}ab{ArrowLeft}c");

    expect(element.querySelector("[data-root]")!.textContent).toBe("xacb");
  });

  test("a value fed back from onchange keeps the selection", async () => {
    const value = bound(chars("x"));
    const { before } = render({
      plugins,
      get value() {
        return value.current;
      },
      onchange: (state: InputState) => (value.current = state.root),
    });

    before.focus();
    await userEvent.keyboard("{Tab}ab{ArrowLeft}c");

    expect(text(value.current)).toBe("xacb");
  });
});

test("bind:input gives the core input", () => {
  const input = bound<Input | undefined>(undefined);
  const { before, element } = render({
    plugins,
    value: chars("ab"),
    get input() {
      return input.current;
    },
    set input(next) {
      input.current = next;
    },
  });

  expect(input.current?.element).toBe(element);
  expect(text(input.current!.value)).toBe("ab");
  before.focus();
  input.current!.focus();
  expect(element.contains(document.activeElement)).toBe(true);
});

test("act on the bound input takes actions as the user would, updating the bound value", () => {
  const input = bound<Input | undefined>(undefined);
  const value = bound(chars("x"));
  const { element } = render({
    plugins,
    get value() {
      return value.current;
    },
    set value(next) {
      value.current = next;
    },
    get input() {
      return input.current;
    },
    set input(next) {
      input.current = next;
    },
  });

  input.current!.act((tx) => tx.insert(chars("yz")));
  flushSync();

  expect(text(value.current)).toBe("xyz");
  expect(element.querySelector("[data-root]")!.textContent).toBe("xyz");
  expect(() =>
    input.current!.act((tx) => tx.setClipboard({ "text/plain": "x" })),
  ).toThrow(/can't write to the clipboard/);
});

describe("announce", () => {
  /** Long enough for the latest message of a burst to be sent. */
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

  test("without it, the input announces through its own live region", () => {
    const { element } = render({
      plugins,
    });
    expect(element.querySelector("[aria-live]")).not.toBeNull();
  });

  test("announce takes the latest message of a burst, and no live region is created", async () => {
    const input = bound<Input | undefined>(undefined);
    const heard: string[] = [];
    const announce = bound((message: string) => {
      heard.push(`first: ${message}`);
    });
    const { element } = render({
      plugins,
      get announce() {
        return announce.current;
      },
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });
    expect(element.querySelector("[aria-live]")).toBeNull();
    input.current!.act((tx) => tx.announce("one"));
    input.current!.act((tx) => tx.announce("two"));
    await settled();
    // The latest function given is called.
    announce.current = (message) => {
      heard.push(`second: ${message}`);
    };
    flushSync();
    input.current!.act((tx) => tx.announce("three"));
    await settled();
    expect(heard).toEqual(["first: two", "second: three"]);
  });
});

describe("help", () => {
  const props = {
    plugins,
    platform: "mac",
  };

  function withInput(more: Record<string, unknown> = {}) {
    const input = bound<Input | undefined>(undefined);
    // Copied with their getters and setters, which a spread would call.
    const all = Object.defineProperties(
      { ...props },
      Object.getOwnPropertyDescriptors(more),
    );
    const { element } = render(
      Object.defineProperty(all, "input", {
        enumerable: true,
        get: () => input.current,
        set: (next) => (input.current = next),
      }),
    );
    return { element, input: input.current! };
  }

  test("without showHelp, act opens the default dialog in the input", () => {
    const { element, input } = withInput();
    input.act((tx) => tx.showHelp());
    const dialog = element.querySelector("dialog");
    expect(dialog?.open).toBe(true);
    expect(dialog?.textContent).toContain("⌥⇧R");
  });

  test("showHelp replaces it, and the latest one is called", () => {
    const calls: string[] = [];
    const showHelp = bound((_input: Input) => {
      calls.push("first");
    });
    const { element, input } = withInput({
      get showHelp() {
        return showHelp.current;
      },
    });
    input.act((tx) => tx.showHelp());
    showHelp.current = (shown) => {
      calls.push(`second ${shown.platform}`);
    };
    flushSync();
    input.act((tx) => tx.showHelp());
    expect(calls).toEqual(["first", "second mac"]);
    expect(element.querySelector("dialog")).toBeNull();
  });

  test("defineShowHelp makes a customized dialog", () => {
    const { element, input } = withInput({
      showHelp: defineShowHelp({ title: "Keys", preferences: false }),
    });
    input.act((tx) => tx.showHelp());
    expect(element.querySelector("dialog h2")?.textContent).toBe("Keys");
    expect(element.querySelector("dialog select")).toBeNull();
  });

  test("helpHint rewords the hint", () => {
    const { element } = withInput({
      helpHint: (keys: string) => `${keys} for help`,
    });
    expect(
      element.querySelector("textarea")!.getAttribute("aria-description"),
    ).toBe("Option Shift H for help");
  });

  test("a bound preference changed in the dialog is written back", async () => {
    const preferences = bound<Partial<Preferences>>({ verbosity: "brief" });
    const heard: [string, unknown][] = [];
    const { element, input } = withInput({
      get preferences() {
        return preferences.current;
      },
      set preferences(next) {
        preferences.current = next;
      },
      onpreferencechange: (name: string, value: unknown) =>
        heard.push([name, value]),
    });
    input.act((tx) => tx.showHelp());
    const select = element.querySelector<HTMLSelectElement>("dialog select")!;
    expect(select.value).toBe("brief");
    await userEvent.selectOptions(select, "superbrief");
    flushSync();
    expect(preferences.current).toEqual({ verbosity: "superbrief" });
    expect(heard).toEqual([["verbosity", "superbrief"]]);
  });
});

describe("element", () => {
  test("the input is mounted in a span by default", () => {
    const { element } = render({
      plugins,
    });

    expect(element.tagName).toBe("SPAN");
  });

  test("element: 'div' mounts it in a div", () => {
    const { element } = render({
      plugins,
      element: "div",
    });

    expect(element.tagName).toBe("DIV");
  });

  test("changing the element mounts the input again, keeping its state", async () => {
    const tag = bound<"span" | "div">("span");
    const { before } = render({
      plugins,
      value: chars("ab"),
      get element() {
        return tag.current;
      },
    });
    before.focus();
    await userEvent.keyboard("{Tab}{ArrowLeft}");

    tag.current = "div";
    flushSync();

    const element = document.querySelector<HTMLElement>("[data-math-input]")!;
    expect(element.tagName).toBe("DIV");
    expect(document.querySelectorAll("[data-math-input]")).toHaveLength(1);
    element.querySelector("textarea")!.focus();
    await userEvent.keyboard("c");
    expect(element.querySelector("[data-root]")!.textContent).toBe("acb");
  });
});

describe("attributes", () => {
  test("other attributes go on the element", () => {
    const { element } = render({
      plugins,
      class: "answer",
      style: "color: red",
      id: "q1",
      "data-question": "1",
    });

    expect(element.className).toBe("answer");
    expect(element.style.color).toBe("red");
    expect(element.id).toBe("q1");
    expect(element.dataset.question).toBe("1");
  });

  test("aria-label becomes the input's label", async () => {
    const { before } = render({
      plugins,
      "aria-label": "Answer",
    });

    before.focus();
    await userEvent.keyboard("{Tab}");

    expect(document.activeElement!.getAttribute("aria-label")).toBe("Answer");
  });

  test("changing aria-label relabels the input", () => {
    const label = bound("Answer");
    const { element } = render({
      plugins,
      get "aria-label"() {
        return label.current;
      },
    });

    label.current = "Final answer";
    flushSync();

    const textarea = element.querySelector("textarea")!;
    expect(textarea.getAttribute("aria-label")).toBe("Final answer");
    expect(element.hasAttribute("aria-label")).toBe(false);
  });
});

test("onchange is called after each edit to the contents, and onselectionchange after each that moves the selection", async () => {
  const calls: [string, string, number][] = [];
  const record = (name: string) => (state: InputState) =>
    calls.push([name, text(state.root), state.selection.head.gap]);
  const { before } = render({
    plugins,
    value: chars("x"),
    onchange: record("onchange"),
    onselectionchange: record("onselectionchange"),
  });

  before.focus();
  await userEvent.keyboard("{Tab}a{ArrowLeft}");

  expect(calls).toEqual([
    ["onchange", "xa", 2],
    ["onselectionchange", "xa", 2],
    ["onselectionchange", "xa", 1],
  ]);
});

describe("plugins and overrides", () => {
  test("with no plugins, the input is made of the defaults", () => {
    const input = bound<Input | undefined>(undefined);
    render({
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });

    expect(input.current!.plugins?.map((plugin) => plugin.name)).toEqual([
      "defaults",
    ]);
  });

  test("changing the plugins takes effect, keeping the selection", async () => {
    const current = bound<readonly MathPlugin[]>(plugins);
    const input = bound<Input | undefined>(undefined);
    const { before, element } = render({
      get plugins() {
        return current.current;
      },
      value: chars("ab"),
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });
    before.focus();
    await userEvent.keyboard("{Tab}{ArrowLeft}");

    const next = [typing(), editing()];
    current.current = next;
    flushSync();
    await userEvent.keyboard("c");

    expect(input.current!.plugins).toBe(next);
    expect(element.querySelector("[data-root]")!.textContent).toBe("acb");
  });

  test("overrides go to the core input, and changing them redraws it", () => {
    const current = bound<UntypedOverrides>({
      char: { render: (bead) => h("i", {}, String(bead.properties.value)) },
    });
    const input = bound<Input | undefined>(undefined);
    const { element } = render({
      plugins,
      get overrides() {
        return current.current;
      },
      value: chars("a"),
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });
    expect(element.querySelector(".my-char")).toBeNull();

    const next: UntypedOverrides = {
      char: {
        render: (bead) =>
          h("b", { class: "my-char" }, String(bead.properties.value)),
      },
    };
    current.current = next;
    flushSync();

    expect(input.current!.overrides).toBe(next);
    expect(element.querySelector(".my-char")?.textContent).toBe("a");
  });

  test("plugins and overrides can change together", () => {
    const star = definePlugin("star", () => ({
      beads: [
        defineBead({
          ...char,
          name: "star",
          render: () => h("span", {}, "*"),
          read: { name: "star", slots: {} },
        }),
      ],
    }));
    const current = bound<{
      plugins: readonly MathPlugin[];
      overrides: UntypedOverrides;
    }>({
      plugins: [...plugins, star()],
      overrides: { star: { render: () => h("i", {}, "*") } },
    });
    const { element } = render({
      get plugins() {
        return current.current.plugins;
      },
      get overrides() {
        return current.current.overrides;
      },
      value: chars("a"),
    });

    current.current = {
      plugins,
      overrides: { char: { render: () => h("b", { class: "my-char" }, "!") } },
    };
    flushSync();

    expect(element.querySelector(".my-char")?.textContent).toBe("!");
  });
});

describe("config, renderers and readers, until they're removed", () => {
  test("changing the config takes effect, keeping the selection", async () => {
    const current = bound(config);
    const input = bound<Input | undefined>(undefined);
    const { before, element } = render({
      get config() {
        return current.current;
      },
      renderers: defaultRenderers,
      readers: defaultReaders,
      runReaders: defaultRunReaders,
      value: chars("ab"),
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });
    before.focus();
    await userEvent.keyboard("{Tab}{ArrowLeft}");

    const next = defineInputConfig({
      beadTypes: [char],
      keyHandlers: defaultKeyHandlers,
      shorthands: [],
    });
    current.current = next;
    flushSync();
    await userEvent.keyboard("c");

    expect(input.current!.config).toBe(next);
    expect(element.querySelector("[data-root]")!.textContent).toBe("acb");
  });

  test("changing the renderers redraws the input", () => {
    const current = bound<BeadRenderers>(defaultRenderers);
    const { element } = render({
      config,
      readers: defaultReaders,
      runReaders: defaultRunReaders,
      get renderers() {
        return current.current;
      },
      value: chars("a"),
    });

    current.current = {
      ...defaultRenderers,
      char: defineRenderer(char, (bead) =>
        h("b", { class: "my-char" }, bead.properties.value),
      ),
    };
    flushSync();

    expect(element.querySelector(".my-char")?.textContent).toBe("a");
  });

  test("readers and run readers go to the core input, and changing them updates it", () => {
    const runReaders: RunReader[] = [{ read: () => undefined }];
    const readers = bound<BeadReaders>(defaultReaders);
    const runs = bound<readonly RunReader[]>(defaultRunReaders);
    const input = bound<Input | undefined>(undefined);
    render({
      config,
      renderers: defaultRenderers,
      get readers() {
        return readers.current;
      },
      get runReaders() {
        return runs.current;
      },
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });
    expect(input.current!.readers).toBe(defaultReaders);
    expect(input.current!.runReaders).toBe(defaultRunReaders);

    const next = { char: charReader };
    readers.current = next;
    runs.current = runReaders;
    flushSync();
    expect(input.current!.readers).toBe(next);
    expect(input.current!.runReaders).toBe(runReaders);
  });
});

describe("preferences", () => {
  afterEach(() => localStorage.clear());

  /** The verbosity the input uses, read in a transaction. */
  function verbosityOf(input: Input) {
    let seen: string | undefined;
    input.act((tx) => {
      seen = tx.preferences.get("verbosity");
    });
    return seen;
  }

  test("a bound preference is controlled: the input uses it and writes the user's change back", () => {
    const preferences = bound<Partial<Preferences>>({ verbosity: "brief" });
    const input = bound<Input | undefined>(undefined);
    const heard: [string, unknown][] = [];
    render({
      plugins,
      get preferences() {
        return preferences.current;
      },
      set preferences(next) {
        preferences.current = next;
      },
      onpreferencechange: (name: string, value: unknown) =>
        heard.push([name, value]),
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });
    expect(verbosityOf(input.current!)).toBe("brief");

    input.current!.act((tx) => tx.preferences.set("verbosity", "superbrief"));
    flushSync();
    expect(preferences.current).toEqual({ verbosity: "superbrief" });
    expect(heard).toEqual([["verbosity", "superbrief"]]);
    expect(verbosityOf(input.current!)).toBe("superbrief");
    expect(localStorage.getItem("math-input:verbosity")).toBe(null);

    preferences.current = { verbosity: "verbose" };
    flushSync();
    expect(verbosityOf(input.current!)).toBe("verbose");
  });

  test("a preference that isn't listed uses its store, and isn't added to the bound object", () => {
    const preferences = bound<Partial<Preferences>>({ verbosity: "brief" });
    const input = bound<Input | undefined>(undefined);
    render({
      plugins,
      get preferences() {
        return preferences.current;
      },
      set preferences(next) {
        preferences.current = next;
      },
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });
    input.current!.act((tx) =>
      tx.preferences.set("backspaceAndDelete", "delete"),
    );
    flushSync();
    expect(localStorage.getItem("math-input:backspaceAndDelete")).toBe(
      '"delete"',
    );
    expect(preferences.current).toEqual({ verbosity: "brief" });
  });

  test("preferenceOptions sets starting and allowed values, and platform what Mod means", async () => {
    const input = bound<Input | undefined>(undefined);
    const { before } = render({
      plugins,
      value: chars("ab"),
      preferenceOptions: { verbosity: { start: "superbrief" } },
      platform: "mac",
      get input() {
        return input.current;
      },
      set input(next) {
        input.current = next;
      },
    });
    expect(verbosityOf(input.current!)).toBe("superbrief");
    before.focus();
    await userEvent.keyboard("{Tab}{Meta>}a{/Meta}");
    const { anchor, head } = input.current!.state.selection;
    expect(anchor).not.toEqual(head);
  });
});
