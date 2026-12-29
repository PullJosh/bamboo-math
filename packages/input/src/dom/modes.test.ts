import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { bead, chars, type Strand } from "@bamboo-math/strands";
import {
  defaultModes,
  defaults,
  defineBead,
  defineKeyHandler,
  definePlugin,
  h,
  memoryPreferenceStore,
  richMode,
  type PreferenceStore,
} from "../index.js";
import { createInput, helpSections, type Input } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import { recordAnnouncements } from "./live-region.test-helper.js";

// Editing modes share the contents, and the current one is a user preference
// (ADR 0043).

const arrow = defineBead({
  name: "chem/arrow",
  render: () => h("span", { class: "arrow" }, "⇌"),
  read: { name: "arrow", speech: () => ["reacts"] },
});
const reactions = definePlugin("chem", () => ({
  beads: [arrow],
  keyHandlers: [
    defineKeyHandler({
      keys: "@",
      help: { name: "Insert arrow", section: "Chemistry" },
      handle: (_, tx) => tx.insert([bead(arrow)]),
    }),
  ],
}));

const math = richMode("math", { label: "Math" });
const chemistry = richMode("chemistry", {
  label: "Chemistry",
  plugins: [reactions()],
});
const withArrow: Strand = [...chars("a"), bead(arrow), ...chars("b")];

