import {
  checkKnownBeadTypes,
  checkPosition,
  defaultGrammar,
  resolveGrammar,
  samePosition,
  strandAt,
  type Grammar,
  type GrammarPiece,
  type Position,
  type Strand,
  type StructsParseResult,
} from "@math-libraries/strands";
import type { Context } from "@math-libraries/structs";
import { beadsMimeType, latexMimeType } from "../clipboard.js";
import {
  detectPlatform,
  type InputConfig,
  type InputContext,
  type Platform,
} from "../config.js";
import { caretAt } from "../edit.js";
import { act, handleKeyPress } from "../handle-key-press.js";
import type { KeyPress } from "../key-press.js";
import { parseContents } from "../parsing.js";
import { growTo, selectChunk, selectTo } from "../pointer.js";
import {
  effectivePreference,
  preferenceValues,
  resolvePreference,
  type PreferenceName,
  type PreferenceOptions,
  type Preferences,
} from "../preferences.js";
import { readAloud } from "../reading.js";
import { keysSpoken, shortcutKeys } from "../shortcuts.js";
import type { InputState } from "../state.js";
import type { Transaction, TransactionResult } from "../transaction.js";
import { rangeOf } from "../range.js";
import type { Selection } from "../selection.js";
import {
  Drawer,
  mark,
  placeCaret,
  rangeElements,
  type DrawnStrand,
} from "./draw.js";
import { createAnnouncer } from "./announcer.js";
import { highlightBoxes, type Box } from "./highlight.js";
import { anchorBox, OverlayLayer, type DrawnTarget } from "./overlays.js";
import { SemanticStyles } from "./semantic-styles.js";
import type { PointerModifiers } from "../overlay.js";
import type { PluginView } from "../view.js";
import { beadUnder, hitTest, type Hit, type Point } from "./pointer.js";
import { defaultShowHelp } from "./help.js";
import { storeFor } from "./preference-stores.js";
import { defaults, type DefaultPlugins } from "../presets/defaults.js";
import {
  resolvePlugins,
  type MathPlugin,
  type Overrides,
  type PluginList,
  type UntypedOverrides,
} from "../plugin.js";

/**
 * What `createInput` takes. `Plugins` is the plugin list's type, from which
 * the keys of `overrides` are inferred.
 */
export interface CreateInputOptions<
  Plugins extends PluginList = readonly MathPlugin[],
> {
  /**
   * The plugins the input is made of, the whole list (ADR 0029): the input
   * has their bead types, key handlers, shorthands and run readers, and
   * nothing else. By default, `[defaults()]`.
   */
  plugins?: Plugins;
  /**
   * The grammar pieces the input's contents are parsed with, apart from its
   * plugins (ADR 0031), combined as `resolveGrammar` does. By default,
   * `[defaultGrammar()]`; `null` parses nothing.
   */
  grammar?: readonly GrammarPiece[] | null;
  /**
   * Overrides of how the plugins' bead types are drawn or read aloud, keyed
   * by bead type name: `{ fraction: { read: … } }`. Each replaces a bead
   * type's whole `render` or `read`, after the plugins' own overrides. With
   * no `plugins`, of `defaults()`'s bead types.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /**
   * What symbols mean for the grammar, such as which name functions. It
   * changes from question to question, so it goes here, beside the grammar.
   * By default, the empty context. Only used when the input has a grammar.
   */
  structsContext?: Context;
  /**
   * The initial contents, as a root strand. Give this or `state`; with
   * neither, the input starts empty.
   */
  value?: Strand;
  /** The whole initial state: contents, selection and undo history. */
  state?: InputState;
  /**
   * The input's accessible label. Name what the input is for, such as
   * "Answer to problem 1": screen readers already follow it with "math
   * input", so a label like "Math" is heard as "Math, math input" (#139).
   */
  label?: string;
  /**
   * The platform key presses come from, which decides what `Mod` means in
   * key handlers' keys and whether typed characters are announced (ADR
   * 0015). By default, detected (see `detectPlatform`); set it to try another
   * platform's behavior on any machine.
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
   * Takes the text of each announcement in place of the input's own live
   * region, which then isn't created (ADR 0021), such as to send it to an
   * announcer the rest of the page already uses. Only the latest message of
   * a burst reaches it. Emptying, repeats and where messages are spoken are
   * then up to it.
   */
  announce?: (message: string) => void;
  /**
   * Opens the help screen, when a key handler calls `tx.showHelp()`, such as
   * for Alt/Option+Shift+H or Ctrl+/, or `input.act((tx) => tx.showHelp())`
   * does (ADR 0022). By default, `defaultShowHelp`: a modal dialog listing
   * the shortcuts, with controls for the user preferences. Make one with
   * other words or sections with `defineShowHelp`. To leave help out, leave
   * out its key handler, `showHelpKeyHandler`: replace the `screenReader`
   * plugin with one that doesn't bring it.
   */
  showHelp?: (input: Input) => void;
  /**
   * The hint the hidden textarea gives as its `aria-description`, given the
   * help key as spoken for the platform, such as "Option Shift H". By
   * default, "Option Shift H for math commands". Return `undefined` for no
   * hint. There is none while no key handler in the config opens help.
   */
  helpHint?: (keys: string) => string | undefined;
  /**
   * The math font the input is drawn in, by name, such as `"stix-two"` (ADR
   * 0033). It only marks the element with `data-math-font`; the font's
   * stylesheet, such as `@math-libraries/input/fonts/stix-two.css`, does
   * the rest, so import it too. Once the page has loaded, a console warning
   * says when no stylesheet for the font is. By default, none: the input's
   * built-in drawing.
   */
  font?: string;
}

/**
 * The events an input reports to listeners added with `input.on`, and what
 * each listener is given. Each is reported after an edit made by a key press
 * or `act`, once the input is drawn: never when the state or value is
 * replaced from code, nor when a press changes neither the contents nor the
 * selection, as opening help or a review command does. While a transaction
 * is held, by a drag on a pointer target or by `hold`, each state drawn is
 * reported too, marked `held` (see `EditInfo`).
 */
export interface InputEventMap {
  /** The contents changed, as a text field's `input` event says. */
  input: InputState;
  /**
   * The selection moved, as a text field's `selectionchange` event says,
   * whether or not the contents changed too. After an edit that does both,
   * it comes after `input`.
   */
  selectionchange: InputState;
}

/**
 * What a listener is told about the edit it hears, beside the new state.
 * `held` is `true` for a state drawn while a transaction is held (ADR 0032):
 * each move of a drag on a pointer target, and each `update` of a held
 * transaction. Once it's committed or cancelled, the final state is reported
 * with `held: false`, if it differs from the state before it began, so
 * that a listener that saves can wait for that, while a graph follows every
 * state.
 */
