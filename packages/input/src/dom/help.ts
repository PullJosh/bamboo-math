// The default help screen (ADR 0022): a modal dialog inside the input that
// lists its shortcuts and shorthands and has a control for each user
// preference. `helpScreen()` makes it; an input author who outgrows its
// options builds their own screen from `helpSections`.

import { handleKeyPress } from "../handle-key-press.js";
import type { KeyPress } from "../key-press.js";
import {
  effectivePreference,
  preferenceValues,
  resolvePreference,
  type PreferenceName,
} from "../preferences.js";
import {
  keysLabel,
  keysSpoken,
  listShortcuts,
  listShorthands,
} from "../shortcuts.js";
import { withModes } from "../modes.js";
import type { Input } from "./create-input.js";
import { storeFor } from "./preference-stores.js";

/**
 * A `HelpSection` is one part of the help screen, with a heading such as
 * "Editing" and the keyboard shortcuts listed under it. You meet this type when
 * you change which sections the help screen shows, with the `sections` option
 * of {@link helpScreen}, or build a help screen of your own from
 * {@link helpSections}.
 */
export interface HelpSection {
  /** The section's heading, such as "Moving" or "Editing". */
  heading: string;
  /** The lines of the section, in the order they're shown. */
  items: readonly HelpItem[];
}

/**
 * A `HelpItem` is one line of the help screen. It says something the user can
 * do, such as "Undo", and which keys do it. Items are grouped into a
 * {@link HelpSection}. You can write your own to add a line to the help screen,
 * as in the example for {@link helpScreen}.
 */
export interface HelpItem {
  /** What the keys do, such as "Read all". */
  name: string;
  /**
   * The different ways to do it, such as two shortcuts for the same thing. Each
   * has a `label`, which is how the keys are shown ("⌥⇧R"), and `spoken`, which
   * is how a screen reader says them ("Option Shift R").
   *
   * For something typed out in letters, such as `sqrt` for a square root, both
   * are those letters. The list is empty when there's nothing to press.
   */
  keys: readonly { label: string; spoken: string }[];
}

/** The options {@link helpScreen} takes, all of them optional. */
export interface ShowHelpOptions {
  /**
   * The dialog's title.
   *
   * @defaultValue `"Math input help"`
   */
  title?: string;
  /** A paragraph to show under the title. Without it, there's none. */
  intro?: string;
  /**
   * Whether to show menus for the settings users can change for themselves,
   * such as how much a screen reader says. A setting that the input allows only
   * one value for is never shown.
   *
   * @defaultValue `true`
   */
  preferences?: boolean;
  /**
   * Changes which sections are listed. This function receives the usual
   * sections (see {@link helpSections}) and the input, and returns the ones to
   * show. You can remove sections, reorder them, or add your own.
   *
   * @example
   * ```ts
   * import { helpScreen } from "@bamboo-math/input/dom";
   *
   * // Leaves out the shortcuts for screen reader users.
   * const showHelp = helpScreen({
   *   sections: (sections) => sections.filter((s) => s.heading !== "Review"),
   * });
   * ```
   */
  sections?: (sections: HelpSection[], input: Input) => HelpSection[];
}

/**
 * Lists everything a user can do from the keyboard in an input, grouped into
 * sections. The built-in help screen shows this list. Use it to build a help
 * screen of your own that stays up to date with the input's plugins. To only
 * adjust the built-in one, use {@link helpScreen}.
 *
 * Keyboard shortcuts come first, written for the user's device (Cmd on a Mac,
 * Ctrl elsewhere). After them come shorthands, which are words that turn into
 * math when typed, such as `sqrt`. Anything whose plugin gives it no section is
 * under "Other".
 *
 * For a read-only input, the shortcuts and shorthands that edit are left out.
 * That covers all shorthands and the built-in "Editing" and "Structures"
 * sections. If a plugin puts an editing shortcut in some other section, it's
 * still listed, so filter it out yourself when {@link Input.readOnly} is
 * `true`.
 *
 * @param input - The input to describe, as returned by {@link createInput}.
 * @returns The sections, in the order the plugins are listed.
 */
