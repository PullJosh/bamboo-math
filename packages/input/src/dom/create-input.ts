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

/** The options {@link createInput} takes, all of them optional. */
export interface CreateInputOptions<
  Plugins extends PluginList = readonly MathPlugin[],
> {
  // ADR 0043.
  /**
   * The different ways the user can edit the math. By default, someone can edit
   * the drawn math, or switch to typing it as plain text, LaTeX, or braille
   * (Nemeth or UEB). They switch with Alt+Shift+F (Option+Shift+F on a Mac) or
   * on the help screen.
   *
   * Pass `[richMode("math")]` to offer only the drawn math. To add a mode of
   * your own, make it with {@link richMode} or {@link textMode} and list it
   * after {@link defaultModes}. Every mode edits the same math.
   *
   * The input starts in the first mode. To start in another, set
   * `preferenceOptions.editingMode`. The user's choice is remembered as a
   * preference named `editingMode`, so inputs that share its store switch
   * together, and changing the stored value from your own code switches them
   * too.
   */
  modes?: readonly EditingMode[];
  // ADR 0029.
  /**
   * The features the input has, such as typing fractions or Greek letters. Each
   * feature is a plugin. Defaults to `[defaults()]`, which has the built-in
   * features most apps want.
   *
   * Your list replaces the default one, so include `defaults()` if you want to
   * add to the built-in features: `[defaults(), myPlugin()]`. To turn one off,
   * configure it there: `[defaults({ greek: false })]`.
   *
   * Plugins control typing, drawing and speech. What the math means is up to
   * `grammar`.
   */
  plugins?: Plugins;
  // ADR 0031.
  /**
   * The rules for turning what's typed into its meaning, such as knowing that
   * `x/2` is a division. The result is {@link Input.parsed}. Defaults to
   * `[defaultGrammar()]`, which understands everything the built-in plugins can
   * type.
   *
   * Change this to add notation of your own, made with
   * {@link defineGrammarPiece}, or to turn some off. Pieces are combined as
   * {@link resolveGrammar} describes. Pass `null` if you never need the
   * meaning: {@link Input.parsed} is then `undefined`.
   */
  grammar?: readonly GrammarPiece[] | null;
  /**
   * Changes how a built-in structure is drawn or spoken, without replacing the
   * plugin it comes from. The keys are the names of bead types (kinds of item,
   * such as `fraction`), as in `{ fraction: { read: … } }`.
   *
   * Each entry can have a `render`, a `read`, or both, written as for
   * {@link defineBead}. It replaces the original entirely, and wins over any
   * override from a plugin. The names must be bead types that `plugins`
   * includes, or that `defaults()` includes when you leave `plugins` out.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /**
   * What the names in the math stand for. For example, `f(x)` normally means
   * `f` times `x`. If you declare `f` as a function here, it means calling `f`
   * with `x`.
   *
   * This often changes from one question to the next, so you can also set it
   * later, with {@link Input.structsContext}. Defaults to an empty context, in
   * which only well-known functions such as `sin` are functions. It has no
   * effect when `grammar` is `null`.
   */
  structsContext?: Context;
  // Root ADR 0006.
  /**
   * The text formats that math is copied as and pasted from, for exchanging it
   * with other apps. The keys are MIME types, the clipboard's names for kinds
   * of content. By default, math is copied as plain text (`text/plain`) and as
   * LaTeX (`application/x-latex`).
   *
   * For example, `{ "text/plain": latex() }` makes the user's math arrive as
   * LaTeX when they paste it into a text editor.
   *
   * Math copied between two Bamboo inputs always keeps its exact structure,
   * whatever you set here. `{}` leaves only that. When pasting something else,
   * the input takes the first format in your list that can read all of the
   * text, trying `text/plain` last. Plain text that isn't math is pasted as its
   * characters.
   *
   * Plugins can teach these formats about new structures, with `formatPieces`.
   * If a format can't write one of the input's structures, the console shows a
   * warning, and only the structure's contents are copied.
   */
  clipboard?: ClipboardFormats;
  /**
   * The math the input starts with, as a strand (Bamboo's list of typed
   * characters and structures). The caret starts at the end. Leave it out to
   * start empty.
   *
   * To start from LaTeX, convert it first, as in the example. Converting gives
   * `undefined` for LaTeX that has a mistake in it, and here the input then
   * starts empty.
   *
   * @example
   * ```ts
   * import { createInput } from "@bamboo-math/input/dom";
   * import { latex } from "@bamboo-math/latex";
   *
   * createInput("#answer", {
   *   value: latex().read("\\frac{1}{2}").result ?? [],
   * });
   * ```
   */
  value?: Strand;
  /**
   * The math, selection and undo history to start with, such as a
   * {@link Input.state} you kept from an earlier input. Most apps only need
   * `value`. If you give both, `state` is used.
   */
  state?: InputState;
  // Issue #139.
  /**
   * The input's name for screen reader users, like the label of a text field.
   * Say what the input is for, such as "Answer to problem 1". Every input
   * should have one.
   *
   * Screen readers add "math input" after it, so a label like "Math" would be
   * heard as "Math, math input".
   */
  label?: string;
  // ADR 0037.
  /**
   * Whether to stop the user from changing the math, like
   * `<textarea readonly>`. Defaults to `false`.
   *
   * The user can still focus the input, move around in it, select and copy, and
   * screen readers say that it's read-only. Your own code can still change the
   * math, through {@link Input.value}, {@link Input.state}, {@link Input.act}
   * or {@link Input.hold}. To show math that nobody will ever edit,
   * {@link renderStatic} is lighter.
   *
   * A read-only input still looks like a text field. While it's read-only, its
   * element has the attribute `data-readonly`, so you can restyle it. Any rule
   * of yours overrides the default stylesheet's, because those have no
   * specificity. The rule below makes the input look like plain math on the
   * page.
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
   * Whether to turn the input off, like `<textarea disabled>`. Defaults to
   * `false`.
   *
   * The user can't focus, select or edit a disabled input. It's dimmed, Tab
   * skips it, and screen readers say it's unavailable. If people should still
   * be able to read and copy the math, use `readOnly` instead. An input with
   * both set acts as a disabled one.
   *
   * Your own code can still change the math, through {@link Input.value},
   * {@link Input.state}, {@link Input.act} or {@link Input.hold}, but can't
   * focus the input. While it's disabled, its element has the attribute
   * `data-disabled`, for styling.
   */
  disabled?: boolean;
  // ADR 0015.
  /**
   * The kind of device the user is on. It's detected from the browser, so you
   * only need this to try out another platform's behavior on your own machine.
   *
   * It decides whether shortcuts use Cmd or Ctrl, how the help screen writes
   * them, and whether typed characters are announced to screen readers. On
   * Windows they aren't, because screen readers there already say them.
   */
  platform?: Platform;
  // ADR 0018.
  /**
   * Your choices about the settings that users can change for themselves, such
   * as how much a screen reader says. For each one, you can set its starting
   * value, limit the values the user can choose from, and decide where the
   * choice is saved. See {@link Preferences} for the list.
   *
   * By default, each choice is saved in the browser's `localStorage`, under
   * `math-input:` followed by the preference's name. Every input on your site
   * shares it, in every tab.
   */
  preferenceOptions?: PreferenceOptions;
  /**
   * Called when the user changes one of their preferences with a keyboard
   * shortcut, or when {@link Input.act} changes one. It receives the
   * preference's name and new value, after the value is saved.
   *
   * It isn't called for changes made directly to where the preference is
   * stored, which includes the menus on the help screen. To hear about every
   * change, give the preference a store of your own in `preferenceOptions` and
   * subscribe to that.
   */
  onPreferenceChange?: <K extends PreferenceName>(
    name: K,
    value: Preferences[K],
  ) => void;
  // ADR 0021.
  /**
   * Receives each message the input would speak to a screen reader. You only
   * need this if your page already has its own way of making announcements and
   * you want the input's to go through it.
   *
   * When you pass this, the input doesn't add its own live region (the hidden
   * element that screen readers listen to). Your function has to handle
   * speaking the message, clearing old ones, and repeating the same message
   * twice. When several messages come in quick succession, you receive only the
   * last.
   */
  announce?: (message: string) => void;
  // ADR 0022.
  /**
   * Opens the help screen, when the user presses Alt+Shift+H (Option+Shift+H on
   * a Mac) or Ctrl+/. By default, that's a dialog listing the keyboard
   * shortcuts and preferences.
   *
   * To change its wording or sections, pass {@link helpScreen}`(options)`. To
   * show something completely different, pass your own function, which receives
   * the input. To open help from a button, call
   * `input.act((tx) => tx.showHelp())`.
   *
   * The shortcut comes from the `screenReader` plugin. An input without a
   * shortcut for help has no help screen for users to open.
   */
  showHelp?: (input: Input) => void;
  /**
   * Writes the hint that tells screen reader users how to open help. It
   * receives the shortcut as it's spoken on the user's device, such as "Option
   * Shift H", and returns the hint. The default is "Option Shift H for math
   * commands".
   *
   * Change it to translate the hint, or return `undefined` for no hint. It
   * isn't called when the input has no shortcut for help. The hint is set as
   * the input's `aria-description`.
   */
  helpHint?: (keys: string) => string | undefined;
  // ADR 0033.
  /**
   * The math font to draw the input in, such as `"stix-two"`. Import the font's
   * stylesheet as well, or nothing changes:
   * `import "@bamboo-math/input/fonts/stix-two.css"`.
   *
   * The fonts that come with Bamboo are `"stix-two"`, `"latin-modern"`,
   * `"tex-gyre-termes"`, `"tex-gyre-pagella"`, `"libertinus"`, `"ibm-math"` and
   * `"euler"`. Without this option, the input uses its built-in drawing.
   *
   * It works by setting the attribute `data-bamboo-font` on the element. If the
   * font's stylesheet hasn't loaded by the time the page has, the console shows
   * a warning.
   */
  font?: string;
}

