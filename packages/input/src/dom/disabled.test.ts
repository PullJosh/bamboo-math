import { afterEach, describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { bead, char, type Bead } from "@bamboo-math/strands";
import { createState } from "../index.js";
import { chars } from "../fixtures/index.js";
import { caret } from "../fixtures/scenarios.js";
import { createInput, type Input } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import { recordEvents } from "./events.test-helper.js";
import "./defaults.css";

// A disabled input (#247): like a `<textarea disabled>`, it can't be
// focused, isn't in the tab order, and nothing the user does changes it or
// its selection. Code still can. Pointer targets are tested in
// overlays.test.ts.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** An input holding `root`, with the caret at its end, between two text fields. */
function mount(root: Bead[], options: CreateInputOptions = {}) {
  const before = document.createElement("input");
  const element = document.createElement("span");
  const after = document.createElement("input");
  document.body.append(before, element, after);
  const input = createInput(element, {
    value: root,
    platform: "windows",
    ...options,
  });
  cleanups.push(() => {
    input.destroy();
    before.remove();
    element.remove();
    after.remove();
  });
  const textarea = element.querySelector("textarea")!;
  return { before, element, after, textarea, input };
}

describe("the user", () => {
  test("can't focus it with Tab, which goes past it", async () => {
    const { before, after } = mount(chars("ab"), { disabled: true });
    before.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(after);
  });

  test("can't focus it or move the selection by clicking it", async () => {
    const { element, input } = mount(chars("ab"), { disabled: true });
    const events = recordEvents(input);
    const a = element.querySelector('[data-bead="char"]')!;
    await userEvent.click(a);
    expect(document.activeElement).not.toBe(element.querySelector("textarea"));
    expect(input.state.selection).toEqual(caret(2));
    expect(events).not.toHaveBeenCalled();
  });

  test("loses focus when it's disabled, and can't type in it", async () => {
    const { textarea, input } = mount(chars("ab"));
    input.focus();
    expect(document.activeElement).toBe(textarea);
    const events = recordEvents(input);
    input.disabled = true;
    expect(document.activeElement).not.toBe(textarea);
    await userEvent.keyboard("c");
    expect(input.value).toEqual(chars("ab"));
    expect(events).not.toHaveBeenCalled();
  });

  test("can't focus it from code either, as a disabled field can't be", () => {
    const { textarea, input } = mount(chars("ab"), { disabled: true });
    input.focus();
    expect(document.activeElement).not.toBe(textarea);
  });

  test("can edit it again once it's enabled", async () => {
    const { input } = mount(chars("ab"), { disabled: true });
    input.disabled = false;
    input.focus();
    await userEvent.keyboard("c");
    expect(input.value).toEqual([...chars("ab"), bead(char, { value: "c" })]);
  });
});

describe("code on the page", () => {
  test.each<{ name: string; change: (input: Input) => void; value: Bead[] }>([
    {
      name: "setting value",
      change: (input) => (input.value = chars("xy")),
      value: chars("xy"),
    },
    {
      name: "setting state",
      change: (input) => (input.state = createState(chars("z"))),
      value: chars("z"),
    },
    {
      name: "act",
      change: (input) => input.act((tx) => tx.insert(chars("c"))),
      value: chars("abc"),
    },
    {
      name: "a held transaction",
      change: (input) => {
        const held = input.hold();
        held.update((tx) => tx.insert(chars("c")));
        held.commit();
      },
      value: chars("abc"),
    },
  ])("$name still changes the contents", ({ change, value }) => {
    const { input } = mount(chars("ab"), { disabled: true });
    change(input);
    expect(input.value).toEqual(value);
  });
});

describe("how it's marked", () => {
  test.each<{
    name: string;
    disabled: boolean | undefined;
    then: (input: Input) => void;
    marked: boolean;
  }>([
    { name: "created disabled", disabled: true, then: () => {}, marked: true },
    {
      name: "created enabled",
      disabled: undefined,
      then: () => {},
      marked: false,
    },
    {
      name: "disabled later",
      disabled: false,
      then: (input) => (input.disabled = true),
      marked: true,
    },
    {
      name: "enabled again",
      disabled: true,
      then: (input) => (input.disabled = false),
      marked: false,
    },
  ])(
    "an input $name has data-disabled and a disabled textarea, or neither",
    ({ disabled, then, marked }) => {
      const { element, textarea, input } = mount([], { disabled });
      then(input);
      expect(input.disabled).toBe(marked);
      expect(element.hasAttribute("data-disabled")).toBe(marked);
      expect(textarea.disabled).toBe(marked);
    },
  );

  test("being disabled leaves readOnly as it was", () => {
    const { input } = mount([], { disabled: true });
    expect(input.readOnly).toBe(false);
    input.readOnly = true;
    input.disabled = false;
    expect(input.readOnly).toBe(true);
  });

  test("destroying the input removes data-disabled", () => {
    const { element, input } = mount([], { disabled: true });
    input.destroy();
    expect(element.hasAttribute("data-disabled")).toBe(false);
  });

  test("the default stylesheet dims it, and shows no text cursor", () => {
    const { element } = mount(chars("x"));
    const enabled = getComputedStyle(element).color;
    const { element: disabled } = mount(chars("x"), { disabled: true });
    const drawn = getComputedStyle(disabled);
    expect(drawn.color).not.toBe(enabled);
    expect(drawn.cursor).toBe("default");
  });
});
