import {
  defaultGrammar,
  resolveGrammar,
  strandAt,
  type FormatReadResult,
  type Grammar,
  type GrammarPiece,
  type PathStep,
  type Position,
  type Strand,
  type StructsParseResult,
} from "@bamboo-math/strands";
import {
  checkKnownBeadTypes,
  checkPosition,
  samePosition,
} from "../strand-helpers.js";
import type { Context } from "@bamboo-math/structs";
import { beadsMimeType, type ClipboardContent } from "../clipboard.js";
import {
  clipboardFormatsOf,
  missingWriters,
  type ClipboardFormats,
} from "../clipboard-formats.js";
import {
  detectPlatform,
  type InputConfig,
  type InputContext,
  type Platform,
} from "../config.js";
import { caretAt } from "../edit.js";
import { act, handleKeyPress } from "../handle-key-press.js";
import type { KeyPress } from "../key-press.js";
import {
  allPlugins,
  checkModeNames,
  defaultModes,
  formatUses,
  onlyKnownModes,
  resolveModes,
  withModes,
  type EditingMode,
  type ResolvedMode,
} from "../modes.js";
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
import { bracketGroups } from "../bracket-groups.js";
import { highlightBoxes, type Box } from "./highlight.js";
import { anchorBox, OverlayLayer, type DrawnTarget } from "./overlays.js";
import { SemanticStyles } from "./semantic-styles.js";
import type { PointerModifiers } from "../overlay.js";
import type { PluginView } from "../view.js";
import { beadUnder, hitTest, type Hit, type Point } from "./pointer.js";
import { TextField } from "./text-field.js";
import { helpScreen } from "./help.js";
import { storeFor } from "./preference-stores.js";
import { defaults, type DefaultPlugins } from "../presets/defaults.js";
import {
  pluginOfBeadType,
  type MathPlugin,
  type MountSource,
  type Overrides,
  type PluginList,
  type UntypedOverrides,
} from "../plugin.js";

/**
 * The options {@link createInput} takes, all of them
 * optional.
 *
 * `Plugins` is the type of the plugin list. The bead type names allowed as
 * keys of `overrides` are inferred from it.
 */
export interface CreateInputOptions<
  Plugins extends PluginList = readonly MathPlugin[],
> {
  // ADR 0043.
  /**
   * The ways the user can edit the input, made with {@link richMode} and
   * {@link textMode}. They share the contents, the grammar and the bead types,
   * and the user switches between them with Alt+Shift+F (Option+Shift+F on a
   * Mac) or on the help screen. Defaults to {@link defaultModes}: the
   * drawn math, plain text, LaTeX, and Nemeth and UEB braille.
   *
   * Give `[richMode("math")]` to offer only the drawn math.
   *
   * The mode an input is in is the user preference `editingMode`, so it starts
   * at the first one unless `preferenceOptions.editingMode` says otherwise,
   * inputs that share its store switch together, and setting the store from
   * the page switches them too.
   */
  modes?: readonly EditingMode[];
  // ADR 0029.
  /**
   * The complete list of plugins the input is made
   * of. The input gets their bead types, key handlers, shorthands and run
   * readers, and nothing else, so a list that leaves out `defaults()` has
   * none of the built-in features. Defaults to `[defaults()]`.
   */
  plugins?: Plugins;
  // ADR 0031.
  /**
   * The grammar pieces the contents are parsed
   * with, combined the way {@link resolveGrammar} combines them. Plugins
   * don't add to the grammar. Defaults to `[defaultGrammar()]`. With `null`,
   * the contents aren't parsed and {@link Input.parsed} is `undefined`.
   */
  grammar?: readonly GrammarPiece[] | null;
  /**
   * Replacements for how bead types are drawn or
   * read aloud, keyed by bead type name, such as `{ fraction: { read: … } }`.
   * Each one replaces the bead type's whole `render` or `read`, and is
   * applied after any overrides the plugins give. The names must be bead
   * types from `plugins`, or from `defaults()` when `plugins` is left out.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /**
   * What symbols mean when the contents are
   * parsed, such as which names are functions. It usually changes from one
   * question to the next, which is why it's given here and not in the
   * grammar. Defaults to an empty context. It has no effect when `grammar` is
   * `null`.
   */
  structsContext?: Context;
  // Root ADR 0006.
  /**
   * The formats copied and pasted, keyed by the MIME type each is on the
   * clipboard as. Defaults to `plainText()` from `@bamboo-math/plain-text` as
   * `text/plain`, and `latex()` from `@bamboo-math/latex` as
   * `application/x-latex`. Each format also gets the pieces the plugins bring
   * for it (`formatPieces`), so a plugin's beads are written and read too.
   *
   * Beads are always copied as well, and pasted first, so math moves between
   * inputs without loss. `{}` leaves only those. After them, pasting takes the
   * first format whose text reads whole, `text/plain` last. Plain text that
   * isn't math is pasted as its characters.
   *
   * If a format can't write one of the bead types, a warning is logged to the
   * console, and that type's beads are copied as only their contents.
   */
  clipboard?: ClipboardFormats;
  /**
   * The starting contents, as a root strand, with
   * the caret at the end. Give either this or `state`; if both are given,
   * `state` wins. With neither, the input starts empty.
   */
  value?: Strand;
  /**
   * The starting contents, selection and undo
   * history. Takes priority over `value`.
   */
  state?: InputState;
  // Issue #139.
  /**
   * The input's accessible label. Screen readers
   * say "math input" after the label, so name what the input is for, such
   * as "Answer to problem 1". A label like "Math" would be heard as "Math,
   * math input".
   */
  label?: string;
  // ADR 0037.
  /**
   * Whether the user is kept from changing the
   * contents, as a `<textarea readonly>` is. Defaults to `false`.
   *
   * A read-only input still takes focus and stays in the tab order, its
   * selection still moves by keyboard and pointer, copying still works, and
   * screen readers read it and say it's read-only. Typing, deleting,
   * pasting, cutting, undo and redo, shorthands, and edits made by key
   * handlers and pointer targets do nothing. Code can still change the
   * contents, by setting {@link Input.value} or {@link Input.state}, or with
   * {@link Input.act} or {@link Input.hold}.
   *
   * The element is marked with `data-readonly`, for styling. It's still
   * drawn as a field, as a read-only text field is. To show it as plain
   * math, drop the field's box: the default stylesheet's rules have no
   * specificity, so any rule overrides them.
   *
   * @example
   * ```css
   * [data-bamboo][data-readonly] {
   *   border: none;
   *   padding: 0;
   *   background: none;
   *   width: auto;
   * }
   * ```
   */
  readOnly?: boolean;
  // ADR 0038.
  /**
   * Whether the input is disabled, as a
   * `<textarea disabled>` is. Defaults to `false`.
   *
   * A disabled input can't be focused, by the user or by code, and leaves
   * the tab order; screen readers say it's unavailable. Nothing the user
   * does changes its contents or its selection, and overlays that only edit
   * draw nothing. Code can still change the contents, by setting
   * {@link Input.value} or {@link Input.state}, or with {@link Input.act} or
   * {@link Input.hold}.
   *
   * The element is marked with `data-disabled`, for styling, and the
   * default stylesheet dims it as browsers dim a disabled field. It's
   * independent of {@link CreateInputOptions.readOnly}: an input can be
   * both, and is then as a disabled one.
   */
  disabled?: boolean;
  // ADR 0015.
  /**
   * The platform key presses come from. It decides
   * whether `Mod` in a key handler's keys means Cmd or Ctrl, and whether
   * typed characters are announced. Defaults to the platform the input
   * detects from the browser; set it to try another platform's behavior on
   * any machine.
   */
  platform?: Platform;
  // ADR 0018.
  /**
   * For each user preference, its starting value,
   * the values the user may choose from, and its preference store, each part
   * optional. A preference with no store is kept in localStorage under
   * `math-input:` followed by its name, which every input on the site
   * shares, in every tab.
   */
  preferenceOptions?: PreferenceOptions;
  /**
   * Called with a user preference's name and new
   * value when a key press or {@link Input.act} changes it, after the value
   * is written to the preference store. Changes made to a store from outside
   * the input don't call it.
   */
  onPreferenceChange?: <K extends PreferenceName>(
    name: K,
    value: Preferences[K],
  ) => void;
  // ADR 0021.
  /**
   * Receives the text of each announcement, so that
   * announcements can go through an announcer the page already has. When
   * this is given, the input doesn't create its own live region. Only the
   * last message of a burst is passed on, and clearing old messages,
   * handling repeats and deciding where messages are spoken are left to this
   * function.
   */
  announce?: (message: string) => void;
  // ADR 0022.
  /**
   * Opens the help screen. The input calls it when
   * a key handler calls `tx.showHelp()`, as the help keys Alt+Shift+H
   * (Option+Shift+H on a Mac) and Ctrl+/ do, and when code calls
   * `input.act((tx) => tx.showHelp())`. Defaults to {@link helpScreen}`()`.
   * Pass `helpScreen(options)` for the same dialog with other wording or
   * sections.
   *
   * To leave help out altogether, leave out the key handler that opens it,
   * `showHelpKeyHandler`, which comes with the `screenReader` plugin.
   */
  showHelp?: (input: Input) => void;
  /**
   * Writes the hint the input gives screen readers
   * as its `aria-description`, from the help key as it's spoken on the
   * platform, such as "Option Shift H". Return `undefined` for no hint. The
   * default hint is "Option Shift H for math commands". No hint is given
   * when none of the input's key handlers opens help.
   */
  helpHint?: (keys: string) => string | undefined;
  // ADR 0033.
  /**
   * The name of the math font to draw the input
   * in, such as `"stix-two"`. This only sets `data-bamboo-font` on the element:
   * the font's stylesheet does the drawing, so import that too, for example
   * `@bamboo-math/input/fonts/stix-two.css`. If no stylesheet for the font
   * has loaded by the time the page has, a warning is logged to the console.
   * Without a font, the input uses its built-in drawing.
   */
  font?: string;
}