export interface EditInfo {
  held: boolean;
}

/**
 * A transaction held open by code on the page while something outside the
 * input is dragged, such as a slider's thumb (ADR 0032; see `input.hold`).
 */
export interface HeldTransaction {
  /**
   * Throws away the edit the last update made and runs `body` on the state
   * from when the transaction was held, drawing what it leaves and reporting
   * it to listeners as held. If `body` or an action throws, the last update's
   * edit stays and the error is thrown on. Throws if the transaction has
   * ended: check `active`, and hold a new one.
   */
  update(body: (tx: Transaction) => void): void;
  /**
   * Ends the transaction, keeping the last update's edit as one undo step,
   * announced once. Does nothing if it has already ended.
   */
  commit(): void;
  /**
   * Ends the transaction, bringing back the state from when it was held.
   * Does nothing if it has already ended.
   */
  cancel(): void;
  /**
   * Whether the transaction is still open. Any other edit commits it first,
   * and replacing the state or value from code cancels it.
   */
  readonly active: boolean;
}

/** An input mounted in an element (see `createInput`). */
export interface Input {
  /** The element the input is mounted in. */
  readonly element: HTMLElement;
  /** The input's contents, selection and undo history. */
  state: InputState;
  /**
   * The input's root strand. Setting it to the root strand last reported to
   * an `input` listener does nothing, so a value bound back to it keeps the selection
   * and undo history. Setting anything else replaces the contents, puts the
   * caret at the end, and clears the undo history.
   */
  value: Strand;
  /**
   * The plugins the input is made of. Setting them replaces the whole list
   * and redraws everything, keeping the contents, selection, undo history
   * and overrides, so a plugin's options change while the input is in use
   * (ADR 0032). `false`, `null` and `undefined` in the list are left out.
   */
  plugins: PluginList;
  /**
   * The input author's overrides of how the plugins' bead types are drawn
   * or read aloud, if any. Setting them redraws and rereads everything,
   * keeping the selection. Throws if one names a bead type no plugin
   * defines.
   */
  overrides: UntypedOverrides | undefined;
  /**
   * Sets the plugins and the overrides together, as one change: the new
   * overrides are checked against the new plugins only, and if either is
   * invalid, this throws and keeps both old ones. With no overrides, it
   * clears them.
   */
  setPlugins(plugins: PluginList, overrides?: UntypedOverrides): void;
  /**
   * The grammar pieces the contents are parsed with, or `null` for none (see
   * `CreateInputOptions.grammar`). Setting them rereads the contents, keeping
   * the selection. Throws if they don't combine into a grammar, keeping the
   * old ones.
   */
  grammar: readonly GrammarPiece[] | null;
  /**
   * Everything in the input, as one config: what its plugins and overrides
   * combine into (see `resolvePlugins`), with its grammar.
   */
  readonly config: InputConfig;
  /**
   * What symbols mean for the grammar (see
   * `CreateInputOptions.structsContext`).
   */
  structsContext: Context | undefined;
  /**
   * The contents parsed with the grammar and the structs context, or
   * `undefined` when the input has no grammar. It follows the contents:
   * they're parsed when this is read, at most once for the same contents,
   * grammar and structs context.
   */
  readonly parsed: StructsParseResult | undefined;
  /** The input's accessible label; see `CreateInputOptions.label`. */
  label: string | undefined;
  /** The platform key presses come from. */
  platform: Platform;
  /**
   * The starting value, allowed values and store of each user preference.
   * Setting them takes effect at the next key press or `act`. Throws if a
   * starting value isn't allowed.
   */
  preferenceOptions: PreferenceOptions;
  /** Opens the help screen (see `CreateInputOptions.showHelp`). */
  showHelp: (input: Input) => void;
  /** The wording of the help hint (see `CreateInputOptions.helpHint`). */
  helpHint: (keys: string) => string | undefined;
  /**
   * The math font the input is drawn in (see `CreateInputOptions.font`).
   * Setting it changes or, with `undefined`, removes `data-math-font`.
   */
  font: string | undefined;
  /**
   * Takes actions on the input as the user would, from code on the page,
   * such as a button that inserts a fraction: `input.act((tx) => …)` runs
   * the same kind of transaction as a key handler, without a key press (ADR
   * 0019). Its edits are undo steps, shorthands apply, and listeners added
   * with `on` are called, but `tx.setClipboard` throws. Taking no action changes nothing.
   * If `body`, an action or a shorthand throws, nothing is applied and the
   * error is thrown on.
   */
  act(body: (tx: Transaction) => void): void;
  /**
   * Holds a transaction open, for code on the page that edits the input
   * while something outside it is dragged, such as a slider's thumb: each
   * `update` runs again on the state from when it was held, so the whole
   * drag is one undo step, announced once, when it's committed (ADR 0032).
   * Holding another, or any other edit, commits this one first.
   */
  hold(): HeldTransaction;
  /**
   * Calls `listener` with the new state each time the input reports `type`
   * (see `InputEventMap`), such as `input.on("input", (state) => …)`, until
   * the function it returns is called or the input is destroyed. Adding the
   * same listener twice calls it once. A listener that throws doesn't stop
   * the others: its error is reported, as from an event listener.
   */
  on<K extends keyof InputEventMap>(
    type: K,
    listener: (value: InputEventMap[K], info: EditInfo) => void,
  ): () => void;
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
 * `handleKeyPress`. Every option is optional: `createInput("#math")` makes
 * an input from `defaults()`, every built-in plugin (ADR 0029), parsed with
 * `defaultGrammar()` (ADR 0031). Throws if no element matches the selector,
 * if the plugins and overrides don't combine into a valid config (see
 * `resolvePlugins`), or if the grammar pieces don't combine into a grammar
 * (see `resolveGrammar`).
 */
