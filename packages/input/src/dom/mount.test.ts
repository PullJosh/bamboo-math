import { afterEach, describe, expect, test, vi } from "vitest";
import { bead, fraction } from "@bamboo-math/strands";
import {
  createState,
  defaults,
  definePlugin,
  memoryPreferenceStore,
  richMode,
  textMode,
  type PluginMount,
  type Selection,
} from "../index.js";
import { latex } from "@bamboo-math/latex";
import { chars } from "../fixtures/index.js";
import { at, caret } from "../fixtures/scenarios.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import { recordAnnouncements } from "./live-region.test-helper.js";
import "./defaults.css";

// What a plugin that adds something to the page is given (ADR 0044): `mount`,
// and the ways to do on the user's behalf what they'd do with the keyboard.
// Copying and pasting for the user is tested in `clipboard.test.ts`, since the
// test files of one browser share a clipboard.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.restoreAllMocks();
});

function mountInput(options: Partial<CreateInputOptions> = {}) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, { platform: "other", ...options });
  let destroyed = false;
  const destroy = () => {
    if (!destroyed) input.destroy();
    destroyed = true;
  };
  cleanups.push(() => {
    destroy();
    element.remove();
  });
  return { element, input, destroy };
}

const holding = (root: ReturnType<typeof chars>, selection: Selection) => ({
  state: { ...createState(root), selection },
});

describe("a plugin's mount", () => {
  /** A plugin that logs when it's mounted and taken away. */
  function logged(log: string[], name = "logs") {
    return definePlugin(name, (options?: { as: string }) => ({
      mount(input) {
        log.push(`${options?.as ?? name} on ${input.element.tagName}`);
        return () => log.push(`${options?.as ?? name} off`);
      },
    }));
  }

  test("is called once the input is made, and undone when it's destroyed", () => {
    const log: string[] = [];
    const { destroy } = mountInput({ plugins: [defaults(), logged(log)()] });
    expect(log).toEqual(["logs on SPAN"]);
    destroy();
    expect(log).toEqual(["logs on SPAN", "logs off"]);
  });

  test("stays while its plugin does, and changes with its options", () => {
    const log: string[] = [];
    const plugin = logged(log);
    const first = plugin({ as: "first" });
    const { input } = mountInput({ plugins: [defaults(), first] });
    input.plugins = [defaults({ greek: false }), first];
    expect(log).toEqual(["first on SPAN"]);
    input.plugins = [defaults(), plugin({ as: "second" })];
    expect(log.slice(1)).toEqual(["first off", "second on SPAN"]);
    input.plugins = [defaults()];
    expect(log.slice(3)).toEqual(["second off"]);
  });

  test("lasts through text modes, but a mode's own plugin only through its mode", () => {
    const log: string[] = [];
    const store = memoryPreferenceStore("a");
    mountInput({
      plugins: [defaults(), logged(log)()],
      modes: [
        richMode("a", { label: "A", plugins: [logged(log, "own")()] }),
        textMode("latex", { label: "LaTeX", format: latex() }),
      ],
      preferenceOptions: { editingMode: { store } },
    });
    expect(log.splice(0)).toEqual(["logs on SPAN", "own on SPAN"]);
    store.set("latex");
    expect(log.splice(0)).toEqual(["own off"]);
    store.set("a");
    expect(log.splice(0)).toEqual(["own on SPAN"]);
  });

  test("that throws is reported and doesn't stop the input or other plugins", () => {
    const reported = vi
      .spyOn(globalThis, "reportError")
      .mockImplementation(() => {});
    const error = new Error("no");
    const throws: PluginMount = () => {
      throw error;
    };
    const log: string[] = [];
    mountInput({
      plugins: [
        defaults(),
        definePlugin("throws", () => ({ mount: throws }))(),
        logged(log)(),
      ],
    });
    expect(reported).toHaveBeenCalledExactlyOnceWith(error);
    expect(log).toEqual(["logs on SPAN"]);
  });
});

describe("press", () => {
  test("does what the key does, and says whether it did", () => {
    const { input } = mountInput({ value: chars("1") });
    expect(input.press({ key: "/" })).toBe(true);
    expect(input.value).toEqual([
      bead(fraction, {}, { numerator: chars("1"), denominator: [] }),
    ]);
    expect(input.press({ key: "F5" })).toBe(false);
  });

  test.each(["readOnly", "disabled"] as const)(
    "changes nothing in a %s input",
    (option) => {
      const { input } = mountInput({ value: chars("1"), [option]: true });
      expect(input.press({ key: "2" })).toBe(false);
      expect(input.value).toEqual(chars("1"));
    },
  );
});

describe("focus", () => {
  test("reads the contents, unless it's quiet", async () => {
    const { element, input } = mountInput({ value: chars("7") });
    const announcements = recordAnnouncements(element);
    input.focus({ quiet: true });
    expect(await announcements.said()).toEqual([]);
    expect(element.contains(document.activeElement)).toBe(true);
    input.blur();
    input.focus();
    expect(await announcements.said()).toEqual(["7"]);
  });
});

describe("data-bamboo-focused", () => {
  test("is there while focus is in the input, or in a popover in it", () => {
    const focused: boolean[] = [];
    const { element, input, destroy } = mountInput({
      plugins: [
        defaults(),
        definePlugin("sees", () => ({
          semanticStyles: (view) => {
            focused.push(view.focused);
            return [];
          },
        }))(),
      ],
    });
    const has = () => element.hasAttribute("data-bamboo-focused");
    const popover = document.createElement("div");
    popover.popover = "manual";
    popover.tabIndex = -1;
    element.append(popover);
    popover.showPopover();
    expect(has()).toBe(false);
    input.focus();
    expect(has()).toBe(true);
    expect(focused.at(-1)).toBe(true);
    popover.focus();
    expect(document.activeElement).toBe(popover);
    expect(has()).toBe(true);
    expect(focused.at(-1)).toBe(true);
    popover.blur();
    expect(has()).toBe(false);
    expect(focused.at(-1)).toBe(false);
    input.focus();
    input.disabled = true;
    expect(has()).toBe(false);
    input.disabled = false;
    input.focus();
    popover.remove();
    destroy();
    expect(has()).toBe(false);
  });
});

describe("caretBox", () => {
  test("is where the caret is drawn, and nothing in a text mode", () => {
    const store = memoryPreferenceStore("math");
    const { element, input } = mountInput({
      ...holding(chars("12"), caret(0)),
      preferenceOptions: { editingMode: { store } },
    });
    const start = input.caretBox!;
    input.act((tx) => tx.select(at(2)));
    const end = input.caretBox!;
    expect(end.left).toBeGreaterThan(start.left);
    expect(end.height).toBeGreaterThan(0);
    const box = element.getBoundingClientRect();
    expect(start.left).toBeGreaterThanOrEqual(box.left);
    store.set("latex");
    expect(input.caretBox).toBe(undefined);
  });
});