// ADR 0032 covers held transactions.
/**
 * The events {@link Input.on} listens for, each
 * mapped to the value its listeners receive.
 *
 * An event is reported after an edit made by a key press or
 * {@link Input.act}, once the input has been redrawn. Nothing is reported
 * when code replaces the state or value, or when a key press changes neither
 * the contents nor the selection, as opening help or a review command does.
 * While a transaction is held, by a drag on a pointer target or by
 * {@link Input.hold}, every state drawn is reported with `held: true` (see
 * {@link EditInfo}).
 */
export interface InputEventMap {
  /**
   * The contents changed, like a text field's
   * `input` event.
   */
  input: InputState;
  /**
   * The selection moved, like a text field's
   * `selectionchange` event, whether or not the contents changed as well.
   * When one edit does both, `selectionchange` comes after `input`.
   */
  selectionchange: InputState;
}

/**
 * What a listener added with {@link Input.on} is
 * told about an edit, along with the new state.
 */
export interface EditInfo {
  // ADR 0032.
  /**
   * Whether the state was drawn while a
   * transaction is held: on each move of a drag on a pointer target, or on
   * each {@link HeldTransaction.update}. When the transaction is committed or
   * cancelled, the final state is reported with `held: false`, as long as it
   * differs from the state before the transaction began. A listener that
   * saves the contents can wait for that, while one that draws a graph can
   * follow every state.
   */
  held: boolean;
}

// ADR 0032.
/**
 * A transaction that code on the page holds open
 * while something outside the input is dragged, such as a slider's thumb.
 * {@link Input.hold} returns one.
 *
 * Each {@link HeldTransaction.update} works out its edit again from the
 * state as it was when the transaction was held, so the whole drag becomes
 * one undo step, announced once when it's committed.
 *
 * @example
 * ```ts
 * import { bead, char } from "@bamboo-math/strands";
 * import { createInput, type HeldTransaction } from "@bamboo-math/input/dom";
 *
 * const input = createInput("#answer");
 * const slider = document.querySelector<HTMLInputElement>("#slider")!;
 * let held: HeldTransaction | undefined;
 *
 * slider.addEventListener("input", () => {
 *   if (!held?.active) held = input.hold();
 *   const digits = [...slider.value].map((value) => bead(char, { value }));
 *   held.update((tx) => tx.insert(digits));
 * });
 * slider.addEventListener("change", () => held?.commit());
 * ```
 */
export interface HeldTransaction {
  /**
   * Discards the previous update's edit and runs
   * `body` on the state from when the transaction was held, then draws the
   * result and reports it to listeners with `held: true`. If `body` or one of
   * its actions throws, the previous update's edit stays and the error is
   * rethrown.
   *
   * @throws If the transaction has ended. Check
   * {@link HeldTransaction.active}, and hold a new one if it's `false`.
   */
  update(body: (tx: Transaction) => void): void;
  /**
   * Ends the transaction, keeping the last update's
   * edit as one undo step with one announcement. Does nothing if the
   * transaction has already ended.
   */
  commit(): void;
  /**
   * Ends the transaction and restores the state
   * from when it was held. Does nothing if the transaction has already
   * ended.
   */
  cancel(): void;
  /**
   * Whether the transaction is still open. Any
   * other edit to the input commits it first, and replacing the state or
   * value from code cancels it.
   */
  readonly active: boolean;
}

