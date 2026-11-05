import {
  defaultBeadTypes,
  checkKnownBeadTypes,
  checkPosition,
  samePosition,
  strandAt,
  type Position,
  type Strand,
  type StructsParseResult,
} from "@math-libraries/beads";
import type { Context } from "@math-libraries/structs";
import { beadsMimeType } from "../clipboard.js";
import {
  checkConfig,
  detectPlatform,
  type InputConfig,
  type InputContext,
  type Platform,
} from "../config.js";
import { defaultShorthands } from "../default-shorthands.js";
import { development } from "../development.js";
import { caretAt } from "../edit.js";
import { act, handleKeyPress } from "../handle-key-press.js";
import { defaultKeyHandlers } from "../key-handlers/index.js";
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
import {
  checkReaders,
  readAloud,
  type BeadReaders,
  type RunReader,
} from "../reading.js";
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
import { beadUnder, hitTest, type Hit, type Point } from "./pointer.js";
import type { BeadRenderers } from "../renderer.js";
import { defaultShowHelp } from "./help.js";
import { storeFor } from "./preference-stores.js";
import { defaultRenderers } from "./renderers.js";
import { withOwnReaders, withOwnRenderers } from "../define-bead.js";
import { defaults } from "../built-in-plugins.js";
import {
  resolvePlugins,
  type MathPlugin,
  type Overrides,
  type UntypedOverrides,
} from "../plugin.js";
import { defaultReaders } from "../readers.js";
import { defaultRunReaders } from "../run-readers.js";

/** The plugins of an input given none: `[defaults()]`. */
type DefaultPlugins = readonly [ReturnType<typeof defaults>];

/**
 * What `createInput` takes. `Plugins` is the plugin list's type, from which
 * the keys of `overrides` are inferred.
 */
export interface CreateInputOptions<
  Plugins extends readonly MathPlugin[] = readonly MathPlugin[],
> {
  /**
   * The plugins the input is made of, the whole list (ADR 0029): the input
   * has their bead types, key handlers, shorthands, parselets and run
   * readers, and nothing else. Give this or `config`, not both. With
   * neither, `[defaults()]`.
   */
  plugins?: Plugins;
  /**
   * Overrides of how the plugins' bead types are drawn or read aloud, keyed
   * by bead type name: `{ fraction: { read: … } }`. Each replaces a bead
   * type's whole `render` or `read`, after the plugins' own overrides. With
   * no `plugins`, of `defaults()`'s bead types. Not with `config`.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /**
   * The input's config. Bead types, key handlers and shorthands left out are
   * `defaultBeadTypes`, `defaultKeyHandlers` and `defaultShorthands` (ADR
   * 0023).
   */
  config?: Partial<InputConfig>;
  /**
   * The bead renderers, keyed by bead type name. Every bead type in the
   * config needs one: spread in `defaultRenderers` for the built-ins. By
   * default, `defaultRenderers`.
   */
  renderers?: BeadRenderers;
  /**
   * The bead readers, keyed by bead type name, which say how beads are read
   * aloud (ADR 0016). Every bead type in the config needs one: spread in
   * `defaultReaders` for the built-ins. By default, `defaultReaders` (ADR
   * 0028).
   */
  readers?: BeadReaders;
  /**
   * Run readers, in priority order, which read runs of beads, such as
   * digits, as one (ADR 0016), or `[]` for none. By default,
   * `defaultRunReaders` (ADR 0028).
   */
  runReaders?: readonly RunReader[];
  /**
   * What symbols mean for the config's parselets, such as which name
   * functions. It changes from question to question, so it goes here,
   * beside the config. By default, the empty context. Only used when the
   * config has parselets.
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
   * other words or sections with `defineShowHelp`. To leave help out,
   * filter out its key handler, `showHelpKeyHandler`.
   */
  showHelp?: (input: Input) => void;
  /**
   * The hint the hidden textarea gives as its `aria-description`, given the
   * help key as spoken for the platform, such as "Option Shift H". By
   * default, "Option Shift H for math commands". Return `undefined` for no
   * hint. There is none while no key handler in the config opens help.
   */
  helpHint?: (keys: string) => string | undefined;
}

