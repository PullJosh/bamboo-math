// The default help screen (ADR 0022): a modal dialog inside the input that
// lists its shortcuts and shorthands and has a control for each user
// preference. Built only from public functions, so an input author who
// outgrows `defineShowHelp` can copy it.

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
  preferencesSection,
} from "../shortcuts.js";
import type { Input } from "./create-input.js";
import { storeFor } from "./preference-stores.js";

/**
 * AI-GENERATED DESCRIPTION: One section of a help screen: a heading and the
 * items listed under it. {@link helpSections} makes the default ones.
 */
export interface HelpSection {
  /**
   * AI-GENERATED DESCRIPTION: The section's heading, such as "Moving" or
   * "Editing".
   */
  heading: string;
  /** AI-GENERATED DESCRIPTION: The items listed in the section, in order. */
  items: readonly HelpItem[];
}

/**
 * AI-GENERATED DESCRIPTION: One line of a help section: something the user
 * can do, and the keys that do it.
 */
export interface HelpItem {
  /** AI-GENERATED DESCRIPTION: What the item does, such as "Read all". */
  name: string;
  /**
   * AI-GENERATED DESCRIPTION: Each way to do it, as `label`, the keys as
   * shown ("⌥⇧R"), and `spoken`, the keys as a screen reader says them
   * ("Option Shift R"). For a shorthand, both are the letters to type. Empty
   * when there's nothing to press, such as for a shorthand with no typed
   * form.
   */
  keys: readonly { label: string; spoken: string }[];
}

/**
 * AI-GENERATED DESCRIPTION: The options {@link defineShowHelp} takes, all of
 * them optional.
 */
export interface ShowHelpOptions {
  /**
   * AI-GENERATED DESCRIPTION: The dialog's title.
   *
   * @defaultValue `"Math input help"`
   */
  title?: string;
  /** AI-GENERATED DESCRIPTION: A paragraph shown under the title. */
  intro?: string;
  /**
   * AI-GENERATED DESCRIPTION: Whether to show a control for each user
   * preference the user can change.
   *
   * @defaultValue `true`
   */
  preferences?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Chooses the sections to list. It's given the
   * default sections from {@link helpSections} and the input, and can add to
   * them, filter them or replace them.
   *
   * @example
   * ```ts
   * import { defineShowHelp } from "@math-libraries/input/dom";
   *
   * const showHelp = defineShowHelp({
   *   sections: (sections) => sections.filter((s) => s.heading !== "Review"),
   * });
   * ```
   */
  sections?: (sections: HelpSection[], input: Input) => HelpSection[];
}

/**
 * AI-GENERATED DESCRIPTION: The sections the default help screen lists for an
 * input, with keys written for its platform.
 *
 * Shortcuts come first, grouped by their section in the config's help order
 * (see `InputConfig.helpOrder`), followed by shorthands. A shortcut or
 * shorthand with no section is listed under "Other".
 */
export function helpSections(input: Input): HelpSection[] {
  const sections = new Map<string, HelpItem[]>();
  const add = (section: string | undefined, item: HelpItem) => {
    const heading = section ?? "Other";
    let items = sections.get(heading);
    if (!items) sections.set(heading, (items = []));
    items.push(item);
  };
  for (const shortcut of listShortcuts(
    input.config.helpOrder.keyHandlers,
    input.platform,
  )) {
    add(shortcut.section, {
      name: shortcut.name,
      keys: shortcut.keys.map((keys) => ({
        label: keysLabel(keys),
        spoken: keysSpoken(keys),
      })),
    });
  }
  for (const shorthand of listShorthands(input.config.helpOrder.shorthands)) {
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
    values: ["Move into structures", "Delete structures"],
  },
  upDownToEdges: {
    label: "Up and Down",
    values: ["Stay at the top and bottom", "Go to the start and end"],
  },
};

const preferenceNames = Object.keys(preferenceValues) as PreferenceName[];

/** The open dialog of each input, so that opening help again keeps one. */
const open = new WeakMap<Input, HTMLDialogElement>();

let ids = 0;