/**
 * A math input mounted in an element, as
 * {@link createInput} returns it. Most of its properties can be set at any
 * time to reconfigure the input in place.
 */
export interface Input {
  /** The element the input is mounted in. */
  readonly element: HTMLElement;
  /**
   * The input's contents, selection and undo
   * history. Setting it replaces all three and redraws the input without
   * reporting an event. A held transaction ends without being reported.
   *
   * @throws When set to a state with a bead type the input doesn't have, or
   * a selection that doesn't point into the contents.
   */
  state: InputState;
  /**
   * The input's root strand. Setting it to the
   * strand last reported to an `input` listener does nothing, so a value
   * bound back to the input keeps its selection and undo history. Setting
   * any other strand replaces the contents, puts the caret at the end and
   * clears the undo history.
   */
  value: Strand;
  // ADR 0032.
  /**
   * The plugins the input is made of. Setting this
   * replaces the whole list and redraws the input, keeping the contents,
   * selection, undo history and overrides, so a plugin's options can change
   * while the input is in use. `false`, `null` and `undefined` entries are
   * skipped.
   *
   * @throws When set to plugins that don't combine into a valid config, or
   * that leave out a bead type the current overrides name. Use
   * {@link Input.setPlugins} to change both at once.
   */
  plugins: PluginList;
  /**
   * The input author's overrides of how bead types
   * are drawn or read aloud, or `undefined` for none. Setting them redraws
   * the input and works out its readings again, keeping the selection.
   *
   * @throws When set to overrides that name a bead type none of the plugins
   * defines.
   */
  overrides: UntypedOverrides | undefined;
  /**
   * Sets the plugins and the overrides as one
   * change. The new overrides are checked only against the new plugins, so
   * this works where setting {@link Input.plugins} first would throw because
   * the old overrides name a bead type the new plugins don't have. Leaving
   * out `overrides` clears them.
   *
   * @throws If the new plugins and overrides don't combine into a valid
   * config. The old plugins and overrides are kept.
   */
  setPlugins(plugins: PluginList, overrides?: UntypedOverrides): void;
  /**
   * The ways the user can edit the input (see
   * {@link CreateInputOptions.modes}). Setting them keeps the contents,
   * selection and undo history, and an input that no longer has the mode it was
   * in goes to its first.
   *
   * @throws When set to none, or to two with the same name.
   */
  modes: readonly EditingMode[];
  /**
   * The editing mode the input is in. To change it, set the `editingMode`
   * preference: in its store, or with
   * `input.act((tx) => tx.preferences.set("editingMode", "latex"))`.
   */
  readonly editingMode: EditingMode;
  /**
   * What's wrong with the text in a text mode, such as a brace that's never
   * closed, in order. Each range counts characters of the text. The contents
   * are still the math that could be read, with an `unread` bead for each part
   * that couldn't. Empty in a rich mode.
   */
  readonly issues: FormatReadResult["issues"];
  /**
   * The grammar pieces the contents are parsed
   * with, or `null` for none (see {@link CreateInputOptions.grammar}).
   * Setting them parses the contents again and keeps the selection.
   *
   * @throws When set to pieces that don't combine into a grammar. The old
   * pieces are kept.
   */
  grammar: readonly GrammarPiece[] | null;
  /**
   * The formats copied and pasted, or `undefined` for the default ones (see
   * {@link CreateInputOptions.clipboard}).
   */
  clipboard: ClipboardFormats | undefined;
  /**
   * Everything the input is made of, as one
   * config: its plugins and overrides, with those of the
   * editing mode it's in, combined by {@link resolvePlugins},
   * with its grammar
   * and clipboard formats.
   */
  readonly config: InputConfig;
  /**
   * What symbols mean when the contents are parsed
   * (see {@link CreateInputOptions.structsContext}). A new context is used
   * the next time the contents are parsed.
   */
  structsContext: Context | undefined;
  /**
   * The contents parsed with the grammar and the
   * structs context, or `undefined` when the input has no grammar. The
   * contents are parsed when this is read, and the result is reused until
   * the contents, grammar or structs context change.
   */
  readonly parsed: StructsParseResult | undefined;
  /**
   * The input's accessible label (see
   * {@link CreateInputOptions.label}).
   */
  label: string | undefined;
  // ADR 0037.
  /**
   * Whether the user is kept from changing the
   * contents (see {@link CreateInputOptions.readOnly}). Setting it adds or
   * removes `data-readonly` on the element. Turning it on cancels a drag the
   * user is making on a pointer target.
   */
  readOnly: boolean;
  // ADR 0038.
  /**
   * Whether the input is disabled (see
   * {@link CreateInputOptions.disabled}). Setting it adds or removes
   * `data-disabled` on the element. Turning it on takes focus from the input
   * and cancels any pointer gesture or drag the user is making.
   */
  disabled: boolean;
  /**
   * The platform key presses come from (see
   * {@link CreateInputOptions.platform}).
   */
  platform: Platform;
  /**
   * Each user preference's starting value, allowed
   * values and store. A new value takes effect at the next key press or
   * {@link Input.act}.
   *
   * @throws When set to options whose starting value for a preference isn't
   * one of its allowed values.
   */
  preferenceOptions: PreferenceOptions;
  /**
   * The function that opens the help screen (see
   * {@link CreateInputOptions.showHelp}). To open help from code, call
   * `input.act((tx) => tx.showHelp())`.
   */
  showHelp: (input: Input) => void;
  /**
   * Writes the screen reader hint for the help key
   * (see {@link CreateInputOptions.helpHint}).
   */
  helpHint: (keys: string) => string | undefined;
  /**
   * The name of the math font the input is drawn
   * in (see {@link CreateInputOptions.font}). Setting it to `undefined`
   * removes `data-bamboo-font` and goes back to the built-in drawing.
   */
  font: string | undefined;
  // ADR 0019.
  /**
   * Edits the input from code the way a key press
   * would, by running `body` as a transaction. A button that inserts a
   * fraction would call this.
   *
   * The edits become undo steps, shorthands apply, and listeners added with
   * {@link Input.on} are called. If `body` takes no action, nothing changes.
   * `tx.setClipboard` isn't available here and throws.
   *
   * It edits even a read-only or disabled input: like a text field's
   * `setRangeText`, code isn't kept out, only the user. A button that edits
   * on the user's behalf should check {@link Input.readOnly} and
   * {@link Input.disabled} itself.
   *
   * @throws If `body`, one of its actions or a shorthand throws. Nothing is
   * applied in that case.
   *
   * @example
   * ```ts
   * import { bead, fraction } from "@bamboo-math/strands";
   * import { createInput } from "@bamboo-math/input/dom";
   *
   * const input = createInput("#answer");
   * const button = document.querySelector<HTMLButtonElement>("#insert-fraction")!;
   * button.addEventListener("click", () => {
   *   input.act((tx) => tx.insert([bead(fraction)]));
   * });
   *
   * // A button that edits for the user is off while the user can't edit.
   * function lockAnswer() {
   *   input.readOnly = true;
   *   button.disabled = true;
   * }
   * ```
   */
  act(body: (tx: Transaction) => void): void;
  // ADR 0032.
  /**
   * Holds a transaction open for code that edits
   * the input while something outside it is dragged, such as a slider's
   * thumb (see {@link HeldTransaction}). Holding another transaction, or
   * making any other edit, commits this one first. Like {@link Input.act},
   * it edits even a read-only or disabled input.
   */
  hold(): HeldTransaction;
  /**
   * Calls `listener` each time the input reports
   * `type` (see {@link InputEventMap}), and returns a function that removes
   * the listener. Destroying the input removes it too.
   *
   * Adding the same listener twice calls it once. A listener that throws
   * doesn't stop the others; its error is reported the way an event
   * listener's would be.
   *
   * @example
   * ```ts
   * import { createInput } from "@bamboo-math/input/dom";
   *
   * const input = createInput("#answer");
   * const stop = input.on("input", (state, { held }) => {
   *   if (!held) localStorage.setItem("answer", JSON.stringify(state.root));
   * });
   * ```
   */
  on<K extends keyof InputEventMap>(
    type: K,
    listener: (value: InputEventMap[K], info: EditInfo) => void,
  ): () => void;
  // ADR 0044.
  /**
   * Presses a key for the user, as a button of an on-screen keyboard or a menu
   * does, and returns whether that did anything.
   *
   * The input's key handlers take it as they do a key on the keyboard, so
   * unlike {@link Input.act} it changes nothing in a read-only or disabled
   * input. A key none of them takes does nothing: the browser's own keys, such
   * as Tab, can't be pressed this way, nor can a text mode's typing. For copy,
   * cut and paste, use {@link Input.copy}, {@link Input.cut} and
   * {@link Input.paste}.
   *
   * @example
   * ```ts
   * import { createInput } from "@bamboo-math/input/dom";
   *
   * const input = createInput("#answer");
   * document.querySelector("#slash")!.addEventListener("click", () => {
   *   input.press({ key: "/" });
   * });
   * ```
   */
  press(press: KeyPress): boolean;
  // ADR 0044.
  /**
   * Copies what's selected, as the user's own Mod+C does, and returns whether
   * it did. It moves focus to the input. Browsers only allow it while they
   * handle something the user did, such as a click.
   */
  copy(): boolean;
  /**
   * Cuts what's selected, as the user's own Mod+X does, and returns whether it
   * did. It needs what {@link Input.copy} does, and does nothing in a read-only
   * input.
   */
  cut(): boolean;
  /**
   * Pastes the clipboard at the selection, as the user's own Mod+V does, and
   * says whether it did.
   *
   * The browser may ask the user first, or refuse, as it does on a page not
   * served over HTTPS, so tell the user to press the keys if this gives
   * `false`. It gives a page only the clipboard's plain text. Math copied from
   * an input on the same page is still pasted without loss, and any other as
   * its plain text reads.
   */
  paste(): Promise<boolean>;
  // ADR 0044.
  /**
   * Where the caret is drawn, in the coordinates `getBoundingClientRect` uses,
   * for placing something beside it. `undefined` in a text mode, where the
   * browser draws the caret and doesn't say where.
   */
  readonly caretBox: DOMRect | undefined;
  /**
   * Moves focus to the input, which reads its contents aloud. With `quiet`, it
   * doesn't: use that to give focus back after something the user opened from
   * the input, such as a menu, where they already know what's in it.
   */
  focus(options?: { quiet?: boolean }): void;
  /** Takes focus away from the input. */
  blur(): void;
  /**
   * Removes everything the input added to the page
   * and every listener. The element stays, and another input can be mounted
   * in it.
   */
  destroy(): void;
}