export function helpSections(input: Input): HelpSection[] {
  const sections = new Map<string, HelpItem[]>();
  const add = (section: string | undefined, item: HelpItem) => {
    const heading = section ?? "Other";
    // #248: nothing the user does edits a read-only input.
    if (input.readOnly && editingSections.has(heading)) return;
    let items = sections.get(heading);
    if (!items) sections.set(heading, (items = []));
    items.push(item);
  };
  const options = withModes(input.preferenceOptions, input.modes);
  const listed = input.config.helpOrder.keyHandlers.filter(({ help }) => {
    const name = help?.preference;
    if (name === undefined) return true;
    return resolvePreference(name, options[name]).allowed.length > 1;
  });
  for (const shortcut of listShortcuts(listed, input.platform)) {
    add(shortcut.section, {
      name: shortcut.name,
      keys: shortcut.keys.map((keys) => ({
        label: keysLabel(keys),
        spoken: keysSpoken(keys),
      })),
    });
  }
  const shorthands = input.readOnly ? [] : input.config.helpOrder.shorthands;
  for (const shorthand of listShorthands(shorthands)) {
    add(shorthand.section, {
      name: shorthand.name,
      keys:
        shorthand.typed === undefined
          ? []
          : [{ label: shorthand.typed, spoken: shorthand.typed }],
    });
  }
  return [...sections].map(([heading, items]) => ({ heading, items }));
}

/** The built-in plugins' sections whose shortcuts all edit. */
const editingSections = new Set(["Editing", "Structures"]);

/** How each user preference and its values are named in the dialog. */
const preferenceText: {
  [K in PreferenceName]: { label: string; values: string[] };
} = {
  verbosity: { label: "Verbosity", values: ["Verbose", "Brief", "Superbrief"] },
  arrowMovementStyle: {
    label: "Left and Right",
    values: ["Follow the layout", "Follow reading order"],
  },
  backspaceAndDelete: {
    label: "Backspace and Delete",
    values: ["Delete structures", "Move into structures"],
  },
  upDownToEdges: {
    label: "Up and Down",
    values: ["Stay at the top and bottom", "Go to the start and end"],
  },
  // Each value is one of the input's modes, named by its label.
  editingMode: { label: "Editing mode", values: [] },
};

const preferenceNames = Object.keys(preferenceValues) as PreferenceName[];

/** The open dialog of each input, so that opening help again keeps one. */
const open = new WeakMap<Input, HTMLDialogElement>();

let ids = 0;

// ADR 0018 (preference stores) and ADR 0022 (the help screen).
/**
 * Customizes the help screen of a math input. That's the dialog that opens when
 * the user presses Alt+Shift+H (Option+Shift+H on a Mac) or Ctrl+/. It lists
 * the keyboard shortcuts and lets users change their preferences.
 *
 * Every input already has a help screen, so you only need this to change its
 * title, add an introduction, or choose what it lists. Pass the result to
 * {@link createInput} as `showHelp`. To build a completely different one, start
 * from {@link helpSections}.
 *
 * The dialog is a modal `<dialog>` inside the input's element. The user can
 * close it with its Close button, Escape or the help shortcut, and focus then
 * returns to the input. A preference is saved as soon as the user picks a
 * value.
 *
 * To style it, use the CSS classes that start with `bamboo-help` and the custom
 * properties that start with `--bamboo-help-`.
 *
 * @param options - What to change about the help screen. With no options, you
 *   get the standard one.
 * @returns A function that opens the help screen for the input it's given.
 *
 * @example
 * ```ts
 * import { createInput, helpScreen } from "@bamboo-math/input/dom";
 *
 * createInput("#answer", {
 *   showHelp: helpScreen({
 *     title: "Keyboard help",
 *     intro: "Use these keys to type your answer.",
 *     // Add a section of your own after the usual ones.
 *     sections: (sections) => [
 *       ...sections,
 *       {
 *         heading: "This quiz",
 *         items: [
 *           {
 *             name: "Next question",
 *             keys: [{ label: "Page Down", spoken: "Page Down" }],
 *           },
 *         ],
 *       },
 *     ],
 *   }),
 * });
 * ```
 */
