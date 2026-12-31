import type {
  Context,
  PathStep as StructsPathStep,
} from "@bamboo-math/structs";
import { replaceNode, type ReplaceNodeOptions } from "./replace-node.js";
import { addOptionalSlot } from "./add-optional-slot.js";
import {
  defaultAnnouncement,
  type ShorthandReplacement,
  type TakenAction,
} from "./announcement.js";
import {
  clipboardOf,
  pasteClipboard,
  type ClipboardContent,
} from "./clipboard.js";
import type { InputConfig, InputContext } from "./config.js";
import {
  caretAt,
  deleteRange,
  insert,
  isEmptyRange,
  replaceRange,
} from "./edit.js";
import { endTyping, record, travel } from "./history.js";
import type { KeyPress } from "./key-press.js";
import {
  unknownBeadType,
  type PathStep,
  type Position,
  type Bead,
  type Strand,
  type StructsParseResult,
} from "@bamboo-math/strands";
import { checkPosition, samePosition } from "./strand-helpers.js";
import { parseContents } from "./parsing.js";
import {
  preferenceValues,
  resolvePreference,
  type PreferenceName,
  type Preferences,
} from "./preferences.js";
import { rangeOf, type Range, type StrandRange } from "./range.js";
import { readAll, readCurrentSlot, readSelection, whereAmI } from "./review.js";
import { moveSelection, type MoveKey, type Selection } from "./selection.js";
import { applyShorthands, insertedBeforeCaret } from "./shorthand.js";
import {
  addSlotArrayItem,
  removeSlotArrayItem,
  resizeGrid,
  type GridLocation,
  type GridSize,
  type SlotArrayGrowth,
  type SlotArrayRemoval,
} from "./slot-arrays.js";
import type { InputState, Snapshot } from "./state.js";
import {
  removeOptionalSlot,
  unwrap,
  type EditDirection,
} from "./structure-edits.js";
import { wrap } from "./wrap.js";

/**
 * Options for {@link Transaction.insert}, which matter when inserting what the
 * user types. Leave them out for other edits.
 */
export interface InsertOptions {
  /**
   * Whether this is typing, so that undo takes back several typed characters at
   * once instead of one at a time. It only has an effect when nothing is
   * selected and the insert is the transaction's only edit. Defaults to
   * `false`.
   */
  mergeTyping?: boolean;
  /**
   * Whether to check if this completes a shorthand, such as the last letter of
   * `sqrt`, and replace it with what it stands for. The replacement happens
   * after the transaction, and undo takes it back separately. Defaults to
   * `false`.
   */
  applyShorthands?: boolean;
}

// ADR 0018.
/** Reads and changes the user's preferences from inside a transaction. */
export interface TransactionPreferences {
  /**
   * Returns the current value of a preference, including a change made earlier
   * in the same transaction.
   */
  get<K extends PreferenceName>(name: K): Preferences[K];
  /**
   * Changes a preference. It's saved when the transaction ends, and undo
   * doesn't take it back.
   *
   * @throws If the input doesn't allow the value.
   */
  set<K extends PreferenceName>(name: K, value: Preferences[K]): void;
  /**
   * Returns the values the user can choose from, starting with the usual
   * default. They're always in the same order, such as verbose, brief,
   * superbrief, whatever order the app listed them in.
   */
  allowed<K extends PreferenceName>(name: K): readonly Preferences[K][];
}

