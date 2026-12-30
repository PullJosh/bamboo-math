import {
  bead,
  unknownBeadType,
  unread,
  type Bead,
  type FormatOptions,
  type FormatReadResult,
  type FormatWriteIssue,
  type SlotArrayItem,
  type SlotContents,
  type Strand,
} from "@bamboo-math/strands";
import type { Context } from "@bamboo-math/structs";
import { beadsMimeType, clipboardOf, pasteClipboard } from "../clipboard.js";
import { clipboardFormatsOf, formatOptionsOf } from "../clipboard-formats.js";
import type { InputConfig } from "../config.js";
import { caretAt } from "../edit.js";
import { endTyping, record, type StepKind } from "../history.js";
import type { KeyPress } from "../key-press.js";
import { formatOfMode, type TextMode } from "../modes.js";
import type { Selection } from "../selection.js";
import { createState, type InputState } from "../state.js";
import { samePosition } from "../strand-helpers.js";
import {
  offsetOf,
  positionAt,
  rangesOf,
  selectionAt,
  type ReadText,
} from "../text-positions.js";

// The text field of a text mode (ADR 0043). Unlike a rich mode's textarea,
// which only takes keys, this one really holds the text, so a braille display
// shows it and its routing keys work, and the browser edits it.

type Issues = FormatReadResult["issues"];

/** What the field needs from the input it's in. */
export interface TextFieldHost {
  readonly element: HTMLElement;
  /** The drawn contents, which the preview shows while a text mode is on. */
  readonly contents: HTMLElement;
  state(): InputState;
  config(): InputConfig;
  structsContext(): Context | undefined;
  readOnly(): boolean;
  /** Whether focus is on the input or on anything in it. */
  focused(): boolean;
  /** Ends whatever the page is in the middle of, before the text changes. */
  settle(): void;
  /** Takes what the user did in the field as the new state. */
  edit(next: InputState): void;
  /** Runs a key press through the key handlers that work in text modes. */
  press(event: Event, press: KeyPress): void;
  /** Draws what needs the preview's place on screen, now that it has one. */
  previewOpened(): void;
}

/** A text the user typed, or the contents were written as, in one mode. */
interface Entry extends ReadText {
  readonly issues: Issues;
  /** The beads the format couldn't write, which editing would remove. */
  readonly lost: readonly FormatWriteIssue[];
  /** Where the caret or selection in the text is, or last was. */
  start: number;
  end: number;
  backward: boolean;
}

/** How long typing pauses before a problem in the text is reported. */
const pause = 1000;

