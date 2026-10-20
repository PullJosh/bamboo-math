import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { defaultReaders, defaultRunReaders } from "../index.js";
import { userEvent } from "vitest/browser";
import {
  bead,
  char,
  defaultKeyHandlers,
  defineInputConfig,
  fraction,
  memoryPreferenceStore,
  type PreferenceOptions,
  type Strand,
} from "../index.js";
import {
  createInput,
  defaultRenderers,
  localStoragePreferenceStore,
  type CreateInputOptions,
} from "./index.js";

// User preferences live in preference stores outside the input (ADR 0018).
// The input reads them for every key press and `act`, and writes the ones a
// transaction changed.

const config = defineInputConfig({
  beadTypes: [char, fraction],
  keyHandlers: defaultKeyHandlers,
  shorthands: [],
});

const half: Strand = [
  bead(
    fraction,
    {},
    {
      numerator: [bead(char, { value: "1" })],
      denominator: [bead(char, { value: "2" })],
    },
  ),
];

const cleanups: (() => void)[] = [];
beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  localStorage.clear();
});

function mount(options: Partial<CreateInputOptions> = {}) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, {
    config,
    renderers: defaultRenderers,
    readers: defaultReaders,
    runReaders: defaultRunReaders,
    ...options,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return input;
}

/** The verbosity an input uses, read in a transaction. */
function verbosityOf(input: ReturnType<typeof mount>) {
  let seen: string | undefined;
  input.act((tx) => {
    seen = tx.preferences.get("verbosity");
  });
  return seen;
}

describe("preference stores", () => {
  test("Backspace follows the preference in the store given", async () => {
    const store = memoryPreferenceStore<"move" | "delete">("delete");
    const input = mount({
      value: half,
      preferenceOptions: { backspaceAndDelete: { store } },
    });
    input.focus();
    await userEvent.keyboard("{Backspace}");
    expect(input.value).toEqual([]);
  });

  test("a change made in a transaction is written to the store", () => {
    const store = memoryPreferenceStore<"verbose" | "brief" | "superbrief">();
    const input = mount({ preferenceOptions: { verbosity: { store } } });
    input.act((tx) => tx.preferences.set("verbosity", "brief"));
    expect(store.get()).toBe("brief");
  });

  test("onPreferenceChange hears each change the input makes, after its store is written", () => {
    const store = memoryPreferenceStore<"verbose" | "brief" | "superbrief">();
    const heard: unknown[] = [];
    const input = mount({
      preferenceOptions: { verbosity: { store } },
      onPreferenceChange: (name, value) =>
        heard.push([name, value, store.get()]),
    });
    input.act((tx) => {
      tx.preferences.set("verbosity", "brief");
      tx.preferences.set("upDownToEdges", true);
    });
    expect(heard).toEqual([
      ["verbosity", "brief", "brief"],
      ["upDownToEdges", true, "brief"],
    ]);
  });

  test("a change made to the store outside the input reaches it", () => {
    const store = memoryPreferenceStore<"verbose" | "brief" | "superbrief">();
    const input = mount({ preferenceOptions: { verbosity: { store } } });
    store.set("superbrief");
    expect(verbosityOf(input)).toBe("superbrief");
  });

  test("the starting value and allowed values are the input author's", () => {
    const input = mount({
      preferenceOptions: {
        verbosity: { start: "brief", allowed: ["brief", "superbrief"] },
      },
    });
    let allowed: readonly string[] = [];
    input.act((tx) => {
      allowed = tx.preferences.allowed("verbosity");
    });
    expect(verbosityOf(input)).toBe("brief");
    expect(allowed).toEqual(["brief", "superbrief"]);
    expect(() =>
      input.act((tx) => tx.preferences.set("verbosity", "verbose")),
    ).toThrow(/"verbose".*verbosity/);
  });

  test("an input that doesn't allow the stored value uses its starting value, and doesn't overwrite it", async () => {
    const store = memoryPreferenceStore<"move" | "delete">("delete");
    const input = mount({
      value: half,
      preferenceOptions: { backspaceAndDelete: { store, allowed: ["move"] } },
    });
    input.focus();
    await userEvent.keyboard("{Backspace}");
    expect(input.value).toEqual(half);
    expect(store.get()).toBe("delete");
  });

  test("setting the preference options takes effect at once", () => {
    const input = mount();
    const options: PreferenceOptions = { verbosity: { start: "superbrief" } };
    input.preferenceOptions = options;
    expect(input.preferenceOptions).toBe(options);
    expect(verbosityOf(input)).toBe("superbrief");
  });
});

describe("the shipped localStorage store", () => {
  test("is used when no store is given, so two inputs share it", () => {
    const first = mount();
    const second = mount();
    first.act((tx) => tx.preferences.set("verbosity", "brief"));
    expect(verbosityOf(second)).toBe("brief");
    expect(localStoragePreferenceStore("math-input:verbosity").get()).toBe(
      "brief",
    );
  });

  test("tells its watchers about a change in this tab, from any store with the same key", () => {
    const watched = localStoragePreferenceStore<string>("test-key");
    const listener = vi.fn();
    const stop = watched.subscribe(listener);
    localStoragePreferenceStore<string>("test-key").set("brief");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(watched.get()).toBe("brief");
    stop();
    watched.set("verbose");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test("tells its watchers about a change in another tab, which inputs then use", async () => {
    const input = mount();
    const store = localStoragePreferenceStore<string>("math-input:verbosity");
    const changed = new Promise<void>((resolve) => {
      const stop = store.subscribe(() => {
        stop();
        resolve();
      });
    });
    // A same-origin frame is another browsing context, as another tab is.
    const frame = document.createElement("iframe");
    document.body.append(frame);
    cleanups.push(() => frame.remove());
    frame.contentWindow!.localStorage.setItem(
      "math-input:verbosity",
      JSON.stringify("superbrief"),
    );
    await changed;
    expect(verbosityOf(input)).toBe("superbrief");
  });

  test("reads a value that isn't JSON as nothing stored", () => {
    localStorage.setItem("math-input:verbosity", "{not json");
    expect(localStoragePreferenceStore("math-input:verbosity").get()).toBe(
      undefined,
    );
    expect(verbosityOf(mount())).toBe("verbose");
  });
});

describe("platform", () => {
  test("decides what Mod means", async () => {
    const input = mount({ value: half, platform: "mac" });
    input.focus();
    await userEvent.keyboard("{Control>}a{/Control}");
    expect(input.state.selection.anchor).toEqual(input.state.selection.head);
    input.platform = "other";
    expect(input.platform).toBe("other");
    await userEvent.keyboard("{Control>}a{/Control}");
    expect(input.state.selection.anchor).not.toEqual(
      input.state.selection.head,
    );
  });
});
