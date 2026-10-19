import { defaultBeadTypes } from "../bead-types.js";
import { beadsMimeType } from "../clipboard.js";
import {
  checkConfig,
  detectPlatform,
  type InputConfig,
  type InputContext,
  type Platform,
} from "../config.js";
import { defaultShorthands } from "../default-shorthands.js";
import { caretAt } from "../edit.js";
import { act, handleKeyPress } from "../handle-key-press.js";
import { defaultKeyHandlers } from "../key-handlers/index.js";
import type { KeyPress } from "../key-press.js";
import { checkKnownBeadTypes } from "../known-bead-types.js";
import { checkPosition } from "../position.js";
import {
  effectivePreference,
  preferenceValues,
  resolvePreference,
  type PreferenceName,
  type PreferenceOptions,
  type Preferences,
} from "../preferences.js";
import type { InputState } from "../state.js";
import type { Strand } from "../strand.js";
import type { Transaction, TransactionResult } from "../transaction.js";
import { rangeOf } from "../range.js";
import {
  Drawer,
  mark,
  placeCaret,
  rangeElements,
  type DrawnStrand,
} from "./draw.js";
import type { BeadRenderers } from "./renderer.js";
import { defaultPreferenceStore } from "./preference-stores.js";
import { defaultRenderers } from "./renderers.js";

/** What `createInput` takes. */
export interface CreateInputOptions {
  /**
   * The input's config. Bead types, key handlers and shorthands left out are
   * `defaultBeadTypes`, `defaultKeyHandlers` and `defaultShorthands`.
   */
  config?: Partial<InputConfig>;
  /**
   * The bead renderers, keyed by bead type name. Every bead type in the
   * config needs one: spread in `defaultRenderers` for the built-ins. By
   * default, `defaultRenderers`.
   */
  renderers?: BeadRenderers;
  /**
   * The initial contents, as a root strand. Give this or `state`; with
   * neither, the input starts empty.
   */
  value?: Strand;
  /** The whole initial state: contents, selection and undo history. */
  state?: InputState;
  /**
   * Called with the new state after every edit made by a key press or
   * `act`, including edits that only move the selection. Never called when
   * the state or value is replaced from code.
   */
  onChange?: (state: InputState) => void;
  /** The input's accessible label. */
  label?: string;
  /**
   * The platform key presses come from, which decides what `Mod` means in
   * key handlers' keys. By default, detected (see `detectPlatform`).
   */
  platform?: Platform;
  /**
   * For each user preference, the starting value, the allowed values and
   * the preference store (ADR 0018), every part optional. A preference with
   * no store uses the shipped localStorage store under `math-input:` and its
   * name, shared by every input on the site and across tabs.
   */
  preferenceOptions?: PreferenceOptions;
  /**
   * Called for each user preference a key press or `act` changes, once its
   * preference store is written. Not called for changes made to the stores
   * from outside the input.
   */
  onPreferenceChange?: <K extends PreferenceName>(
    name: K,
    value: Preferences[K],
  ) => void;
  /**
   * Unstable, for the playground's screen reader lab only: may change or go
   * away without notice. What the hidden textarea holds for a state, and
   * what's selected in it, overriding the placeholder (ADR 0015). Called
   * after every draw and whenever the browser changes the textarea.
   * Returning `undefined` keeps the placeholder.
   */
  unstable_textareaContents?: (
    state: InputState,
  ) => { value: string; start: number; end: number } | undefined;
  /**
   * Unstable, for the playground's screen reader lab only: may change or go
   * away without notice. Called when something other than the input moves
   * the selection in the textarea while it holds what
   * `unstable_textareaContents` gave, such as a braille display's routing
   * key. Returning a state applies it as an edit, with `onChange`; returning
   * `undefined` puts the textarea's selection back.
   */
  unstable_textareaSelected?: (
    state: InputState,
    selected: { start: number; end: number },
  ) => InputState | undefined;
  /**
   * Unstable, for the playground's screen reader lab only: may change or go
   * away without notice. Moves and sizes the hidden textarea (ADR 0013),
   * overriding its 1px box at the input's top left. Called after every draw
   * and whenever the textarea gains focus, with the element the input is
   * mounted in and the drawn caret.
   */
  unstable_placeTextarea?: (parts: {
    element: HTMLElement;
    textarea: HTMLTextAreaElement;
    caret: HTMLElement;
  }) => void;
}