// ADR 0032 covers held transactions.
/**
 * Lists the events a math input reports, for {@link Input.on}: `"input"` when
 * the math changes, and `"selectionchange"` when the caret or selection moves.
 * Listeners for either one receive the input's new state.
 *
 * They're reported when the user edits the input, or your code does with
 * {@link Input.act}, after the change is on screen. They aren't reported when
 * your code sets {@link Input.value} or {@link Input.state}, just as setting a
 * text field's `value` fires no event.
 *
 * While something is being dragged to change the math, each step is reported
 * too, with `held: true` (see {@link EditInfo}).
 */
export interface InputEventMap {
  /** The math changed, like a text field's `input` event. */
  input: InputState;
  /**
   * The caret or selection moved, like a text field's `selectionchange` event.
   * Typing moves the caret too, so it usually follows an `input` event. When
   * one edit causes both, `selectionchange` comes second.
   */
  selectionchange: InputState;
}

/**
 * Tells a listener added with {@link Input.on} more about the edit it's hearing
 * about. It's the listener's second argument, after the new state.
 *
 * You need it only if you want to treat changes made during a drag differently,
 * such as waiting until the user lets go before saving.
 */
export interface EditInfo {
  // ADR 0032.
  /**
   * Whether this change is a step in the middle of a drag, so more changes are
   * probably on the way. It's `true` for each movement while the user drags
   * something in the input, such as a matrix's resize handle, and for each
   * {@link HeldTransaction.update} from your code.
   *
   * When the drag ends, the final state is reported once with `held: false`,
   * unless everything is as it was before the drag. When a drag is cancelled,
   * the state it goes back to is reported in the same way. So a graph that
   * follows along can listen to every change, and code that saves the answer
   * can wait for `false`.
   */
  held: boolean;
}

