import { describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { defaults } from "@bamboo-math/input";
import { contextMenu, openContextMenu } from "../src/index.js";
import {
  itemNamed,
  itemNames,
  menuIn,
  setUp,
  settled,
  type Setup,
} from "./helpers.js";

// The package's first rule (AGENTS.md): whatever the menu has by default can be
// done without it. Each default item is chosen in one input, and done its other
// way in another, and both must end up the same.

const modKey = "{Control>}";
const release = "{/Control}";

interface OtherWay {
  item: string;
  setup: Setup;
  /** What the user does first, in both inputs. */
  first?: string;
  /** The keys that do it without the menu. */
  keys: string;
}

const otherWays: OtherWay[] = [
  { item: "undo", setup: {}, first: "3", keys: `${modKey}z${release}` },
  {
    item: "redo",
    setup: {},
    first: `3${modKey}z${release}`,
    keys: `${modKey}y${release}`,
  },
  { item: "cut", setup: { selected: [0, 1] }, keys: `${modKey}x${release}` },
  { item: "copy", setup: { selected: [0, 1] }, keys: `${modKey}c${release}` },
  { item: "select-all", setup: {}, keys: `${modKey}a${release}` },
  {
    item: "copy-as",
    setup: { mode: "nemeth" },
    keys: "{Alt>}{Shift>}{o}{/Shift}{/Alt}",
  },
  { item: "help", setup: {}, keys: "{Alt>}{Shift>}{h}{/Shift}{/Alt}" },
  // From each mode, the next one. The rest are the same key again.
  ...["plain-text", "latex", "nemeth", "ueb", "math"].map(
    (item, index, all) => ({
      item,
      setup: { mode: all.at(index - 1)! },
      keys: "{Alt>}{Shift>}{f}{/Shift}{/Alt}",
    }),
  ),
];

/** Everything the user could tell apart after doing something. */
async function outcome({ setup, first }: OtherWay, act: () => Promise<void>) {
  const { element, input, said } = setUp(setup);
  // Browsers on a Mac have no Ctrl+C, so the events stand for the clipboard.
  const clipboard: string[] = [];
  const record = (event: ClipboardEvent) =>
    clipboard.push(
      `${event.type}: ${event.clipboardData!.getData("text/plain")}`,
    );
  element.addEventListener("copy", record);
  element.addEventListener("cut", record);
  if (first) await userEvent.keyboard(first);
  await settled();
  said.length = 0;
  current = input;
  await act();
  await settled();
  const result = {
    value: input.value,
    selection: input.state.selection,
    mode: input.editingMode.name,
    help: element.querySelector("dialog") !== null,
    focused: element.contains(document.activeElement),
    clipboard: [...clipboard],
    said: [...said],
  };
  input.destroy();
  element.remove();
  return result;
}
let current: ReturnType<typeof setUp>["input"];

describe("a default item does what its other way does", () => {
  test.each(otherWays)("$item", async (way) => {
    const fromMenu = await outcome(way, async () => {
      openContextMenu(current);
      expect(itemNamed(way.item).ariaDisabled).not.toBe("true");
      await userEvent.click(itemNamed(way.item));
    });
    const fromKeys = await outcome(way, async () => {
      if (way.item === "copy") await userEvent.copy();
      else if (way.item === "cut") await userEvent.cut();
      else await userEvent.keyboard(way.keys);
    });
    expect(fromMenu).toEqual(fromKeys);
  });

  test("paste", async () => {
    const { input } = setUp({ selected: [0, 1] });
    await userEvent.copy();
    input.press({ key: "End" });
    await userEvent.paste();
    const pasted = input.value;
    input.press({ key: "z", ctrl: true });
    vi.spyOn(navigator.clipboard, "readText").mockResolvedValue("1");
    openContextMenu(input);
    await userEvent.click(itemNamed("paste"));
    await expect.poll(() => input.value).toEqual(pasted);
  });

  test("and every default item is tested", () => {
    const tested = new Set([...otherWays.map(({ item }) => item), "paste"]);
    for (const mode of ["math", "latex", "nemeth"]) {
      const { input } = setUp({ mode });
      openContextMenu(input);
      expect(itemNames().filter((name) => !tested.has(name!))).toEqual([]);
      expect(itemNames().length).toBeGreaterThan(5);
      input.destroy();
    }
  });
});

describe("the default items", () => {
  test("are only those the input has another way to", () => {
    const { input } = setUp({
      options: {
        plugins: [
          defaults({ editing: false, screenReader: false }),
          contextMenu(),
        ],
      },
    });
    expect(openContextMenu(input)).toBe(false);
    expect(menuIn()).toBe(null);
  });

  test.each<[string, Setup, string[]]>([
    ["at a caret", {}, ["undo", "redo", "cut", "copy"]],
    [
      "in a read-only input",
      { selected: [0, 1], options: { readOnly: true } },
      ["undo", "redo", "cut", "paste"],
    ],
    [
      "in an empty input",
      { text: "" },
      ["undo", "redo", "cut", "copy", "select-all"],
    ],
  ])("that do nothing %s are disabled", (_name, setup, expected) => {
    const { input } = setUp(setup);
    openContextMenu(input);
    const disabled = itemNames().filter(
      (name) => itemNamed(name!).ariaDisabled === "true",
    );
    expect(disabled).toEqual(expected);
  });

  test("have only the editing modes the user may choose", () => {
    const { input } = setUp({
      options: {
        preferenceOptions: { editingMode: { allowed: ["math", "latex"] } },
      },
    });
    openContextMenu(input);
    const modes = document.querySelectorAll(
      "[data-group=editing-modes] [data-item]",
    );
    expect(
      [...modes].map((item) => [item.textContent, item.ariaChecked]),
    ).toEqual([
      ["Math", "true"],
      ["LaTeX", "false"],
    ]);
  });

  test("a refused paste says which keys to press instead", async () => {
    const { input, said } = setUp();
    vi.spyOn(navigator.clipboard, "readText").mockRejectedValue(
      new Error("no"),
    );
    openContextMenu(input);
    await userEvent.click(itemNamed("paste"));
    await expect
      .poll(() => said.at(-1))
      .toBe("couldn't paste, press Control V instead");
  });
});