/** An input mounted in an element (see `createInput`). */
export interface Input {
  /** The element the input is mounted in. */
  readonly element: HTMLElement;
  /** The input's contents, selection and undo history. */
  state: InputState;
  /**
   * The input's root strand. Setting it to the root strand last reported to
   * `onChange` does nothing, so a value bound back to it keeps the selection
   * and undo history. Setting anything else replaces the contents, puts the
   * caret at the end, and clears the undo history.
   */
  value: Strand;
  /** Setting it redraws everything, keeping the selection. */
  config: InputConfig;
  /** Setting them redraws everything, keeping the selection. */
  renderers: BeadRenderers;
  /** The input's accessible label. */
  label: string | undefined;
  /** The platform key presses come from. */
  platform: Platform;
  /**
   * The starting value, allowed values and store of each user preference.
   * Setting them takes effect at the next key press or `act`. Throws if a
   * starting value isn't allowed.
   */
  preferenceOptions: PreferenceOptions;
  /**
   * Takes actions on the input as the user would, from code on the page,
   * such as a button that inserts a fraction: `input.act((tx) => …)` runs
   * the same kind of transaction as a key handler, without a key press (ADR
   * 0019). Its edits are undo steps, shorthands apply, and `onChange` is
   * called, but `tx.setClipboard` throws. Taking no action changes nothing.
   * If `body`, an action or a shorthand throws, nothing is applied and the
   * error is thrown on.
   */
  act(body: (tx: Transaction) => void): void;
  focus(): void;
  blur(): void;
  /** Removes every listener and everything the input added to the page. */
  destroy(): void;
}

/**
 * Mounts an input into `target`, an element or a selector for the first
 * element that matches it, and returns it. The element is marked with
 * `data-math-input`. A hidden textarea inside the element holds focus (ADR
 * 0013), and key presses on it, copy, cut and paste among them, go to
 * `handleKeyPress`. Throws if no element matches the selector, if the config
 * is invalid, if a bead type in it has no bead renderer, or if a bead
 * renderer is listed under another bead type's name.
 */