// ADR 0032.
/**
 * Lets a control outside the input, such as a slider, change the math
 * continuously while the user drags it. Undo then takes back the whole drag at
 * once, instead of every tiny step. Get one from {@link Input.hold} when the
 * drag starts.
 *
 * Call `update` each time the control moves, and `commit` when the user lets
 * go. Each update replaces the previous one: it starts over from the math as it
 * was when the drag began. So write each update as the complete edit, not as a
 * change from the last one.
 *
 * For a single edit, such as a button that inserts a fraction, use
 * {@link Input.act} instead.
 *
 * @example
 * ```ts
 * import { chars } from "@bamboo-math/strands";
 * import { createInput, type HeldTransaction } from "@bamboo-math/input/dom";
 *
 * const input = createInput("#answer");
 * const slider = document.querySelector<HTMLInputElement>("#slider")!;
 * let held: HeldTransaction | undefined;
 *
 * // While the slider moves, its number is inserted at the caret.
 * slider.addEventListener("input", () => {
 *   if (!held?.active) held = input.hold();
 *   held.update((tx) => tx.insert(chars(slider.value)));
 * });
 * slider.addEventListener("change", () => held?.commit());
 * ```
 */
export interface HeldTransaction {
  /**
   * Replaces the previous update's edit with a new one, and shows the result.
   * Listeners added with {@link Input.on} hear about it with `held: true`.
   *
   * @param body - Makes the edit, by calling methods of the {@link Transaction}
   *   it's given. It always starts from the math as it was when you called
   *   {@link Input.hold}.
   * @throws If the drag is already over. Check {@link HeldTransaction.active},
   *   and call {@link Input.hold} again if it's `false`. Also rethrows any
   *   error from `body`, in which case the previous update's edit stays.
   */
  update(body: (tx: Transaction) => void): void;
  /**
   * Finishes the drag and keeps the last update's edit, as one undo step that's
   * announced once to screen readers. Does nothing if the drag is already over.
   */
  commit(): void;
  /**
   * Abandons the drag and puts the math back as it was when you called
   * {@link Input.hold}. Does nothing if the drag is already over.
   */
  cancel(): void;
  /**
   * Whether the drag is still going, so `update` can be called. It ends when
   * you commit or cancel it. Any other edit, such as the user typing, also
   * commits it, and setting the input's `value` or `state` ends it without
   * keeping anything.
   */
  readonly active: boolean;
}