export function createInput<const Plugins extends PluginList = DefaultPlugins>(
  target: HTMLElement | string,
  options: CreateInputOptions<Plugins> = {},
): Input {
  const element =
    typeof target === "string"
      ? document.querySelector<HTMLElement>(target)
      : target;
  if (!element) throw new Error(`No element matches "${target}".`);
  if (element.hasAttribute("data-math-input")) {
    throw new Error("An input is already mounted in this element.");
  }
  // With no plugins, the input is made of the defaults (ADR 0029).
  let plugins: PluginList = options.plugins ?? [defaults()];
  let overrides = options.overrides as UntypedOverrides | undefined;
  // With no grammar, the input parses with the default one (ADR 0031).
  let grammar: readonly GrammarPiece[] | null =
    options.grammar === undefined ? [defaultGrammar()] : options.grammar;
  let resolvedGrammar: Grammar | undefined = grammar
    ? resolveGrammar(grammar)
    : undefined;
  /** A config from the plugins, with the input's grammar. */
  const withGrammar = (base: InputConfig): InputConfig => {
    const { grammar: _, ...plugged } = base;
    return resolvedGrammar ? { ...plugged, grammar: resolvedGrammar } : plugged;
  };
  let config = withGrammar(resolvePlugins(plugins, overrides));
  let structsContext = options.structsContext;
  let state = options.state ?? stateHolding(options.value ?? []);
  checkState(state, config);
  let platform = options.platform ?? detectPlatform();
  let preferenceOptions = options.preferenceOptions ?? {};
  checkPreferenceOptions(preferenceOptions);
  let showHelp = options.showHelp ?? defaultShowHelp;
  let helpHint = options.helpHint ?? defaultHelpHint;

  const textarea = document.createElement("textarea");
  textarea.setAttribute("aria-roledescription", "math input");
  const setLabel = (next: string | undefined) => {
    if (next === undefined) textarea.removeAttribute("aria-label");
    else textarea.setAttribute("aria-label", next);
  };
  setLabel(options.label);
  // The help key, named for the platform, while a key handler opens help.
  const setHelpHint = () => {
    const keys = helpKeys(config, platform);
    const hint = keys === undefined ? undefined : helpHint(keys);
    if (hint === undefined) textarea.removeAttribute("aria-description");
    else textarea.setAttribute("aria-description", hint);
  };
  setHelpHint();
  textarea.setAttribute("autocapitalize", "off");
  textarea.setAttribute("autocomplete", "off");
  textarea.setAttribute("autocorrect", "off");
  textarea.setAttribute("spellcheck", "false");
  textarea.setAttribute("data-math-input-focus", "");
  // It covers the input, under the drawn contents, so a screen reader's
  // focus outline goes around the input, and its own caret sits at the drawn
  // caret, so a magnifier follows that (ADR 0020).
  Object.assign(textarea.style, {
    position: "absolute",
    boxSizing: "border-box",
    padding: "0",
    border: "0",
    margin: "0",
    opacity: "0",
    overflow: "hidden",
    resize: "none",
    whiteSpace: "pre",
    lineHeight: "1",
    pointerEvents: "auto",
  });

  const announcer = createAnnouncer(options.announce);

  const contents = document.createElement("span");
  contents.setAttribute("aria-hidden", "true");
  contents.setAttribute("data-root", "");
  // Positioned, so that it's drawn above the textarea and clicks on the math
  // land on the math.
  contents.style.position = "relative";
  const caret = document.createElement("span");
  caret.setAttribute("data-caret", "");
  /** The plugins' overlays, drawn above the contents (ADR 0032). */
  const overlayLayer = new OverlayLayer();
  /** The plugins' semantic styles, set on the drawn beads (ADR 0035). */
  const semanticStyles = new SemanticStyles();
  /** Where the pointer is over the input, for `data-hovered`. */
  let pointerAt: Point | undefined;

  let root: DrawnStrand = { element: contents, beads: [] };
  let drawer = new Drawer(config);
  /** The elements marked with `data-in-range`. */
  let inRange: Element[] = [];
  /** The highlight's rectangles, drawn under the contents (ADR 0026). */
  let highlight: HTMLElement[] = [];
  /** The root strand last reported to `input` listeners. */
  let reported: Strand | undefined;
  /**
   * The selection a pointer gesture under way has made so far, drawn in place
   * of the state's until the gesture ends.
   */
  let preview: Selection | undefined;

  /** Draws the state, from scratch if `fresh`. */
  const draw = (fresh: boolean) => {
    caret.remove();
    for (const covered of inRange) mark(covered, "data-in-range", false);
    if (fresh) {
      contents.replaceChildren();
      root = { element: contents, beads: [] };
      drawer = new Drawer(config);
    }
    drawer.drawStrand(root, state.root);
    const selection = preview ?? state.selection;
    placeCaret(root, caret, selection.head);
    const range = rangeOf(state.root, selection, config);
    inRange = rangeElements(root, range);
    for (const covered of inRange) mark(covered, "data-in-range", true);
    placeHighlight();
    placeTextarea();
    drawPluginViews();
  };
  /**
   * Works out the plugins' semantic styles and overlays again, for the state
   * as drawn.
   */
  const drawPluginViews = () => {
    applySemanticStyles();
    drawOverlays();
  };
  const applySemanticStyles = () => {
    if (!config.semanticStyles?.length && !semanticStyles.any) return;
    semanticStyles.apply(config, pluginView(), root);
  };
  /**
   * Works out the plugins' overlays again, for the state as drawn, and draws
   * and places them.
   */
  const drawOverlays = () => {
    if (!config.overlays?.length && overlayLayer.overlays.length === 0) return;
    overlayLayer.draw(config, pluginView());
    markDragging();
    placeOverlays();
  };
  const placeOverlays = () => {
    if (!element.contains(contents)) return;
    overlayLayer.place(element, root);
    overlayLayer.hover(pointerAt);
  };
  /**
   * Places floating overlay parts again when the page, or anything the input
   * is in, scrolls or is resized, since they're placed on the screen.
   */
  const placeFloats = () => {
    if (overlayLayer.floating) placeOverlays();
  };
  /** What the plugins' overlays and semantic styles are worked out from. */
  const pluginView = (): PluginView => {
    const drawn = state;
    return {
      state: drawn,
      get parsed() {
        return parseContents(drawn.root, config, structsContext);
      },
      structsContext,
      config,
      preferences: context().preferences as Preferences,
      focused: document.activeElement === textarea,
      drag: press?.dragging
        ? {
            plugin: press.target.overlay.plugin,
            key: press.target.overlay.overlay.key,
            dx: press.dx,
            dy: press.dy,
          }
        : undefined,
    };
  };
  /**
   * Marks the input, and the overlay and pointer target being dragged, with
   * `data-dragging`, for the plugins' stylesheets.
   */
  const markDragging = () => {
    const dragging = press?.dragging ? press : undefined;
    mark(element, "data-dragging", !!dragging);
    for (const marked of overlayLayer.element.querySelectorAll(
      "[data-dragging]",
    )) {
      mark(marked, "data-dragging", false);
    }
    if (!dragging) return;
    const { overlay, partPath } = dragging.target;
    const box = overlayLayer.overlays.find((d) => d.id === overlay.id);
    if (box) mark(box.element, "data-dragging", true);
    const dragged = overlayLayer.targetElement(overlay.id, partPath);
    if (dragged) mark(dragged, "data-dragging", true);
  };
  const placeTextarea = () => {
    if (!element.contains(caret)) return;
    coverInput(element, textarea, caret);
  };
  /**
   * Measures the highlight and draws it, hiding the caret while it's shown,
   * as a text field does. Measured again whenever the contents may have
   * moved.
   */
  const placeHighlight = () => {
    // Taken out first, so old rectangles can't hold scroll area open while
    // the contents are measured.
    for (const box of highlight) box.remove();
    highlight = [];
    if (!element.contains(contents)) return;
    const range = rangeOf(state.root, preview ?? state.selection, config);
    const boxes = highlightBoxes(root, range);
    mark(caret, "data-hidden", boxes.length > 0);
    highlight = boxes.map((box) => drawBox(element, box));
    contents.before(...highlight);
  };
  const placeAll = () => {
    placeHighlight();
    placeTextarea();
    placeOverlays();
  };

  /** Replaces the state from code, without calling listeners. */
  const replaceState = (next: InputState) => {
    checkState(next, config);
    // A held transaction's start is gone, so it ends, unreported.
    held = undefined;
    endPress();
    endGesture();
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
      const store = storeFor(name, option);
      preferences[name] = effectivePreference(store.get(), choices);
      allowedPreferences[name] = choices.allowed;
    }
    return {
      platform,
      preferences,
      allowedPreferences,
      // Read aloud, to make the default announcements (ADR 0019).
      reading: true,
      ...(structsContext && { structsContext }),
    } as InputContext;
  };

  /** Writes the preferences a transaction changed to their stores. */
  const writePreferences = (changed: Partial<Preferences>) => {
    for (const name of Object.keys(changed) as PreferenceName[]) {
      const store = storeFor(name, preferenceOptions[name]);
      (store.set as (value: unknown) => void)(changed[name]);
    }
    for (const name of Object.keys(changed) as PreferenceName[]) {
      options.onPreferenceChange?.(name, changed[name]!);
    }
  };

  /** Applies what a transaction did, as an edit, calling listeners. */
  const applyEdit = (handled: TransactionResult) => {
    // A gesture's positions are in the old contents, so an edit to them, as
    // from code on the page, ends it.
    if (handled.state.root !== state.root) endGesture();
    if (handled.preferences) writePreferences(handled.preferences);
    if (handled.announcement) announcer.say(handled.announcement);
    const before = state;
    state = handled.state;
    draw(false);
    reported = state.root;
    reportChanges(before, state, false);
    if (handled.showHelp) showHelp(input);
  };
  /**
   * Reports an edit from `before` to `after` to the listeners: `input` if the
   * contents changed, then `selectionchange` if the selection moved. Both
   * report `after`, even if an `input` listener replaces the state.
   */
  const reportChanges = (
    before: InputState,
    after: InputState,
    isHeld: boolean,
  ) => {
    const info = { held: isHeld };
    const { anchor, head } = after.selection;
    if (after.root !== before.root) report("input", after, info);
    if (
      !samePosition(anchor, before.selection.anchor) ||
      !samePosition(head, before.selection.head)
    ) {
      report("selectionchange", after, info);
    }
  };

  /**
   * The transaction held open (ADR 0032), by `hold` or a drag on a pointer
   * target: the state it began from, and what its last update left.
   */
  let held: Held | undefined;
  /**
   * Runs `body` as the held transaction's update, on the state it began
   * from, and draws and reports what it leaves.
   */
  const updateHeld = (
    transaction: Held,
    body: (tx: Transaction) => void,
  ): void => {
    const result = act(transaction.start, config, context(), body);
    transaction.result = result;
    const before = state;
    state = result?.state ?? transaction.start;
    draw(false);
    reported = state.root;
    reportChanges(before, state, true);
  };
  /**
   * Ends the held transaction, if any, keeping its last update: what it
   * announces is said, the preferences it changed are written, and the
   * whole edit is reported once, not held.
   */
  const commitHeld = () => {
    const transaction = held;
    if (!transaction) return;
    held = undefined;
    endPress();
    const result = transaction.result;
    if (result?.preferences) writePreferences(result.preferences);
    if (result?.announcement) announcer.say(result.announcement);
    draw(false);
    reported = state.root;
    reportChanges(transaction.start, state, false);
    if (result?.showHelp) showHelp(input);
  };
  /**
   * Ends the held transaction, if any, bringing back the state it began
   * from, and reports that if it differs from what was drawn.
   */
  const cancelHeld = () => {
    const transaction = held;
    if (!transaction) return;
    held = undefined;
    endPress();
    const before = state;
    state = transaction.start;
    draw(false);
    reported = state.root;
    reportChanges(before, state, false);
  };

  /** The listeners added with `on`, by event. */
  const listeners: {
    [K in keyof InputEventMap]: Set<
      (value: InputEventMap[K], info: EditInfo) => void
    >;
  } = { input: new Set(), selectionchange: new Set() };
  /**
   * Calls each listener to `type`, reporting any error as an event listener's
   * is, so one that throws doesn't stop the others or the edit.
   */
  const report = <K extends keyof InputEventMap>(
    type: K,
    value: InputEventMap[K],
    info: EditInfo,
  ) => {
    for (const listener of [...listeners[type]]) {
      try {
        listener(value, info);
      } catch (error) {
        reportError(error);
      }
    }
  };

  /**
   * Passes the press to `handleKeyPress` and, if a key handler takes it,
   * cancels the event, if any, applies the edit and returns it.
   */
  const apply = (event: Event | undefined, keyPress: KeyPress) => {
    // A held transaction is committed first, so the key acts on what it
    // left.
    commitHeld();
    const handled = handleKeyPress(state, keyPress, config, context());
    if (!handled) return undefined;
    event?.preventDefault();
    applyEdit(handled);
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
    return handled;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    keyAt = performance.now();
    if (event.isComposing) return;
    // During a drag, Escape cancels it, and a modifier moves it again, as
    // Shift does for finer steps. Any other key ends it first.
    if (press?.dragging) {
      if (event.key === "Escape") {
        event.preventDefault();
        cancelHeld();
        return;
      }
      if (modifierKeys.has(event.key)) {
        press.modifiers = modifiersOf(event);
        moveDrag();
        return;
      }
    }
    // A key press other than a modifier ends a pointer gesture first,
    // selecting what it drew, so the key acts on that.
    if (!modifierKeys.has(event.key)) finishGesture();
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
      const types = new Set([
        ...data.types,
        beadsMimeType,
        latexMimeType,
        "text/plain",
      ]);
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
  // Keep the placeholder in the textarea, with its caret in the middle, and
  // clear whatever the browser types into it (ADR 0015).
  const selectPlaceholder = () => {
    if (textarea.value !== centered.value) textarea.value = centered.value;
    if (
      textarea.selectionStart !== centered.start ||
      textarea.selectionEnd !== centered.end
    ) {
      textarea.setSelectionRange(centered.start, centered.end);
    }
  };
  // WebKit puts the caret at the start of a textarea after Tab focuses it.
  // That move comes just after focus, so it's never taken as the user's.
  let focusedAt = 0;
  // A key press the input doesn't take, such as Cmd+Left, can move the
  // textarea's caret too. Moves just after a key press are the keyboard's,
  // never taken as a swipe, so they're only put back.
  let keyAt = -Infinity;
  const onKeyUp = (event: KeyboardEvent) => {
    keyAt = performance.now();
    if (press?.dragging && modifierKeys.has(event.key)) {
      press.modifiers = modifiersOf(event);
      moveDrag();
    }
  };
  // Safari on iOS fires no `selectionchange` when VoiceOver moves the
  // textarea's caret, so while it has focus its selection is also polled
  // (ADR 0015).
  let polling: ReturnType<typeof setInterval> | undefined;
  const onFocus = () => {
    focusedAt = performance.now();
    clearInterval(polling);
    polling = setInterval(onSelectionChange, 100);
    // Nothing old is read as part of the input. Like a plain text field, it
    // reads the whole expression, never the caret position (ADR 0021).
    announcer.empty();
    const { verbosity } = context().preferences as Preferences;
    const parsed = () => input.parsed;
    announcer.say(
      readAloud(state.root, config, {
        verbosity,
        parsed,
        ...(structsContext && { structsContext }),
      }),
    );
  };
  const onBlur = () => {
    clearInterval(polling);
    polling = undefined;
    announcer.empty();
  };
  /**
   * Works out the semantic styles and overlays again when focus comes or
   * goes, which they see.
   */
  const onFocusChange = () => drawPluginViews();
  const onSelectionChange = () => {
    if (document.activeElement !== textarea) return;
    const now = performance.now();
    const settled = now - focusedAt > 200 && now - keyAt > 200;
    const { selectionStart: start, selectionEnd: end } = textarea;
    const moved =
      settled &&
      textarea.value === placeholder &&
      start === end &&
      start !== middle;
    selectPlaceholder();
    // A rotor swipe moved the textarea's caret off the middle: it moves the
    // input's caret as Left or Right does, and is announced like it. A
    // selection is just put back, since there's no selecting by touch.
    if (moved) {
      const key = start < middle ? "ArrowLeft" : "ArrowRight";
      apply(undefined, { key, code: key });
    }
  };
  // A press on the drawn contents, or on the textarea under them, focuses
  // the textarea without moving its caret, which would be taken as a swipe.
  // With the primary button, it starts a pointer gesture (ADR 0024): the
  // selection follows the pointer, drawn as it goes, until the release
  // selects it in one transaction. A tap arrives as a press too.
  const onMouseDown = (event: MouseEvent) => {
    const pressed = event.target as Element;
    // Presses elsewhere in the element, as in an open help dialog, are left
    // alone.
    if (
      pressed !== element &&
      pressed !== textarea &&
      !contents.contains(pressed) &&
      !overlayLayer.element.contains(pressed)
    )
      return;
    event.preventDefault();
    textarea.focus();
    // Other buttons, and Ctrl+click on a Mac, which is a right-click, only
    // focus the input.
    if (event.button !== 0 || (platform === "mac" && event.ctrlKey)) return;
    endGesture();
    const point = { x: event.clientX, y: event.clientY };
    const hit = hitTest(root, point);
    const clicks = Math.min(Math.max(event.detail, 1), 3);
    if (clicks === 1) {
      const anchor = event.shiftKey ? state.selection.anchor : hit.position;
      gesture = { follow: (to) => selectTo(anchor, to), point };
    } else {
      // A click through an overlay is on the math beneath it.
      const beneath = overlayLayer.element.contains(pressed)
        ? mathAt(point)
        : pressed;
      const unit =
        clicks === 2
          ? chunkUnder(beneath, hit, point)
          : strandUnder(beneath, hit, point);
      gesture = {
        follow: (to) => growTo(state.root, unit, to, config, structsContext),
        point,
      };
    }
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    // While the pointer is outside the input, the selection keeps following
    // it, so the input scrolls on even when the pointer stays still.
    gesture.timer = setInterval(() => {
      const box = element.getBoundingClientRect();
      const { x, y } = gesture!.point;
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) {
        follow();
      }
    }, 50);
    follow();
  };
  /** The pointer gesture under way, while the primary button is held. */
  let gesture:
    | {
        follow: (to: Position) => Selection;
        point: Point;
        timer?: ReturnType<typeof setInterval>;
      }
    | undefined;
  /** Moves the drawn selection to where the pointer is now. */
  const follow = () => {
    if (!gesture) return;
    const next = gesture.follow(hitTest(root, gesture.point).position);
    if (
      preview &&
      samePosition(next.anchor, preview.anchor) &&
      samePosition(next.head, preview.head)
    ) {
      return;
    }
    preview = next;
    draw(false);
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const onMouseMove = (event: MouseEvent) => {
    if (!gesture) return;
    // The primary button was released where the input never heard it, as
    // outside the window: the gesture ends there.
    if (!(event.buttons & 1)) return finishGesture();
    gesture.point = { x: event.clientX, y: event.clientY };
    follow();
  };
  const onMouseUp = (event: MouseEvent) => {
    if (event.button === 0) finishGesture();
  };
  /** Ends the gesture, selecting what it drew in one transaction. */
  const finishGesture = () => {
    const selection = preview;
    endGesture();
    if (selection) input.act((tx) => tx.select(selection));
  };
  /** Stops following the pointer, and draws the state's own selection. */
  const endGesture = () => {
    if (!gesture) return;
    clearInterval(gesture.timer);
    gesture = undefined;
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    preview = undefined;
    draw(false);
  };
  /** The drawn math at a point, under any overlay, or else the textarea. */
  const mathAt = ({ x, y }: Point): Element =>
    document.elementsFromPoint(x, y).find((at) => contents.contains(at)) ??
    textarea;

  /**
   * The press on a pointer target under way (ADR 0032): from the press until
   * the release, whether or not it has become a drag.
   */
  let press: TargetPress | undefined;
  /**
   * A press on a pointer target. A part that drags with no threshold drags
   * at once, and the press never reaches the math. Otherwise the press also
   * starts the usual pointer gesture on the math beneath, which the drag
   * takes over once the pointer passes the threshold, and which a click that
   * takes an action ends without selecting.
   */
  const onPointerDown = (event: PointerEvent) => {
    const pressed =
      event.target instanceof Element
        ? overlayLayer.targetOf(event.target)
        : undefined;
    if (!pressed) return;
    if (!event.isPrimary || event.button !== 0) return;
    if (platform === "mac" && event.ctrlKey) return;
    endPress();
    const point = { x: event.clientX, y: event.clientY };
    press = {
      target: pressed,
      pointerId: event.pointerId,
      last: point,
      box: anchorBox(root, pressed.overlay.overlay.at) ?? {
        left: point.x,
        top: point.y,
        right: point.x,
        bottom: point.y,
      },
      count: Math.max(event.detail, 1),
      modifiers: modifiersOf(event),
      dragging: false,
      dx: 0,
      dy: 0,
      locked: false,
    };
    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerCancel);
    if (pressed.part.drag && (pressed.part.drag.threshold ?? 3) <= 0) {
      // Not a press on the math: no selection gesture starts.
      event.preventDefault();
      textarea.focus();
      startDrag();
    }
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    press.modifiers = modifiersOf(event);
    if (press.locked) {
      press.dx += event.movementX;
      press.dy += event.movementY;
    } else {
      press.dx += event.clientX - press.last.x;
      press.dy += event.clientY - press.last.y;
    }
    press.last = { x: event.clientX, y: event.clientY };
    if (!press.dragging) {
      const drag = press.target.part.drag;
      if (!drag || Math.hypot(press.dx, press.dy) < (drag.threshold ?? 3)) {
        return;
      }
      startDrag();
    }
    moveDrag();
  };
  const onPointerUp = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    if (press.dragging) return commitHeld();
    const { target: clicked, box, count, modifiers } = press;
    endPress();
    const { click } = clicked.part;
    if (!click) return;
    let result: TransactionResult | undefined;
    try {
      commitHeld();
      result = act(state, config, context(), (tx) =>
        click(tx, { box, count, ...modifiers }),
      );
    } catch (error) {
      reportError(error);
      return;
    }
    // A click that takes no action goes through to the math.
    if (!result) return;
    endGesture();
    applyEdit(result);
  };
  const onPointerCancel = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    if (press.dragging) cancelHeld();
    else endPress();
  };
  /**
   * Turns the press into a drag: the selection gesture on the math beneath
   * is dropped, a transaction is held from the state as it is, and the
   * pointer is locked or hidden if the part asks.
   */
  const startDrag = () => {
    if (!press) return;
    endGesture();
    commitHeld();
    press.dragging = true;
    press.held = { start: state, result: undefined };
    held = press.held;
    textarea.focus();
    const { drag } = press.target.part;
    // A layer over the page keeps the drag's cursor wherever the pointer
    // goes, or hides it where the pointer can't be locked.
    const targetElement = overlayLayer.targetElement(
      press.target.overlay.id,
      press.target.partPath,
    );
    const cover = document.createElement("div");
    cover.setAttribute("data-math-input-drag-cover", "");
    Object.assign(cover.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483647",
      cursor: drag?.lockPointer
        ? "none"
        : targetElement
          ? getComputedStyle(targetElement).cursor
          : "default",
      touchAction: "none",
    });
    document.body.append(cover);
    press.cover = cover;
    if (drag?.lockPointer && element.requestPointerLock) {
      try {
        const locking = element.requestPointerLock() as unknown;
        if (locking instanceof Promise) locking.catch(() => {});
      } catch {
        // The cover hides the pointer instead.
      }
    }
  };
  /** Runs the drag's `move` again, from the state the drag began from. */
  const moveDrag = () => {
    const current = press;
    if (!current?.dragging || !current.held || held !== current.held) return;
    const { drag } = current.target.part;
    try {
      updateHeld(current.held, (tx) =>
        drag!.move(tx, {
          dx: current.dx,
          dy: current.dy,
          box: current.box,
          locked: current.locked,
          ...current.modifiers,
        }),
      );
    } catch (error) {
      reportError(error);
      cancelHeld();
    }
  };
  /** The pointer was locked for a drag, or the browser took the lock back. */
  const onPointerLockChange = () => {
    if (!press?.dragging) return;
    if (document.pointerLockElement === element) {
      press.locked = true;
      moveDrag();
    } else if (press.locked) {
      // The browser takes the lock back on Escape, before the page hears it.
      press.locked = false;
      cancelHeld();
    }
  };
  /** Stops following a press on a pointer target, if any. */
  const endPress = () => {
    const ended = press;
    if (!ended) return;
    press = undefined;
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerCancel);
    ended.cover?.remove();
    if (ended.locked || document.pointerLockElement === element) {
      document.exitPointerLock();
    }
    if (ended.dragging) markDragging();
  };
  const onPointerOver = (event: PointerEvent) => {
    if (!config.overlays?.length) return;
    pointerAt = { x: event.clientX, y: event.clientY };
    overlayLayer.hover(pointerAt);
  };
  const onPointerLeave = () => {
    pointerAt = undefined;
    overlayLayer.hover(undefined);
  };

  /**
   * The chunk a double-click selects: the one holding the bead under the
   * pointer, or else the one on the side of the hit gap the pointer is on.
   * In an empty strand, just a caret.
   */
  const chunkUnder = (pressed: Element, hit: Hit, point: Point): Selection => {
    const under = beadUnder(root, pressed, point);
    if (under)
      return selectChunk(
        state.root,
        under.path,
        under.index,
        config,
        structsContext,
      );
    const { path, gap } = hit.position;
    const strand = strandAt(state.root, path);
    if (strand.length === 0) return caretAt(hit.position);
    const index = Math.min(
      Math.max(hit.after ? gap : gap - 1, 0),
      strand.length - 1,
    );
    return selectChunk(state.root, path, index, config, structsContext);
  };
  /**
   * The strand a triple-click selects: the one holding the bead under the
   * pointer, or else the hit gap's.
   */
  const strandUnder = (pressed: Element, hit: Hit, point: Point): Selection => {
    const path = beadUnder(root, pressed, point)?.path ?? hit.position.path;
    const length = strandAt(state.root, path).length;
    return { anchor: { path, gap: 0 }, head: { path, gap: length } };
  };

  let font: string | undefined;
  /** The fonts already warned about, so each is warned about once. */
  const warnedFonts = new Set<string>();
  /**
   * Warns if no stylesheet for the input's font is loaded: a font stylesheet
   * sets `--math-font` to its font's name on the inputs it draws.
   */
  const checkFont = () => {
    if (font === undefined || warnedFonts.has(font)) return;
    const loaded = getComputedStyle(element)
      .getPropertyValue("--math-font")
      .trim();
    if (loaded === font) return;
    warnedFonts.add(font);
    console.warn(
      `No stylesheet for the math font "${font}" is loaded; import "@math-libraries/input/fonts/${font}.css", or the stylesheet the math-font command wrote for it`,
    );
  };
  /** Marks the element with its math font, or unmarks it. */
  const setFont = (next: string | undefined) => {
    font = next;
    if (next === undefined) element.removeAttribute("data-math-font");
    else element.setAttribute("data-math-font", next);
    // Stylesheets may still be loading until the page has.
    if (document.readyState === "complete") checkFont();
  };

  draw(true);
  element.setAttribute("data-math-input", "");
  if (options.font !== undefined) setFont(options.font);
  element.append(
    textarea,
    ...(announcer.region ? [announcer.region] : []),
    contents,
    overlayLayer.element,
  );
  selectPlaceholder();
  placeAll();
  textarea.addEventListener("keydown", onKeyDown);
  textarea.addEventListener("keyup", onKeyUp);
  for (const type of clipboardEvents) {
    textarea.addEventListener(type, onClipboard);
  }
  textarea.addEventListener("focus", onFocus);
  textarea.addEventListener("blur", onBlur);
  textarea.addEventListener("focus", selectPlaceholder);
  textarea.addEventListener("focus", placeTextarea);
  textarea.addEventListener("input", selectPlaceholder);
  document.addEventListener("selectionchange", onSelectionChange);
  element.addEventListener("mousedown", onMouseDown);
  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerOver);
  element.addEventListener("pointerleave", onPointerLeave);
  document.addEventListener("pointerlockchange", onPointerLockChange);
  textarea.addEventListener("focus", onFocusChange);
  textarea.addEventListener("blur", onFocusChange);
  element.addEventListener("scroll", placeTextarea);
  element.addEventListener("scroll", placeOverlays);
  document.addEventListener("scroll", placeFloats, {
    capture: true,
    passive: true,
  });
  window.addEventListener("resize", placeFloats);
  if (document.readyState !== "complete") {
    window.addEventListener("load", checkFont);
  }
  // The contents move when the input or they change size, and when a font
  // loads, which can change the contents' shape without their size.
  const resized = new ResizeObserver(placeAll);
  resized.observe(element);
  resized.observe(contents);
  document.fonts.addEventListener("loadingdone", placeAll);

  /** Checks a new config against the state, then draws and reads with it. */
  const applyConfig = (next: InputConfig) => {
    checkState(state, next);
    if (held) checkState(held.start, next);
    config = next;
    setHelpHint();
    draw(true);
    // A drag survives new plugins, unless its own plugin is gone.
    if (
      press?.dragging &&
      !config.overlays?.some((o) => o.plugin === press!.target.overlay.plugin)
    ) {
      cancelHeld();
    }
  };

  const input: Input = {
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
    get plugins() {
      return plugins;
    },
    set plugins(next) {
      applyConfig(withGrammar(resolvePlugins(next, overrides)));
      plugins = next;
    },
    get overrides() {
      return overrides;
    },
    set overrides(next) {
      applyConfig(withGrammar(resolvePlugins(plugins, next)));
      overrides = next;
    },
    setPlugins(nextPlugins, nextOverrides) {
      applyConfig(withGrammar(resolvePlugins(nextPlugins, nextOverrides)));
      plugins = nextPlugins;
      overrides = nextOverrides;
    },
    get grammar() {
      return grammar;
    },
    set grammar(next) {
      resolvedGrammar = next ? resolveGrammar(next) : undefined;
      grammar = next;
      applyConfig(withGrammar(config));
    },
    get structsContext() {
      return structsContext;
    },
    set structsContext(next) {
      structsContext = next;
    },
    get parsed() {
      return parseContents(state.root, config, structsContext);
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
      setHelpHint();
    },
    get preferenceOptions() {
      return preferenceOptions;
    },
    set preferenceOptions(next) {
      checkPreferenceOptions(next);
      preferenceOptions = next;
    },
    get showHelp() {
      return showHelp;
    },
    set showHelp(next) {
      showHelp = next;
    },
    get helpHint() {
      return helpHint;
    },
    set helpHint(next) {
      helpHint = next;
      setHelpHint();
    },
    get font() {
      return font;
    },
    set font(next) {
      setFont(next);
    },
    act(body) {
      commitHeld();
      const handled = act(state, config, context(), body);
      if (handled) applyEdit(handled);
    },
    hold() {
      commitHeld();
      const transaction: Held = { start: state, result: undefined };
      held = transaction;
      return {
        update(body) {
          if (held !== transaction) {
            throw new Error(
              "held.update was called after its held transaction ended: it was committed or cancelled, or another edit committed it. Check held.active, and call input.hold() again for a new one.",
            );
          }
          updateHeld(transaction, body);
        },
        commit() {
          if (held === transaction) commitHeld();
        },
        cancel() {
          if (held === transaction) cancelHeld();
        },
        get active() {
          return held === transaction;
        },
      };
    },
    on(type, listener) {
      listeners[type].add(listener);
      return () => {
        listeners[type].delete(listener);
      };
    },
    focus() {
      textarea.focus();
    },
    blur() {
      textarea.blur();
    },
    destroy() {
      textarea.removeEventListener("keydown", onKeyDown);
      textarea.removeEventListener("keyup", onKeyUp);
      for (const type of clipboardEvents) {
        textarea.removeEventListener(type, onClipboard);
      }
      textarea.removeEventListener("focus", onFocus);
      textarea.removeEventListener("blur", onBlur);
      onBlur();
      textarea.removeEventListener("focus", selectPlaceholder);
      textarea.removeEventListener("focus", placeTextarea);
      textarea.removeEventListener("input", selectPlaceholder);
      document.removeEventListener("selectionchange", onSelectionChange);
      element.removeEventListener("mousedown", onMouseDown);
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", onPointerOver);
      element.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      textarea.removeEventListener("focus", onFocusChange);
      textarea.removeEventListener("blur", onFocusChange);
      element.removeEventListener("scroll", placeOverlays);
      document.removeEventListener("scroll", placeFloats, { capture: true });
      window.removeEventListener("resize", placeFloats);
      window.removeEventListener("load", checkFont);
      held = undefined;
      endPress();
      endGesture();
      element.removeEventListener("scroll", placeTextarea);
      resized.disconnect();
      document.fonts.removeEventListener("loadingdone", placeAll);
      for (const box of highlight) box.remove();
      announcer.destroy();
      for (const help of element.querySelectorAll("[data-math-input-help]")) {
        help.remove();
      }
      textarea.remove();
      contents.remove();
      overlayLayer.clear();
      overlayLayer.element.remove();
      element.removeAttribute("data-math-input");
      if (font !== undefined) element.removeAttribute("data-math-font");
      listeners.input.clear();
      listeners.selectionchange.clear();
    },
  };
  return input;
}

