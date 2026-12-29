import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { latex } from "@bamboo-math/latex";
import { plainText } from "@bamboo-math/plain-text";
import {
  bead,
  chars,
  fraction,
  subsup,
  unread,
  type Strand,
} from "@bamboo-math/strands";
import {
  defaults,
  defineBead,
  definePlugin,
  h,
  richMode,
  textMode,
} from "../index.js";
import { caret, inSlot } from "../fixtures/scenarios.js";
import { beadsMimeType } from "../clipboard.js";
import { createInput, helpSections, type Input } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import { recordAnnouncements } from "./live-region.test-helper.js";
import "./defaults.css";

// Text modes (ADR 0043): the user edits a format's text in a real text field,
// and the contents follow it.

const math = richMode("math", { label: "Math" });
const tex = textMode("latex", { label: "LaTeX", format: latex() });
const plain = textMode("plain", { label: "Plain text", format: plainText() });

const frac = (numerator: Strand, denominator: Strand) =>
  bead(fraction, {}, { numerator, denominator });
const half: Strand = [...chars("x+"), frac(chars("1"), chars("2"))];

const cleanups: (() => void)[] = [];
beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function mount(options: Partial<CreateInputOptions> = {}): {
  input: Input;
  field: HTMLInputElement;
  element: HTMLElement;
  preview: () => HTMLElement;
} {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, {
    modes: [tex, math, plain],
    platform: "other",
    ...options,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  const query = <T extends Element>(selector: string) =>
    element.querySelector<T>(selector)!;
  return {
    input,
    element,
    get field() {
      return query<HTMLInputElement>("[data-bamboo-text]");
    },
    preview: () => query<HTMLElement>("[data-bamboo-preview]"),
  };
}

const goTo = (input: Input, name: string) =>
  input.act((tx) => tx.preferences.set("editingMode", name));
const type = (text: string) =>
  userEvent.keyboard(text.replace(/[{[]/g, "$&$&"));
const pressing = (key: string) =>
  userEvent.keyboard(`{Control>}${key}{/Control}`);
/** The browser says a caret moved a moment after it did. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Fires a clipboard event on the field, as a browser does. */
function clipboard(
  field: HTMLElement,
  kind: "copy" | "cut" | "paste",
  content: Record<string, string> = {},
): Record<string, string> {
  const data = new DataTransfer();
  for (const [name, value] of Object.entries(content)) {
    data.setData(name, value);
  }
  const event = new ClipboardEvent(kind, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: data });
  field.dispatchEvent(event);
  return Object.fromEntries(data.types.map((t) => [t, data.getData(t)]));
}

describe("editing the text", () => {
  test("the contents follow it, and are reported", async () => {
    const { input, field } = mount();
    const reported = vi.fn();
    input.on("input", (state) => reported(state.root));
    input.focus();
    expect(document.activeElement).toBe(field);
    await type("x+\\frac{1}{2}");
    expect(field.value).toBe("x+\\frac{1}{2}");
    expect(input.value).toEqual(half);
    expect(input.issues).toEqual([]);
    expect(reported).toHaveBeenLastCalledWith(input.value);
  });

  test("works the same in another format", async () => {
    const { input, field } = mount({ modes: [plain] });
    input.focus();
    await type("x+1/2");
    expect(field.value).toBe("x+1/2");
    expect(input.value).toEqual(half);
  });

  test("text with a problem gives what can be read, and the problem", async () => {
    const { input } = mount();
    input.focus();
    await type("\\frac{\\foo}{2");
    expect(input.value).toEqual([
      frac([bead(unread, { format: "latex", text: "\\foo" })], chars("2")),
    ]);
    expect(input.issues.length).toBeGreaterThan(0);
    expect(input.issues[0]).toHaveProperty("range.start");
  });

  test("a bead type the input doesn't have is kept as text", async () => {
    const { input } = mount({
      plugins: [defaults({ matrices: false })],
      clipboard: {},
    });
    input.focus();
    const matrix = "\\begin{matrix}1&2\\end{matrix}";
    await type("x" + matrix);
    expect(input.value).toEqual([
      ...chars("x"),
      bead(unread, { format: "latex", text: matrix }),
    ]);
    expect(input.issues.map(({ kind }) => kind)).toEqual(["unsupported"]);
  });

  test("the field is invalid once typing pauses, and valid at once", async () => {
    const { input, field } = mount();
    input.focus();
    await type("\\fr");
    expect(field.hasAttribute("aria-invalid")).toBe(false);
    await expect
      .poll(() => field.getAttribute("aria-invalid"), { timeout: 3000 })
      .toBe("true");
    await type("ac12");
    expect(field.hasAttribute("aria-invalid")).toBe(false);
  });

  test("is quiet", async () => {
    const { input, element } = mount();
    input.focus();
    await settled();
    const heard = recordAnnouncements(element);
    await type("x^2");
    await userEvent.keyboard("{Backspace}{ArrowLeft}");
    expect(await heard.said()).toEqual([]);
  });

  test("the state's selection follows the caret", async () => {
    const { input } = mount({ value: half });
    input.focus();
    await userEvent.keyboard("{ArrowLeft}");
    await expect
      .poll(() => input.state.selection)
      .toEqual(caret(1, inSlot(2, "denominator")));
  });
});

describe("switching", () => {
  test("writes the contents as text, without changing them", () => {
    const { input, element } = mount({ modes: [math, tex], value: half });
    const reported = vi.fn();
    input.on("input", reported);
    goTo(input, "latex");
    const field = element.querySelector<HTMLInputElement>("[data-bamboo-text]");
    expect(field!.value).toBe("x+\\frac{1}{2}");
    expect(input.value).toBe(half);
    expect(reported).not.toHaveBeenCalled();
    goTo(input, "math");
    expect(element.querySelector("[data-bamboo-text]")).toBeNull();
    expect(input.value).toBe(half);
  });

  test("coming back without an edit restores the exact text and caret", async () => {
    const mounted = mount();
    const { input } = mounted;
    input.focus();
    await type("\\dfrac  1 {2}");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    await settled();
    goTo(input, "math");
    goTo(input, "plain");
    expect(mounted.field.value).toBe("1/2");
    goTo(input, "latex");
    expect(mounted.field.value).toBe("\\dfrac  1 {2}");
    expect(mounted.field.selectionStart).toBe(11);
  });

  test("after an edit elsewhere, the text is written again", async () => {
    const mounted = mount();
    const { input } = mounted;
    input.focus();
    await type("\\dfrac  1 {2}");
    goTo(input, "math");
    await userEvent.keyboard("x");
    goTo(input, "latex");
    expect(mounted.field.value).toMatch(/^\\frac/);
  });

  test("focus and the caret go along", async () => {
    const mounted = mount({ modes: [math, tex], value: half });
    const { input } = mounted;
    input.focus();
    await userEvent.keyboard("{ArrowLeft}");
    const before = input.state.selection;
    expect(before).toEqual(caret(1, inSlot(2, "numerator")));
    await userEvent.keyboard("{Alt>}{Shift>}{f}{/Shift}{/Alt}");
    expect(document.activeElement).toBe(mounted.field);
    expect(mounted.field.selectionStart).toBe("x+\\frac{1".length);
    await userEvent.keyboard("{Alt>}{Shift>}{f}{/Shift}{/Alt}");
    expect(document.activeElement?.tagName).toBe("TEXTAREA");
    expect(input.state.selection).toEqual(before);
  });

  test("the caret finds an empty slot", () => {
    const mounted = mount({
      modes: [math, tex],
      state: {
        root: [frac([], chars("2"))],
        selection: caret(0, inSlot(0, "numerator")),
        history: { undo: [], redo: [] },
      },
    });
    mounted.input.focus();
    goTo(mounted.input, "latex");
    expect(mounted.field.selectionStart).toBe("\\frac{".length);
    goTo(mounted.input, "math");
    expect(mounted.input.state.selection).toEqual(
      caret(0, inSlot(0, "numerator")),
    );
  });

  test("announces the mode, and in a rich mode what's in it", async () => {
    const { input, element } = mount({ value: chars("x") });
    input.focus();
    await settled();
    const heard = recordAnnouncements(element);
    goTo(input, "math");
    expect(await heard.last()).toBe("Math mode, x");
    goTo(input, "latex");
    expect(await heard.last()).toBe("LaTeX mode");
  });
});

describe("contents the format can't write", () => {
  const star = defineBead({
    name: "acme/star",
    render: () => h("span", {}, "★"),
    read: { name: "star" },
  });
  const plugins = [
    defaults(),
    definePlugin("star", () => ({ beads: [star] }))(),
  ];
  const mountStar = () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    return mount({
      plugins,
      modes: [math, tex],
      value: [...chars("x"), bead(star)],
    });
  };

  test("stay as they are, and the preview shows them", async () => {
    const { input, element, preview } = mountStar();
    input.focus();
    await settled();
    const heard = recordAnnouncements(element);
    goTo(input, "latex");
    expect(input.value).toEqual([...chars("x"), bead(star)]);
    expect(await heard.last()).toBe("LaTeX mode");
    expect(preview().innerText).toBe("x★");
  });

  test("lose the rest with the first edit, and undo brings it back", async () => {
    const { input } = mountStar();
    goTo(input, "latex");
    input.focus();
    await userEvent.keyboard("{End}y");
    expect(input.value).toEqual(chars("xy"));
    await pressing("z");
    expect(input.value).toEqual([...chars("x"), bead(star)]);
  });

  test("the preview highlights nothing until the text is all there is", async () => {
    const { input, element, preview } = mountStar();
    const highlight = () => preview().querySelector("[data-highlight]");
    goTo(input, "latex");
    const field =
      element.querySelector<HTMLInputElement>("[data-bamboo-text]")!;
    input.focus();
    field.select();
    expect(preview().matches(":popover-open")).toBe(true);
    expect(highlight()).toBeNull();
    await userEvent.keyboard("{End}y");
    field.select();
    await expect.poll(highlight).not.toBeNull();
  });

  test("the missing writer is logged", () => {
    mountStar();
    expect(vi.mocked(console.warn).mock.calls.flat()).toContainEqual(
      expect.stringMatching(
        /"acme\/star".*"star" has no writer for .*"latex".*edited in the mode "latex"/,
      ),
    );
  });
});

describe("undo", () => {
  test("takes back a run of typing, with the exact text and caret", async () => {
    const { input, field } = mount();
    input.focus();
    await type("x  + 1");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    await settled();
    await type("y");
    expect(field.value).toBe("x  +y 1");
    await pressing("z");
    expect(field.value).toBe("x  + 1");
    expect(field.selectionStart).toBe(4);
    await pressing("z");
    expect(field.value).toBe("");
    await pressing("y");
    expect(field.value).toBe("x  + 1");
  });

  test("goes back over edits made in other modes", async () => {
    const mounted = mount();
    const { input } = mounted;
    input.focus();
    await type("x^2");
    goTo(input, "math");
    await userEvent.keyboard("{End}+");
    goTo(input, "plain");
    await userEvent.keyboard("{End}y");
    expect(mounted.field.value).toBe("x^2+y");
    await pressing("z");
    expect(mounted.field.value).toBe("x^2+");
    await pressing("z");
    expect(mounted.field.value).toBe("x^2");
    expect(input.editingMode.name).toBe("plain");
    await pressing("z");
    expect(input.value).toEqual([]);
  });

  test("the browser's own undo is the input's", async () => {
    const { input, field } = mount();
    input.focus();
    await type("x");
    const event = new InputEvent("beforeinput", {
      inputType: "historyUndo",
      cancelable: true,
    });
    field.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(field.value).toBe("");
  });
});

describe("the clipboard", () => {
  test("copies the selected text, and the math if it reads", () => {
    const { input, field } = mount({ value: half });
    input.focus();
    field.setSelectionRange(2, 13);
    expect(clipboard(field, "copy")).toEqual({
      "text/plain": "\\frac{1}{2}",
      "application/x-latex": "\\frac{1}{2}",
      [beadsMimeType]: JSON.stringify({ beads: half.slice(2) }),
    });
    field.setSelectionRange(2, 10);
    expect(clipboard(field, "copy")).toEqual({ "text/plain": "\\frac{1}" });
  });

  test("cuts it, as one step", async () => {
    const { input, field } = mount({ value: half });
    input.focus();
    field.setSelectionRange(1, 13);
    clipboard(field, "cut");
    expect(field.value).toBe("x");
    expect(input.value).toEqual(chars("x"));
    await pressing("z");
    expect(input.value).toBe(half);
  });

  test.each<[string, Record<string, string>, string]>([
    [
      "math from another mode is written in this one",
      {
        "text/plain": "1/2",
        [beadsMimeType]: JSON.stringify({ beads: half.slice(2) }),
      },
      "\\frac{1}{2}",
    ],
    [
      "math in this format keeps its exact text",
      {
        "text/plain": "\\dfrac 12",
        [beadsMimeType]: JSON.stringify({ beads: half.slice(2) }),
      },
      "\\dfrac 12",
    ],
    [
      "text is typed as it is, on one line",
      { "text/plain": "a\n  b{" },
      "a b{",
    ],
  ])("pasting: %s", (_, content, text) => {
    const { input, field } = mount();
    input.focus();
    clipboard(field, "paste", content);
    expect(field.value).toBe(text);
    expect(input.state.history.undo.at(-1)?.pasted).toBe(true);
  });
});

describe("keys", () => {
  test("only key handlers that say so work, and help lists those", async () => {
    const { input, element } = mount({ value: chars("x") });
    input.focus();
    const heard = recordAnnouncements(element);
    await userEvent.keyboard("{Alt>}{Shift>}{r}{/Shift}{/Alt}");
    expect(await heard.last()).toBe("x");
    const names = helpSections(input).flatMap(({ items }) =>
      items.map(({ name }) => name),
    );
    expect(names).toEqual([
      "Next editing mode",
      "Cycle verbosity",
      "Read all",
      "Where am I",
      "Read slot",
      "Read selection",
      "Help",
    ]);
  });

  test("Enter doesn't send a form", async () => {
    const { input, element } = mount();
    const form = document.createElement("form");
    const sent = vi.fn((event: Event) => event.preventDefault());
    form.addEventListener("submit", sent);
    element.before(form);
    form.append(element);
    cleanups.push(() => form.remove());
    input.focus();
    await userEvent.keyboard("{Enter}");
    expect(sent).not.toHaveBeenCalled();
  });

  test("a read-only field moves and copies, but doesn't change", async () => {
    const { input, field } = mount({ value: half, readOnly: true });
    input.focus();
    await userEvent.keyboard("y{Backspace}");
    clipboard(field, "paste", { "text/plain": "z" });
    field.select();
    expect(clipboard(field, "cut")).toHaveProperty("text/plain");
    expect(input.value).toBe(half);
  });

  test("a disabled field can't be focused", () => {
    const { input, field } = mount({ disabled: true });
    input.focus();
    expect(document.activeElement).not.toBe(field);
  });
});

describe("from the page", () => {
  test("setting the value or acting on it rewrites the text", () => {
    const { input, field } = mount();
    input.value = half;
    expect(field.value).toBe("x+\\frac{1}{2}");
    input.act((tx) => tx.insert(chars("y")));
    expect(field.value).toBe("x+\\frac{1}{2}y");
  });

  test("moving the selection moves the caret", () => {
    const { input, field } = mount({ value: half });
    input.focus();
    input.act((tx) => tx.select(caret(1)));
    expect(field.selectionStart).toBe(1);
  });

  test("destroying it leaves nothing behind", () => {
    const { input, element } = mount({ value: half });
    input.destroy();
    expect(element.childNodes).toHaveLength(0);
    expect(element.attributes).toHaveLength(0);
  });
});

describe("the preview", () => {
  const open = (preview: HTMLElement) => preview.matches(":popover-open");

  test("shows the drawn math below the field while it has focus", async () => {
    const { input, preview, element } = mount({ value: half });
    expect(open(preview())).toBe(false);
    input.focus();
    expect(open(preview())).toBe(true);
    expect(preview().querySelector("[data-bead=fraction]")).not.toBeNull();
    expect(preview().getAttribute("aria-hidden")).toBe("true");
    const gap =
      preview().getBoundingClientRect().top -
      element.getBoundingClientRect().bottom;
    expect(Math.abs(gap)).toBeLessThan(2);
    input.blur();
    expect(open(preview())).toBe(false);
  });

  test("doesn't show for the pointer, or while it's empty", async () => {
    const { input, preview, element } = mount({ value: half });
    await userEvent.hover(element);
    expect(open(preview())).toBe(false);
    input.focus();
    expect(open(preview())).toBe(true);
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}{Backspace}");
    expect(input.value).toEqual([]);
    expect(open(preview())).toBe(false);
    await type("x");
    expect(open(preview())).toBe(true);
  });

  test("Escape puts it away", async () => {
    const { input, preview } = mount({ value: half });
    input.focus();
    await userEvent.keyboard("{Escape}");
    expect(open(preview())).toBe(false);
  });

  const places = (preview: HTMLElement) => ({
    caret: preview.querySelector("[data-caret]"),
    highlight: [...preview.querySelectorAll("[data-highlight]")],
  });

  test("shows no caret, and marks nothing as beside it", async () => {
    const { input, field, preview } = mount({ value: chars("(x)") });
    input.focus();
    field.setSelectionRange(1, 1);
    await expect.poll(() => input.state.selection.head.gap).toBe(1);
    const drawn = places(preview()).caret;
    expect(drawn && getComputedStyle(drawn).visibility).not.toBe("visible");
    expect(preview().querySelector("[data-bamboo-caret-match]")).toBeNull();
  });

  test("the highlight doesn't look like a selection", async () => {
    const { input, field, preview } = mount({ value: half });
    input.focus();
    field.select();
    await expect.poll(() => places(preview()).highlight.length).toBe(1);
    const probe = document.createElement("span");
    probe.style.color = "Highlight";
    preview().append(probe);
    const [drawn] = places(preview()).highlight;
    const { backgroundColor } = getComputedStyle(drawn!);
    expect(backgroundColor).not.toBe(getComputedStyle(probe).color);
    expect(backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(preview().querySelector("[data-in-range]")).toBeNull();
  });

  test("highlights what's selected, also when it opens again", async () => {
    const { input, field, preview } = mount({ value: half });
    input.focus();
    const at = field.value.indexOf("2");
    field.setSelectionRange(at, at + 1);
    const covers = () => {
      const { highlight, caret: drawn } = places(preview());
      if (highlight.length !== 1 || !drawn?.hasAttribute("data-hidden")) {
        return false;
      }
      const box = highlight[0]!.getBoundingClientRect();
      const slot = preview()
        .querySelector("[data-slot=denominator] [data-bead]")!
        .getBoundingClientRect();
      return (
        box.width > 0 &&
        Math.abs(box.left - slot.left) < 2 &&
        Math.abs(box.right - slot.right) < 2 &&
        box.top <= slot.top + 1 &&
        box.bottom >= slot.bottom - 1
      );
    };
    await expect.poll(covers).toBe(true);
    input.blur();
    expect(places(preview()).highlight).toHaveLength(1);
    input.focus();
    await expect.poll(covers).toBe(true);
  });

  test("scrolls to the caret's place when the math is wider than the screen", async () => {
    const { input, field, preview } = mount({
      value: chars("x+".repeat(200)),
    });
    input.focus();
    const inView = () => {
      const at = places(preview()).caret!.getBoundingClientRect().left;
      const { left, right } = preview().getBoundingClientRect();
      return at >= left && at <= right;
    };
    for (const offset of [field.value.length, 0]) {
      field.setSelectionRange(offset, offset);
      await expect.poll(() => input.state.selection.head.gap).toBe(offset);
      expect(inView()).toBe(true);
    }
  });

  test("can be turned off", () => {
    const quiet = textMode("latex", { format: latex(), preview: false });
    const { input, preview } = mount({ modes: [quiet], value: half });
    input.focus();
    expect(open(preview())).toBe(false);
  });
});

describe("the mode's name", () => {
  const nameIn = (element: HTMLElement) =>
    element.querySelector<HTMLElement>("[data-bamboo-mode-name]");

  test("shows at the top of the input, also when it's empty", () => {
    const { input, element, field } = mount({ modes: [tex, math] });
    const name = nameIn(element)!;
    expect(name.innerText).toBe("LaTeX");
    expect(name.getAttribute("aria-hidden")).toBe("true");
    const box = name.getBoundingClientRect();
    const outer = element.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(outer.top);
    expect(box.top - outer.top).toBeLessThan(6);
    // Above the text, which starts below the field's padding.
    const text =
      field.getBoundingClientRect().top +
      parseFloat(getComputedStyle(field).paddingTop);
    expect(box.bottom).toBeLessThanOrEqual(text + 1);
    goTo(input, "math");
    expect(nameIn(element)).toBeNull();
  });
});

test("the field is named, and says what it is", () => {
  const { field, element } = mount({ label: "Answer" });
  expect(field.getAttribute("aria-label")).toBe("Answer");
  expect(field.getAttribute("aria-roledescription")).toBe("LaTeX math input");
  expect(field.getAttribute("aria-description")).toMatch(/for math commands/);
  const focusable = [...element.querySelectorAll("input, textarea")].filter(
    (found) => getComputedStyle(found).display !== "none",
  );
  expect(focusable).toEqual([field]);
  expect(element.closest("[aria-hidden]")).toBeNull();
});

test("a subscript typed after a superscript joins it", async () => {
  const { input } = mount({ modes: [plain] });
  input.focus();
  await type("x_1^2");
  expect(input.value).toEqual([
    ...chars("x"),
    bead(subsup, {}, { sub: chars("1"), sup: chars("2") }),
  ]);
});