/**
 * An `Input` is a math input on your page. {@link createInput} returns one. Use
 * it to get the math the user typed, respond as they type, and change the input
 * from code.
 *
 * The parts most apps use are:
 *
 * - `value` is the math as it was typed, which you can turn into LaTeX or save.
 * - `parsed` is what the math means, for calculating with it or checking an
 *   answer.
 * - `on` runs your code when the math changes.
 * - `act` makes an edit, such as a button that inserts a fraction.
 * - `readOnly` and `disabled` stop the user from editing.
 * - `destroy` removes the input from the page.
 *
 * You can assign most properties at any time, as in `input.readOnly = true`,
 * and the input updates in place.
 *
 * @example
 * ```ts
 * import { createInput } from "@bamboo-math/input/dom";
 * import { latex } from "@bamboo-math/latex";
 *
 * const input = createInput("#answer", { label: "Answer to problem 1" });
 *
 * input.on("input", () => {
 *   // The typed math as LaTeX, such as \frac{1}{2}.
 *   console.log(latex().write(input.value).result);
 *
 *   // What it means, or undefined while it's incomplete, such as "x+".
 *   console.log(input.parsed?.result);
 * });
 * ```
 */
export interface Input {
  /** The element the input is in, which you passed to {@link createInput}. */
  readonly element: HTMLElement;
  /**
   * Everything that editing changes: the math, the selection and the undo
   * history. Use it when you need the selection, or to keep an input's undo
   * history when you remove it and make it again. For just the math, use
   * `value`.
   *
   * Setting it replaces all three. Like setting a text field's `value`, that
   * reports no event, and it ends any drag that's under way.
   *
   * @throws When set to a state with a kind of bead that the input's plugins
   *   don't include, or a selection that doesn't point into the math.
   */
  state: InputState;
  /**
   * The math in the input, as it was typed. It's a strand: a list of characters
   * and structures such as fractions. To turn it into text, use a format such
   * as `latex()` from `@bamboo-math/latex`. For what the math means, use
   * `parsed`.
   *
   * Setting it replaces the math, puts the caret at the end and clears the undo
   * history, without reporting an event. There's one exception, which suits
   * frameworks that pass each change back in: setting the exact strand that an
   * `input` listener last received does nothing, so the user keeps their place
   * and undo history. Once you've set a different value, you can set that
   * strand again to bring it back.
   */
  value: Strand;
  // ADR 0032.
  /**
   * The features the input has (see `plugins` in {@link createInput}). Setting
   * this replaces the whole list, and keeps the math, the selection, the undo
   * history and `overrides`. That lets you change a plugin's options while the
   * input is in use. Entries that are `false`, `null` or `undefined` are
   * skipped, so you can write `isPhysics && greek()`.
   *
   * @throws When the plugins can't be combined (see {@link resolvePlugins}),
   *   when they leave out a kind of bead that's in the math, or when they leave
   *   out one that `overrides` changes. For the last, use
   *   {@link Input.setPlugins} to change both at once.
   */
  plugins: PluginList;
  /**
   * Your changes to how structures are drawn or spoken, by bead type (see
   * `overrides` in {@link createInput}), or `undefined` for none. Setting this
   * redraws the math and keeps the selection.
   *
   * @throws When it names a bead type that none of the plugins has.
   */
  overrides: UntypedOverrides | undefined;
  /**
   * Changes the plugins and the overrides together. You only need this when
   * changing one at a time would fail, because the current overrides are for
   * something the new plugins don't have. Otherwise, set {@link Input.plugins}.
   *
   * @param plugins - The new list of plugins, replacing the old one.
   * @param overrides - The new overrides. Leaving this out clears the current
   *   ones.
   * @throws If the plugins and overrides can't be combined, or leave out a kind
   *   of bead that's in the math. The old ones are kept.
   */
  setPlugins(plugins: PluginList, overrides?: UntypedOverrides): void;
  /**
   * The ways the user can edit the math, such as drawn or as LaTeX (see `modes`
   * in {@link createInput}). Setting this keeps the math and the undo history.
   * If the mode the input was in is gone, it goes to the first one.
   *
   * @throws When set to an empty list, or to two modes with the same name.
   */
  modes: readonly EditingMode[];
  /**
   * The mode the user is editing in now, such as the drawn math or LaTeX. To
   * switch from code, change the `editingMode` preference:
   * `input.act((tx) => tx.preferences.set("editingMode", "latex"))`.
   */
  readonly editingMode: EditingMode;
  /**
   * What's wrong with the text, while the user is editing the math as text such
   * as LaTeX. For example, a brace may never be closed. Each issue's range
   * counts characters of the text. Empty while the user is editing drawn math.
   *
   * The rest of the math is still understood. Each part that couldn't be is
   * kept in the value as an `unread` bead, which holds its text.
   *
   * These are only about reading the text. For math that's incomplete, such as
   * `x+`, see the issues in `parsed`.
   */
  readonly issues: FormatReadResult["issues"];
  /**
   * The rules for turning what's typed into its meaning, or `null` for none
   * (see `grammar` in {@link createInput}). Setting this updates `parsed` and
   * keeps the selection.
   *
   * @throws When the pieces can't be combined into a grammar. The old ones are
   *   kept.
   */
  grammar: readonly GrammarPiece[] | null;
  /**
   * The text formats that math is copied as and pasted from (see `clipboard` in
   * {@link createInput}), or `undefined` for the default ones.
   */
  clipboard: ClipboardFormats | undefined;
  /**
   * All of the input's features combined into one object: its plugins and
   * overrides, those of the current editing mode, its grammar and its clipboard
   * formats. You need it only to call functions that take a config, such as
   * {@link handleKeyPress}.
   */
  readonly config: InputConfig;
  /**
   * What the names in the math stand for, such as whether `f` is a function
   * (see `structsContext` in {@link createInput}). Set it when your page moves
   * on to a question where they mean something else. The math is parsed and
   * drawn again with it, and the user keeps their place and undo history.
   */
  structsContext: Context | undefined;
  /**
   * What the math means. `parsed.result` is a struct, an object such as "x plus
   * 1" that you can evaluate, simplify or compare with functions from
   * `@bamboo-math/compute`.
   *
   * `result` is `undefined` when the math is incomplete or doesn't make sense,
   * such as `x+`, and `parsed.issues` says why. `parsed` itself is `undefined`
   * only when the input's `grammar` is `null`.
   *
   * The work is done when you read this property, and again only after
   * something changes, so reading it often costs nothing extra.
   */
  readonly parsed: StructsParseResult | undefined;
  /**
   * The input's name for screen reader users, such as "Answer to problem 1"
   * (see `label` in {@link createInput}).
   */
  label: string | undefined;
  // ADR 0037.
  /**
   * Whether the user is kept from changing the math, though they can still
   * select and copy it (see `readOnly` in {@link createInput}). While it's
   * `true`, the element has the attribute `data-readonly`. Turning it on
   * cancels a drag the user is in the middle of.
   */
  readOnly: boolean;
  // ADR 0038.
  /**
   * Whether the input is turned off, so the user can't focus, select or edit it
   * (see `disabled` in {@link createInput}). While it's `true`, the element has
   * the attribute `data-disabled`. Turning it on takes focus away from the
   * input, and cancels a drag or selection the user is in the middle of.
   */
  disabled: boolean;
  /**
   * The kind of device the user is on, which decides whether shortcuts use Cmd
   * or Ctrl. It's detected from the browser unless you set it (see `platform`
   * in {@link createInput}).
   */
  platform: Platform;
  /**
   * Your choices about the settings users can change for themselves: where each
   * starts, which values are allowed, and where it's saved (see
   * `preferenceOptions` in {@link createInput}). A new starting `editingMode`
   * applies at once, and the rest from the next edit.
   *
   * @throws When a preference's starting value isn't one of its allowed values,
   *   or when `editingMode` names a mode the input doesn't have.
   */
  preferenceOptions: PreferenceOptions;
  /**
   * The function that opens the help screen (see `showHelp` in
   * {@link createInput}). Assign it to change the help screen. To open help
   * from code, call `input.act((tx) => tx.showHelp())`.
   */
  showHelp: (input: Input) => void;
  /**
   * Writes the hint that tells screen reader users how to open help (see
   * `helpHint` in {@link createInput}).
   */
  helpHint: (keys: string) => string | undefined;
  /**
   * The name of the math font the input is drawn in, such as `"stix-two"`, or
   * `undefined` for the built-in drawing (see `font` in {@link createInput}).
   * The font's stylesheet has to be on the page too.
   */
  font: string | undefined;
  // ADR 0019.
  /**
   * Edits the math from code, as if the user had made the edit. Use it for
   * things like a button that inserts a fraction.
   *
   * Unlike setting `value`, this works at the caret, can be undone, and is
   * reported to listeners added with {@link Input.on}. Everything `body` does
   * is one undo step. If `body` calls none of the transaction's methods,
   * nothing happens.
   *
   * It edits the math even when the input is read-only or disabled, because
   * those stop the user, not your code. If a button edits for the user, turn it
   * off yourself in those cases. For a control the user drags, such as a
   * slider, use {@link Input.hold}.
   *
   * @param body - Makes the edit, by calling methods of the {@link Transaction}
   *   it's given, such as `tx.insert`. They work only until `body` returns.
   *   `tx.setClipboard` can't be used here: call {@link Input.copy} instead.
   * @throws If `body` throws, or an edit it makes isn't valid. The input is
   *   then left as it was.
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
   *   input.focus();
   * });
   *
   * // When the answer is locked, turn off the button too.
   * function lockAnswer() {
   *   input.readOnly = true;
   *   button.disabled = true;
   * }
   * ```
   */
  act(body: (tx: Transaction) => void): void;
  // ADR 0032.
  /**
   * Starts an edit that keeps changing while the user drags something outside
   * the input, such as a slider. The whole drag becomes one undo step. See
   * {@link HeldTransaction}, which this returns, for how to use it.
   *
   * Any other edit, or calling `hold` again, ends this one and keeps its
   * result. Like {@link Input.act}, it works even when the input is read-only
   * or disabled.
   */
  hold(): HeldTransaction;
  /**
   * Runs a function each time the user changes the math or moves the caret. It
   * returns a function that stops listening. Destroying the input stops it too.
   *
   * It also runs for edits your code makes with {@link Input.act}, but not when
   * your code sets `value` or `state`.
   *
   * @param type - Which event to listen for: `"input"` when the math changes,
   *   or `"selectionchange"` when the caret or selection moves.
   * @param listener - Called after each change, with the input's new
   *   {@link InputState} and an {@link EditInfo}, whose `held` says whether the
   *   change is part of a drag that's still going. Adding the same function
   *   twice calls it once. If it throws, the error is reported as an uncaught
   *   one, and other listeners still run.
   *
   * @example
   * ```ts
   * import { createInput } from "@bamboo-math/input/dom";
   *
   * const input = createInput("#answer");
   *
   * // Save the answer as it changes, but not at every step of a drag.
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
   * Presses a key for the user. Use it for the buttons of an on-screen
   * keyboard. It returns whether the input acted on it.
   *
   * The key does what it would on a real keyboard, so `/` makes a fraction and
   * Backspace deletes. Unlike {@link Input.act}, it can't change a read-only or
   * disabled input.
   *
   * It only works for keys that the input handles itself. It can't press keys
   * that belong to the browser, such as Tab, or type while the user is editing
   * the math as text, such as LaTeX. For the clipboard, use {@link Input.copy},
   * {@link Input.cut} and {@link Input.paste}.
   *
   * @param press - The key and any modifiers held with it, such as
   *   `{ key: "ArrowLeft", shift: true }`. The key is named as in the browser's
   *   `KeyboardEvent.key`.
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
   * Copies the selected math, as if the user had pressed Ctrl+C or Cmd+C. Use
   * it for a Copy button. It returns whether anything was copied, and moves
   * focus to the input.
   *
   * Browsers only allow this while they're handling something the user did,
   * such as a click.
   */
  copy(): boolean;
  /**
   * Cuts the selected math, as if the user had pressed Ctrl+X or Cmd+X, and
   * returns whether anything was cut. It moves focus to the input, and does
   * nothing in a read-only or disabled one.
   *
   * Browsers only allow this while they're handling something the user did,
   * such as a click.
   */
  cut(): boolean;
  /**
   * Pastes from the clipboard at the caret, or in place of the selection, as if
   * the user had pressed Ctrl+V or Cmd+V. Use it for a Paste button. The
   * promise gives whether anything was pasted.
   *
   * The browser may ask the user for permission or refuse, as it does on a page
   * that isn't served over HTTPS. When this gives `false`, tell the user to
   * press the keys instead.
   *
   * Browsers give a page only the clipboard's plain text. Math copied from an
   * input on the same page still keeps its exact structure. Math from anywhere
   * else is worked out from its plain text.
   */
  paste(): Promise<boolean>;
  // ADR 0044.
  /**
   * Where the caret is on the screen, for placing something beside it, such as
   * a menu. The coordinates are those of `getBoundingClientRect`. It's
   * `undefined` while the user is editing the math as text, such as LaTeX,
   * because the browser draws that caret and doesn't say where it is.
   */
  readonly caretBox: DOMRect | undefined;
  /**
   * Moves focus to the input, so the user can type. Screen readers then read
   * the math aloud.
   *
   * @param options - How to focus the input.
   * @param options.quiet - Pass `true` to skip reading the math aloud. Use it
   *   to give focus back after something the user opened from the input, such
   *   as a menu, when they already know what's in it.
   */
  focus(options?: { quiet?: boolean }): void;
  /** Takes focus away from the input. */
  blur(): void;
  /**
   * Removes the input from the page, along with all of its listeners. Call it
   * when the part of the page it's in goes away. The element itself stays, and
   * you can put another input in it.
   */
  destroy(): void;
}

