import {
  defineBead,
  type MathPlugin,
  defaultModes,
  definePlugin,
  editing,
  h,
  richMode,
  screenReader,
  typing,
  type InputState,
} from "@bamboo-math/input";
import { chars, type Strand } from "@bamboo-math/strands";
import { helpScreen, type Input } from "@bamboo-math/input/dom";
import { act, createRef, StrictMode, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { MathInput } from "../src/index.js";

// Whether the app is built for production, which the tests decide.
const environment = vi.hoisted(() => ({ production: false }));
vi.mock("../src/environment.js", () => ({
  inProduction: () => environment.production,
}));

// React only flushes updates inside `act` when it knows it's in a test.
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** Typing and editing, made once so its identity is stable. */
const plugins = [typing(), editing(), screenReader()];

let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.replaceChildren();
});

/** Renders `node` between two text fields. */
function render(node: ReactNode) {
  const before = document.createElement("input");
  const target = document.createElement("div");
  const after = document.createElement("input");
  document.body.append(before, target, after);
  root = createRoot(target);
  act(() => root!.render(node));
  return {
    before,
    after,
    get element() {
      return target.querySelector<HTMLElement>("[data-bamboo]")!;
    },
    rerender: (next: ReactNode) => act(() => root!.render(next)),
  };
}

/** Types into the input after the text field before it, flushing React. */
async function type(before: HTMLElement, keys: string) {
  before.focus();
  await act(() => userEvent.keyboard(keys));
}

/** The characters of a strand of char beads, as text. */
const text = (strand: Strand) =>
  strand.map((bead) => bead.properties.value).join("");

describe("controlled value", () => {
  test("typing calls onChange with the new state", async () => {
    const changes: InputState[] = [];
    const { before } = render(
      <MathInput
        value={chars("x")}
        onChange={(state) => changes.push(state)}
        plugins={plugins}
      />,
    );

    await type(before, "{Tab}a");

    expect(changes.map((state) => text(state.root))).toEqual(["xa"]);
  });

  test("onChange is called after each edit to the contents, and onSelectionChange after each that moves the selection", async () => {
    const calls: [string, string, number][] = [];
    const record = (name: string) => (state: InputState) =>
      calls.push([name, text(state.root), state.selection.head.gap]);
    const { before } = render(
      <MathInput
        defaultValue={chars("x")}
        onChange={record("onChange")}
        onSelectionChange={record("onSelectionChange")}
        plugins={plugins}
      />,
    );

    await type(before, "{Tab}a{ArrowLeft}");

    expect(calls).toEqual([
      ["onChange", "xa", 2],
      ["onSelectionChange", "xa", 2],
      ["onSelectionChange", "xa", 1],
    ]);
  });

  test("a value fed back from onChange keeps the selection", async () => {
    let shown: Strand = chars("x");
    function Controlled() {
      const [value, setValue] = useState(() => chars("x"));
      shown = value;
      return (
        <MathInput
          value={value}
          onChange={(state) => setValue(state.root)}
          plugins={plugins}
        />
      );
    }
    const { before } = render(<Controlled />);

    await type(before, "{Tab}ab{ArrowLeft}c");

    expect(text(shown)).toBe("xacb");
  });

  test("an edit the parent doesn't accept is reverted to the value", async () => {
    const changes: InputState[] = [];
    const { before, element } = render(
      <MathInput
        value={chars("x")}
        onChange={(state) => changes.push(state)}
        plugins={plugins}
      />,
    );

    await type(before, "{Tab}a");

    expect(text(changes.at(-1)!.root)).toBe("xa");
    expect(element.querySelector("[data-root]")!.textContent).toBe("x");
  });

  test("an edit is reverted when the parent renders again with the old value", async () => {
    const value = chars("x");
    function Rejecting() {
      const [, setEdits] = useState(0);
      return (
        <MathInput
          value={value}
          onChange={() => setEdits((edits) => edits + 1)}
          plugins={plugins}
        />
      );
    }
    const { before, element } = render(<Rejecting />);

    await type(before, "{Tab}a");

    expect(element.querySelector("[data-root]")!.textContent).toBe("x");
  });

  test("a new value replaces the contents, with the caret at the end", async () => {
    const changes: InputState[] = [];
    const props = {
      onChange: (state: InputState) => changes.push(state),
      plugins,
    };
    const { before, element, rerender } = render(
      <MathInput value={chars("x")} {...props} />,
    );

    rerender(<MathInput value={chars("yz")} {...props} />);

    expect(element.querySelector("[data-root]")!.textContent).toBe("yz");
    expect(changes).toEqual([]);
    await type(before, "{Tab}{ArrowLeft}w");
    expect(text(changes.at(-1)!.root)).toBe("ywz");
  });
});