// ADR 0019.
/**
 * A `Transaction` is how code edits the math in an input. You receive one,
 * usually named `tx`, in {@link Input.act} and in a key handler made with
 * {@link defineKeyHandler}. Call its methods to insert, delete, move the caret
 * and so on.
 *
 * Everything you do with one transaction happens together. Later calls build on
 * earlier ones, but the input itself changes only when your function returns.
 * The user can then undo it all in one step. If your function throws, nothing
 * changes. A transaction can't be used after your function returns.
 *
 * Many methods need to know where in the math to work:
 *
 * - The math is a list of items, called beads: characters, and structures such
 *   as fractions. A list of beads is a strand.
 * - A structure has slots, such as a numerator, and each holds a smaller
 *   strand.
 * - A path says which strand you mean. `[]` is the main line of math, and
 *   `[{ bead: 0, slot: "numerator" }]` is the numerator of its first bead.
 * - A gap is a place in a strand where the caret can go. Gap 0 is before the
 *   first bead, gap 1 is after it, and so on.
 *
 * Methods that return a `boolean` return `false`, and do nothing, when the edit
 * isn't possible there. In a key handler, a transaction in which nothing was
 * done means the handler ignored the key, so the next handler gets to try it.
 *
 * @example
 * ```ts
 * import { createInput } from "@bamboo-math/input/dom";
 * import { bead, chars, fraction } from "@bamboo-math/strands";
 *
 * const input = createInput("#answer");
 *
 * // Puts x + 1/2 at the end of the math.
 * input.act((tx) => {
 *   tx.select({ path: [], gap: tx.state.root.length });
 *   tx.insert(chars("x+"));
 *   tx.insert([
 *     bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
 *   ]);
 * });
 * ```
 */