// ADR 0013 (the hidden textarea), ADR 0029 (defaults()) and ADR 0031
// (defaultGrammar()).
/**
 * Adds a math input to your page: a field that works like an ordinary text box,
 * except that people can type fractions, exponents, square roots and other math
 * into it. Typing `/` makes a fraction, for example, and typing `sqrt` makes a
 * square root.
 *
 * Put an empty element on the page where the input should go, then pass that
 * element or a CSS selector for it. Also import
 * `@bamboo-math/input/dom/defaults.css`, which makes the math look right. You
 * get back an {@link Input}, for reading what the user typed, listening for
 * changes, and editing the math from code.
 *
 * The defaults suit most apps. They include every common kind of math, keyboard
 * shortcuts, and support for screen readers and braille. With the options, you
 * can set a starting value, make the input read-only, or change its features.
 *
 * If your app uses React or Svelte, use the `MathInput` component from
 * `@bamboo-math/input-react` or `@bamboo-math/input-svelte` instead.
 *
 * @param target - The element to put the input in, such as an empty `<span>`,
 *   or a CSS selector for it, such as `"#answer"`. A selector finds the first
 *   element that matches. The element gets the attribute `data-bamboo="input"`,
 *   which you can use for styling.
 * @param options - Settings for the input. All are optional, but give every
 *   input a `label`, so screen reader users know what it's for.
 * @returns The new input. Keep it to read the math later, and to remove the
 *   input with {@link Input.destroy}.
 * @throws If the selector matches nothing, or if the element already has an
 *   input in it. Also if the options don't work together: plugins that can't be
 *   combined (see {@link resolvePlugins}), an invalid grammar (see
 *   {@link resolveGrammar}), a preference that starts at a value it doesn't
 *   allow, or a starting `value` or `state` that uses a kind of bead the
 *   plugins don't include.
 *
 * @example
 * ```ts
 * import { createInput } from "@bamboo-math/input/dom";
 * import "@bamboo-math/input/dom/defaults.css";
 * import { latex } from "@bamboo-math/latex";
 *
 * // The page has <span id="answer"></span>
 * const input = createInput("#answer", { label: "Answer to problem 1" });
 *
 * // Runs each time the user changes the math.
 * input.on("input", () => {
 *   console.log(latex().write(input.value).result); // such as \frac{1}{2}
 * });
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
    const dx = press.locked ? event.movementX : event.clientX - press.last.x;
    const dy = press.locked ? event.movementY : event.clientY - press.last.y;
    if (isLockJump(press, dx, dy, event.timeStamp)) {
      press.lockAskedAt = undefined;
    } else {
      press.dx += dx;
      press.dy += dy;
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
      press.lockAskedAt = performance.now();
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
      if (next === reported) return;
      replaceState(stateHolding(next));
      // What was reported is gone, so setting it again brings it back.
      reported = undefined;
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
      if (next === structsContext) return;
      structsContext = next;
      // What's drawn can depend on what names mean.
      draw(false);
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
  /**
   * When the drag asked for the pointer lock, until the jump that can come
   * with it (see `isLockJump`) has been ignored.
   */
  lockAskedAt?: number;
  /** The drag's held transaction. */
  held?: Held;
  /** The layer over the page that keeps or hides the cursor. */
  cover?: HTMLElement;
}

/** How long after asking for the pointer lock a jump can come, in ms. */
const lockJumpTime = 500;
/** The least distance of a jump, in CSS pixels. */
const lockJumpDistance = 100;

/**
 * Whether a move is the browser's own, from locking the pointer, and not the
 * user's. To lock a pointer near the edge of the window, Chrome on Windows
 * first puts it in the middle, and can report that as a move, either before
 * or after it says the pointer is locked. The middle is far from the edges,
 * and a hand rarely moves as far in one event.
 */
function isLockJump(
  { lockAskedAt }: TargetPress,
  dx: number,
  dy: number,
  time: number,
): boolean {
  return (
    lockAskedAt !== undefined &&
    time - lockAskedAt < lockJumpTime &&
    Math.hypot(dx, dy) >= lockJumpDistance
  );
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
