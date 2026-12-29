import { afterEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { nemeth } from "@bamboo-math/nemeth";
import {
  bead,
  chars,
  fraction,
  subsup,
  type Strand,
} from "@bamboo-math/strands";
import { ueb } from "@bamboo-math/ueb";
import { richMode, textMode } from "../index.js";
import { recordAnnouncements } from "./live-region.test-helper.js";
import { createInput, helpSections, type Input } from "./index.js";
import "./defaults.css";

// A text mode whose format has two spellings (ADR 0043). What the user types
// in either is shown in the one the format writes.

const braille = textMode("nemeth", { label: "Nemeth", format: nemeth() });
const english = textMode("ueb", { label: "UEB", format: ueb() });
const squared: Strand = [...chars("x"), bead(subsup, {}, { sup: chars("2") })];

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function mount(value: Strand = []): {
  input: Input;
  element: HTMLElement;
  field: HTMLInputElement;
} {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, {
    modes: [braille, english, richMode("math")],
    platform: "other",
    value,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  const field = element.querySelector<HTMLInputElement>("[data-bamboo-text]")!;
  return { input, element, field };
}

/**
 * Records what's copied. No real copy is made, since tests in other files use
 * the computer's one clipboard at the same time: `clipboard.test.ts` has that.
 */
function copies(field: HTMLElement): Record<string, string>[] {
  const all: Record<string, string>[] = [];
  vi.spyOn(document, "execCommand").mockImplementation(() => {
    const data = new DataTransfer();
    const event = new ClipboardEvent("copy", { cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    field.dispatchEvent(event);
    all.push(Object.fromEntries(data.types.map((t) => [t, data.getData(t)])));
    return true;
  });
  return all;
}

const copyAscii = "{Alt>}{Shift>}{o}{/Shift}{/Alt}";

describe("typing", () => {
  test("Braille ASCII shows as braille, with the caret where it was", async () => {
    const { input, field } = mount();
    input.focus();
    await userEvent.keyboard("?1/2#");
    expect(field.value).toBe("⠹⠂⠌⠆⠼");
    expect(input.value).toEqual([
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
    ]);
    field.setSelectionRange(2, 2);
    await userEvent.keyboard("3");
    expect(field.value).toBe("⠹⠂⠒⠌⠆⠼");
    expect(field.selectionStart).toBe(3);
  });

  test("undo brings back the braille", async () => {
    const { input, field } = mount(squared);
    input.focus();
    await userEvent.keyboard("+");
    expect(field.value).toBe("⠭⠘⠆⠬");
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(field.value).toBe("⠭⠘⠆");
    expect(input.value).toEqual(squared);
  });

  test.each(["⠭⠘⠆", "x^2"])("pasting %s", (text) => {
    const { input, field } = mount();
    input.focus();
    const data = new DataTransfer();
    data.setData("text/plain", text);
    const event = new ClipboardEvent("paste", { cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    field.dispatchEvent(event);
    expect(field.value).toBe("⠭⠘⠆");
    expect(input.value).toEqual(squared);
  });
});

test("going to another code writes the same math in it", async () => {
  const { input, field } = mount([...squared, ...chars("+asinx")]);
  expect(field.value).toBe("⠭⠘⠆⠐⠬⠁⠎⠊⠝⠀⠭");
  input.act((tx) => tx.preferences.set("editingMode", "ueb"));
  expect(field.value).toBe("⠭⠔⠼⠃⠐⠖⠁⠀⠎⠊⠝⠀⠭");
  input.focus();
  await userEvent.keyboard('"7#a');
  expect(input.value).toEqual([...squared, ...chars("+asinx=1")]);
  input.act((tx) => tx.preferences.set("editingMode", "nemeth"));
  expect(field.value).toBe("⠭⠘⠆⠐⠬⠁⠎⠊⠝⠀⠭⠀⠨⠅⠀⠼⠂");
});

describe("copying as Braille ASCII", () => {
  test("copies all of the text, and says so", async () => {
    const { input, element, field } = mount(squared);
    const copied = copies(field);
    input.focus();
    const heard = recordAnnouncements(element);
    field.setSelectionRange(1, 1);
    await userEvent.keyboard(copyAscii);
    expect(copied).toEqual([{ "text/plain": "x^2" }]);
    expect(await heard.last()).toBe("copied as Braille ASCII");
    expect([field.selectionStart, field.selectionEnd]).toEqual([1, 1]);
    expect(field.value).toBe("⠭⠘⠆");
  });

  test("copies only what's selected", async () => {
    const { input, field } = mount(squared);
    const copied = copies(field);
    input.focus();
    field.setSelectionRange(1, 3);
    await userEvent.keyboard(copyAscii);
    expect(copied).toEqual([{ "text/plain": "^2" }]);
    expect([field.selectionStart, field.selectionEnd]).toEqual([1, 3]);
  });

  test("says so when the browser won't copy", async () => {
    const { input, element } = mount(squared);
    vi.spyOn(document, "execCommand").mockReturnValue(false);
    input.focus();
    const heard = recordAnnouncements(element);
    await userEvent.keyboard(copyAscii);
    expect(await heard.last()).toBe("couldn't copy as Braille ASCII");
  });

  test("is in help only where there's another spelling", () => {
    const { input } = mount();
    const names = () =>
      helpSections(input).flatMap(({ items }) => items.map(({ name }) => name));
    expect(names()).toContain("Copy as Braille ASCII");
    input.act((tx) => tx.preferences.set("editingMode", "math"));
    expect(names()).not.toContain("Copy as Braille ASCII");
  });
});