test("a value from earlier can be set again after another replaced it", async () => {
  let shown: Strand = [];
  let setShown: (value: Strand) => void = () => {};
  function Controlled() {
    const [value, setValue] = useState(() => chars("x"));
    shown = value;
    setShown = setValue;
    return (
      <MathInput
        value={value}
        onChange={(state) => setValue(state.root)}
        plugins={plugins}
      />
    );
  }
  const { before, element } = render(<Controlled />);
  const contents = () => element.querySelector("[data-root]")!.textContent;
  await type(before, "{Tab}ab");
  const typed = shown;

  act(() => setShown(chars("yz")));
  expect(contents()).toBe("yz");
  act(() => setShown(typed));
  expect(contents()).toBe("xab");
});

describe("structsContext", () => {
  const declares = (...names: string[]) => ({
    functions: names.map((name) => ({ name, parenthesesRequired: true })),
  });
  /** Whether each letter is drawn as part of a name. */
  const upright = (element: HTMLElement) =>
    [...element.querySelectorAll("[data-letter]")].map((letter) =>
      letter.hasAttribute("data-bamboo-upright"),
    );

  test("is used from the first render, and when it changes", () => {
    const ref = createRef<Input>();
    const props = { ref, defaultValue: chars("foo") };
    const rendered = render(
      <MathInput {...props} structsContext={declares("foo")} />,
    );
    expect(upright(rendered.element)).toEqual([true, true, true]);
    const { state } = ref.current!;

    rendered.rerender(<MathInput {...props} structsContext={declares("g")} />);
    expect(upright(rendered.element)).toEqual([false, false, false]);
    rendered.rerender(
      <MathInput {...props} structsContext={declares("foo")} />,
    );
    expect(upright(rendered.element)).toEqual([true, true, true]);
    rendered.rerender(<MathInput {...props} />);
    expect(upright(rendered.element)).toEqual([false, false, false]);
    expect(ref.current!.state).toBe(state);
  });

  test("is kept when the input is mounted again", () => {
    const ref = createRef<Input>();
    const structsContext = declares("foo");
    const props = { ref, defaultValue: chars("foo"), structsContext };
    const rendered = render(<MathInput {...props} />);
    const first = ref.current;
    rendered.rerender(<MathInput {...props} announce={() => {}} />);
    expect(ref.current).not.toBe(first);
    expect(ref.current!.structsContext).toBe(structsContext);
    expect(upright(rendered.element)).toEqual([true, true, true]);
  });

  test("the same one draws nothing on another render", () => {
    const props = {
      defaultValue: chars("foo"),
      structsContext: declares("foo"),
    };
    const rendered = render(<MathInput {...props} />);
    const observer = new MutationObserver(() => {});
    observer.observe(rendered.element, {
      attributes: true,
      childList: true,
      subtree: true,
    });
    rendered.rerender(<MathInput {...props} />);
    expect(observer.takeRecords()).toEqual([]);
    observer.disconnect();
  });
});

describe("uncontrolled defaultValue", () => {
  test("the input starts with defaultValue and keeps its own contents", async () => {
    const changes: InputState[] = [];
    const props = {
      onChange: (state: InputState) => changes.push(state),
      plugins,
    };
    const { before, element, rerender } = render(
      <MathInput defaultValue={chars("x")} {...props} />,
    );

    await type(before, "{Tab}ab{ArrowLeft}c");
    rerender(<MathInput defaultValue={chars("q")} {...props} />);

    expect(element.querySelector("[data-root]")!.textContent).toBe("xacb");
    expect(text(changes.at(-1)!.root)).toBe("xacb");
  });

  test("with neither value nor defaultValue, the input starts empty", () => {
    const { element } = render(<MathInput plugins={plugins} />);

    expect(element.querySelector("[data-root]")!.textContent).toBe("");
  });
});