/**
 * A transaction held open: the state it began from, and what its last update
 * left, if that took an action.
 */
interface Held {
  start: InputState;
  result: TransactionResult | undefined;
}

/** A press on a pointer target, from the press to the release. */
interface TargetPress {
  target: DrawnTarget;
  pointerId: number;
  /** Where the pointer was last, to add up how far it has moved. */
  last: Point;
  /** The box the target's overlay covered at the press. */
  box: Box;
  count: number;
  modifiers: PointerModifiers;
  /** Whether it has become a drag. */
  dragging: boolean;
  /** How far the pointer has moved since the press. */
  dx: number;
  dy: number;
  locked: boolean;
  /** The drag's held transaction. */
  held?: Held;
  /** The layer over the page that keeps or hides the cursor. */
  cover?: HTMLElement;
}

/** The modifiers an event says are held. */
function modifiersOf(event: MouseEvent | KeyboardEvent): PointerModifiers {
  return {
    shift: event.shiftKey,
    ctrl: event.ctrlKey,
    alt: event.altKey,
    meta: event.metaKey,
  };
}

/** The default help hint: "Option Shift H for math commands". */
const defaultHelpHint = (keys: string) => `${keys} for math commands`;

/**
 * The first keys, spoken for the platform, of a key handler that opens
 * help, with `help` or without, found by pressing each key handler's keys
 * in the config, or `undefined` if none does. Every key handler runs, on an
 * empty input, whenever the config or platform changes.
 */