export function createInput(
  target: HTMLElement | string,
  options: CreateInputOptions = {},
): Input {
  const element =
    typeof target === "string"
      ? document.querySelector<HTMLElement>(target)
      : target;
  if (!element) throw new Error(`No element matches "${target}".`);
  if (element.hasAttribute("data-math-input")) {
    throw new Error("An input is already mounted in this element.");
  }
  let config = withDefaults(options.config ?? {});
  let renderers: BeadRenderers = options.renderers ?? defaultRenderers;
  checkConfig(config);
  checkRenderers(config, renderers);
  let state = options.state ?? stateHolding(options.value ?? []);
  checkState(state, config);
  let platform = options.platform ?? detectPlatform();
  let preferenceOptions = options.preferenceOptions ?? {};
  checkPreferenceOptions(preferenceOptions);
  const { onChange } = options;

  const textarea = document.createElement("textarea");
  textarea.setAttribute("aria-roledescription", "math input");
  const setLabel = (next: string | undefined) => {
    if (next === undefined) textarea.removeAttribute("aria-label");
    else textarea.setAttribute("aria-label", next);
  };
  setLabel(options.label);
  textarea.setAttribute("autocapitalize", "off");
  textarea.setAttribute("autocomplete", "off");
  textarea.setAttribute("autocorrect", "off");
  textarea.setAttribute("spellcheck", "false");
  textarea.setAttribute("data-math-input-focus", "");
  Object.assign(textarea.style, {
    position: "absolute",
    width: "1px",
    height: "1px",
    padding: "0",
    border: "0",
    margin: "0",
    opacity: "0",
    overflow: "hidden",
    resize: "none",
    pointerEvents: "none",
  });

  const contents = document.createElement("span");
  contents.setAttribute("aria-hidden", "true");
  contents.setAttribute("data-root", "");
  const caret = document.createElement("span");
  caret.setAttribute("data-caret", "");

  let root: DrawnStrand = { element: contents, beads: [] };
  let drawer = new Drawer(config, renderers);
  /** The elements marked with `data-in-range`. */
  let inRange: Element[] = [];
  /** The root strand last passed to `onChange`. */
  let reported: Strand | undefined;

  /** Draws the state, from scratch if `fresh`. */
  const draw = (fresh: boolean) => {
    caret.remove();
    for (const covered of inRange) mark(covered, "data-in-range", false);
    if (fresh) {
      contents.replaceChildren();
      root = { element: contents, beads: [] };
      drawer = new Drawer(config, renderers);
    }
    drawer.drawStrand(root, state.root);
    placeCaret(root, caret, state.selection.head);
    inRange = rangeElements(root, rangeOf(state.root, state.selection, config));
    for (const covered of inRange) mark(covered, "data-in-range", true);
    if (options.unstable_textareaContents) selectPlaceholder();
    placeTextarea();
  };
  const placeTextarea = () => {
    if (!element.contains(caret)) return;
    options.unstable_placeTextarea?.({ element, textarea, caret });
  };

  /** Replaces the state from code, without `onChange`. */
  const replaceState = (next: InputState) => {
    checkState(next, config);
    state = next;
    draw(false);
  };

  /** The platform and the user preferences as they are now. */
  const context = (): InputContext => {
    const preferences: Partial<Record<PreferenceName, unknown>> = {};
    const allowedPreferences: Partial<Record<PreferenceName, unknown>> = {};
    for (const name of preferenceNames) {
      const option = preferenceOptions[name] ?? {};
      const choices = resolvePreference(name, option);
      const store = option.store ?? defaultPreferenceStore(name);
      preferences[name] = effectivePreference(store.get(), choices);
      allowedPreferences[name] = choices.allowed;
    }
    return {
      platform,
      preferences,
      allowedPreferences,
    } as InputContext;
  };

  /** Writes the preferences a transaction changed to their stores. */
  const writePreferences = (changed: Partial<Preferences>) => {
    for (const name of Object.keys(changed) as PreferenceName[]) {
      const store =
        preferenceOptions[name]?.store ?? defaultPreferenceStore(name);
      (store.set as (value: unknown) => void)(changed[name]);
    }
    for (const name of Object.keys(changed) as PreferenceName[]) {
      options.onPreferenceChange?.(name, changed[name]!);
    }
  };

  /** Applies what a transaction did, as an edit, with `onChange`. */
  const applyEdit = (handled: TransactionResult) => {
    if (handled.preferences) writePreferences(handled.preferences);
    state = handled.state;
    draw(false);
    reported = state.root;
    onChange?.(state);
  };

  /**
   * Passes the press to `handleKeyPress` and, if a key handler takes it,
   * cancels the event, applies the edit and returns it.
   */
  const apply = (event: Event, press: KeyPress) => {
    const handled = handleKeyPress(state, press, config, context());
    if (!handled) return undefined;
    event.preventDefault();
    applyEdit(handled);
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
    return handled;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    apply(event, {
      key: event.key,
      code: event.code,
      shift: event.shiftKey,
      ctrl: event.ctrlKey,
      alt: event.altKey,
      meta: event.metaKey,
    });
  };
  // Copy, cut and paste become Mod+C, Mod+X and Mod+V presses carrying the
  // clipboard (ADR 0009), whether they came from the keys or the Edit menu.
  const onClipboard = (event: ClipboardEvent) => {
    const data = event.clipboardData;
    if (!data) return;
    const key = { copy: "c", cut: "x", paste: "v" }[event.type]!;
    const clipboard: Record<string, string> = {};
    if (event.type === "paste") {
      // Ask for the input's own types by name too: on Linux, browsers don't
      // always list them in `types` under exactly these names.
      const types = new Set([...data.types, beadsMimeType, "text/plain"]);
      for (const type of types) {
        if (type === "Files") continue;
        const content = data.getData(type);
        if (content) clipboard[type] = content;
      }
    }
    const mod = platform === "mac" ? { meta: true } : { ctrl: true };
    // The placeholder is never the user's, so it's never copied, even when a
    // key handler throws.
    if (event.type !== "paste") event.preventDefault();
    const handled = apply(event, { key, ...mod, clipboard });
    for (const [type, content] of Object.entries(handled?.clipboard ?? {})) {
      data.setData(type, content);
    }
  };
  // Keep a selected placeholder in the textarea, so that Safari enables copy
  // and cut (ADR 0013), and clear whatever the browser types into it.
  const selectPlaceholder = () => {
    const held = options.unstable_textareaContents?.(state) ?? {
      value: placeholder,
      start: 0,
      end: placeholder.length,
    };
    if (textarea.value !== held.value) textarea.value = held.value;
    if (
      textarea.selectionStart !== held.start ||
      textarea.selectionEnd !== held.end
    ) {
      textarea.setSelectionRange(held.start, held.end);
    }
  };
  // WebKit puts the caret at the start of a textarea after Tab focuses it.
  // That move comes just after focus, so it's never taken as the user's.
  let focusedAt = 0;
  const onFocus = () => {
    focusedAt = performance.now();
  };
  const onSelectionChange = () => {
    if (document.activeElement !== textarea) return;
    const selected = options.unstable_textareaSelected;
    const held = options.unstable_textareaContents?.(state);
    if (
      selected &&
      held &&
      performance.now() - focusedAt > 200 &&
      textarea.value === held.value &&
      (textarea.selectionStart !== held.start ||
        textarea.selectionEnd !== held.end)
    ) {
      const next = selected(state, {
        start: textarea.selectionStart,
        end: textarea.selectionEnd,
      });
      if (next) {
        checkState(next, config);
        state = next;
        draw(false);
        reported = state.root;
        onChange?.(state);
        return;
      }
    }
    selectPlaceholder();
  };
  // A press on the drawn contents focuses the textarea, not the contents.
  const onMouseDown = (event: MouseEvent) => {
    if (event.target === textarea) return;
    event.preventDefault();
    textarea.focus();
  };

  draw(true);
  element.setAttribute("data-math-input", "");
  element.append(textarea, contents);
  selectPlaceholder();
  placeTextarea();
  textarea.addEventListener("keydown", onKeyDown);
  for (const type of clipboardEvents) {
    textarea.addEventListener(type, onClipboard);
  }
  textarea.addEventListener("focus", onFocus);
  textarea.addEventListener("focus", selectPlaceholder);
  textarea.addEventListener("focus", placeTextarea);
  textarea.addEventListener("input", selectPlaceholder);
  document.addEventListener("selectionchange", onSelectionChange);
  element.addEventListener("mousedown", onMouseDown);

  return {
    get element() {
      return element;
    },
    get state() {
      return state;
    },
    set state(next) {
      replaceState(next);
    },
    get value() {
      return state.root;
    },
    set value(next) {
      if (next !== reported) replaceState(stateHolding(next));
    },
    get config() {
      return config;
    },
    set config(next) {
      checkConfig(next);
      checkRenderers(next, renderers);
      checkState(state, next);
      config = next;
      draw(true);
    },
    get renderers() {
      return renderers;
    },
    set renderers(next) {
      checkRenderers(config, next);
      renderers = next;
      draw(true);
    },
    get label() {
      return textarea.getAttribute("aria-label") ?? undefined;
    },
    set label(next) {
      setLabel(next);
    },
    get platform() {
      return platform;
    },
    set platform(next) {
      platform = next;
    },
    get preferenceOptions() {
      return preferenceOptions;
    },
    set preferenceOptions(next) {
      checkPreferenceOptions(next);
      preferenceOptions = next;
    },
    act(body) {
      const handled = act(state, config, context(), body);
      if (handled) applyEdit(handled);
    },
    focus() {
      textarea.focus();
    },
    blur() {
      textarea.blur();
    },
    destroy() {
      textarea.removeEventListener("keydown", onKeyDown);
      for (const type of clipboardEvents) {
        textarea.removeEventListener(type, onClipboard);
      }
      textarea.removeEventListener("focus", onFocus);
      textarea.removeEventListener("focus", selectPlaceholder);
      textarea.removeEventListener("focus", placeTextarea);
      textarea.removeEventListener("input", selectPlaceholder);
      document.removeEventListener("selectionchange", onSelectionChange);
      element.removeEventListener("mousedown", onMouseDown);
      textarea.remove();
      contents.remove();
      element.removeAttribute("data-math-input");
    },
  };
}