export class TextField {
  readonly field = document.createElement("input");
  readonly preview = document.createElement("span");
  private readonly modeName = document.createElement("span");
  private mode: TextMode | undefined;
  /**
   * The exact text of contents, by mode. Contents are compared by identity, so
   * undoing to them, or coming back to a mode without an edit, finds the text
   * and caret they had, and any edit elsewhere leaves it behind.
   */
  private readonly texts = new WeakMap<Strand, Map<TextMode, Entry>>();
  /** What the field shows now. */
  private shown: { entry: Entry; selection: Selection } | undefined;
  private composing = false;
  /** What a copy under way spells the text with, if not as it's shown. */
  private spell: ((text: string) => string) | undefined;
  /** Whether the user sent the preview away, until focus leaves. */
  private dismissed = false;
  private pausing: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly host: TextFieldHost) {
    const { field, preview, modeName } = this;
    field.type = "text";
    field.dir = "ltr";
    for (const [name, value] of Object.entries({
      "data-bamboo-text": "",
      "data-bamboo-focus": "",
      autocapitalize: "off",
      autocomplete: "off",
      autocorrect: "off",
      spellcheck: "false",
    })) {
      field.setAttribute(name, value);
    }
    preview.setAttribute("popover", "manual");
    preview.setAttribute("data-bamboo-preview", "");
    preview.setAttribute("aria-hidden", "true");
    modeName.setAttribute("data-bamboo-mode-name", "");
    // The field's role description says it to a screen reader.
    modeName.setAttribute("aria-hidden", "true");
    field.addEventListener("keydown", this.onKeyDown);
    field.addEventListener("beforeinput", this.onBeforeInput);
    field.addEventListener("input", this.onInput);
    field.addEventListener("compositionstart", () => (this.composing = true));
    field.addEventListener("compositionend", this.onCompositionEnd);
    for (const type of ["copy", "cut", "paste"] as const) {
      field.addEventListener(type, this.onClipboard);
    }
    field.addEventListener("blur", this.onBlur);
  }

  /** The problems reading the text, none outside a text mode. */
  get issues(): Issues {
    return this.mode ? (this.shown?.entry.issues ?? []) : [];
  }

  get previewOpen(): boolean {
    return this.preview.matches(":popover-open");
  }

  /**
   * Whether places in the text have places in the contents. Text that lost
   * some beads reads as others.
   */
  get hasPlaces(): boolean {
    return this.shown?.entry.lost.length === 0;
  }

  /** Turns the field on for a text mode, or off. */
  setMode(mode: TextMode | undefined): void {
    if (mode === this.mode) return;
    const { element, contents } = this.host;
    this.mode = mode;
    this.shown = undefined;
    this.dismissed = false;
    clearTimeout(this.pausing);
    this.field.removeAttribute("aria-invalid");
    if (!mode) {
      if (this.preview.isConnected) this.preview.before(contents);
      this.modeName.remove();
      this.field.remove();
      this.preview.remove();
      element.removeAttribute("data-text-mode");
      return;
    }
    element.setAttribute("data-text-mode", mode.name);
    this.modeName.textContent = mode.label;
    this.field.setAttribute("aria-roledescription", `${mode.label} math input`);
    // Already there when it's another text mode.
    if (!this.preview.contains(contents)) {
      contents.before(this.modeName, this.field, this.preview);
      this.preview.append(contents);
    }
  }

  /** Shows the text of the state's contents, with its caret. */
  show(): void {
    if (!this.mode) return;
    const { root, selection } = this.host.state();
    const entry = this.entryOf(root);
    const before = this.shown;
    this.shown = { entry, selection };
    if (this.field.value !== entry.text) this.field.value = entry.text;
    if (before?.entry !== entry) {
      this.placeCaret();
      this.markInvalid();
    } else if (!sameSelection(before.selection, selection)) {
      // Moved by a key handler or the page, not in the field.
      this.selectInText(entry, selection);
      this.placeCaret();
    }
    this.placePreview();
  }

  focus(): void {
    this.field.focus();
    this.placeCaret();
  }

  /**
   * Copies the selected text, or all of it if none is, in the format's other
   * spelling. Returns the spelling's name and whether it worked, or
   * `undefined` if there's no other spelling here.
   */
  copyOtherSpelling(): { name: string; copied: boolean } | undefined {
    const spelling = this.mode && this.format.otherSpelling;
    if (!spelling) return undefined;
    const { field } = this;
    const { start, end, backward } = caretOf(field);
    if (start === end) field.select();
    let copied = false;
    this.spell = (text) => {
      copied = true;
      return spelling.spell(text);
    };
    // A page can only write to the clipboard in a copy event (ADR 0009), and
    // this is the only way to ask for one.
    document.execCommand("copy");
    this.spell = undefined;
    field.setSelectionRange(start, end, backward ? "backward" : "forward");
    return { name: spelling.name, copied };
  }

  destroy(): void {
    this.setMode(undefined);
  }

  /** Shows the preview below the field while the input has focus, or hides it. */
  readonly placePreview = (): void => {
    const { preview, mode, host } = this;
    if (!host.focused()) this.dismissed = false;
    if (!mode || !preview.isConnected) return;
    const wanted =
      mode.preview &&
      !this.dismissed &&
      host.focused() &&
      host.state().root.length > 0;
    const opens = wanted && !this.previewOpen;
    if (opens) preview.showPopover();
    else if (!wanted && this.previewOpen) preview.hidePopover();
    if (!wanted) return;
    const around = host.element.getBoundingClientRect();
    const { width, height } = preview.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const below = around.bottom;
    const fits = below + height <= clientHeight || around.top < height;
    const left = Math.max(0, Math.min(around.left, clientWidth - width));
    // The default stylesheet reads these, so a page can place it elsewhere.
    preview.style.setProperty("--bamboo-preview-left", `${left}px`);
    preview.style.setProperty(
      "--bamboo-preview-top",
      `${fits ? below : around.top - height}px`,
    );
    if (opens) this.host.previewOpened();
  };

  /**
   * Takes the field's caret as the state's, if the user moved it. Browsers say
   * so only a moment later.
   */
  readonly followCaret = (): void => {
    const { shown, field } = this;
    if (!this.mode || !shown || this.composing) return;
    if (document.activeElement !== field) return;
    const { entry } = shown;
    if (field.value !== entry.text) return;
    const { start, end, backward } = caretOf(field);
    if (
      start === entry.start &&
      end === entry.end &&
      (start === end || backward === entry.backward)
    ) {
      return;
    }
    Object.assign(entry, { start, end, backward });
    const state = this.host.state();
    const selection = this.selectionOf(entry);
    shown.selection = selection;
    this.host.edit({
      ...state,
      selection,
      history: endTyping(state.history),
    });
  };

  private get format() {
    return formatOfMode(this.mode!, this.host.config());
  }

  private get options(): FormatOptions {
    return formatOptionsOf(this.host.config(), this.host.structsContext());
  }

  /** The text of contents: the exact text they had, or else written new. */
  private entryOf(root: Strand): Entry {
    const known = this.texts.get(root)?.get(this.mode!);
    if (known) return known;
    const { result: text, issues: lost } = this.format.write(
      root,
      this.options,
    );
    const { issues, result, sourceMap } = this.format.read(text, {
      ...this.options,
      recover: true,
    });
    const entry: Entry = {
      text,
      // Its places are among the beads the text reads as, which are the
      // contents, or as near as the format can write them.
      root: result,
      sourceMap,
      issues,
      lost,
      start: text.length,
      end: text.length,
      backward: false,
    };
    this.selectInText(entry, this.host.state().selection);
    this.keep(root, entry);
    return entry;
  }

  private keep(root: Strand, entry: Entry): void {
    let texts = this.texts.get(root);
    if (!texts) this.texts.set(root, (texts = new Map()));
    texts.set(this.mode!, entry);
  }

  /** Moves an entry's caret to where a selection's head is. */
  private selectInText(entry: Entry, { head }: Selection): void {
    let offset: number;
    try {
      offset = offsetOf(
        head,
        entry,
        this.format,
        this.options,
        this.host.config(),
      );
    } catch {
      // The text reads as something else than the contents it was written
      // from, which hasn't got this position.
      offset = entry.text.length;
    }
    Object.assign(entry, { start: offset, end: offset, backward: false });
  }

  private selectionOf(entry: Entry): Selection {
    const config = this.host.config();
    const at = (offset: number) =>
      positionAt(offset, entry, this.format, this.options, config);
    const { start, end, backward } = entry;
    const { root } = this.host.state();
    // The text of contents that can't all be written reads as other beads.
    if (entry.lost.length > 0) return caretAt({ path: [], gap: root.length });
    const covered =
      start === end ? undefined : selectionAt({ start, end }, entry, config);
    if (!covered) return caretAt(at(backward ? start : end));
    const { anchor, head } = covered;
    return backward ? { anchor: head, head: anchor } : covered;
  }

  /**
   * Puts the field's caret where the text's is. Not without focus, which some
   * browsers would give the field for it.
   */
  private placeCaret(): void {
    const { field, shown } = this;
    if (!shown || document.activeElement !== field) return;
    const { start, end, backward } = shown.entry;
    field.setSelectionRange(start, end, backward ? "backward" : "forward");
  }

  /** Reads the field's text, as the user has just changed it. */
  private read(kind: StepKind): void {
    const { field, format } = this;
    const { root: before, ...state } = this.host.state();
    // Typed Braille ASCII shows as the braille it is, for one.
    const text = format.respell(field.value);
    if (text !== field.value) {
      const { start, end } = caretOf(field);
      field.value = text;
      field.setSelectionRange(start, end);
    }
    if (this.shown?.entry.text === text) return;
    const read = format.read(text, { ...this.options, recover: true });
    const known = this.withKnownBeads(text, read);
    const entry: Entry = {
      text,
      // New contents even when only spacing changed, so that undo has a step.
      root: [...known.root],
      sourceMap: known.sourceMap,
      issues: known.issues,
      lost: [],
      ...caretOf(field),
    };
    this.keep(entry.root, entry);
    const selection = this.selectionOf(entry);
    const next = { ...state, root: entry.root, selection };
    this.shown = { entry, selection };
    this.markInvalid();
    this.host.edit({
      ...next,
      history: record({ ...state, root: before }, next, kind),
    });
  }

  /**
   * What was read, with every bead of a type the input doesn't have kept as
   * unread text, and as a problem.
   */
  private withKnownBeads(
    text: string,
    { result, issues, sourceMap }: FormatReadResult & { result: Strand },
  ): Pick<Entry, "root" | "issues" | "sourceMap"> {
    const { beadTypes } = this.host.config();
    if (unknownBeadType(result, beadTypes) === undefined) {
      return { root: result, issues, sourceMap };
    }
    const names = new Set(beadTypes.map(({ name }) => name));
    const ranges = rangesOf(sourceMap);
    const added: Issues[number][] = [];
    const sources = [...sourceMap];
    const fix = (strand: Strand): Strand =>
      strand.flatMap((from, index) => {
        const at = ranges.get(from);
        const isKnown = names.has(from.type);
        // Beads that came from one thing together are one unread bead.
        if (!isKnown && index > 0 && ranges.get(strand[index - 1]!) === at) {
          return [];
        }
        const range = { path: [], ...at! };
        if (!isKnown) added.push({ kind: "unsupported", range });
        const fixed = isKnown
          ? withStrands(from, fix)
          : bead(unread, {
              format: this.format.name,
              text: text.slice(range.start, range.end),
            });
        if (at) sources.push({ result: [fixed], range, parts: [] });
        return [fixed];
      });
    const root = fix(result);
    return { root, issues: [...issues, ...added], sourceMap: sources };
  }

  /**
   * Marks the field invalid when its text has a problem, once typing pauses,
   * and unmarks it at once.
   */
  private markInvalid(): void {
    clearTimeout(this.pausing);
    const invalid = this.issues.some(({ kind }) => kind !== "empty");
    if (!invalid) return this.field.removeAttribute("aria-invalid");
    this.pausing = setTimeout(
      () => this.field.setAttribute("aria-invalid", "true"),
      pause,
    );
  }

  private readonly onBlur = (): void => {
    this.composing = false;
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.isComposing || event.keyCode === 229) return;
    this.followCaret();
    if (event.key === "Escape") {
      this.dismissed = true;
      this.placePreview();
    }
    this.host.press(event, {
      key: event.key,
      code: event.code,
      shift: event.shiftKey,
      ctrl: event.ctrlKey,
      alt: event.altKey,
      meta: event.metaKey,
    });
    // Enter would send the form the input is in, and some browsers go back a
    // page for Backspace in a read-only field. A rich mode does neither.
    if (
      event.key === "Enter" ||
      (event.key === "Backspace" && this.host.readOnly())
    ) {
      event.preventDefault();
    }
  };

  private readonly onBeforeInput = (event: InputEvent): void => {
    // The browser's own undo, as from the Edit menu, knows only this field.
    const history = { historyUndo: "z", historyRedo: "y" }[event.inputType];
    if (history) {
      event.preventDefault();
      this.host.press(event, { key: "z", ctrl: true, shift: history === "y" });
      return;
    }
    if (!this.composing) this.host.settle();
  };

  private readonly onInput = (event: Event): void => {
    if (this.composing) return;
    const { inputType } = event as InputEvent;
    this.read(inputType === "insertText" ? "merge-typing" : "own-step");
  };

  private readonly onCompositionEnd = (): void => {
    this.composing = false;
    this.read("merge-typing");
  };

  /** Types text over the field's selection, as one step. */
  private replaceSelected(text: string, kind: StepKind): void {
    const { field, host } = this;
    host.settle();
    const { start, end } = caretOf(field);
    field.setRangeText(text, start, end, "end");
    this.read(kind);
  }

  private readonly onClipboard = (event: ClipboardEvent): void => {
    const data = event.clipboardData;
    if (!data) return;
    event.preventDefault();
    if (this.spell) {
      const { start, end } = caretOf(this.field);
      const selected = this.field.value.slice(start, end);
      data.setData("text/plain", this.spell(selected));
      return;
    }
    this.followCaret();
    if (event.type === "paste") {
      this.paste((type) => data.getData(type));
      return;
    }
    const { start, end } = caretOf(this.field);
    if (start === end) return;
    const content = this.copied(this.field.value.slice(start, end));
    for (const [type, value] of Object.entries(content)) {
      data.setData(type, value);
    }
    if (event.type === "cut" && !this.host.readOnly()) {
      this.replaceSelected("", "own-step");
    }
  };

  /**
   * Pastes what the clipboard holds for each MIME type over the selection, and
   * returns whether there was anything to.
   */
  paste(get: (type: string) => string): boolean {
    if (this.host.readOnly()) return false;
    const text = this.pastedText(get);
    if (text === "") return false;
    this.replaceSelected(text, "paste");
    return true;
  }

  /** The selected text, with everything else it can be copied as if it reads. */
  private copied(text: string): Record<string, string> {
    const { result } = this.format.read(text, this.options);
    const config = this.host.config();
    if (!result || unknownBeadType(result, config.beadTypes) !== undefined) {
      return { "text/plain": text };
    }
    const all = {
      root: result,
      selection: {
        anchor: { path: [], gap: 0 },
        head: { path: [], gap: result.length },
      },
    };
    return {
      ...clipboardOf(all, config, this.host.structsContext()),
      "text/plain": text,
    };
  }

  /**
   * What pasting types. Math is written in this mode's format, unless its
   * plain text already is that. Any other text is typed as it is, on one line.
   */
  private pastedText(get: (type: string) => string): string {
    const { format, options, host } = this;
    const config = host.config();
    const plain = get("text/plain").replace(/\s*[\r\n]+\s*/g, " ");
    const { "text/plain": _, ...others } = clipboardFormatsOf(config);
    const content = Object.fromEntries(
      [beadsMimeType, ...Object.keys(others)]
        .map((type) => [type, get(type)] as const)
        .filter(([, value]) => value !== ""),
    );
    const pasted = pasteClipboard(
      createState([]),
      content,
      config,
      host.structsContext(),
    )?.root;
    if (!pasted?.length) return plain;
    const own = format.read(plain, options).result;
    return own && JSON.stringify(own) === JSON.stringify(pasted)
      ? plain
      : format.write(pasted, options).result;
  }
}