// ADR 0013 (the hidden textarea), ADR 0029 (defaults()) and ADR 0031
// (defaultGrammar()).
/**
 * Mounts a math input in `target` and returns it.
 * `target` is an element, or a selector for the first element that matches.
 *
 * With no options, the input is made of every built-in plugin, `defaults()`,
 * and parses its contents with `defaultGrammar()`. The element gets a
 * `data-bamboo` attribute and a hidden textarea that holds focus and
 * receives key presses, including copy, cut and paste.
 *
 * @throws If no element matches the selector, if an input is already mounted
 * in the element, if the plugins and overrides don't combine into a valid
 * config (see {@link resolvePlugins}), if the grammar pieces don't combine
 * into a grammar (see {@link resolveGrammar}), or if `state` has a bead type
 * the plugins don't define or a selection outside its contents.
 *
 * @example
 * ```ts
 * import { createInput } from "@bamboo-math/input/dom";
 *
 * const input = createInput("#answer", { label: "Answer to problem 1" });
 * ```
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
  if (element.hasAttribute("data-bamboo")) {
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
  let clipboard = options.clipboard;
  /** A config from the plugins, with the input's grammar and clipboard. */
  const configured = (base: InputConfig): InputConfig => {
    const { grammar: _, clipboard: __, ...plugged } = base;
    return {
      ...plugged,
      ...(resolvedGrammar && { grammar: resolvedGrammar }),
      ...(clipboard && { clipboard }),
    };
  };
  let modes = options.modes ?? defaultModes;
  let resolvedModes = resolveModes(plugins, overrides, modes);
  let structsContext = options.structsContext;
  let state = options.state ?? stateHolding(options.value ?? []);
  let platform = options.platform ?? detectPlatform();
  let preferenceOptions = options.preferenceOptions ?? {};
  checkPreferenceOptions(preferenceOptions, modes);
  /** What the input author chose for a preference, with the input's modes. */
  const optionFor = <K extends PreferenceName>(name: K) =>
    withModes(preferenceOptions, modes)[name];
  /** The mode the user's preference puts the input in. */
  const chosenMode = (): ResolvedMode => {
    const option = optionFor("editingMode");
    const stored = storeFor("editingMode", option).get();
    const choices = resolvePreference("editingMode", option);
    return resolvedModes.get(effectivePreference(stored, choices))!;
  };
  let mode = chosenMode();
  let config = configured(mode.config);
  checkState(state, config);
  let showHelp = options.showHelp ?? helpScreen();
  let helpHint = options.helpHint ?? defaultHelpHint;
  let readOnly = options.readOnly ?? false;
  let disabled = options.disabled ?? false;

  const textarea = document.createElement("textarea");
  textarea.setAttribute("aria-roledescription", "math input");
  /** Every element that takes the focus, one in each kind of mode. */
  const fields: HTMLElement[] = [textarea];
  const setOnFields = (name: string, value: string | undefined) => {
    for (const field of fields) {
      if (value === undefined) field.removeAttribute(name);
      else field.setAttribute(name, value);
    }
  };
  // The help key, named for the platform, while a key handler opens help.
  const setHelpHint = () => {
    const keys = helpKeys(config, platform);
    const hint = keys === undefined ? undefined : helpHint(keys);
    setOnFields("aria-description", hint);
  };
  textarea.setAttribute("autocapitalize", "off");
  textarea.setAttribute("autocomplete", "off");
  textarea.setAttribute("autocorrect", "off");
  textarea.setAttribute("spellcheck", "false");
  textarea.setAttribute("data-bamboo-focus", "");
  // A read-only textarea is read-only to screen readers too, and phones
  // don't open their keyboard for it (ADR 0037).
  textarea.readOnly = readOnly;
  // A disabled textarea can't be focused, leaves the tab order and is
  // unavailable to screen readers (ADR 0038).
  textarea.disabled = disabled;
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

  const isFocused = () =>
    fields.some((field) => document.activeElement === field);
  /**
   * Whether focus is on the input or on anything in it, such as a menu that a
   * plugin opened, so the input still shows its caret and selection.
   */
  let holdsFocus = false;

  const announcer = createAnnouncer(options.announce);

  const contents = document.createElement("span");
  contents.setAttribute("aria-hidden", "true");
  contents.setAttribute("data-root", "");
  // Positioned, so that it's drawn above the textarea and clicks on the math
  // land on the math.
  contents.style.position = "relative";
  const caret = document.createElement("span");
  caret.setAttribute("data-caret", "");
  /**
   * The text field of a text mode, which takes the textarea's place while one
   * is on (ADR 0043).
   */
  const textField = new TextField({
    element,
    contents,
    state: () => state,
    config: () => config,
    structsContext: () => structsContext,
    readOnly: () => readOnly,
    focused: () => holdsFocus,
    settle: () => commitHeld(),
    edit(next) {
      const before = state;
      state = next;
      draw(false);
      scrollCaretIntoView();
      reported = state.root;
      reportChanges(before, state, false);
    },
    press: (event, keyPress) => apply(event, keyPress),
    previewOpened() {
      placeHighlight();
      scrollCaretIntoView();
    },
  });
  fields.push(textField.field);
  const inText = () => mode.mode.kind === "text";
  /** What the contents are in: the input, or a text mode's preview. */
  const drawnIn = () => (inText() ? textField.preview : element);
  setOnFields("aria-label", options.label);
  setHelpHint();
  /**
   * Scrolls the caret into view. Inside the input it's kept clear of the
   * input's padding, as a text field never scrolls its padding out of view:
   * `scrollIntoView` alone would put the caret right at the edge. Then the
   * page scrolls, as `scrollIntoView` does, to bring the input into view.
   */
  const scrollCaretIntoView = () => {
    if (!caret.isConnected || (inText() && !textField.previewOpen)) return;
    const around = drawnIn();
    const style = getComputedStyle(around);
    const box = around.getBoundingClientRect();
    const at = caret.getBoundingClientRect();
    const left = box.left + around.clientLeft + parseFloat(style.paddingLeft);
    const right =
      box.left +
      around.clientLeft +
      around.clientWidth -
      parseFloat(style.paddingRight);
    const top = box.top + around.clientTop + parseFloat(style.paddingTop);
    const bottom =
      box.top +
      around.clientTop +
      around.clientHeight -
      parseFloat(style.paddingBottom);
    if (at.left < left) around.scrollLeft -= left - at.left;
    else if (at.right > right) around.scrollLeft += at.right - right;
    if (at.top < top) around.scrollTop -= top - at.top;
    else if (at.bottom > bottom) around.scrollTop += at.bottom - bottom;
    // The browser keeps the text field itself in view.
    if (inText()) return;
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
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
    drawer.ungroup();
    drawer.drawStrand(root, state.root);
    drawer.group(
      root,
      bracketGroups(state.root, () =>
        parseContents(state.root, config, structsContext),
      ),
    );
    if (inText()) textField.show();
    inRange = [];
    if (inText() && !textField.hasPlaces) {
      placeHighlight();
      drawPluginViews();
      return;
    }
    const selection = preview ?? state.selection;
    placeCaret(root, caret, selection.head);
    const range = rangeOf(state.root, selection, config);
    inRange = rangeElements(root, range);
    // The preview's highlight leaves the text its own color.
    if (!inText()) {
      for (const covered of inRange) mark(covered, "data-in-range", true);
    }
    placeHighlight();
    placeTextarea();
    drawPluginViews();
  };
  /**
   * Works out the plugins' semantic styles and overlays again, for the state
   * as drawn.
   */
  const drawPluginViews = () => {
    if (config.semanticStyles?.length || semanticStyles.any) {
      semanticStyles.apply(config, pluginView(), root);
    }
    drawOverlays();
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
    textField.placePreview();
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
      focused: holdsFocus && !inText(),
      readOnly: readOnly || disabled,
      disabled,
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
    if (!element.contains(caret) || inText()) return;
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
    if (inText() && !(textField.previewOpen && textField.hasPlaces)) return;
    const range = rangeOf(state.root, preview ?? state.selection, config);
    const boxes = highlightBoxes(root, range);
    mark(caret, "data-hidden", boxes.length > 0);
    highlight = boxes.map((box) => drawBox(drawnIn(), box));
    contents.before(...highlight);
  };
  const placeAll = () => {
    placeHighlight();
    placeTextarea();
    placeOverlays();
    textField.placePreview();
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
      const option = optionFor(name);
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
      const store = storeFor(name, optionFor(name));
      (store.set as (value: unknown) => void)(changed[name]);
    }
    for (const name of Object.keys(changed) as PreferenceName[]) {
      options.onPreferenceChange?.(name, changed[name]!);
    }
    // For a store that doesn't call its listeners.
    if (changed.editingMode !== undefined) followMode();
  };

  /**
   * Whether the user may make the edit a transaction run on `from` made: any
   * edit, unless the input is read-only, and then only one that leaves the
   * contents as they were, such as moving the selection or copying. Every
   * transaction the user starts, by a key press, text the browser types, a
   * click or a drag on a pointer target, passes through this (ADR 0037). A
   * disabled input refuses every edit the user makes, even to the selection
   * (ADR 0038).
   */
  const userMay = (result: TransactionResult, from: InputState): boolean =>
    !disabled && (!readOnly || result.state.root === from.root);

  /** Copies the text of a text mode in its other spelling, and says so. */
  const copyOtherSpelling = () => {
    const done = textField.copyOtherSpelling();
    if (!done) return;
    announcer.say(
      done.copied ? `copied as ${done.name}` : `couldn't copy as ${done.name}`,
    );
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
    if (handled.copyOtherSpelling) copyOtherSpelling();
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
    let result = act(transaction.start, config, context(), body);
    // A drag the user makes is refused what a read-only input refuses them.
    if (result && transaction.user && !userMay(result, transaction.start)) {
      result = undefined;
    }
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
    if (result?.copyOtherSpelling) copyOtherSpelling();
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
    // A key handler took the press, so it isn't passed on, but in a
    // read-only input an edit it made is dropped, as a read-only textarea
    // ignores the key.
    if (!userMay(handled, state)) return undefined;
    applyEdit(handled);
    scrollCaretIntoView();
    return handled;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    keyAt = performance.now();
    // A key press that's part of a composition, or that a phone's keyboard
    // doesn't name (key code 229), brings its text in `input` and
    // `compositionend` instead. Safari also fires the key press that ends a
    // composition with key code 229, after `compositionend`.
    if (event.isComposing || event.keyCode === 229) return;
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
    const carried: Record<string, string> = {};
    if (event.type === "paste") {
      // Ask for the input's own types by name too: on Linux, browsers don't
      // always list them in `types` under exactly these names.
      const types = new Set([
        ...data.types,
        beadsMimeType,
        ...Object.keys(clipboardFormatsOf(config)),
      ]);
      for (const type of types) {
        if (type === "Files") continue;
        const content = data.getData(type);
        if (content) carried[type] = content;
      }
    }
    const mod = platform === "mac" ? { meta: true } : { ctrl: true };
    // The placeholder is never the user's, so it's never copied, even when a
    // key handler throws.
    if (event.type !== "paste") event.preventDefault();
    const handled = apply(event, { key, ...mod, clipboard: carried });
    for (const [type, content] of Object.entries(handled?.clipboard ?? {})) {
      data.setData(type, content);
    }
  };
  /** Keeps what a copy or cut put on the clipboard, for `paste`. */
  const onCopied = (event: ClipboardEvent) => {
    const data = event.clipboardData;
    // Without that, the browser copied something itself, as in the help screen.
    if (!event.defaultPrevented || !data) return;
    const types = [
      ...data.types,
      beadsMimeType,
      ...Object.keys(clipboardFormatsOf(config)),
    ];
    const content = Object.fromEntries(
      types
        .map((type) => [type, data.getData(type)] as const)
        .filter(([, value]) => value !== ""),
    );
    if (Object.keys(content).length > 0) lastCopied = content;
  };
  /** Has the browser copy or cut, which it only lets a page ask for. */
  const askFor = (type: "copy" | "cut"): boolean => {
    if (disabled || (type === "cut" && readOnly)) return false;
    commitHeld();
    finishGesture();
    if (!isFocused()) input.focus({ quiet: true });
    // The event fills this in, if the input had anything to copy.
    const before = lastCopied;
    lastCopied = undefined;
    // Safari only copies where something is selected.
    if (!inText()) textarea.select();
    document.execCommand(type);
    if (!inText()) selectPlaceholder();
    const copied = lastCopied !== undefined;
    lastCopied ??= before;
    return copied;
  };
  const paste = async (): Promise<boolean> => {
    if (disabled || readOnly) return false;
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      return false;
    }
    if (destroyed || disabled || readOnly || text === "") return false;
    // What this page copied is known whole; browsers only give plain text.
    const content =
      lastCopied && sameText(lastCopied["text/plain"], text)
        ? lastCopied
        : { "text/plain": text };
    if (inText()) return textField.paste((type) => content[type] ?? "");
    finishGesture();
    const mod = platform === "mac" ? { meta: true } : { ctrl: true };
    return !!apply(undefined, { key: "v", ...mod, clipboard: content });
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
  /**
   * Types text the browser put in the textarea without a key press the input
   * took, such as dictation, a phone's keyboard, an emoji picker or a
   * finished composition, one character at a time, as if each were a key
   * press of that character (ADR 0013).
   */
  const typeText = (text: string) => {
    if (text === "") return;
    finishGesture();
    for (const key of text) apply(undefined, { key });
  };
  /** Whether an IME composition is under way in the textarea. */
  let composing = false;
  const onCompositionStart = () => {
    composing = true;
  };
  // The composition stays in the textarea until it's finished, then its
  // text is typed and the placeholder put back.
  const onCompositionEnd = (event: CompositionEvent) => {
    composing = false;
    keyAt = performance.now();
    typeText(event.data);
    selectPlaceholder();
  };
  /**
   * What the textarea's `input` events do without a key press the input
   * took, by `inputType`: text is typed, and plain deletions are Backspace
   * and Delete. A key press the input takes is canceled, so it fires none.
   */
  const onTextInput = (event: Event) => {
    if (composing || (event as InputEvent).isComposing) return;
    keyAt = performance.now();
    const { inputType, data, dataTransfer } = event as InputEvent;
    switch (inputType) {
      case "insertText":
      case "insertReplacementText":
        typeText(data ?? dataTransfer?.getData("text/plain") ?? "");
        break;
      case "deleteContentBackward":
        apply(undefined, { key: "Backspace" });
        break;
      case "deleteContentForward":
        apply(undefined, { key: "Delete" });
        break;
      case "insertLineBreak":
      case "insertParagraph":
        apply(undefined, { key: "Enter" });
        break;
    }
    selectPlaceholder();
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
  /** The label of the mode being switched to, while its field takes focus. */
  let switchedTo: string | undefined;
  /** Whether focus is on its way back to the input, with nothing to read. */
  let quietly = false;
  const spokenMode = (label: string) => `${label} mode`;
  const onFocus = () => {
    focusedAt = performance.now();
    clearInterval(polling);
    polling = setInterval(onSelectionChange, 100);
    // Nothing old is read as part of the input. Like a plain text field, it
    // reads the whole expression, never the caret position (ADR 0021).
    announcer.empty();
    if (quietly) return;
    const { verbosity } = context().preferences as Preferences;
    const parsed = () => input.parsed;
    const contentsRead = readAloud(state.root, config, {
      verbosity,
      parsed,
      ...(structsContext && { structsContext }),
    });
    announcer.say(
      switchedTo === undefined
        ? contentsRead
        : `${spokenMode(switchedTo)}, ${contentsRead}`,
    );
  };
  // A screen reader reads a text field itself, so only what it can't know is
  // announced: the mode, just switched to.
  const onTextFocus = () => {
    announcer.empty();
    if (switchedTo) announcer.say(spokenMode(switchedTo));
  };
  const onTextBlur = () => announcer.empty();
  const onBlur = () => {
    // Leaving the textarea ends any composition, without a `compositionend`
    // in some browsers.
    composing = false;
    clearInterval(polling);
    polling = undefined;
    announcer.empty();
  };
  const onFocusMove = (event?: FocusEvent) => {
    // On its way out, focus is nowhere until it gets where it's going. Going
    // nowhere, it may be the window that lost it, and the input still has it.
    const to = event?.type === "focusout" ? event.relatedTarget : null;
    const holds = element.contains(
      (to as Node | null) ?? document.activeElement,
    );
    if (holds === holdsFocus) return;
    holdsFocus = holds;
    mark(element, "data-bamboo-focused", holds);
    textField.placePreview();
    // The semantic styles and overlays see focus.
    drawPluginViews();
  };
  const onSelectionChange = () => {
    textField.followCaret();
    // A composition moves the textarea's caret as it goes, and is left alone.
    if (document.activeElement !== textarea || composing) return;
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
    // The text field takes its own presses. One on the preview keeps focus
    // there, and one beside the field gives it focus.
    if (inText()) {
      event.preventDefault();
      if (pressed === element) input.focus();
      return;
    }
    // A press on a disabled input does nothing, as on a disabled field.
    if (disabled) return;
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
      gesture = {
        follow: (to) => selectTo(anchor, to),
        from: anchor.path,
        point,
      };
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
        from: unit.anchor.path,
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
        /** The path of the strand the selection is anchored in. */
        from: readonly PathStep[];
        point: Point;
        timer?: ReturnType<typeof setInterval>;
      }
    | undefined;
  /** Moves the drawn selection to where the pointer is now. */
  const follow = () => {
    if (!gesture) return;
    const next = gesture.follow(
      hitTest(root, gesture.point, gesture.from).position,
    );
    if (
      preview &&
      samePosition(next.anchor, preview.anchor) &&
      samePosition(next.head, preview.head)
    ) {
      return;
    }
    preview = next;
    draw(false);
    scrollCaretIntoView();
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
    if (!pressed || disabled) return;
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
    // A click that takes no action goes through to the math, as does one a
    // read-only input refuses.
    if (!result || !userMay(result, state)) return;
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
    press.held = { start: state, result: undefined, user: true };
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
    cover.setAttribute("data-bamboo-drag-cover", "");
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
   * sets `--bamboo-font` to its font's name on the inputs it draws.
   */
  const checkFont = () => {
    if (font === undefined || warnedFonts.has(font)) return;
    const loaded = getComputedStyle(element)
      .getPropertyValue("--bamboo-font")
      .trim();
    if (loaded === font) return;
    warnedFonts.add(font);
    console.warn(
      `No stylesheet for the math font "${font}" is loaded; import "@bamboo-math/input/fonts/${font}.css", or the stylesheet the math-font command wrote for it`,
    );
  };
  /** Marks the element with its math font, or unmarks it. */
  const setFont = (next: string | undefined) => {
    font = next;
    if (next === undefined) element.removeAttribute("data-bamboo-font");
    else element.setAttribute("data-bamboo-font", next);
    // Stylesheets may still be loading until the page has.
    if (document.readyState === "complete") checkFont();
  };

  element.setAttribute("data-bamboo", "input");
  if (readOnly) element.setAttribute("data-readonly", "");
  if (disabled) element.setAttribute("data-disabled", "");
  if (options.font !== undefined) setFont(options.font);
  element.append(
    textarea,
    ...(announcer.region ? [announcer.region] : []),
    contents,
    overlayLayer.element,
  );
  textField.field.readOnly = readOnly;
  textField.field.disabled = disabled;
  draw(true);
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
  textarea.addEventListener("input", onTextInput);
  textarea.addEventListener("compositionstart", onCompositionStart);
  textarea.addEventListener("compositionend", onCompositionEnd);
  document.addEventListener("selectionchange", onSelectionChange);
  // After the field's own listener, whichever field has focus.
  element.addEventListener("copy", onCopied);
  element.addEventListener("cut", onCopied);
  element.addEventListener("mousedown", onMouseDown);
  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerOver);
  element.addEventListener("pointerleave", onPointerLeave);
  document.addEventListener("pointerlockchange", onPointerLockChange);
  element.addEventListener("focusin", onFocusMove);
  element.addEventListener("focusout", onFocusMove);
  textField.field.addEventListener("focus", onTextFocus);
  textField.field.addEventListener("blur", onTextBlur);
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

  /** The warnings about missing writers given so far, each given once. */
  const warnedWriters = new Set<string>();
  const warnMissingWriters = () => {
    const all = allPlugins(plugins, modes);
    const pluginOf = (name: string) => pluginOfBeadType(all, name);
    const uses = formatUses(config, modes);
    for (const warning of missingWriters(config, uses, pluginOf)) {
      if (warnedWriters.has(warning)) continue;
      warnedWriters.add(warning);
      console.warn(warning);
    }
  };
  warnMissingWriters();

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

  /** Makes the input of new plugins, overrides or modes, or throws. */
  const remake = (
    nextPlugins: PluginList,
    nextOverrides: UntypedOverrides | undefined,
    nextModes: readonly EditingMode[],
  ) => {
    const next = resolveModes(nextPlugins, nextOverrides, nextModes);
    const before = [resolvedModes, modes, preferenceOptions, mode] as const;
    resolvedModes = next;
    modes = nextModes;
    if (nextModes !== before[1]) {
      preferenceOptions = onlyKnownModes(preferenceOptions, modes);
    }
    mode = chosenMode();
    try {
      checkState(state, configured(mode.config));
      if (mode.mode === before[3].mode) applyConfig(configured(mode.config));
      else useMode();
    } catch (error) {
      [resolvedModes, modes, preferenceOptions, mode] = before;
      throw error;
    }
    plugins = nextPlugins;
    overrides = nextOverrides;
    warnMissingWriters();
    mountPlugins();
  };
  /** Goes to the mode the user's preference says, if it's another one. */
  const followMode = () => {
    const next = chosenMode();
    if (next === mode) return;
    commitHeld();
    endGesture();
    const focused = isFocused();
    const fromText = inText();
    mode = next;
    useMode();
    if (inText() !== fromText && focused) {
      // Focusing the other field says the mode with what it says anyway.
      switchedTo = mode.mode.label;
      input.focus();
      switchedTo = undefined;
      // Inputs that share the preference switch too, unheard.
    } else if (focused) announcer.say(spokenMode(mode.mode.label));
    mountPlugins();
  };
  /** Shows the field of the mode the input is in, and draws with its config. */
  const useMode = () => {
    const before = state;
    // A text field's selection has no counterpart in the drawn math, and the
    // other way around, so only the end that moves carries over.
    if (inText() || textarea.style.display === "none") {
      state = { ...state, selection: caretAt(state.selection.head) };
    }
    textarea.style.display = inText() ? "none" : "";
    textField.setMode(mode.mode.kind === "text" ? mode.mode : undefined);
    applyConfig(configured(mode.config));
    reportChanges(before, state, false);
  };
  /** The plugins set up on the page, with what takes each away again. */
  let mounted: { source: MountSource; unmount: (() => void) | void }[] = [];
  let destroyed = false;
  /**
   * Sets up the config's plugins on the page, and takes away those it no longer
   * has (ADR 0044). One that throws is reported, as an event listener is, so
   * it can't stop the input.
   */
  const mountPlugins = (
    wanted: readonly MountSource[] = config.mounts ?? [],
  ) => {
    const same = (a: MountSource) => (b: MountSource) =>
      a.plugin === b.plugin && a.mount === b.mount;
    const kept = mounted.filter(({ source }) => wanted.some(same(source)));
    const gone = mounted.filter((each) => !kept.includes(each));
    mounted = kept;
    for (const { unmount } of gone) {
      try {
        unmount?.();
      } catch (error) {
        reportError(error);
      }
    }
    for (const source of wanted) {
      if (kept.some((each) => same(each.source)(source))) continue;
      try {
        mounted.push({ source, unmount: source.mount(input) });
      } catch (error) {
        reportError(error);
      }
    }
  };
  let unwatchMode: (() => void) | undefined;
  /** Follows the preference wherever it's changed, if there's a choice. */
  const watchMode = () => {
    unwatchMode?.();
    unwatchMode = undefined;
    if (modes.length < 2) return;
    const store = storeFor("editingMode", optionFor("editingMode"));
    unwatchMode = store.subscribe(followMode);
  };
  watchMode();
  if (inText()) useMode();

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
      remake(next, overrides, modes);
    },
    get overrides() {
      return overrides;
    },
    set overrides(next) {
      remake(plugins, next, modes);
    },
    setPlugins(nextPlugins, nextOverrides) {
      remake(nextPlugins, nextOverrides, modes);
    },
    get modes() {
      return modes;
    },
    set modes(next) {
      if (next === modes) return;
      remake(plugins, overrides, next);
      watchMode();
    },
    get editingMode() {
      return mode.mode;
    },
    get issues() {
      return textField.issues;
    },
    get grammar() {
      return grammar;
    },
    set grammar(next) {
      resolvedGrammar = next ? resolveGrammar(next) : undefined;
      grammar = next;
      applyConfig(configured(config));
    },
    get clipboard() {
      return clipboard;
    },
    set clipboard(next) {
      clipboard = next;
      // Nothing drawn or read depends on it.
      config = configured(config);
      warnMissingWriters();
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
      setOnFields("aria-label", next);
    },
    get readOnly() {
      return readOnly;
    },
    set readOnly(next) {
      if (next === readOnly) return;
      readOnly = next;
      textarea.readOnly = next;
      textField.field.readOnly = next;
      mark(element, "data-readonly", next);
      // A drag the user is making could only go on being refused.
      if (next && press?.dragging) cancelHeld();
      drawPluginViews();
    },
    get disabled() {
      return disabled;
    },
    set disabled(next) {
      if (next === disabled) return;
      disabled = next;
      textarea.disabled = next;
      textField.field.disabled = next;
      mark(element, "data-disabled", next);
      if (next) {
        // Some browsers leave focus on a field that's disabled.
        if (isFocused()) input.blur();
        // Others take it off without a word.
        onFocusMove();
        if (press?.dragging) cancelHeld();
        else endPress();
        endGesture();
      }
      drawPluginViews();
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
      checkPreferenceOptions(next, modes);
      preferenceOptions = next;
      watchMode();
      followMode();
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
      const transaction: Held = {
        start: state,
        result: undefined,
        user: false,
      };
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
    press(keyPress) {
      if (disabled) return false;
      finishGesture();
      return apply(undefined, keyPress) !== undefined;
    },
    copy: () => askFor("copy"),
    cut: () => askFor("cut"),
    paste,
    get caretBox() {
      if (inText() || !element.contains(caret)) return undefined;
      return caret.getBoundingClientRect();
    },
    focus({ quiet = false } = {}) {
      quietly = quiet;
      if (inText()) textField.focus();
      else textarea.focus();
      quietly = false;
    },
    blur() {
      for (const field of fields) field.blur();
    },
    destroy() {
      // While the input still works, since they may use it.
      mountPlugins([]);
      destroyed = true;
      unwatchMode?.();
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
      textarea.removeEventListener("input", onTextInput);
      textarea.removeEventListener("compositionstart", onCompositionStart);
      textarea.removeEventListener("compositionend", onCompositionEnd);
      document.removeEventListener("selectionchange", onSelectionChange);
      element.removeEventListener("copy", onCopied);
      element.removeEventListener("cut", onCopied);
      element.removeEventListener("mousedown", onMouseDown);
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", onPointerOver);
      element.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      element.removeEventListener("focusin", onFocusMove);
      element.removeEventListener("focusout", onFocusMove);
      textField.field.removeEventListener("focus", onTextFocus);
      textField.field.removeEventListener("blur", onTextBlur);
      textField.destroy();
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
      for (const help of element.querySelectorAll("[data-bamboo-help]")) {
        help.remove();
      }
      textarea.remove();
      contents.remove();
      overlayLayer.clear();
      overlayLayer.element.remove();
      element.removeAttribute("data-bamboo");
      element.removeAttribute("data-readonly");
      element.removeAttribute("data-disabled");
      element.removeAttribute("data-bamboo-focused");
      if (font !== undefined) element.removeAttribute("data-bamboo-font");
      listeners.input.clear();
      listeners.selectionchange.clear();
    },
  };
  mountPlugins();
  return input;
}

/**
 * What an input on this page last copied, by MIME type. A page can only read
 * plain text back from the clipboard, so `paste` finds the rest here.
 */
let lastCopied: ClipboardContent | undefined;

/** Whether two texts are the same but for how Windows ends lines. */
const sameText = (a: string | undefined, b: string) =>
  a?.replaceAll("\r\n", "\n") === b.replaceAll("\r\n", "\n");

/**
 * A transaction held open: the state it began from, and what its last update
 * left, if that took an action.
 */
interface Held {
  start: InputState;
  result: TransactionResult | undefined;
  /**
   * Whether the user holds it, by dragging a pointer target, rather than
   * code on the page.
   */
  user: boolean;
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
 * Makes one of the highlight's rectangles over a box of the page, to go in
 * `element`. Absolute positions are measured from its padding box and scroll
 * with the contents, so the scroll position is added back.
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
function checkPreferenceOptions(
  options: PreferenceOptions,
  modes: readonly EditingMode[],
): void {
  checkModeNames(options, modes);
  const all = withModes(options, modes);
  for (const name of preferenceNames) resolvePreference(name, all[name]);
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
