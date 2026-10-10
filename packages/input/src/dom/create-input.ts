import { checkConfig, type InputConfig } from "../config.js";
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
  type StrandView,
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
   * The input's root strand. Setting it to the root strand it already holds
   * does nothing. Setting anything else replaces the contents, puts the caret
   * at the end, and clears the undo history.
   */
  value: Strand;
  /** Setting it redraws everything, keeping the selection. */
  config: InputConfig;
  /** Setting them redraws everything, keeping the selection. */
  renderers: BeadRenderers;
  focus(): void;
  blur(): void;
  /** Removes every listener and everything the input added to the page. */
  destroy(): void;
}

/**
 * Mounts an input into `element`, which it marks with `data-math-input`, and
 * returns it. A hidden textarea inside the element holds focus (ADR 0013),
 * and key presses on it go to `handleKeyPress`. Throws if the config is
 * invalid, if a bead type in it has no bead renderer, or if a bead renderer
 * is listed under another bead type's name.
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
  if (options.label !== undefined) {
    textarea.setAttribute("aria-label", options.label);
  }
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

  let root: StrandView = { element: contents, beads: [] };
  let drawer = new Drawer(config, renderers);
  /** The elements marked with `data-in-range`. */
  let inRange: Element[] = [];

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

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    const press: KeyPress = {
      key: event.key,
      shift: event.shiftKey,
      ctrl: event.ctrlKey,
      alt: event.altKey,
      meta: event.metaKey,
    };
    const handled = handleKeyPress(state, press, config);
    if (!handled) return;
    event.preventDefault();
    state = handled.state;
    draw(false);
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
    onChange?.(state);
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
  textarea.addEventListener("keydown", onKeyDown);
  element.addEventListener("mousedown", onMouseDown);

  return {
    get element() {
      return element;
    },
    get state() {
      return state;
    },
    set state(next) {
      checkState(next, config);
      state = next;
      draw(false);
    },
    get value() {
      return state.root;
    },
    set value(next) {
      if (next === state.root) return;
      const replaced = stateHolding(next);
      checkState(replaced, config);
      state = replaced;
      draw(false);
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
    focus() {
      textarea.focus();
    },
    blur() {
      textarea.blur();
    },
    destroy() {
      textarea.removeEventListener("keydown", onKeyDown);
      element.removeEventListener("mousedown", onMouseDown);
      textarea.remove();
      contents.remove();
      element.removeAttribute("data-math-input");
    },
  };
}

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