/**
 * The config with the default bead types, key handlers and shorthands in
 * place of any left out. A config with all three is given back as it is.
 */
function withDefaults(config: Partial<InputConfig>): InputConfig {
  const { beadTypes, keyHandlers, shorthands } = config;
  if (beadTypes && keyHandlers && shorthands) return config as InputConfig;
  return {
    ...config,
    beadTypes: beadTypes ?? defaultBeadTypes,
    keyHandlers: keyHandlers ?? defaultKeyHandlers,
    shorthands: shorthands ?? defaultShorthands,
  };
}

const preferenceNames = Object.keys(preferenceValues) as PreferenceName[];

/** Throws if a preference's starting value isn't allowed, or none is. */
function checkPreferenceOptions(options: PreferenceOptions): void {
  for (const name of preferenceNames) resolvePreference(name, options[name]);
}

/** The text the hidden textarea keeps selected (ADR 0013). */
const placeholder = "_";

const clipboardEvents = ["copy", "cut", "paste"] as const;

/** A state holding `root`, with the caret at its end and no history. */
function stateHolding(root: Strand): InputState {
  return {
    root,
    selection: caretAt({ path: [], gap: root.length }),
    history: { undo: [], redo: [] },
  };
}

/**
 * Throws if the state has a bead whose bead type isn't in the config, or a
 * selection that doesn't point into its contents.
 */
function checkState(state: InputState, config: InputConfig): void {
  checkKnownBeadTypes(state.root, config.beadTypes);
  checkPosition(state.root, state.selection.anchor);
  checkPosition(state.root, state.selection.head);
}

/**
 * Throws if a bead type in the config has no bead renderer, or if a bead
 * renderer is listed under a name other than its bead type's.
 */
function checkRenderers(config: InputConfig, renderers: BeadRenderers): void {
  for (const [name, renderer] of Object.entries(renderers)) {
    if (renderer.beadType !== name) {
      throw new Error(
        `The bead renderer for bead type "${renderer.beadType}" is listed under "${name}".`,
      );
    }
  }
  for (const { name } of config.beadTypes) {
    if (!Object.hasOwn(renderers, name)) {
      throw new Error(`There's no bead renderer for bead type "${name}".`);
    }
  }
}
