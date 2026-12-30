// What's in the menu unless the input author says otherwise. Every item here
// must have another way to it, for those who can't open the menu: read
// `AGENTS.md` before adding one.

import type { Input } from "@bamboo-math/input/dom";
import { keysSpoken, sameKeys, type Keys } from "./keys.js";
import type { MenuGroup, MenuItem } from "./types.js";

const undo = "Mod+z";
const redo = { key: "Ctrl+y", mac: "Mod+Shift+z" };
const cut = "Mod+x";
const copy = "Mod+c";
const copyAs = "Alt+Shift+KeyO";
const paste = "Mod+v";
const selectAll = "Mod+a";
const nextMode = "Alt+Shift+KeyF";
const help = "Alt+Shift+KeyH";

/** The default groups for an input as it is now, only those with items. */
export function defaultGroups(input: Input): MenuGroup[] {
  const groups: MenuGroup[] = [
    { name: "history", items: historyItems(input) },
    { name: "clipboard", items: clipboardItems(input) },
    {
      name: "editing-modes",
      label: "Edit as",
      // From one mode to the next.
      keys: nextMode,
      items: modeItems(input),
    },
    { name: "help", items: helpItems(input) },
  ];
  return groups.filter(({ items }) => items.length > 0);
}

/** Whether one of the input's key handlers listens for some keys. */
function listensFor(input: Input, keys: Keys): boolean {
  return input.config.keyHandlers.some((handler) =>
    handler.keys?.some((entry) => sameKeys(entry, keys, input.platform)),
  );
}

function historyItems(input: Input): MenuItem[] {
  const { history } = input.state;
  const step = (
    name: "undo" | "redo",
    label: string,
    keys: Keys,
  ): MenuItem => ({
    name,
    label,
    keys,
    disabled: input.readOnly || history[name].length === 0,
  });
  return [step("undo", "Undo", undo), step("redo", "Redo", redo)].filter(
    ({ keys }) => listensFor(input, keys!),
  );
}

function clipboardItems(input: Input): MenuItem[] {
  const { editingMode: mode, readOnly } = input;
  const inText = mode.kind === "text";
  // In a text mode these are the text field's own keys.
  const works = (keys: Keys) => inText || listensFor(input, keys);
  // A text mode's selection can be of text that's no beads, so it isn't asked.
  const nothing = !inText && !hasSelection(input);
  const items: (MenuItem | false)[] = [
    works(cut) && {
      name: "cut",
      label: "Cut",
      keys: cut,
      disabled: readOnly || nothing,
      run: () => void input.cut(),
    },
    works(copy) && {
      name: "copy",
      label: "Copy",
      keys: copy,
      disabled: nothing,
      run: () => void input.copy(),
    },
    // Such as "Copy as Braille ASCII".
    mode.kind === "text" &&
      mode.format.otherSpelling !== undefined &&
      listensFor(input, copyAs) && {
        name: "copy-as",
        label: `Copy as ${mode.format.otherSpelling.name}`,
        keys: copyAs,
        disabled: false,
      },
    works(paste) && {
      name: "paste",
      label: "Paste",
      keys: paste,
      // Where the browser never lets a page paste, the keys beside it do.
      disabled: readOnly || !canPaste(),
      run: () => void pasteOrSay(input),
    },
    works(selectAll) && {
      name: "select-all",
      label: "Select all",
      keys: selectAll,
      disabled: input.value.length === 0,
      run: () => {
        // A text mode leaves the key to the browser.
        if (!input.press({ key: "a", ...mod(input) })) {
          document.execCommand("selectAll");
        }
      },
    },
  ];
  return items.filter((item) => item !== false);
}

const mod = ({ platform }: Input) =>
  platform === "mac" ? { meta: true } : { ctrl: true };

function hasSelection({ state }: Input): boolean {
  const { anchor, head } = state.selection;
  return JSON.stringify(anchor) !== JSON.stringify(head);
}

async function pasteOrSay(input: Input): Promise<void> {
  if (await input.paste()) return;
  const keys = keysSpoken(paste, input.platform);
  input.act((tx) => tx.announce(`couldn't paste, press ${keys} instead`));
}

let pasting: PermissionStatus | undefined;

/** Whether the browser may let the page read the clipboard. */
function canPaste(): boolean {
  return navigator.clipboard !== undefined && pasting?.state !== "denied";
}

/** Finds out whether the user has refused the page the clipboard. */
export async function watchPasting(): Promise<void> {
  try {
    pasting ??= await navigator.permissions.query({
      name: "clipboard-read" as PermissionName,
    });
  } catch {
    // Only Chromium has the permission. The others ask at each paste.
  }
}

function modeItems(input: Input): MenuItem[] {
  const allowed = input.preferenceOptions.editingMode?.allowed;
  const modes = input.modes.filter(
    ({ name }) => !allowed || allowed.includes(name),
  );
  // The keys go from one to the next, so they're the group's and not any one
  // item's. The help screen says what they do, and has a choice of mode too.
  if (modes.length < 2 || !listensFor(input, nextMode)) return [];
  return modes.map(({ name, label }) => ({
    name,
    label,
    checked: name === input.editingMode.name,
    radio: true,
    run: () => input.act((tx) => tx.preferences.set("editingMode", name)),
  }));
}

function helpItems(input: Input): MenuItem[] {
  if (!listensFor(input, help)) return [];
  return [{ name: "help", label: "Help and shortcuts", keys: help }];
}