// ADR 0018 (preference stores) and ADR 0022 (the help screen).
/**
 * AI-GENERATED DESCRIPTION: Makes a help screen to pass as
 * {@link CreateInputOptions.showHelp}, with its own wording and sections.
 *
 * The help screen is a modal `<dialog>` added inside the input's element. It
 * lists the sections, and has a `<select>` for each user preference with
 * more than one allowed value, which writes to the preference store as soon
 * as it changes. The Close button has focus when the dialog opens. Close,
 * Escape and the help key each remove the dialog and put focus back on the
 * input. Opening help while it's already open moves focus to Close.
 *
 * Style it with the `math-input-help…` classes and the
 * `--math-input-help-*` custom properties.
 *
 * @example
 * ```ts
 * import { createInput, defineShowHelp } from "@math-libraries/input/dom";
 *
 * createInput("#answer", {
 *   showHelp: defineShowHelp({ title: "Keyboard help", preferences: false }),
 * });
 * ```
 */
export function defineShowHelp(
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
      already.querySelector<HTMLElement>(".math-input-help-close")?.focus();
      return;
    }
    const id = `math-input-help-${++ids}`;
    const dialog = make("dialog", "math-input-help");
    // So that destroying the input removes it.
    dialog.setAttribute("data-math-input-help", "");
    dialog.setAttribute("aria-labelledby", `${id}-title`);
    const titleHeading = make("h2", "math-input-help-title", title);
    titleHeading.id = `${id}-title`;
    const close = make("button", "math-input-help-close", "Close");
    close.setAttribute("type", "button");
    dialog.append(titleHeading, close);
    if (intro !== undefined) {
      dialog.append(make("p", "math-input-help-intro", intro));
    }
    let preferenceSection: HTMLElement | undefined;
    if (preferences) {
      const controls = preferenceNames.flatMap((name) => {
        const control = preferenceControl(input, name, `${id}-${name}`);
        return control ? [control] : [];
      });
      if (controls.length > 0) {
        preferenceSection = make("section", "math-input-help-preferences");
        preferenceSection.append(
          make("h3", "math-input-help-heading", preferencesSection),
          ...controls,
        );
        dialog.append(preferenceSection);
      }
    }
    for (const { heading, items } of sections(helpSections(input), input)) {
      const section = helpSection(heading, items);
      // Shortcuts that change preferences, such as cycling verbosity, are
      // listed under the controls.
      if (heading === preferencesSection && preferenceSection) {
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

/**
 * AI-GENERATED DESCRIPTION: The help screen inputs use unless given another:
 * {@link defineShowHelp} with every option left at its default.
 */
export const defaultShowHelp = defineShowHelp();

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
  const option = input.preferenceOptions[name] ?? {};
  const choices = resolvePreference(name, option);
  if (choices.allowed.length < 2) return undefined;
  const store = storeFor(name, option);
  const current = effectivePreference(store.get(), choices);
  const text = preferenceText[name];
  const all = preferenceValues[name] as readonly unknown[];
  const row = make("div", "math-input-help-preference");
  const label = make("label", "math-input-help-label", text.label);
  label.setAttribute("for", id);
  const select = make("select", "math-input-help-select");
  select.id = id;
  for (const value of choices.allowed as readonly unknown[]) {
    const item = make(
      "option",
      undefined,
      text.values[all.indexOf(value)] ?? String(value),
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
  const section = make("section", "math-input-help-section");
  section.append(make("h3", "math-input-help-heading", heading));
  const list = make("dl", "math-input-help-list");
  for (const { name, keys } of items) {
    const row = make("div", "math-input-help-item");
    const ways = make("dd", "math-input-help-keys");
    keys.forEach(({ label, spoken }, index) => {
      if (index > 0) ways.append(" or ");
      // Shown as symbols, said as names, which screen readers read better.
      const kbd = make("kbd", "math-input-help-key");
      const shown = make("span", undefined, label);
      shown.setAttribute("aria-hidden", "true");
      const said = make("span", undefined, spoken);
      Object.assign(said.style, visuallyHidden);
      kbd.append(shown, said);
      ways.append(kbd);
    });
    row.append(make("dt", "math-input-help-name", name), ways);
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