const cleanups: (() => void)[] = [];
beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function mount(options: Partial<CreateInputOptions> = {}): Input {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, {
    modes: [math, chemistry],
    platform: "other",
    ...options,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return input;
}

const nextMode = "{Alt>}{Shift>}{f}{/Shift}{/Alt}";
const modeOf = (input: Input) => input.editingMode.name;
const memory = (start?: string) => memoryPreferenceStore<string>(start);
const starting = (store: PreferenceStore<string>) => ({
  preferenceOptions: { editingMode: { store } },
});

describe("switching", () => {
  test("Alt+Shift+F goes to the next mode, and around", async () => {
    const input = mount();
    input.focus();
    expect(modeOf(input)).toBe("math");
    await userEvent.keyboard(nextMode);
    expect(modeOf(input)).toBe("chemistry");
    await userEvent.keyboard(nextMode);
    expect(modeOf(input)).toBe("math");
  });

  test("changes nothing but the mode", async () => {
    const input = mount({ value: chars("ab") });
    input.focus();
    await userEvent.keyboard("c");
    const reported = vi.fn();
    input.on("input", reported);
    input.on("selectionchange", reported);
    const before = input.state;
    await userEvent.keyboard(nextMode);
    expect(input.state.root).toBe(before.root);
    expect(input.state.selection).toEqual(before.selection);
    expect(input.state.history.undo).toHaveLength(1);
    expect(reported).not.toHaveBeenCalled();
  });

  test("with one mode, the key does nothing and isn't listed", async () => {
    const input = mount({ modes: [math] });
    input.focus();
    await userEvent.keyboard(nextMode);
    expect(modeOf(input)).toBe("math");
    const names = (of: Input) =>
      helpSections(of).flatMap(({ items }) => items.map(({ name }) => name));
    expect(names(input)).not.toContain("Next editing mode");
    expect(names(mount())).toContain("Next editing mode");
  });

  test("an input given no modes can be edited in every built-in format", async () => {
    const input = mount({ modes: undefined, value: chars("x=1") });
    expect(input.modes).toBe(defaultModes);
    input.focus();
    const seen: [string, string?][] = [];
    for (const _ of defaultModes) {
      const field = document.activeElement as HTMLInputElement;
      seen.push([
        modeOf(input),
        ...(input.editingMode.kind === "text" ? [field.value] : []),
      ] as [string, string?]);
      await userEvent.keyboard(nextMode);
    }
    expect(seen).toEqual([
      ["math"],
      ["plain-text", "x=1"],
      ["latex", "x=1"],
      ["nemeth", "⠭⠀⠨⠅⠀⠼⠂"],
      ["ueb", "⠭⠐⠶⠼⠁"],
    ]);
    expect(modeOf(input)).toBe("math");
  });

  test("the preference is shared by the site's inputs by default", async () => {
    const [first, second] = [mount(), mount()];
    first.focus();
    await userEvent.keyboard(nextMode);
    expect(modeOf(second)).toBe("chemistry");
    expect(modeOf(mount())).toBe("chemistry");
  });

  test("the page can switch it, through the store or a transaction", () => {
    const store = memory();
    const input = mount(starting(store));
    store.set("chemistry");
    expect(modeOf(input)).toBe("chemistry");
    input.act((tx) => tx.preferences.set("editingMode", "math"));
    expect(modeOf(input)).toBe("math");
    expect(store.get()).toBe("math");
  });

  test("an input without the chosen mode is in its own starting mode", () => {
    const store = memory("latex");
    expect(modeOf(mount(starting(store)))).toBe("math");
    const input = mount({
      preferenceOptions: { editingMode: { store, start: "chemistry" } },
    });
    expect(modeOf(input)).toBe("chemistry");
    expect(store.get()).toBe("latex");
  });

  test("only the input in focus announces it", async () => {
    const [first, second] = [mount(), mount()];
    first.focus();
    const heard = recordAnnouncements(first.element);
    const other = recordAnnouncements(second.element);
    await userEvent.keyboard(nextMode);
    expect(await heard.last()).toBe("Chemistry mode");
    expect(await other.said()).toEqual([]);
  });

  test("a destroyed input stops following the store", () => {
    const store = memory();
    const input = mount(starting(store));
    input.destroy();
    expect(() => store.set("chemistry")).not.toThrow();
    expect(modeOf(input)).toBe("math");
  });
});

describe("what a mode has", () => {
  test("its key handlers and help work only in it", async () => {
    const input = mount();
    const headings = () => helpSections(input).map(({ heading }) => heading);
    input.focus();
    await userEvent.keyboard("@");
    expect(input.value.map(({ type }) => type)).toEqual(["char"]);
    expect(headings()).not.toContain("Chemistry");
    await userEvent.keyboard(nextMode + "@");
    expect(input.value.map(({ type }) => type)).toEqual(["char", "chem/arrow"]);
    expect(headings()).toContain("Chemistry");
  });

  test("its bead types are drawn in every mode", () => {
    const input = mount({ value: withArrow });
    expect(input.element.querySelector(".arrow")?.textContent).toBe("⇌");
  });

  test("two modes can have the same plugin", () => {
    const again = richMode("more", { plugins: [reactions()] });
    expect(() => mount({ modes: [math, chemistry, again] })).not.toThrow();
  });
});

describe("the help screen", () => {
  test("offers the modes by label", async () => {
    const input = mount();
    input.focus();
    input.act((tx) => tx.showHelp());
    const select = [...input.element.querySelectorAll("select")].at(-1)!;
    expect([...select.options].map(({ text }) => text)).toEqual([
      "Math",
      "Chemistry",
    ]);
    await userEvent.selectOptions(select, "Chemistry");
    expect(modeOf(input)).toBe("chemistry");
  });
});

describe("setting modes", () => {
  test("keeps the contents, and the mode if it's still there", async () => {
    const input = mount({ value: withArrow });
    input.act((tx) => tx.preferences.set("editingMode", "chemistry"));
    input.modes = [chemistry, math];
    expect(modeOf(input)).toBe("chemistry");
    expect(input.value).toEqual(withArrow);
  });

  test("goes to the first when the mode is gone", () => {
    const input = mount({
      preferenceOptions: { editingMode: { start: "chemistry" } },
    });
    input.modes = [math];
    expect(modeOf(input)).toBe("math");
  });

  test("is refused, changing nothing, if the contents need the old ones", () => {
    const input = mount({ value: withArrow });
    const before = input.modes;
    expect(() => {
      input.modes = [math];
    }).toThrow(/chem\/arrow/);
    expect(input.modes).toBe(before);
    expect(input.value).toEqual(withArrow);
  });
});

test.each<[string, Partial<CreateInputOptions>, RegExp]>([
  ["none", { modes: [] }, /at least one editing mode/],
  ["two of one name", { modes: [math, math] }, /Two editing modes.*"math"/],
  [
    "a start that isn't one",
    { preferenceOptions: { editingMode: { start: "latex" } } },
    /"latex".*"math", "chemistry"/,
  ],
])("throws on %s", (_, options, message) => {
  expect(() => mount({ plugins: [defaults()], ...options })).toThrow(message);
});