export function helpScreen(
  options: ShowHelpOptions = {},
): (input: Input) => void {
  const {
    title = "Math input help",
    intro,
    preferences = true,
    sections = (defaults) => defaults,
  } = options;
  return (input) => {
    const already = open.get(input);
    if (already?.isConnected) {
      already.querySelector<HTMLElement>(".bamboo-help-close")?.focus();
      return;
    }
    const id = `bamboo-help-${++ids}`;
    const dialog = make("dialog", "bamboo-help");
    // So that destroying the input removes it.
    dialog.setAttribute("data-bamboo-help", "");
    dialog.setAttribute("aria-labelledby", `${id}-title`);
    const titleHeading = make("h2", "bamboo-help-title", title);
    titleHeading.id = `${id}-title`;
    const close = make("button", "bamboo-help-close", "Close");
    close.setAttribute("type", "button");
    dialog.append(titleHeading, close);
    if (intro !== undefined) {
      dialog.append(make("p", "bamboo-help-intro", intro));
    }
    let preferenceSection: HTMLElement | undefined;
    if (preferences) {
      const controls = preferenceNames.flatMap((name) => {
        const control = preferenceControl(input, name, `${id}-${name}`);
        return control ? [control] : [];
      });
      if (controls.length > 0) {
        preferenceSection = make("section", "bamboo-help-preferences");
        preferenceSection.append(
          make("h3", "bamboo-help-heading", "Preferences"),
          ...controls,
        );
        dialog.append(preferenceSection);
      }
    }
    for (const { heading, items } of sections(helpSections(input), input)) {
      const section = helpSection(heading, items);
      // Shortcuts that change preferences, such as cycling verbosity, are
      // listed under the controls.
      if (heading === "Preferences" && preferenceSection) {
        preferenceSection.append(section.querySelector("dl")!);
      } else {
        dialog.append(section);
      }
    }
    /** Removes the dialog, with focus back on the input, once. */
    const closed = () => {
      if (!dialog.isConnected) return;
      if (dialog.open) dialog.close();
      dialog.remove();
      if (open.get(input) === dialog) open.delete(input);
      input.focus();
    };
    close.addEventListener("click", closed);
    // The help key closes it too. Whether a press is the help key is asked
    // of the input's own key handlers.
    dialog.addEventListener("keydown", (event) => {
      if (opensHelp(input, event)) {
        event.preventDefault();
        closed();
      }
    });
    // Escape, and anything else that closes it.
    dialog.addEventListener("close", closed);
    open.set(input, dialog);
    input.element.append(dialog);
    dialog.showModal();
    close.focus();
  };
}

/** Whether a key press, run through the input's key handlers, opens help. */
function opensHelp(input: Input, event: KeyboardEvent): boolean {
  if (event.isComposing) return false;
  const press: KeyPress = {
    key: event.key,
    code: event.code,
    shift: event.shiftKey,
    ctrl: event.ctrlKey,
    alt: event.altKey,
    meta: event.metaKey,
  };
  try {
    const handled = handleKeyPress(input.state, press, input.config, {
      platform: input.platform,
      reading: true,
    });
    return handled?.showHelp === true;
  } catch {
    return false;
  }
}

/**
 * A label and a select for one user preference, offering the values the
 * input allows and showing the one it uses, or nothing when only one value
 * is allowed.
 */
function preferenceControl(
  input: Input,
  name: PreferenceName,
  id: string,
): HTMLElement | undefined {
  const options = withModes(input.preferenceOptions, input.modes);
  const option = options[name] ?? {};
  const choices = resolvePreference(name, option);
  if (choices.allowed.length < 2) return undefined;
  const store = storeFor(name, option);
  const current = effectivePreference(store.get(), choices);
  const text = preferenceText[name];
  const all = preferenceValues[name] as readonly unknown[];
  const row = make("div", "bamboo-help-preference");
  const label = make("label", "bamboo-help-label", text.label);
  label.setAttribute("for", id);
  const select = make("select", "bamboo-help-select");
  select.id = id;
  for (const value of choices.allowed as readonly unknown[]) {
    const item = make(
      "option",
      undefined,
      name === "editingMode"
        ? input.modes.find((mode) => mode.name === value)!.label
        : (text.values[all.indexOf(value)] ?? String(value)),
    );
    item.value = String(value);
    item.selected = value === current;
    select.append(item);
  }
  select.addEventListener("change", () => {
    const value = (choices.allowed as readonly unknown[]).find(
      (allowed) => String(allowed) === select.value,
    );
    (store.set as (value: unknown) => void)(value);
  });
  row.append(label, select);
  return row;
}

/** A section of the dialog: its heading, then each item and its keys. */
function helpSection(heading: string, items: readonly HelpItem[]) {
  const section = make("section", "bamboo-help-section");
  section.append(make("h3", "bamboo-help-heading", heading));
  const list = make("dl", "bamboo-help-list");
  for (const { name, keys } of items) {
    const row = make("div", "bamboo-help-item");
    const ways = make("dd", "bamboo-help-keys");
    keys.forEach(({ label, spoken }, index) => {
      if (index > 0) ways.append(" or ");
      // Shown as symbols, said as names, which screen readers read better.
      const kbd = make("kbd", "bamboo-help-key");
      const shown = make("span", undefined, label);
      shown.setAttribute("aria-hidden", "true");
      const said = make("span", undefined, spoken);
      Object.assign(said.style, visuallyHidden);
      kbd.append(shown, said);
      ways.append(kbd);
    });
    row.append(make("dt", "bamboo-help-name", name), ways);
    list.append(row);
  }
  section.append(list);
  return section;
}

const visuallyHidden = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
};

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