function helpKeys(config: InputConfig, platform: Platform): string | undefined {
  const state = stateHolding([]);
  for (const handler of config.helpOrder.keyHandlers) {
    for (const entry of handler.keys ?? []) {
      const each = shortcutKeys(entry, platform);
      const physical = /^[A-Z]$/.test(each.key)
        ? `Key${each.key}`
        : /^[0-9]$/.test(each.key)
          ? `Digit${each.key}`
          : undefined;
      const press: KeyPress = {
        key: each.key,
        ...(physical && { code: physical }),
        ...Object.fromEntries(each.modifiers.map((m) => [m, true])),
      };
      try {
        const handled = handleKeyPress(state, press, config, {
          platform,
          reading: true,
        });
        if (handled?.showHelp) return keysSpoken(each);
      } catch {
        // A key handler that can't take this press doesn't open help.
      }
    }
  }
  return undefined;
}

/**
 * Makes the textarea cover the element's padding box, where it shows when
 * scrolled, and moves its own caret onto the drawn caret with its padding,
 * as tall as the drawn caret through its font size (ADR 0020). The text
 * before its caret is zero-width spaces, which take no width.
 */
function coverInput(
  element: HTMLElement,
  textarea: HTMLTextAreaElement,
  caret: HTMLElement,
): void {
  // It goes back to the start first. Placed where the contents were
  // scrolled to, it would hold that much scroll area open after the contents
  // shrink, and the browser could never scroll back. At the start, it fits
  // in any scroll area, so the scroll position is clamped to the contents
  // before it's read below.
  Object.assign(textarea.style, { left: "0px", top: "0px" });
  // Absolute positions are measured from the padding box, inside the border,
  // and scroll with the contents. Its size is a percentage of that box, since
  // `clientWidth` and `clientHeight` are rounded, and a hair too big also
  // holds scroll area open.
  const outer = element.getBoundingClientRect();
  const drawn = caret.getBoundingClientRect();
  const width = element.clientWidth;
  const height = element.clientHeight;
  const x = drawn.left - (outer.left + element.clientLeft);
  const y = drawn.top - (outer.top + element.clientTop);
  const clamp = (value: number, max: number) =>
    `${Math.max(0, Math.min(value, max))}px`;
  Object.assign(textarea.style, {
    left: `${element.scrollLeft}px`,
    top: `${element.scrollTop}px`,
    width: "100%",
    height: "100%",
    paddingLeft: clamp(x, width),
    paddingTop: clamp(y, height - drawn.height),
    fontSize: `${drawn.height}px`,
  });
}