export interface Transaction {
  /**
   * The math, selection and undo history, including what you've done so far in
   * this transaction. `tx.state.root` is the math itself.
   */
  readonly state: InputState;
  /**
   * What the user has selected, including what you've done so far. Check `kind`
   * first. `"strand"` means neighboring beads in one strand, from gap `start`
   * to gap `end`, which are equal when there's just a caret. `"slots"` means a
   * block of slots in one structure, such as some of a matrix's cells.
   */
  readonly range: Range;
  /**
   * All of the input's features combined, such as its bead types and grammar.
   */
  readonly config: InputConfig;
  /**
   * Reads or changes the settings that users choose for themselves, such as how
   * much a screen reader says. For example, `tx.preferences.get("verbosity")`.
   * See {@link Preferences} for the list.
   */
  readonly preferences: TransactionPreferences;
  /**
   * Whether the input speaks to a screen reader. It's `true` for every input on
   * a page. If a key handler only reads something aloud, it should do nothing
   * when this is `false`.
   */
  readonly reading: boolean;
  /**
   * What the math means, including what you've done so far. `parsed.result` is
   * a struct, an object such as "x plus 1", or `undefined` when the math is
   * incomplete. `parsed` itself is `undefined` only when the input has no
   * grammar. The work is done when you read this, and again only if the math
   * has changed.
   */
  readonly parsed: StructsParseResult | undefined;
  // Root ADR 0002.
  /**
   * What the names in the math stand for, such as which are functions, as the
   * app gave it to the input. `undefined` when it gave none.
   */
  readonly structsContext: Context | undefined;
  /**
   * Inserts beads at the caret, or in place of what's selected, and leaves the
   * caret just after them.
   *
   * @param beads - What to insert. For plain characters, use `chars("x+1")`
   *   from `@bamboo-math/strands`. For a structure, use `bead`, such as
   *   `[bead(fraction)]` for an empty fraction.
   * @param options - Only needed when inserting what the user types.
   */
  insert(beads: readonly Bead[], options?: InsertOptions): void;
  /**
   * Deletes what's selected, or the part of the math you give it, and leaves
   * the caret there.
   *
   * Neighboring beads are removed. For a block of slots, such as matrix cells,
   * the slots stay but become empty, and the caret goes to the start of the
   * first one.
   *
   * @param range - What to delete, in the form that {@link Transaction.range}
   *   gives. Defaults to what's selected. If that's just a caret, nothing
   *   happens.
   */
  delete(range?: Range): void;
  /**
   * Moves the caret, or selects part of the math.
   *
   * @param selection - For a caret, a position: the path to a strand and a gap
   *   in it, such as `{ path: [], gap: 0 }` for the very start. To select
   *   something, a {@link Selection}, with the positions where it begins
   *   (`anchor`) and ends (`head`).
   * @throws If a position isn't in the math.
   */
  select(selection: Selection | Position): void;
  /**
   * Moves the caret as if the user had pressed an arrow key, Home or End,
   * following their preferences. The math doesn't change.
   *
   * When something is selected, Left and Right move the caret to the start or
   * end of it, as in a text field.
   *
   * @param key - The key to act like, such as `"ArrowLeft"`.
   * @param options - Whether to act as if Shift is held.
   * @param options.shift - Pass `true` to extend the selection instead of
   *   moving the caret. Defaults to `false`.
   */
  move(key: MoveKey, options?: { shift?: boolean }): void;
  /**
   * Puts existing beads inside a new structure, such as making what's selected
   * the numerator of a fraction. The new structure takes their place.
   *
   * @param range - The beads to put inside it, as a {@link StrandRange}. For
   *   what's selected, use {@link Transaction.range} after checking that its
   *   `kind` is `"strand"`.
   * @param wrapper - The new structure, such as `bead(fraction)`.
   * @param slot - The name of the slot that the beads go in, such as
   *   `"numerator"`.
   * @param caretIn - The name of the slot to put the caret in, at its end, such
   *   as `"denominator"`. Defaults to `slot`.
   * @throws If the structure has no slot named `slot` or `caretIn`. Slots in a
   *   list or grid, such as matrix cells, can't be used.
   *
   * @example
   * ```ts
   * import { createInput } from "@bamboo-math/input/dom";
   * import { bead, fraction } from "@bamboo-math/strands";
   *
   * const input = createInput("#answer");
   *
   * input.act((tx) => {
   *   const { range } = tx;
   *   if (range.kind !== "strand" || range.start === range.end) return;
   *   tx.wrap(range, bead(fraction), "numerator", "denominator");
   * });
   * ```
   */
  wrap(range: StrandRange, wrapper: Bead, slot: string, caretIn?: string): void;
  /**
   * Removes a structure but keeps what's in it. For example, unwrapping the
   * fraction 1/2 leaves `12`. The contents of its slots go in its place, one
   * after another, and the caret keeps its place among them.
   *
   * @param path - The path to the strand the structure is in. `[]` is the main
   *   line of math.
   * @param index - Which bead of that strand to unwrap, counting from 0.
   * @throws If there's no bead at `index`.
   */
  unwrap(path: readonly PathStep[], index: number): void;
  /**
   * Adds an empty row, column or item to a structure that can grow, such as a
   * row to a matrix or a case to a piecewise function. It goes just after the
   * one you point to, and the caret moves into it.
   *
   * In a new matrix row, the caret stays in the same column, and in a new
   * column, the same row. Otherwise, it goes to the new item's first slot.
   * Returns `false` if you don't point to a slot in something that can grow
   * that way, or if it's already as large as it can be.
   *
   * @param slotPath - The path to any slot in the row, column or item to add
   *   after. For where the caret is, use `tx.state.selection.head.path`.
   * @param growth - What to add. A matrix can get rows and columns, and a
   *   piecewise function can get items, which are its cases.
   */
  addSlotArrayItem(
    slotPath: readonly PathStep[],
    growth: SlotArrayGrowth,
  ): boolean;
  /**
   * Removes a row, column or item, with everything in it, from a structure such
   * as a matrix or a piecewise function.
   *
   * The caret goes to the nearest slot that's left in the direction you give,
   * or beside the structure if there's none that way. Returns `false` if you
   * don't point to a slot in that kind of row, column or item, or if the
   * structure is already as small as it can be.
   *
   * @param slotPath - The path to any slot in the row, column or item to
   *   remove. For where the caret is, use `tx.state.selection.head.path`.
   * @param removal - What to remove. A matrix has rows and columns, and a
   *   piecewise function has items, which are its cases.
   * @param direction - Whether the caret goes to the slot before or the slot
   *   after.
   */
  removeSlotArrayItem(
    slotPath: readonly PathStep[],
    removal: SlotArrayRemoval,
    direction: EditDirection,
  ): boolean;
  /**
   * Replaces some beads with others, without moving the caret to them. Use it
   * to change math that the user isn't editing, such as a number they're
   * changing with a slider.
   *
   * The caret and selection stay with the beads they're next to. If they're
   * among the beads you replace, they move to the end of the new ones.
   *
   * @param range - Which beads to replace: those from gap `start` to gap `end`
   *   of the strand at `path`. When `start` and `end` are the same, the new
   *   beads are inserted there.
   * @param range.path - The path to the strand the beads are in. `[]` is the
   *   main line of math.
   * @param range.start - The gap before the first bead to replace, which is
   *   that bead's index.
   * @param range.end - The gap after the last bead to replace, which is one
   *   more than that bead's index.
   * @param beads - The beads to put there. For plain characters, use
   *   `chars("10")` from `@bamboo-math/strands`.
   * @throws If `range.end` is before `range.start` or past the end of the
   *   strand.
   */
  replaceRange(
    range: { path: readonly PathStep[]; start: number; end: number },
    beads: readonly Bead[],
  ): void;
  /**
   * Replaces one part of the math's meaning, such as a number, and adds
   * brackets if they're needed to keep the rest meaning the same. For example,
   * replacing the 2 in `2^x` with −3 gives `(−3)^x`, because `−3^x` would mean
   * something else.
   *
   * Use this when you find the part to change in {@link Transaction.parsed}, as
   * when dragging a number changes its value. If you know which beads to
   * replace, use {@link Transaction.replaceRange}.
   *
   * It tries these ways of writing the replacement, and keeps the first with
   * the right meaning:
   *
   * 1. With `options.flipOperator`, combining its sign with the operator before
   *    it.
   * 2. The beads as they are.
   * 3. The beads in round brackets.
   *
   * If the part is already in brackets, only what's inside them is replaced.
   * The caret keeps its place, as with {@link Transaction.replaceRange}.
   *
   * It returns `false` when there's nothing at `path`, when the part wasn't
   * typed as neighboring beads in one strand, when `beads` have no meaning on
   * their own, or when no way of writing them has the right meaning.
   *
   * @param path - The way to the part in the parsed math, starting from
   *   `parsed.result`. In `2+3+x`, `["args", 1]` is the 3. This isn't a path
   *   through the beads, as other methods take.
   * @param beads - What to put there, such as `chars("−3")` from
   *   `@bamboo-math/strands`.
   * @param options - Whether the operator before the part can change, and where
   *   `path` starts.
   */
  replaceNode(
    path: readonly StructsPathStep[],
    beads: readonly Bead[],
    options?: ReplaceNodeOptions,
  ): boolean;
  /**
   * Changes the number of rows and columns of a matrix or other grid. They're
   * added or removed at the bottom and right, and new cells are empty. Cells
   * that are removed lose what's in them.
   *
   * If the caret is in a removed cell, it moves to the end of the nearest one
   * that's left. Returns `false` if there's no grid there, or if it's already
   * that size.
   *
   * @param grid - Which grid to resize.
   * @param size - The new number of rows and columns. They're rounded to whole
   *   numbers and kept within what the grid allows.
   */
  resizeGrid(grid: GridLocation, size: GridSize): boolean;
  /**
   * Adds a part that a structure can have but doesn't yet, such as a subscript
   * beside an existing exponent. The new part is empty, and the caret goes in
   * it.
   *
   * If the part is already there, it keeps what's in it and the caret moves to
   * its end. Returns `false` when the structure can't have that part.
   *
   * @param slotPath - The path to the new slot: the path to the strand the
   *   structure is in, then a step for the structure and the slot. For a
   *   subscript on the second bead of the main line, that's
   *   `[{ bead: 1, slot: "sub" }]`.
   */
  addOptionalSlot(slotPath: readonly PathStep[]): boolean;
  /**
   * Removes a part that a structure doesn't need, such as a subscript, with
   * everything in it.
   *
   * The caret goes to the nearest slot that's left in the direction you give,
   * or beside the structure if there's none that way. Returns `false` if
   * there's no such slot, or if the structure can't do without it.
   *
   * @param slotPath - The path to the slot to remove, such as
   *   `[{ bead: 1, slot: "sub" }]`.
   * @param direction - Whether the caret goes to the slot before or the slot
   *   after.
   */
  removeOptionalSlot(
    slotPath: readonly PathStep[],
    direction: EditDirection,
  ): boolean;
  /**
   * Pastes at the caret, or in place of what's selected. Returns `false`, and
   * does nothing, when there's nothing in it that can be pasted there.
   *
   * Math copied from a Bamboo input keeps its exact structure. For anything
   * else, the input's clipboard formats are tried in order, with plain text
   * last, and the first that can read all of the text is used. Plain text that
   * isn't math is inserted as its characters.
   *
   * @param clipboard - What to paste. In a key handler for pasting, use the key
   *   press's `clipboard`.
   */
  paste(clipboard: ClipboardContent): boolean;
  /**
   * Replaces all of the math and the selection with ones you've worked out
   * yourself. Use it only when no other method makes the edit you need. Undo
   * takes it back like any other edit.
   *
   * @param snapshot - The new math and selection.
   * @throws If the selection isn't in the new math.
   */
  replace(snapshot: Snapshot): void;
  /**
   * Takes back the user's latest edit. In a key handler, this counts as
   * handling the key even when there's nothing to undo.
   */
  undo(): void;
  /**
   * Brings back what the latest undo took back. In a key handler, this counts
   * as handling the key even when there's nothing to redo.
   */
  redo(): void;
  // ADR 0009.
  /**
   * Puts something on the clipboard. It works only in a key handler, while the
   * user is copying or cutting. From other code, call {@link Input.copy}
   * instead.
   *
   * Returns `false`, and does nothing, when you leave out `content` and nothing
   * is selected.
   *
   * @param content - What to put on the clipboard: text keyed by MIME type,
   *   such as `{ "text/plain": "1/2" }`. Defaults to what copying normally
   *   gives, which is the selected math's exact structure and its text in each
   *   of the input's clipboard formats.
   * @throws When the key press isn't a copy or cut, or didn't come with access
   *   to the clipboard (its `clipboard` is missing). It always throws in
   *   {@link Input.act}.
   */
  setClipboard(content?: ClipboardContent): boolean;
  /**
   * Copies the text the user is editing in another spelling, if its format has
   * one. For example, Nemeth braille can be copied as Braille ASCII, for
   * software that can't read Unicode braille. It copies the selected text, or
   * all of it when nothing is selected, and the input announces whether it
   * worked.
   *
   * It does nothing when the user is editing drawn math.
   */
  copyOtherSpelling(): void;
  /**
   * Tells screen reader users something, in place of what the input would
   * normally say about the edit. If you call it more than once, everything is
   * said in order.
   *
   * @param text - What to say, such as "row added".
   */
  announce(text: string): void;
  // #76.
  /**
   * Turns part of the math into the words a screen reader would say for it. It
   * returns the words without saying them. To have them said, pass them to
   * {@link Transaction.announce}.
   *
   * @param part - Which part to read:
   * - `"all"`: all of the math.
   * - `"position"`: where the caret is, such as "fraction, denominator; after
   *   x".
   * - `"slot"`: the name and contents of the slot the caret is in, such as
   *   "denominator, 2". When a block of slots is selected, it's the whole
   *   structure they're in.
   * - `"selection"`: what's selected, or "nothing selected".
   */
  readAloud(part: "all" | "position" | "slot" | "selection"): string;
  // ADR 0022.
  /**
   * Opens the help screen, which lists the keyboard shortcuts and preferences,
   * once the transaction ends.
   */
  showHelp(): void;
}

