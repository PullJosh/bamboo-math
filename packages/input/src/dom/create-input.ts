import { beadsMimeType } from "../clipboard.js";
import { checkConfig, isMac, type InputConfig } from "../config.js";
import { caretAt } from "../edit.js";
import { handleKeyPress } from "../handle-key-press.js";
import type { KeyPress } from "../key-press.js";
import { checkKnownBeadTypes } from "../known-bead-types.js";
import { checkPosition } from "../position.js";
import type { InputState } from "../state.js";
import type { Strand } from "../strand.js";
import { rangeOf } from "../range.js";
import {
  Drawer,
  mark,
  placeCaret,
  rangeElements,
  type DrawnStrand,
} from "./draw.js";
import type { BeadRenderers } from "./renderer.js";

/** What `createInput` takes. */
export interface CreateInputOptions {
  config: InputConfig;
  /**
   * The bead renderers, keyed by bead type name. Every bead type in the
   * config needs one: spread in `defaultRenderers` for the built-ins.
   */
  renderers: BeadRenderers;
  /**
   * The initial contents, as a root strand. Give this or `state`; with
   * neither, the input starts empty.
   */
  value?: Strand;
  /** The whole initial state: contents, selection and undo history. */
  state?: InputState;
  /**
   * Called with the new state after every edit made by a key press,
   * including edits that only move the selection. Never called for changes
   * made from code.
   */
  onChange?: (state: InputState) => void;
  /** The input's accessible label. */
  label?: string;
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
  focus(): void;
  blur(): void;
  /** Removes every listener and everything the input added to the page. */
  destroy(): void;
}

/**
 * Mounts an input into `element`, which it marks with `data-math-input`, and
 * returns it. A hidden textarea inside the element holds focus (ADR 0013),
 * and key presses on it, copy, cut and paste among them, go to
 * `handleKeyPress`. Throws if the config is invalid, if a bead type in it has
 * no bead renderer, or if a bead renderer is listed under another bead type's
 * name.
 */
export function createInput(
  element: HTMLElement,
  options: CreateInputOptions,
): Input {
  if (element.hasAttribute("data-math-input")) {
    throw new Error("An input is already mounted in this element.");
  }
  let config = options.config;
  let renderers = options.renderers;
  checkConfig(config);
  checkRenderers(config, renderers);
  let state = options.state ?? stateHolding(options.value ?? []);
  checkState(state, config);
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
  };

  /** Replaces the state from code, without `onChange`. */
  const replaceState = (next: InputState) => {
    checkState(next, config);
    state = next;
    draw(false);
  };

  /**
   * Passes the press to `handleKeyPress` and, if a key handler takes it,
   * cancels the event, applies the edit and returns it.
   */
  const apply = (event: Event, press: KeyPress) => {
    const handled = handleKeyPress(state, press, config);
    if (!handled) return undefined;
    event.preventDefault();
    state = handled.state;
    draw(false);
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
    reported = state.root;
    onChange?.(state);
    return handled;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    apply(event, {
      key: event.key,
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
    const mod = isMac(config) ? { meta: true } : { ctrl: true };
    const handled = apply(event, { key, ...mod, clipboard });
    for (const [type, content] of Object.entries(handled?.clipboard ?? {})) {
      data.setData(type, content);
    }
    // The placeholder is never the user's, so it's never copied.
    if (event.type !== "paste") event.preventDefault();
  };
  // Keep a selected placeholder in the textarea, so that Safari enables copy
  // and cut (ADR 0013), and clear whatever the browser types into it.
  const selectPlaceholder = () => {
    if (textarea.value !== placeholder) textarea.value = placeholder;
    if (
      textarea.selectionStart !== 0 ||
      textarea.selectionEnd !== placeholder.length
    ) {
      textarea.setSelectionRange(0, placeholder.length);
    }
  };
  // WebKit puts the caret at the start of a textarea after Tab focuses it.
  const onSelectionChange = () => {
    if (document.activeElement === textarea) selectPlaceholder();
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
  textarea.addEventListener("keydown", onKeyDown);
  for (const type of clipboardEvents) {
    textarea.addEventListener(type, onClipboard);
  }
  textarea.addEventListener("focus", selectPlaceholder);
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
      textarea.removeEventListener("focus", selectPlaceholder);
      textarea.removeEventListener("input", selectPlaceholder);
      document.removeEventListener("selectionchange", onSelectionChange);
      element.removeEventListener("mousedown", onMouseDown);
      textarea.remove();
      contents.remove();
      element.removeAttribute("data-math-input");
    },
  };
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
