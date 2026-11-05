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

/** A section of a help screen: a heading and what it lists. */
export interface HelpSection {
  heading: string;
  items: readonly HelpItem[];
}

/** One thing a help section lists: what it does, and how to do it. */
export interface HelpItem {
  /** What it does: "Read all". */
  name: string;
  /**
   * Each way to do it: keys shown as `label` ("⌥⇧R") and said as `spoken`
   * ("Option Shift R"), or a shorthand's letters.
   */
  keys: readonly { label: string; spoken: string }[];
}

/** What `defineShowHelp` takes. Every option has a default. */
export interface ShowHelpOptions {
  /** The dialog's title. "Math input help" by default. */
  title?: string;
  /** A paragraph under the title. */
  intro?: string;
  /** Whether to show the user preference controls. `true` by default. */
  preferences?: boolean;
  /**
   * The sections to list, given the default ones (`helpSections`) and the
   * input: add to them, filter them or replace them.
   */
  sections?: (sections: HelpSection[], input: Input) => HelpSection[];
}

/**
 * The default sections of a help screen: the input's shortcuts (key
 * handlers with `help`, see `listShortcuts`) by section, in the config's
 * help order (`InputConfig.helpOrder`),
 * then its shorthands (`listShorthands`), with keys for its platform. Items
 * without a section are listed under "Other".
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
    (input.config.helpOrder ?? input.config).keyHandlers,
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
  for (const shorthand of listShorthands(
    (input.config.helpOrder ?? input.config).shorthands,
  )) {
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

/**
 * Makes a `showHelp` for `createInput`: a modal `<dialog>` created inside
 * the input's element and opened with `showModal()`, listing the sections,
 * with a `<select>` for each user preference that has more than one allowed
 * value, written to its preference store at once (ADR 0018). Close has
 * focus when it opens; Close, Escape and the help key close it, removing it
 * and putting focus back on the input. Style it with the classes
 * `math-input-help…` and the `--math-input-help-*` custom properties.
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

/** The default help screen: `defineShowHelp()` with every default. */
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
      reading: { readers: input.readers, runReaders: input.runReaders },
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