/** What an edit did, for you to apply. */
export interface TransactionResult {
  /** The math, selection and undo history after the edit. */
  state: InputState;
  /**
   * What a screen reader should say about the edit, or `undefined` for nothing.
   */
  announcement?: string;
  /** The preferences the edit changed, with their new values. */
  preferences?: Partial<Preferences>;
  /** What to put on the clipboard, as text keyed by MIME type. */
  clipboard?: ClipboardContent;
  /** `true` when the help screen should open. */
  showHelp?: true;
  /**
   * `true` when the text the user is editing should be copied in its format's
   * other spelling.
   */
  copyOtherSpelling?: true;
}

/**
 * Runs `body` as a transaction on `state`, for a key press or, with no
 * press, for `act`. Returns what to apply, or `undefined` if `body` took no
 * action. Throws, applying nothing, if `body`, an action or a shorthand
 * throws.
 */
export function runTransaction(
  state: InputState,
  config: InputConfig,
  context: InputContext,
  press: KeyPress | undefined,
  body: (tx: Transaction) => void,
): TransactionResult | undefined {
  /**
   * The values the input allows for a preference, in
   * the preference's order.
   */
  const allowed = <K extends PreferenceName>(
    name: K,
  ): readonly Preferences[K][] => {
    const values = preferenceValues[name];
    const only = context.allowedPreferences?.[name];
    // An input's modes are its own.
    if (name === "editingMode") return only ?? values;
    return only ? values.filter((value) => only.includes(value)) : values;
  };
  const current: Partial<Preferences> = { ...context.preferences };
  for (const name of Object.keys(current) as PreferenceName[]) {
    if (!allowed(name).includes(current[name] as never)) {
      throw new Error(
        `The user preference ${name} is ${JSON.stringify(current[name])}, which the input doesn't allow. Pass the value effectivePreference gives, which is always allowed.`,
      );
    }
  }
  for (const name of Object.keys(preferenceValues) as PreferenceName[]) {
    if (current[name] === undefined) {
      Object.assign(current, {
        [name]: resolvePreference(name, {
          allowed: context.allowedPreferences?.[name] ?? preferenceValues[name],
        }).start,
      });
    }
  }
  const before = { ...current } as Preferences;
  const get = <K extends PreferenceName>(name: K): Preferences[K] =>
    current[name] as Preferences[K];
  /**
   * A root strand parsed with the config's grammar and the structs
   * context, or `undefined` when the config has no grammar.
   */
  const parse = (root: Strand) =>
    parseContents(root, config, context.structsContext);
  let draft = state;
  /** The draft as the last undo or redo left it, or the start. */
  let stepStart = state;
  /** The actions since `stepStart` that changed the contents. */
  let edits = 0;
  /** Whether the latest of those was a `mergeTyping` insert at a caret. */
  let typing = false;
  /** Whether any of those was a paste. */
  let pasted = false;
  let taken = false;
  let shorthands = false;
  let ended = false;
  const announcements: string[] = [];
  /** The actions taken, for the default announcement. */
  const actions: TakenAction[] = [];
  let clipboard: ClipboardContent | undefined;
  let showHelp = false;
  let copiesOtherSpelling = false;

  /** Throws if the transaction has ended. */
  const open = (name: string): void => {
    if (!ended) return;
    throw new Error(
      `tx.${name} was called after its transaction ended. Take every action before the key handler returns; to act on the input later, call input.act.`,
    );
  };
  /** Runs one action on the draft, checking what it leaves. */
  const action = (
    name: string,
    run: () => void,
    logged?: TakenAction,
  ): void => {
    open(name);
    const previous = draft;
    run();
    taken = true;
    actions.push(
      logged ??
        (draft.root !== previous.root
          ? { action: "edit", name }
          : name === "select"
            ? { action: "select" }
            : { action: "other", name }),
    );
    if (draft.root === previous.root) return;
    const unknown = unknownBeadType(draft.root, config.beadTypes);
    if (unknown !== undefined) {
      throw new Error(
        `tx.${name} left a bead whose bead type "${unknown}" isn't in the config's bead types. Add the bead type to the config's beadTypes, or don't make beads of it.`,
      );
    }
    edits++;
  };
  /** Runs a helper that may find nothing to do, taking no action then. */
  const maybe = (
    name: string,
    run: () => InputState | undefined,
    logged?: TakenAction,
  ): boolean => {
    open(name);
    const next = run();
    if (!next) return false;
    edit(name, () => next, logged);
    return true;
  };
  const edit = (name: string, run: () => InputState, logged?: TakenAction) =>
    action(
      name,
      () => {
        typing = false;
        draft = run();
      },
      logged,
    );
  /** Records the contents' changes since `stepStart` as an undo step. */
  const recorded = (): InputState => {
    if (draft.root === stepStart.root) {
      return { ...draft, history: endTyping(draft.history) };
    }
    const kind = pasted
      ? "paste"
      : edits === 1 && typing
        ? "merge-typing"
        : "own-step";
    return { ...draft, history: record(stepStart, draft, kind) };
  };
  /** Undoes or redoes, starting a new undo step from where it lands. */
  const travelTo = (from: "undo" | "redo") => {
    action(from, () => {
      draft = travel(recorded(), from);
      stepStart = draft;
    });
    // Counted after the action, which counts the undo itself as an edit.
    edits = 0;
    typing = false;
    pasted = false;
  };

  const tx: Transaction = {
    get state() {
      return draft;
    },
    get range() {
      return rangeOf(draft.root, draft.selection, config);
    },
    config,
    reading: context.reading ?? false,
    structsContext: context.structsContext,
    get parsed() {
      return parse(draft.root);
    },
    preferences: {
      get,
      allowed,
      set(name, value) {
        action("preferences.set", () => {
          if (!allowed(name).includes(value)) {
            throw new Error(
              `tx.preferences.set was called with ${JSON.stringify(value)} for ${name}, which the input doesn't allow. Check tx.preferences.allowed("${name}") first.`,
            );
          }
          current[name] = value;
        });
      },
    },
    insert(beads, options = {}) {
      open("insert");
      // Inserting nothing only deletes what's selected, if anything is.
      if (beads.length === 0) {
        tx.delete();
        return;
      }
      action(
        "insert",
        () => {
          const { anchor, head } = draft.selection;
          draft = insert(draft, beads, config);
          typing = !!options.mergeTyping && samePosition(anchor, head);
          if (options.applyShorthands) shorthands = true;
        },
        { action: "edit", name: "insert", beads },
      );
    },
    delete(range = tx.range) {
      open("delete");
      if (isEmptyRange(range)) return;
      edit("delete", () => deleteRange(draft, range));
    },
    select(target) {
      const selection = "gap" in target ? caretAt(target) : target;
      action("select", () => {
        checkPosition(draft.root, selection.anchor);
        checkPosition(draft.root, selection.head);
        draft = { ...draft, selection };
      });
    },
    move(key, options = {}) {
      action(
        "move",
        () => {
          draft = moveSelection(draft, { key, shift: options.shift }, config, {
            arrowMovementStyle: get("arrowMovementStyle"),
            upDownToEdges: get("upDownToEdges"),
          });
        },
        { action: "move", key, shift: !!options.shift },
      );
    },
    wrap(range, wrapper, slot, caretIn) {
      edit("wrap", () => wrap(draft, range, wrapper, slot, caretIn));
    },
    unwrap(path, index) {
      edit("unwrap", () => unwrap(draft, path, index, config));
    },
    addSlotArrayItem(slotPath, growth) {
      return maybe("addSlotArrayItem", () =>
        addSlotArrayItem(draft, slotPath, growth, config),
      );
    },
    removeSlotArrayItem(slotPath, removal, direction) {
      return maybe(
        "removeSlotArrayItem",
        () => removeSlotArrayItem(draft, slotPath, removal, direction, config),
        { action: "edit", name: "removeSlotArrayItem", slotPath, removal },
      );
    },
    replaceRange(range, beads) {
      edit("replaceRange", () => replaceRange(draft, range, beads));
    },
    replaceNode(path, beads, options) {
      return maybe("replaceNode", () =>
        replaceNode(draft, path, beads, parse, options),
      );
    },
    resizeGrid(grid, size) {
      return maybe("resizeGrid", () => resizeGrid(draft, grid, size, config));
    },
    addOptionalSlot(slotPath) {
      return maybe("addOptionalSlot", () =>
        addOptionalSlot(draft, slotPath, config),
      );
    },
    removeOptionalSlot(slotPath, direction) {
      return maybe(
        "removeOptionalSlot",
        () => removeOptionalSlot(draft, slotPath, direction, config),
        { action: "edit", name: "removeOptionalSlot", slotPath },
      );
    },
    paste(content) {
      const took = maybe("paste", () =>
        pasteClipboard(draft, content, config, context.structsContext),
      );
      if (took) pasted = true;
      return took;
    },
    replace({ root, selection }) {
      edit("replace", () => {
        checkPosition(root, selection.anchor);
        checkPosition(root, selection.head);
        return { ...draft, root, selection };
      });
    },
    undo() {
      travelTo("undo");
    },
    redo() {
      travelTo("redo");
    },
    setClipboard(content = clipboardOf(draft, config, context.structsContext)) {
      open("setClipboard");
      if (!content) return false;
      action("setClipboard", () => {
        if (!press?.clipboard) {
          throw new Error(
            press
              ? `tx.setClipboard was called for a key press that didn't come with the clipboard. Only a copy or cut event can write to it (ADR 0009): check press.clipboard before calling setClipboard, and take no action without it, so that the browser fires the copy or cut event.`
              : `tx.setClipboard was called in input.act, which can't write to the clipboard: browsers only let a page write to it in a copy or cut event. Copy from a key handler for Mod+C or Mod+X instead.`,
          );
        }
        clipboard = content;
      });
      return true;
    },
    announce(text) {
      action("announce", () => {
        announcements.push(text);
      });
    },
    readAloud(part) {
      const reading = {
        all: readAll,
        position: whereAmI,
        slot: readCurrentSlot,
        selection: readSelection,
      }[part];
      return reading(draft, config, {
        verbosity: get("verbosity"),
        parsed: () => parse(draft.root),
        ...(context.structsContext && {
          structsContext: context.structsContext,
        }),
      });
    },
    copyOtherSpelling() {
      action("copyOtherSpelling", () => {
        copiesOtherSpelling = true;
      });
    },
    showHelp() {
      action("showHelp", () => {
        showHelp = true;
      });
    },
  };

  try {
    body(tx);
  } finally {
    ended = true;
  }
  if (!taken) return undefined;
  const changed: Partial<Preferences> = {};
  for (const name of Object.keys(before) as PreferenceName[]) {
    if (current[name] !== before[name]) {
      Object.assign(changed, { [name]: current[name] });
    }
  }
  let next = recorded();
  let replaced: ShorthandReplacement | undefined;
  if (shorthands && insertedBeforeCaret(state.root, next)) {
    ({ state: next, replaced } = replaceShorthand(next, config));
  }
  // Any announcement replaces the default, worked out after shorthands.
  // Opening help has none: the screen reader reads the help screen. The DOM
  // layer says whether copying another spelling worked.
  const announcement =
    announcements.length > 0
      ? announcements.join(" ")
      : showHelp || copiesOtherSpelling
        ? undefined
        : !context.reading
          ? undefined
          : defaultAnnouncement({
              before: state,
              after: next,
              actions,
              ...(replaced && { shorthand: replaced }),
              config,
              verbosity: get("verbosity"),
              platform: context.platform,
              ...(press && { key: press.key }),
              ...(config.grammar && { parsed: parse }),
              ...(context.structsContext && {
                structsContext: context.structsContext,
              }),
            });
  return {
    state: next,
    ...(announcement !== undefined && { announcement }),
    ...(Object.keys(changed).length > 0 && { preferences: changed }),
    ...(clipboard && { clipboard }),
    ...(showHelp ? { showHelp: true as const } : {}),
    ...(copiesOtherSpelling ? { copyOtherSpelling: true as const } : {}),
  };
}

/**
 * The state with the shorthand that fires at the caret replaced, as an undo
 * step of its own after the transaction that completed it, so that undoing
 * it brings back what the user typed (ADR 0008), and where its replacement
 * is. The state as it was, and no replacement, if none fires.
 */
function replaceShorthand(
  state: InputState,
  config: InputConfig,
): { state: InputState; replaced?: ShorthandReplacement } {
  const fired = applyShorthands(state, config.shorthands);
  if (!fired) return { state };
  const after = fired.state;
  const unknown = unknownBeadType(after.root, config.beadTypes);
  if (unknown !== undefined) {
    throw new Error(
      `A shorthand replaced its match with a bead whose bead type "${unknown}" isn't in the config's bead types. Add the bead type to the config's beadTypes, or remove the shorthand.`,
    );
  }
  return {
    state: { ...after, history: record(state, after, "own-step") },
    replaced: fired.replaced,
  };
}
