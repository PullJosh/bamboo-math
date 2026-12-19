import { afterEach, describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { createState, type Selection } from "../index.js";
import { bead, char, type Bead } from "@bamboo-math/strands";
import { chars } from "../fixtures/index.js";
import { at, caret, select } from "../fixtures/scenarios.js";
import { createInput, type Input } from "./index.js";
import { recordEvents } from "./events.test-helper.js";
import "./defaults.css";

// A read-only input (ADR 0037): the user can focus it, move the selection
// and copy, but nothing they do changes the contents. Code still can.
// Copy, cut and paste are tested in clipboard.test.ts, which runs its
// clipboard tests one at a time.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** A read-only input holding `root` with `selection`, focused. */
function mount(
  root: Bead[],
  selection: Selection,
  setUp: (input: Input) => void = () => {},
) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, {
    state: { ...createState(root), selection },
    platform: "windows",
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  setUp(input);
  input.readOnly = true;
  const events = recordEvents(input);
  input.focus();
  const textarea = element.querySelector("textarea")!;
  return { element, textarea, input, events };
}

describe("what the user does that would change the contents", () => {
  test.each<{
    name: string;
    selection: Selection;
    setUp?: (input: Input) => void;
    edit: (textarea: HTMLTextAreaElement) => Promise<unknown>;
  }>([
    {
      name: "typing",
      selection: caret(1),
      edit: () => userEvent.keyboard("c"),
    },
    {
      name: "typing over a range",
      selection: select(at(0), at(2)),
      edit: () => userEvent.keyboard("c"),
    },
    {
      name: "typing a bracket, which wraps a range",
      selection: select(at(0), at(2)),
      edit: () => userEvent.keyboard("("),
    },
    {
      name: "Backspace",
      selection: caret(1),
      edit: () => userEvent.keyboard("{Backspace}"),
    },
    {
      name: "Delete",
      selection: caret(1),
      edit: () => userEvent.keyboard("{Delete}"),
    },
    {
      name: "text the browser inserts without a key press",
      selection: caret(1),
      edit: async (textarea) =>
        textarea.dispatchEvent(
          new InputEvent("input", { inputType: "insertText", data: "c" }),
        ),
    },
    {
      name: "text dropped onto it",
      selection: caret(1),
      edit: async (textarea) =>
        textarea.dispatchEvent(
          new InputEvent("input", { inputType: "insertFromDrop", data: "c" }),
        ),
    },
    {
      name: "a deletion without a key press",
      selection: caret(1),
      edit: async (textarea) =>
        textarea.dispatchEvent(
          new InputEvent("input", { inputType: "deleteContentBackward" }),
        ),
    },
    {
      name: "a finished composition",
      selection: caret(1),
      edit: async (textarea) =>
        textarea.dispatchEvent(
          new CompositionEvent("compositionend", { data: "c" }),
        ),
    },
    {
      name: "undo",
      selection: caret(2),
      setUp: (input) => input.act((tx) => tx.insert(chars("c"))),
      edit: () => userEvent.keyboard("{Control>}z{/Control}"),
    },
    {
      name: "redo",
      selection: caret(2),
      setUp: (input) => {
        input.act((tx) => tx.insert(chars("c")));
        input.act((tx) => tx.undo());
      },
      edit: () => userEvent.keyboard("{Control>}y{/Control}"),
    },
  ])("$name leaves them as they are", async ({ selection, setUp, edit }) => {
    const { input, textarea, events } = mount(chars("ab"), selection, setUp);
    const before = input.state;
    await edit(textarea);
    expect(input.state).toBe(before);
    expect(events).not.toHaveBeenCalled();
  });
});

describe("what the user does that only moves the selection", () => {
  test.each<{ keys: string; from: Selection; to: Selection }>([
    { keys: "{ArrowLeft}", from: caret(1), to: caret(0) },
    { keys: "{ArrowRight}", from: caret(1), to: caret(2) },
    {
      keys: "{Shift>}{ArrowRight}{/Shift}",
      from: caret(1),
      to: select(at(1), at(2)),
    },
    { keys: "{Home}", from: caret(1), to: caret(0) },
    {
      keys: "{Control>}a{/Control}",
      from: caret(1),
      to: select(at(0), at(2)),
    },
  ])("$keys moves it", async ({ keys, from, to }) => {
    const { input, events } = mount(chars("ab"), from);
    await userEvent.keyboard(keys);
    expect(input.state.selection).toEqual(to);
    expect(input.value).toEqual(chars("ab"));
    expect(events.mock.calls.map(([type]) => type)).toEqual([
      "selectionchange",
    ]);
  });
});

describe("selecting a chunk (#248)", () => {
  test.each<{ keys: string; from: Selection; to: Selection }>([
    { keys: "{Control>}{ArrowLeft}{/Control}", from: caret(5), to: caret(2) },
    {
      keys: "{Control>}{Shift>}{ArrowLeft}{/Shift}{/Control}",
      from: caret(5),
      to: select(at(5), at(2)),
    },
  ])("$keys moves by a chunk", async ({ keys, from, to }) => {
    const { input } = mount(chars("x+120"), from);
    await userEvent.keyboard(keys);
    expect(input.state.selection).toEqual(to);
    expect(input.value).toEqual(chars("x+120"));
  });

  test("a double-click selects the chunk under it", () => {
    const { element, input } = mount(chars("x+120"), caret(0));
    const box = element
      .querySelectorAll('[data-bead="char"]')[3]!
      .getBoundingClientRect();
    const point = {
      clientX: (box.left + box.right) / 2,
      clientY: (box.top + box.bottom) / 2,
    };
    const target = document.elementFromPoint(point.clientX, point.clientY)!;
    const init = { bubbles: true, cancelable: true, button: 0, ...point };
    target.dispatchEvent(new MouseEvent("mousedown", { ...init, detail: 2 }));
    document.dispatchEvent(new MouseEvent("mouseup", init));
    expect(input.state.selection).toEqual(select(at(2), at(5)));
    expect(input.value).toEqual(chars("x+120"));
  });
});

describe("code on the page", () => {
  test.each<{
    name: string;
    change: (input: Input) => void;
    value: Bead[];
  }>([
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
      value: chars("acb"),
    },
    {
      name: "a held transaction",
      change: (input) => {
        const held = input.hold();
        held.update((tx) => tx.insert(chars("c")));
        held.commit();
      },
      value: chars("acb"),
    },
  ])("$name still changes the contents", ({ change, value }) => {
    const { input } = mount(chars("ab"), caret(1));
    change(input);
    expect(input.value).toEqual(value);
  });

  test("turning read-only off lets the user edit again", async () => {
    const { input } = mount(chars("ab"), caret(2));
    input.readOnly = false;
    await userEvent.keyboard("c");
    expect(input.value).toEqual([...chars("ab"), bead(char, { value: "c" })]);
  });
});

