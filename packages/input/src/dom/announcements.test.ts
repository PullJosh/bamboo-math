import { afterEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { memoryPreferenceStore } from "../index.js";
import { bead, fraction } from "@math-libraries/strands";
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import {
  liveRegionOf,
  recordAnnouncements,
  settled,
} from "./live-region.test-helper.js";
import "./defaults.css";

// How announcements reach screen readers: the live region inside each input
// (ADR 0021), or the `announce` option in its place.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** A text field, then an element with an input mounted in it. */
function mount(options: Partial<CreateInputOptions> = {}) {
  const field = document.createElement("input");
  field.ariaLabel = "field";
  const element = document.createElement("span");
  document.body.append(field, element);
  const input = createInput(element, options);
  cleanups.push(() => {
    input.destroy();
    field.remove();
    element.remove();
  });
  const textarea = element.querySelector("textarea")!;
  return { field, element, textarea, input };
}

describe("the live region", () => {
  test("each input has its own assertive live region, empty, beside the hidden textarea", () => {
    const one = mount();
    const two = mount();
    const region = liveRegionOf(one.element);
    expect(region).not.toBe(liveRegionOf(two.element));
    expect(region.getAttribute("aria-live")).toBe("assertive");
    expect(region.getAttribute("aria-atomic")).toBe("true");
    expect(region.textContent).toBe("");
    expect(region.previousElementSibling).toBe(one.textarea);
  });

  test("destroy removes it", () => {
    const { element, input } = mount({ value: chars("x") });
    input.destroy();
    expect(element.querySelector("[aria-live]")).toBeNull();
    expect(element.childNodes).toHaveLength(0);
  });
});

describe("sending", () => {
  // When every package's tests run at once on a busy machine, Chromium
  // sometimes detaches the test's frame during the key press ("Frame was
  // detached"), which is Vitest's frame handling, not the input; the test
  // passes alone and when retried.
  test(
    "a key press's announcement goes to the region",
    { retry: 2 },
    async () => {
      const { element, input } = mount({ value: chars("xy") });
      input.focus();
      const recorder = recordAnnouncements(element);
      await userEvent.keyboard("{ArrowLeft}");
      expect(await recorder.last()).toBe("y");
    },
  );

  test("a repeated message still changes the region", async () => {
    const { element, input } = mount();
    const region = liveRegionOf(element);
    const recorder = recordAnnouncements(element);
    input.act((tx) => tx.announce("same"));
    await settled();
    const first = region.textContent;
    input.act((tx) => tx.announce("same"));
    await settled();
    expect(region.textContent).not.toBe(first);
    expect(await recorder.said()).toEqual(["same", "same"]);
  });

  test("only the latest message of a burst is sent", async () => {
    const { element, input } = mount();
    const recorder = recordAnnouncements(element);
    input.act((tx) => tx.announce("one"));
    input.act((tx) => tx.announce("two"));
    input.act((tx) => tx.announce("three"));
    expect(await recorder.said()).toEqual(["three"]);
  });
});

describe("the announce option", () => {
  test("takes each announcement's text, and no region is created", async () => {
    const announce = vi.fn();
    const { element, input } = mount({ value: chars("xy"), announce });
    expect(element.querySelector("[aria-live]")).toBeNull();
    input.focus();
    await settled();
    await userEvent.keyboard("{ArrowLeft}");
    await settled();
    input.act((tx) => tx.announce("y"));
    await settled();
    expect(announce.mock.calls).toEqual([["x y"], ["y"], ["y"]]);
  });

  test("only the latest message of a burst reaches it", async () => {
    const announce = vi.fn();
    const { input } = mount({ announce });
    input.act((tx) => tx.announce("one"));
    input.act((tx) => tx.announce("two"));
    await settled();
    expect(announce.mock.calls).toEqual([["two"]]);
  });
});

describe("focus", () => {
  test("gaining focus announces the whole expression, never the caret position", async () => {
    const value = [
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("x") }),
      ...chars("+2"),
    ];
    const { element, input } = mount({ value });
    const recorder = recordAnnouncements(element);
    input.focus();
    expect(await recorder.said()).toEqual([
      "StartFraction 1 Over x EndFraction plus 2",
    ]);
  });

  test("an empty input is blank", async () => {
    const { element, input } = mount();
    const recorder = recordAnnouncements(element);
    input.focus();
    expect(await recorder.said()).toEqual(["blank"]);
  });

  test("the expression is read at the verbosity preference", async () => {
    const value = [
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("x") }),
    ];
    const { element, input } = mount({
      value,
      preferenceOptions: {
        verbosity: { store: memoryPreferenceStore("superbrief") },
      },
    });
    const recorder = recordAnnouncements(element);
    input.focus();
    expect(await recorder.said()).toEqual(["Frac 1 Over x EndFrac"]);
  });

  test("the region is emptied when focus leaves, and a message still waiting is dropped", async () => {
    const { element, input, field, textarea } = mount({ value: chars("xy") });
    input.focus();
    await settled();
    await userEvent.keyboard("{ArrowLeft}");
    await settled();
    const region = liveRegionOf(element);
    expect(region.textContent).not.toBe("");
    const recorder = recordAnnouncements(element);
    // Pressed and left in one task, before the message goes out.
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", cancelable: true }),
    );
    field.focus();
    expect(region.textContent).toBe("");
    expect(await recorder.said()).toEqual([]);
    expect(region.textContent).toBe("");
  });

  test("the region is emptied when focus enters, after input.act announced while unfocused", async () => {
    const { element, input } = mount({ value: chars("x") });
    const region = liveRegionOf(element);
    input.act((tx) => tx.announce("from a button"));
    await settled();
    expect(region.textContent).toContain("from a button");
    input.focus();
    expect(region.textContent).toBe("");
    // Then the focus message, which replaces nothing old.
    await settled();
    expect(region.textContent).not.toContain("from a button");
  });
});