/** Where a field's caret or selection is. */
function caretOf(
  field: HTMLInputElement,
): Pick<Entry, "start" | "end" | "backward"> {
  return {
    start: field.selectionStart ?? field.value.length,
    end: field.selectionEnd ?? field.value.length,
    backward: field.selectionDirection === "backward",
  };
}

function sameSelection(a: Selection, b: Selection): boolean {
  return samePosition(a.anchor, b.anchor) && samePosition(a.head, b.head);
}

/** The bead with `change` made to each of its slots' strands. */
function withStrands(from: Bead, change: (strand: Strand) => Strand): Bead {
  const inItem = (item: SlotArrayItem): SlotArrayItem =>
    Object.fromEntries(
      Object.entries(item).map(([name, strand]) => [
        name,
        strand && change(strand),
      ]),
    );
  const isBead = (value: object): value is Bead => "type" in value;
  const inContents = (contents: SlotContents): SlotContents => {
    if (contents === null || contents.length === 0) return contents;
    const [first] = contents as object[];
    if (Array.isArray(first)) {
      return (contents as SlotArrayItem[][]).map((row) => row.map(inItem));
    }
    return isBead(first!)
      ? change(contents as Strand)
      : (contents as SlotArrayItem[]).map(inItem);
  };
  return {
    ...from,
    slots: Object.fromEntries(
      Object.entries(from.slots).map(([name, contents]) => [
        name,
        inContents(contents),
      ]),
    ),
  };
}