describe("how it's marked", () => {
  test.each<{
    name: string;
    readOnly: boolean | undefined;
    then: (input: Input) => void;
    marked: boolean;
  }>([
    { name: "created read-only", readOnly: true, then: () => {}, marked: true },
    {
      name: "created editable",
      readOnly: undefined,
      then: () => {},
      marked: false,
    },
    {
      name: "made read-only",
      readOnly: false,
      then: (input) => (input.readOnly = true),
      marked: true,
    },
    {
      name: "made editable again",
      readOnly: true,
      then: (input) => (input.readOnly = false),
      marked: false,
    },
  ])(
    "an input $name has data-readonly and a read-only textarea, or neither",
    ({ readOnly, then, marked }) => {
      const element = document.createElement("span");
      document.body.append(element);
      const input = createInput(element, { readOnly });
      cleanups.push(() => {
        input.destroy();
        element.remove();
      });
      then(input);
      expect(input.readOnly).toBe(marked);
      expect(element.hasAttribute("data-readonly")).toBe(marked);
      expect(element.querySelector("textarea")!.readOnly).toBe(marked);
    },
  );

  test("destroying the input removes data-readonly", () => {
    const { element, input } = mount(chars("ab"), caret(1));
    input.destroy();
    expect(element.hasAttribute("data-readonly")).toBe(false);
  });

  test("it stays focusable", () => {
    const { textarea } = mount(chars("ab"), caret(1));
    expect(document.activeElement).toBe(textarea);
    expect(textarea.tabIndex).toBe(0);
  });
});

describe("the caret", () => {
  test("shows but doesn't blink while focused, as in a read-only field in Chrome", () => {
    const { element, input } = mount(chars("ab"), caret(1));
    const drawn = element.querySelector("[data-caret]")!;
    expect(getComputedStyle(drawn).visibility).toBe("visible");
    expect(getComputedStyle(drawn).animationName).toBe("none");
    input.readOnly = false;
    expect(getComputedStyle(drawn).animationName).toBe("math-input-blink");
  });
});

describe("styled as plain math", () => {
  test("the rule in createInput's docs drops the field's box, fitting the input to its contents", () => {
    const style = document.createElement("style");
    style.textContent = `
      [data-math-input][data-readonly] {
        border: none;
        padding: 0;
        background: none;
        width: auto;
      }
    `;
    document.head.append(style);
    cleanups.push(() => style.remove());
    const { element } = mount(chars("x+1"), caret(0));
    const drawn = getComputedStyle(element);
    expect(drawn.borderTopWidth).toBe("0px");
    expect(drawn.paddingLeft).toBe("0px");
    expect(drawn.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    const contents = element.querySelector("[data-root]")!;
    expect(element.getBoundingClientRect().width).toBeCloseTo(
      contents.getBoundingClientRect().width,
      0,
    );
  });
});