/**
 * Makes one of the highlight's rectangles over a box of the page. Absolute
 * positions are measured from the input's padding box and scroll with the
 * contents, so the scroll position is added back.
 */
function drawBox(element: HTMLElement, box: Box): HTMLElement {
  const outer = element.getBoundingClientRect();
  const drawn = document.createElement("span");
  drawn.setAttribute("aria-hidden", "true");
  drawn.setAttribute("data-highlight", "");
  Object.assign(drawn.style, {
    position: "absolute",
    pointerEvents: "none",
    left: `${box.left - (outer.left + element.clientLeft) + element.scrollLeft}px`,
    top: `${box.top - (outer.top + element.clientTop) + element.scrollTop}px`,
    width: `${box.right - box.left}px`,
    height: `${box.bottom - box.top}px`,
  });
  return drawn;
}

const preferenceNames = Object.keys(preferenceValues) as PreferenceName[];

/** Throws if a preference's starting value isn't allowed, or none is. */
function checkPreferenceOptions(options: PreferenceOptions): void {
  for (const name of preferenceNames) resolvePreference(name, options[name]);
}

/**
 * What the hidden textarea holds (ADR 0015): four zero-width spaces, which
 * screen readers don't read, with the caret between the second and third, so
 * a touch screen reader's rotor swipe has something to move the caret
 * through either way.
 */
const placeholder = "\u200B".repeat(4);
const middle = placeholder.length / 2;
const centered = { value: placeholder, start: middle, end: middle };

const clipboardEvents = ["copy", "cut", "paste"] as const;

/** Keys that are only modifiers, which don't end a pointer gesture. */
const modifierKeys = new Set(["Shift", "Control", "Alt", "Meta", "OS"]);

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