describe("ref", () => {
  test("an object ref gives the core input", () => {
    const ref = createRef<Input>();
    const { before, element } = render(
      <MathInput ref={ref} defaultValue={chars("ab")} plugins={plugins} />,
    );

    expect(ref.current?.element).toBe(element);
    expect(text(ref.current!.value)).toBe("ab");
    before.focus();
    ref.current!.focus();
    expect(element.contains(document.activeElement)).toBe(true);
  });

  test("a callback ref gives the core input, and null once unmounted", () => {
    const inputs: (Input | null)[] = [];
    const { element } = render(
      <MathInput
        ref={(input) => {
          inputs.push(input);
        }}
        plugins={plugins}
      />,
    );

    expect(inputs.map((input) => input?.element)).toEqual([element]);
    act(() => root!.unmount());
    root = undefined;
    expect(inputs.at(-1)).toBe(null);
  });
});

describe("act", () => {
  test("act on the ref takes actions as the user would, through onChange", () => {
    const ref = createRef<Input>();
    let shown: Strand = chars("x");
    function Controlled() {
      const [value, setValue] = useState(() => chars("x"));
      shown = value;
      return (
        <MathInput
          ref={ref}
          value={value}
          onChange={(state) => setValue(state.root)}
          plugins={plugins}
        />
      );
    }
    const { element } = render(<Controlled />);

    act(() => ref.current!.act((tx) => tx.insert(chars("yz"))));

    expect(text(shown)).toBe("xyz");
    expect(element.querySelector("[data-root]")!.textContent).toBe("xyz");
    expect(() =>
      ref.current!.act((tx) => tx.setClipboard({ "text/plain": "x" })),
    ).toThrow(/can't write to the clipboard/);
  });
});

describe("announce", () => {
  /** Long enough for the latest message of a burst to be sent. */
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

  test("without it, the input announces through its own live region", () => {
    const { element } = render(<MathInput plugins={plugins} />);
    expect(element.querySelector("[aria-live]")).not.toBeNull();
  });

  test("announce takes the latest message of a burst, and no live region is created", async () => {
    const ref = createRef<Input>();
    const heard: string[] = [];
    const first = (message: string) => heard.push(`first: ${message}`);
    const second = (message: string) => heard.push(`second: ${message}`);
    const props = {
      ref,
      plugins,
    };
    const { element, rerender } = render(
      <MathInput announce={first} {...props} />,
    );
    expect(element.querySelector("[aria-live]")).toBeNull();
    act(() => ref.current!.act((tx) => tx.announce("one")));
    act(() => ref.current!.act((tx) => tx.announce("two")));
    await settled();
    // The latest function given is called.
    rerender(<MathInput announce={second} {...props} />);
    act(() => ref.current!.act((tx) => tx.announce("three")));
    await settled();
    expect(heard).toEqual(["first: two", "second: three"]);
  });
});

describe("help", () => {
  const props = {
    plugins,
    platform: "mac" as const,
  };

  test("without showHelp, act opens the default dialog in the input", () => {
    const ref = createRef<Input>();
    const { element } = render(<MathInput ref={ref} {...props} />);
    act(() => ref.current!.act((tx) => tx.showHelp()));
    const dialog = element.querySelector("dialog");
    expect(dialog?.open).toBe(true);
    expect(dialog?.textContent).toContain("⌥⇧R");
  });

  test("showHelp replaces it, and the latest one is called", () => {
    const ref = createRef<Input>();
    const calls: string[] = [];
    const { element, rerender } = render(
      <MathInput ref={ref} showHelp={() => calls.push("first")} {...props} />,
    );
    act(() => ref.current!.act((tx) => tx.showHelp()));
    rerender(
      <MathInput
        ref={ref}
        showHelp={(input) => calls.push(`second ${input.platform}`)}
        {...props}
      />,
    );
    act(() => ref.current!.act((tx) => tx.showHelp()));
    expect(calls).toEqual(["first", "second mac"]);
    expect(element.querySelector("dialog")).toBeNull();
  });

  test("helpScreen makes a customized dialog", () => {
    const ref = createRef<Input>();
    const { element } = render(
      <MathInput
        ref={ref}
        showHelp={helpScreen({ title: "Keys", preferences: false })}
        {...props}
      />,
    );
    act(() => ref.current!.act((tx) => tx.showHelp()));
    expect(element.querySelector("dialog h2")?.textContent).toBe("Keys");
    expect(element.querySelector("dialog select")).toBeNull();
  });

  test("helpHint rewords the hint", () => {
    const { element } = render(
      <MathInput helpHint={(keys) => `${keys} for help`} {...props} />,
    );
    expect(
      element.querySelector("textarea")!.getAttribute("aria-description"),
    ).toBe("Option Shift H for help");
  });

  test("a controlled preference changed in the dialog goes to onPreferenceChange", async () => {
    const ref = createRef<Input>();
    const heard: [string, unknown][] = [];
    const { element } = render(
      <MathInput
        ref={ref}
        preferences={{ verbosity: "brief" }}
        onPreferenceChange={(name, value) => heard.push([name, value])}
        {...props}
      />,
    );
    act(() => ref.current!.act((tx) => tx.showHelp()));
    const select = element.querySelector<HTMLSelectElement>("dialog select")!;
    expect(select.value).toBe("brief");
    await act(() => userEvent.selectOptions(select, "superbrief"));
    expect(heard).toEqual([["verbosity", "superbrief"]]);
  });
});

describe("element", () => {
  test("the input is mounted in a span by default", () => {
    const { element } = render(<MathInput plugins={plugins} />);

    expect(element.tagName).toBe("SPAN");
  });

  test("element='div' mounts it in a div", () => {
    const { element } = render(<MathInput element="div" plugins={plugins} />);

    expect(element.tagName).toBe("DIV");
  });

  test("changing the element mounts the input again, keeping its state", async () => {
    const ref = createRef<Input>();
    const props = {
      ref,
      defaultValue: chars("ab"),
      plugins,
    };
    const { before, rerender } = render(<MathInput {...props} />);
    await type(before, "{Tab}{ArrowLeft}");

    rerender(<MathInput element="div" {...props} />);

    const element = document.querySelector<HTMLElement>("[data-bamboo]")!;
    expect(element.tagName).toBe("DIV");
    expect(document.querySelectorAll("[data-bamboo]")).toHaveLength(1);
    expect(ref.current?.element).toBe(element);
    ref.current!.focus();
    await act(() => userEvent.keyboard("c"));
    expect(element.querySelector("[data-root]")!.textContent).toBe("acb");
  });
});

describe("attributes", () => {
  test("other attributes go on the element", () => {
    const { element } = render(
      <MathInput
        className="answer"
        style={{ color: "red" }}
        id="q1"
        data-question="1"
        plugins={plugins}
      />,
    );

    expect(element.className).toBe("answer");
    expect(element.style.color).toBe("red");
    expect(element.id).toBe("q1");
    expect(element.dataset.question).toBe("1");
  });

  test("aria-label becomes the input's label", async () => {
    const { before, element } = render(
      <MathInput aria-label="Answer" plugins={plugins} />,
    );

    await type(before, "{Tab}");

    expect(document.activeElement!.getAttribute("aria-label")).toBe("Answer");
    expect(element.hasAttribute("aria-label")).toBe(false);
  });

  test("changing aria-label relabels the input", () => {
    const props = {
      plugins,
    };
    const { element, rerender } = render(
      <MathInput aria-label="Answer" {...props} />,
    );

    rerender(<MathInput aria-label="Final answer" {...props} />);

    const textarea = element.querySelector("textarea")!;
    expect(textarea.getAttribute("aria-label")).toBe("Final answer");
    expect(element.hasAttribute("aria-label")).toBe(false);
  });
});

describe("plugins and overrides", () => {
  test("with no plugins, the input is made of the defaults", () => {
    const ref = createRef<Input>();
    render(<MathInput ref={ref} />);

    expect(
      ref.current!.plugins?.map((plugin) => plugin && plugin.name),
    ).toEqual(["defaults"]);
  });

  test("changing the plugins takes effect, keeping the selection", async () => {
    const ref = createRef<Input>();
    const props = { ref, defaultValue: chars("ab") };
    const { before, element, rerender } = render(
      <MathInput plugins={plugins} {...props} />,
    );
    await type(before, "{Tab}{ArrowLeft}");

    const next = [typing(), editing()];
    rerender(<MathInput plugins={next} {...props} />);
    await act(() => userEvent.keyboard("c"));

    expect(ref.current!.plugins).toBe(next);
    expect(element.querySelector("[data-root]")!.textContent).toBe("acb");
  });

  test("overrides go to the core input, and changing them redraws it", () => {
    const ref = createRef<Input>();
    const props = { ref, defaultValue: chars("a"), plugins };
    const { element, rerender } = render(
      <MathInput
        overrides={{
          char: { render: (bead) => h("i", {}, bead.properties.value) },
        }}
        {...props}
      />,
    );
    expect(element.querySelector(".my-char")).toBeNull();

    const overrides = {
      char: {
        render: (bead: { properties: { value: string } }) =>
          h("b", { class: "my-char" }, bead.properties.value),
      },
    };
    rerender(<MathInput overrides={overrides} {...props} />);

    expect(ref.current!.overrides).toBe(overrides);
    expect(element.querySelector(".my-char")?.textContent).toBe("a");
  });

  test("override keys are typed from the plugins", () => {
    // Only type-checked: these would throw.
    const _misspelled = () => (
      <MathInput
        plugins={plugins}
        // @ts-expect-error: no plugin defines "chr".
        overrides={{ chr: { render: () => h("i", {}, "") } }}
      />
    );
    const _notInDefaults = () => (
      // @ts-expect-error: defaults() has no "star" bead type.
      <MathInput overrides={{ star: { render: () => h("i", {}, "") } }} />
    );
    const _inDefaults = () => (
      <MathInput
        overrides={{
          fraction: {
            read: {
              name: "ratio",
              slots: {
                numerator: { name: "top" },
                denominator: { name: "bottom" },
              },
            },
          },
        }}
      />
    );
  });

  test("plugins and overrides can change together", () => {
    const star = definePlugin("star", () => ({
      beads: [
        defineBead({
          name: "star",
          render: () => h("span", {}, "*"),
          read: { name: "star" },
        }),
      ],
    }));
    const props = { defaultValue: chars("a") };
    const { element, rerender } = render(
      <MathInput
        plugins={[...plugins, star()]}
        overrides={{ star: { render: () => h("i", {}, "*") } }}
        {...props}
      />,
    );

    rerender(
      <MathInput
        plugins={plugins}
        overrides={{
          char: { render: () => h("b", { class: "my-char" }, "!") },
        }}
        {...props}
      />,
    );

    expect(element.querySelector(".my-char")?.textContent).toBe("!");
  });
});

describe("a plugin list rebuilt on every render", () => {
  afterEach(() => {
    environment.production = false;
    vi.restoreAllMocks();
  });

  /** Renders the input with each list in turn, giving the warnings. */
  function warningsRendering(lists: (() => MathPlugin[])[]) {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { rerender } = render(<MathInput plugins={lists[0]!()} />);
    for (const list of lists.slice(1)) {
      rerender(<MathInput plugins={list()} />);
    }
    return warn.mock.calls.map(([message]) => String(message));
  }

  const rebuilt = () => [typing(), editing()];
  const typingAndEditing = [typing(), editing()];
  const stable = () => typingAndEditing;
  const short = () => [typing()];

  test("warns in development once the same names come in a new list several renders in a row", () => {
    const warnings = warningsRendering([
      rebuilt,
      rebuilt,
      rebuilt,
      rebuilt,
      rebuilt,
      rebuilt,
    ]);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("outside the component");
  });

  test.each([
    {
      case: "the list keeps its identity",
      lists: [stable, stable, stable, stable, stable, stable],
    },
    {
      case: "the names change",
      lists: [rebuilt, short, rebuilt, short, rebuilt, short],
    },
    {
      case: "a new list comes only now and then",
      lists: [rebuilt, stable, stable, rebuilt, stable, stable],
    },
  ])("doesn't warn when $case", ({ lists }) => {
    expect(warningsRendering(lists)).toEqual([]);
  });

  test("doesn't warn in production", () => {
    environment.production = true;

    expect(
      warningsRendering([rebuilt, rebuilt, rebuilt, rebuilt, rebuilt, rebuilt]),
    ).toEqual([]);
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

  test("a listed preference is controlled: the input uses it, and a change goes to onPreferenceChange", () => {
    const ref = createRef<Input>();
    const heard: [string, unknown][] = [];
    const props = {
      ref,
      plugins,
      onPreferenceChange: (name: string, value: unknown) =>
        heard.push([name, value]),
    };
    const { rerender } = render(
      <MathInput preferences={{ verbosity: "brief" }} {...props} />,
    );
    expect(verbosityOf(ref.current!)).toBe("brief");

    act(() =>
      ref.current!.act((tx) => tx.preferences.set("verbosity", "superbrief")),
    );
    expect(heard).toEqual([["verbosity", "superbrief"]]);
    // Until the parent passes the new value, the input keeps the old one.
    expect(verbosityOf(ref.current!)).toBe("brief");
    expect(localStorage.getItem("math-input:verbosity")).toBe(null);

    rerender(
      <MathInput preferences={{ verbosity: "superbrief" }} {...props} />,
    );
    expect(verbosityOf(ref.current!)).toBe("superbrief");
  });

  test("a preference that isn't listed uses its store", () => {
    const ref = createRef<Input>();
    const heard: [string, unknown][] = [];
    render(
      <MathInput
        ref={ref}
        plugins={plugins}
        preferences={{ verbosity: "brief" }}
        onPreferenceChange={(name, value) => heard.push([name, value])}
      />,
    );
    act(() =>
      ref.current!.act((tx) =>
        tx.preferences.set("backspaceAndDelete", "move"),
      ),
    );
    expect(localStorage.getItem("math-input:backspaceAndDelete")).toBe(
      '"move"',
    );
    expect(heard).toEqual([["backspaceAndDelete", "move"]]);
  });

  test("preferenceOptions sets starting and allowed values", () => {
    const ref = createRef<Input>();
    const props = {
      ref,
      plugins,
    };
    const { rerender } = render(
      <MathInput
        preferenceOptions={{ verbosity: { start: "superbrief" } }}
        {...props}
      />,
    );
    expect(verbosityOf(ref.current!)).toBe("superbrief");
    rerender(
      <MathInput
        preferences={{ verbosity: "verbose" }}
        preferenceOptions={{
          verbosity: { start: "brief", allowed: ["brief"] },
        }}
        {...props}
      />,
    );
    // The controlled value isn't allowed, so the input uses its start.
    expect(verbosityOf(ref.current!)).toBe("brief");
  });

  test("platform decides what Mod means", async () => {
    const ref = createRef<Input>();
    const props = {
      ref,
      plugins,
      defaultValue: chars("ab"),
    };
    const { before, rerender } = render(
      <MathInput platform="mac" {...props} />,
    );
    await type(before, "{Tab}{Control>}a{/Control}");
    expect(ref.current!.state.selection.anchor).toEqual(
      ref.current!.state.selection.head,
    );
    rerender(<MathInput platform="other" {...props} />);
    await act(() => userEvent.keyboard("{Control>}a{/Control}"));
    expect(ref.current!.state.selection.anchor).not.toEqual(
      ref.current!.state.selection.head,
    );
  });
});

describe("font", () => {
  afterEach(() => vi.restoreAllMocks());

  test("font marks the input with its math font, and changing it updates or removes the mark", () => {
    // No font stylesheet is loaded, so the input warns.
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { element, rerender } = render(
      <MathInput plugins={plugins} font="stix-two" />,
    );
    expect(element.getAttribute("data-bamboo-font")).toBe("stix-two");

    rerender(<MathInput plugins={plugins} font="other" />);
    expect(element.getAttribute("data-bamboo-font")).toBe("other");

    rerender(<MathInput plugins={plugins} />);
    expect(element.hasAttribute("data-bamboo-font")).toBe(false);
  });
});

describe("clipboard", () => {
  test("changes the input's clipboard formats, and back to the default ones", () => {
    const ref = createRef<Input>();
    const beadsOnly = {};
    const { rerender } = render(
      <MathInput plugins={plugins} clipboard={beadsOnly} ref={ref} />,
    );
    const input = ref.current!;
    expect(input.clipboard).toBe(beadsOnly);

    rerender(<MathInput plugins={plugins} ref={ref} />);
    expect(ref.current).toBe(input);
    expect(input.clipboard).toBeUndefined();
  });
});

describe("modes", () => {
  const modes = [richMode("math"), richMode("physics")];

  test("changes the input's editing modes, and back to the default ones", () => {
    const ref = createRef<Input>();
    const { rerender } = render(
      <MathInput plugins={plugins} modes={modes} ref={ref} />,
    );
    const input = ref.current!;
    expect(input.modes).toBe(modes);
    rerender(<MathInput plugins={plugins} ref={ref} />);
    expect(ref.current).toBe(input);
    expect(input.modes).toBe(defaultModes);
  });

  test("the parent can control the mode", () => {
    const ref = createRef<Input>();
    const chosen = vi.fn();
    const inMode = (editingMode: string) => (
      <MathInput
        plugins={plugins}
        modes={modes}
        preferences={{ editingMode }}
        onPreferenceChange={chosen}
        ref={ref}
      />
    );
    const { rerender } = render(inMode("physics"));
    expect(ref.current!.editingMode.name).toBe("physics");
    ref.current!.act((tx) => tx.preferences.set("editingMode", "math"));
    expect(chosen).toHaveBeenCalledWith("editingMode", "math");
    expect(ref.current!.editingMode.name).toBe("physics");
    rerender(inMode("math"));
    expect(ref.current!.editingMode.name).toBe("math");
  });
});

describe("readOnly", () => {
  test("the user can't change the contents, but can move the caret, and a new value still shows", async () => {
    const changes: InputState[] = [];
    const selections: InputState[] = [];
    const { before, element, rerender } = render(
      <MathInput
        value={chars("xy")}
        onChange={(state) => changes.push(state)}
        onSelectionChange={(state) => selections.push(state)}
        plugins={plugins}
        readOnly
      />,
    );
    expect(element.hasAttribute("data-readonly")).toBe(true);

    await type(before, "{Tab}a{Backspace}{ArrowLeft}");
    expect(changes).toEqual([]);
    expect(selections.map((state) => state.selection.head.gap)).toEqual([1]);
    expect(element.querySelector("[data-root]")!.textContent).toBe("xy");

    rerender(<MathInput value={chars("z")} plugins={plugins} readOnly />);
    expect(element.querySelector("[data-root]")!.textContent).toBe("z");
  });

  test("turning it off lets the user type, and removes data-readonly", async () => {
    const { before, element, rerender } = render(
      <MathInput defaultValue={chars("x")} plugins={plugins} readOnly />,
    );
    rerender(<MathInput defaultValue={chars("x")} plugins={plugins} />);
    expect(element.hasAttribute("data-readonly")).toBe(false);

    await type(before, "{Tab}a");
    expect(element.querySelector("[data-root]")!.textContent).toBe("xa");
  });
});

describe("disabled", () => {
  test("Tab goes past it, and a new value still shows", async () => {
    const changes: InputState[] = [];
    const { before, after, element, rerender } = render(
      <MathInput
        value={chars("xy")}
        onChange={(state) => changes.push(state)}
        plugins={plugins}
        disabled
      />,
    );
    expect(element.hasAttribute("data-disabled")).toBe(true);

    await type(before, "{Tab}a");
    expect(document.activeElement).toBe(after);
    expect(changes).toEqual([]);

    rerender(<MathInput value={chars("z")} plugins={plugins} disabled />);
    expect(element.querySelector("[data-root]")!.textContent).toBe("z");
  });

  test("enabling it lets the user type, and removes data-disabled", async () => {
    const { before, element, rerender } = render(
      <MathInput defaultValue={chars("x")} plugins={plugins} disabled />,
    );
    rerender(<MathInput defaultValue={chars("x")} plugins={plugins} />);
    expect(element.hasAttribute("data-disabled")).toBe(false);

    await type(before, "{Tab}a");
    expect(element.querySelector("[data-root]")!.textContent).toBe("xa");
  });
});

test("in StrictMode, one input is mounted and can be edited", async () => {
  const { before, element } = render(
    <StrictMode>
      <MathInput defaultValue={chars("x")} plugins={plugins} />
    </StrictMode>,
  );

  await type(before, "{Tab}ab{ArrowLeft}c");

  expect(document.querySelectorAll("[data-bamboo]")).toHaveLength(1);
  expect(element.querySelectorAll("textarea")).toHaveLength(1);
  expect(element.querySelector("[data-root]")!.textContent).toBe("xacb");
});