/**
 * The events an input reports to listeners added with `input.on`, and what
 * each listener is given. Each is reported after an edit made by a key press
 * or `act`, once the input is drawn: never when the state or value is
 * replaced from code, nor when a press changes neither the contents nor the
 * selection, as opening help or a review command does.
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
   * The plugins the input is made of, or `undefined` when it was given a
   * config. Setting them replaces the whole list and redraws everything,
   * keeping the selection.
   */
  get plugins(): readonly MathPlugin[] | undefined;
  set plugins(next: readonly MathPlugin[]);
  /**
   * The input author's overrides of how the plugins' bead types are drawn
   * or read aloud, if any. Setting them redraws and rereads everything,
   * keeping the selection; setting plugins keeps them, and setting a config
   * clears them. Throws if one names a bead type no plugin defines, or if
   * the input isn't made of plugins.
   */
  get overrides(): UntypedOverrides | undefined;
  set overrides(next: UntypedOverrides | undefined);
  /**
   * Everything in the input, as one config: for an input made of plugins,
   * what they combine into (see `resolvePlugins`). Setting it redraws
   * everything, keeping the selection.
   */
  config: InputConfig;
  /** Setting them redraws everything, keeping the selection. */
  renderers: BeadRenderers;
  /** The bead readers. Throws if a bead type in the config has none. */
  readers: BeadReaders;
  /**
   * The run readers, in priority order: those set, or else the config's, or
   * else `defaultRunReaders`.
   */
  runReaders: readonly RunReader[];
  /**
   * What symbols mean for the config's parselets (see
   * `CreateInputOptions.structsContext`).
   */
  structsContext: Context | undefined;
  /**
   * The contents parsed with the config's parselets and the structs context,
   * or `undefined` when the config has no parselets. It follows the
   * contents: they're parsed when this is read, at most once for the same
   * contents, parselets and structs context.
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
   * Calls `listener` with the new state each time the input reports `type`
   * (see `InputEventMap`), such as `input.on("input", (state) => …)`, until
   * the function it returns is called or the input is destroyed. Adding the
   * same listener twice calls it once. A listener that throws doesn't stop
   * the others: its error is reported, as from an event listener.
   */
  on<K extends keyof InputEventMap>(
    type: K,
    listener: (value: InputEventMap[K]) => void,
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
 * an input from `defaults()`, every built-in plugin (ADR 0029). Throws if no element matches
 * the selector, if the config is invalid, if a bead type in it has no bead renderer or bead reader, or
 * if a bead renderer or bead reader is listed under another bead type's name.
 */
export function createInput<
  const Plugins extends readonly MathPlugin[] = DefaultPlugins,
>(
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
  if (options.plugins && options.config) {
    throw new Error("Give createInput plugins or a config, not both.");
  }
  if (options.overrides && options.config) {
    throw new Error("Overrides need plugins: give createInput a plugin list.");
  }
  // With neither plugins nor a config, the input is made of the defaults
  // (ADR 0029).
  let plugins: readonly MathPlugin[] | undefined =
    options.plugins ?? (options.config ? undefined : [defaults()]);
  let overrides = options.overrides as UntypedOverrides | undefined;
  let config = plugins
    ? resolvePlugins(plugins, overrides)
    : withDefaults(options.config ?? {});
  let renderers: BeadRenderers = options.renderers ?? defaultRenderers;
  let readers: BeadReaders = options.readers ?? defaultReaders;
  // The run readers set, if any. The input reads with `runReaders`.
  let ownRunReaders = options.runReaders;
  let runReaders: readonly RunReader[] =
    ownRunReaders ?? config.runReaders ?? defaultRunReaders;
  // What the input draws and reads with: the records, with the bead types'
  // own `render` and `read` in place (ADR 0029).
  let drawnWith = withOwnRenderers(config.beadTypes, renderers);
  let readWith = withOwnReaders(config.beadTypes, readers);
  let structsContext = options.structsContext;
  checkConfig(config);
  checkRenderers(config, drawnWith);
  checkReaders(config, readWith);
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
    const keys = helpKeys(config, platform, { readers: readWith, runReaders });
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

  let root: DrawnStrand = { element: contents, beads: [] };
  let drawer = new Drawer(config, drawnWith);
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
      drawer = new Drawer(config, drawnWith);
    }
    drawer.drawStrand(root, state.root);
    const selection = preview ?? state.selection;
    placeCaret(root, caret, selection.head);
    const range = rangeOf(state.root, selection, config);
    inRange = rangeElements(root, range);
    for (const covered of inRange) mark(covered, "data-in-range", true);
    placeHighlight();
    placeTextarea();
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
  };

  /** Replaces the state from code, without calling listeners. */
  const replaceState = (next: InputState) => {
    checkState(next, config);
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
      // Read with to make the default announcements (ADR 0016).
      reading: { readers: readWith, runReaders },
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
    // Both events report this edit's state, even if an `input` listener
    // replaces it.
    const after = state;
    const { anchor, head } = after.selection;
    if (after.root !== before.root) report("input", after);
    if (
      !samePosition(anchor, before.selection.anchor) ||
      !samePosition(head, before.selection.head)
    ) {
      report("selectionchange", after);
    }
    if (handled.showHelp) showHelp(input);
  };

  /** The listeners added with `on`, by event. */
  const listeners: {
    [K in keyof InputEventMap]: Set<(value: InputEventMap[K]) => void>;
  } = { input: new Set(), selectionchange: new Set() };
  /**
   * Calls each listener to `type`, reporting any error as an event listener's
   * is, so one that throws doesn't stop the others or the edit.
   */
  const report = <K extends keyof InputEventMap>(
    type: K,
    value: InputEventMap[K],
  ) => {
    for (const listener of [...listeners[type]]) {
      try {
        listener(value);
      } catch (error) {
        reportError(error);
      }
    }
  };

  /**
   * Passes the press to `handleKeyPress` and, if a key handler takes it,
   * cancels the event, if any, applies the edit and returns it.
   */
  const apply = (event: Event | undefined, press: KeyPress) => {
    const handled = handleKeyPress(state, press, config, context());
    if (!handled) return undefined;
    event?.preventDefault();
    applyEdit(handled);
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
    return handled;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    keyAt = performance.now();
    if (event.isComposing) return;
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
  const onKeyUp = () => {
    keyAt = performance.now();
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
        readers: readWith,
        runReaders,
        verbosity,
        parsed,
      }),
    );
  };
  const onBlur = () => {
    clearInterval(polling);
    polling = undefined;
    announcer.empty();
  };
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
      !contents.contains(pressed)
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
      const unit =
        clicks === 2
          ? chunkUnder(pressed, hit, point)
          : strandUnder(pressed, hit, point);
      gesture = {
        follow: (to) => growTo(state.root, unit, to, runReaders),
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
  /**
   * The chunk a double-click selects: the one holding the bead under the
   * pointer, or else the one on the side of the hit gap the pointer is on.
   * In an empty strand, just a caret.
   */
  const chunkUnder = (pressed: Element, hit: Hit, point: Point): Selection => {
    const under = beadUnder(root, pressed, point);
    if (under)
      return selectChunk(state.root, under.path, under.index, runReaders);
    const { path, gap } = hit.position;
    const strand = strandAt(state.root, path);
    if (strand.length === 0) return caretAt(hit.position);
    const index = Math.min(
      Math.max(hit.after ? gap : gap - 1, 0),
      strand.length - 1,
    );
    return selectChunk(state.root, path, index, runReaders);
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

  draw(true);
  element.setAttribute("data-math-input", "");
  element.append(
    textarea,
    ...(announcer.region ? [announcer.region] : []),
    contents,
  );
  selectPlaceholder();
  placeAll();
  warnOfMissingStylesheets(element, config);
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
  element.addEventListener("scroll", placeTextarea);
  // The contents move when the input or they change size, and when a font
  // loads, which can change the contents' shape without their size.
  const resized = new ResizeObserver(placeAll);
  resized.observe(element);
  resized.observe(contents);
  document.fonts.addEventListener("loadingdone", placeAll);

  /** Checks a new config, then draws and reads with it. */
  const useConfig = (next: InputConfig) => {
    checkConfig(next);
    const nextDrawnWith = withOwnRenderers(next.beadTypes, renderers);
    const nextReadWith = withOwnReaders(next.beadTypes, readers);
    checkRenderers(next, nextDrawnWith);
    checkReaders(next, nextReadWith);
    checkState(state, next);
    config = next;
    drawnWith = nextDrawnWith;
    readWith = nextReadWith;
    runReaders = ownRunReaders ?? config.runReaders ?? defaultRunReaders;
    setHelpHint();
    draw(true);
    warnOfMissingStylesheets(element, config);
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
    set config(next) {
      useConfig(next);
      plugins = undefined;
      overrides = undefined;
    },
    get plugins(): readonly MathPlugin[] | undefined {
      return plugins;
    },
    set plugins(next: readonly MathPlugin[]) {
      useConfig(resolvePlugins(next, overrides));
      plugins = next;
    },
    get overrides(): UntypedOverrides | undefined {
      return overrides;
    },
    set overrides(next: UntypedOverrides | undefined) {
      if (!plugins) {
        throw new Error("Overrides need plugins: set the input's plugins.");
      }
      useConfig(resolvePlugins(plugins, next));
      overrides = next;
    },
    get renderers() {
      return renderers;
    },
    set renderers(next) {
      const nextDrawnWith = withOwnRenderers(config.beadTypes, next);
      checkRenderers(config, nextDrawnWith);
      renderers = next;
      drawnWith = nextDrawnWith;
      draw(true);
    },
    get readers() {
      return readers;
    },
    set readers(next) {
      const nextReadWith = withOwnReaders(config.beadTypes, next);
      checkReaders(config, nextReadWith);
      readers = next;
      readWith = nextReadWith;
    },
    get runReaders() {
      return runReaders;
    },
    set runReaders(next) {
      ownRunReaders = next;
      runReaders = next;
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
    act(body) {
      const handled = act(state, config, context(), body);
      if (handled) applyEdit(handled);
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
      element.removeAttribute("data-math-input");
      listeners.input.clear();
      listeners.selectionchange.clear();
    },
  };
  return input;
}

/** The default help hint: "Option Shift H for math commands". */
const defaultHelpHint = (keys: string) => `${keys} for math commands`;

/** The stylesheet properties already warned about on this page. */
const warnedStylesheets = new Set<string>();

/**
 * In development, warns about each plugin whose stylesheet isn't loaded: the
 * custom property it defines isn't set on the input (see
 * `PluginContents.stylesheet`). Each is warned about once a page. An input
 * that isn't on the page yet has no styles to check.
 */
function warnOfMissingStylesheets(element: HTMLElement, config: InputConfig) {
  if (!development || !element.isConnected) return;
  const style = getComputedStyle(element);
  for (const { plugin, property } of config.stylesheets ?? []) {
    if (warnedStylesheets.has(property)) continue;
    if (style.getPropertyValue(property).trim() !== "") continue;
    warnedStylesheets.add(property);
    console.warn(
      `The plugin "${plugin}" has a stylesheet that isn't loaded, so its ` +
        `bead types are drawn unstyled. Import the stylesheet its package ` +
        `ships (it sets ${property} on [data-math-input]); for the ` +
        `built-ins, @math-libraries/input/dom/defaults.css has them all.`,
    );
  }
}

/**
 * The first keys, spoken for the platform, of a key handler that opens
 * help, with `help` or without, found by pressing each key handler's keys
 * in the config, or `undefined` if none does. Every key handler runs, on an
 * empty input, whenever the config or platform changes.
 */
function helpKeys(
  config: InputConfig,
  platform: Platform,
  reading: InputContext["reading"],
): string | undefined {
  const state = stateHolding([]);
  for (const handler of (config.helpOrder ?? config).keyHandlers) {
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
          ...(reading && { reading }),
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
