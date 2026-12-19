// A part of the editor as a CodeMirror editor: TypeScript, highlighted as
// the site's code blocks are, with completions and hover descriptions from
// the language worker. Its diagnostics are set from outside, as the session
// checks the draft.

import {
  acceptCompletion,
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  completionKeymap,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { type Diagnostic, lintKeymap, setDiagnostics } from "@codemirror/lint";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  hoverTooltip,
  keymap,
  showTooltip,
  type Tooltip,
  ViewPlugin,
  lineNumbers,
  placeholder,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";

import type { Draft } from "../components/example-code.ts";

// The reference's page for each export, which scripts/reference writes.
import links from "../reference-links.gen.json" with { type: "json" };
import type {
  Description,
  Diagnostic as Found,
  SignatureHelp,
} from "./language.worker.ts";
import type { Session } from "./session.ts";

export interface CodeEditorOptions {
  doc: string;
  label: string;
  onChange(text: string): void;
  part: keyof Draft;
  placeholder: string;
  session(): Session | undefined;
}

export function createCodeEditor(
  parent: HTMLElement,
  options: CodeEditorOptions,
): EditorView {
  const { part, session } = options;
  return new EditorView({
    parent,
    state: EditorState.create({
      doc: options.doc,
      extensions: [
        lineNumbers(),
        history(),
        drawSelection(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        javascript({ typescript: true }),
        hovered,
        signatures,
        signatureHelp(part, session),
        syntaxHighlighting(highlighting),
        autocompletion({
          icons: true,
          override: [(context) => completions(context, part, session())],
        }),
        hoverTooltip(async (_view, pos) => {
          const hover = await session()
            ?.hover(part, pos)
            .catch(() => undefined);
          if (!hover?.signature) return null;
          return {
            above: true,
            create: (view) => ({
              destroy: () => hovering(view, undefined),
              dom: describedBy(
                hover,
                view.state.sliceDoc(hover.from, hover.to),
              ),
              mount: () => hovering(view, hover),
            }),
            end: hover.to,
            pos: hover.from,
          };
        }),
        keymap.of([
          { key: "Escape", run: closeSignature },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...completionKeymap,
          ...lintKeymap,
          // Tab takes the selected completion, as in VS Code, and indents
          // when none is open.
          { key: "Tab", run: acceptCompletion },
          indentWithTab,
        ]),
        EditorView.lineWrapping,
        placeholder(options.placeholder),
        EditorView.contentAttributes.of({ "aria-label": options.label }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) options.onChange(update.state.doc.toString());
        }),
        theme,
      ],
    }),
  });
}

/** The signature of the call the caret is in the arguments of, if any. */
const setSignature = StateEffect.define<Tooltip | null>();

const signatures = StateField.define<Tooltip | null>({
  create: () => null,
  provide: (field) => showTooltip.from(field),
  update(tooltip, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setSignature)) return effect.value;
    }
    return tooltip && transaction.docChanged
      ? { ...tooltip, pos: transaction.changes.mapPos(tooltip.pos) }
      : tooltip;
  },
});

/** Escape closes the signature, where one is open, as in VS Code. */
const closeSignature = (view: EditorView) => {
  if (!view.state.field(signatures)) return false;
  view.dispatch({ effects: setSignature.of(null) });
  return true;
};

/**
 * Asks for the signature whenever the caret moves or the code changes, and
 * shows it above the caret, with the argument being written emphasised.
 */
function signatureHelp(part: keyof Draft, session: () => Session | undefined) {
  return ViewPlugin.fromClass(
    class {
      asked = 0;
      timer: ReturnType<typeof setTimeout> | undefined;

      view: EditorView;

      constructor(view: EditorView) {
        this.view = view;
      }

      update(update: {
        docChanged: boolean;
        focusChanged: boolean;
        selectionSet: boolean;
      }) {
        if (
          !update.docChanged &&
          !update.selectionSet &&
          !update.focusChanged
        ) {
          return;
        }
        clearTimeout(this.timer);
        // Waits for the session to take the new draft, which it does as
        // the update ends.
        this.timer = setTimeout(() => void this.ask(), 60);
      }

      async ask() {
        const { view } = this;
        const asked = ++this.asked;
        const pos = view.state.selection.main.head;
        const help =
          view.hasFocus && view.state.selection.main.empty
            ? await session()
                ?.signature(part, pos)
                .catch(() => undefined)
            : undefined;
        if (asked !== this.asked || !view.dom.isConnected) return;
        if (!help && !view.state.field(signatures)) return;
        view.dispatch({
          effects: setSignature.of(
            help
              ? {
                  above: true,
                  create: () => ({ dom: signatureDom(help) }),
                  pos,
                  strictSide: true,
                }
              : null,
          ),
        });
      }

      destroy() {
        clearTimeout(this.timer);
      }
    },
  );
}

/** A signature, its parameter being written emphasised, with its doc. */
function signatureDom(help: SignatureHelp): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "ml-editor-description ml-editor-signature";
  const signature = document.createElement("code");
  signature.append(help.prefix);
  help.parameters.forEach((parameter, i) => {
    if (i > 0) signature.append(help.separator);
    if (i === help.active) {
      const active = document.createElement("strong");
      active.textContent = parameter.text;
      signature.append(active);
    } else {
      signature.append(parameter.text);
    }
  });
  signature.append(help.suffix);
  dom.append(signature);
  const active = help.parameters[help.active];
  const about = active?.documentation || help.documentation;
  if (about) {
    const paragraph = document.createElement("p");
    if (active?.documentation) {
      const name = document.createElement("code");
      name.textContent = active.text.split(/[?:]/)[0]!.trim();
      paragraph.append(name, " – ");
    }
    appendProse(paragraph, about);
    dom.append(paragraph);
  }
  return dom;
}

/** Shades the name a hover describes, while it describes it. */
const setHovered = StateEffect.define<
  { from: number; to: number } | undefined
>();

const hoveredMark = Decoration.mark({ class: "cm-hovered" });

const hovered = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  provide: (field) => EditorView.decorations.from(field),
  update(marks, transaction) {
    for (const effect of transaction.effects) {
      if (!effect.is(setHovered)) continue;
      const range = effect.value;
      return range && range.from < range.to
        ? Decoration.set(hoveredMark.range(range.from, range.to))
        : Decoration.none;
    }
    return marks.map(transaction.changes);
  },
});

/**
 * Shades a range, or none. Tooltips mount and go while the view updates, so
 * this waits for the update to end.
 */
function hovering(
  view: EditorView,
  range: { from: number; to: number } | undefined,
) {
  queueMicrotask(() => {
    if (!view.dom.isConnected) return;
    const length = view.state.doc.length;
    view.dispatch({
      effects: setHovered.of(range && range.to <= length ? range : undefined),
    });
  });
}

/** Shows TypeScript's diagnostics, if they're for the text the editor has. */
export function showDiagnostics(
  view: EditorView,
  text: string,
  found: Found[],
) {
  if (view.state.doc.toString() !== text) return;
  const diagnostics: Diagnostic[] = found.map((diagnostic) => ({
    ...diagnostic,
    source: "TypeScript",
  }));
  view.dispatch(setDiagnostics(view.state, diagnostics));
}

/** TypeScript's kinds of name, as CodeMirror's icons name them. */
const kinds: Record<string, string> = {
  alias: "type",
  class: "class",
  const: "constant",
  enum: "enum",
  function: "function",
  interface: "interface",
  keyword: "keyword",
  let: "variable",
  "local function": "function",
  "local var": "variable",
  method: "method",
  module: "namespace",
  parameter: "variable",
  property: "property",
  type: "type",
  var: "variable",
};

async function completions(
  context: CompletionContext,
  part: keyof Draft,
  session: Session | undefined,
): Promise<CompletionResult | null> {
  if (!session) return null;
  const word = context.matchBefore(/[\w$]+/);
  const from = word?.from ?? context.pos;
  const afterDot = context.state.sliceDoc(from - 1, from) === ".";
  if (!word && !afterDot && !context.explicit) return null;
  const entries = await session
    .complete(part, context.pos)
    .catch(() => undefined);
  if (!entries || context.aborted) return null;
  return {
    from,
    options: entries.map((entry): Completion => ({
      // Lower sort text comes first: names in scope before globals.
      boost: -Math.min(99, Number.parseInt(entry.sortText, 10) || 0),
      info: async () => {
        const description = await session
          .describe(part, context.pos, entry.name)
          .catch(() => undefined);
        return description?.signature
          ? describedBy(description, entry.name)
          : null;
      },
      label: entry.name,
      type: kinds[entry.kind] ?? "text",
    })),
    validFor: /^[\w$]*$/,
  };
}

const pages: Record<string, string> = Object.assign(
  {},
  links["@bamboo-math/structs"],
  links["@bamboo-math/compute"],
);

/**
 * A name's signature, then its doc comment's first paragraph and a link to
 * its page in the reference, if it's a package export.
 */
function describedBy(description: Description, name: string): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "ml-editor-description";
  const signature = document.createElement("code");
  // The editor's imports are hidden, so the names they import aren't
  // described as aliases or imports.
  signature.textContent = description.signature
    .replace(/^\(alias\) /, "")
    .replace(/\nimport [\w$]+$/, "");
  dom.append(signature);
  const first = description.documentation.split(/\n\s*\n/)[0]?.trim();
  if (first) {
    const paragraph = document.createElement("p");
    appendProse(paragraph, first);
    dom.append(paragraph);
  }
  const page = Object.hasOwn(pages, name) ? pages[name] : undefined;
  if (page) {
    const link = document.createElement("a");
    link.href = page;
    // In a new tab, so the code being written stays open here.
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = `${name} in the reference →`;
    dom.append(link);
  }
  return dom;
}

/**
 * A doc comment's text, in one paragraph, with its code spans as code and
 * its `{@link …}`s as the names they link.
 */
function appendProse(paragraph: HTMLElement, prose: string) {
  const text = prose
    .replace(/\{@link\s+([^}\s|]+)[^}]*\}/g, "`$1`")
    .replace(/\s*\n\s*/g, " ");
  text.split(/`([^`]+)`/).forEach((piece, i) => {
    if (i % 2 === 0) paragraph.append(piece);
    else {
      const code = document.createElement("code");
      code.textContent = piece;
      paragraph.append(code);
    }
  });
}

/**
 * The colours of the site's code blocks: Shiki's GitHub Light and GitHub
 * Dark Dimmed themes, which Vocs highlights them with.
 */
const color = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

const highlighting = HighlightStyle.define([
  {
    color: color("#D73A49", "#F47067"),
    tag: [
      tags.keyword,
      tags.operatorKeyword,
      tags.modifier,
      tags.definitionKeyword,
      tags.controlKeyword,
      tags.moduleKeyword,
      // Not `.`, which Shiki leaves as plain text.
      tags.definitionOperator,
      tags.arithmeticOperator,
      tags.compareOperator,
      tags.logicOperator,
      tags.updateOperator,
    ],
  },
  {
    color: color("#032F62", "#96D0FF"),
    tag: [tags.string, tags.special(tags.string), tags.regexp],
  },
  {
    color: color("#005CC5", "#6CB6FF"),
    tag: [
      tags.number,
      tags.bool,
      tags.null,
      tags.atom,
      tags.definition(tags.variableName),
    ],
  },
  {
    color: color("#6F42C1", "#DCBDFB"),
    tag: [
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
      tags.typeName,
      tags.className,
    ],
  },
  {
    color: color("#6A737D", "#768390"),
    tag: [tags.comment, tags.lineComment, tags.blockComment],
  },
  { color: color("#D73A49", "#F47067"), tag: tags.invalid },
]);

const theme = EditorView.theme({
  "&": {
    backgroundColor: "var(--vocs-background-color-code-block)",
    color: color("#24292E", "#ADBAC7"),
    fontSize: "0.875rem",
    height: "100%",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--vocs-font-mono)",
    lineHeight: "1.6",
    overflow: "auto",
  },
  ".cm-content": {
    caretColor: "var(--vocs-text-color-heading)",
    padding: "0.75rem 0",
  },
  ".cm-line": { padding: "0 1rem 0 0.25rem" },
  ".cm-gutters": {
    backgroundColor: "transparent",
    border: "none",
    color: "var(--vocs-text-color-muted)",
    paddingLeft: "0.5rem",
  },
  ".cm-lineNumbers .cm-gutterElement": { minWidth: "1.5rem", opacity: "0.7" },
  ".cm-cursor": { borderLeftColor: "var(--vocs-text-color-heading)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection":
    {
      backgroundColor:
        "color-mix(in srgb, var(--vocs-color-accent) 22%, transparent) !important",
    },
  // Bracket pairs show only where the caret is, so only while focused, and
  // faintly, so they don't draw the eye from the code.
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor:
      "color-mix(in srgb, var(--vocs-text-color-muted) 14%, transparent)",
    borderRadius: "2px",
  },
  ".cm-hovered": {
    backgroundColor:
      "color-mix(in srgb, var(--vocs-text-color-muted) 22%, transparent)",
    borderRadius: "3px",
  },
  ".cm-placeholder": { color: "var(--vocs-text-color-muted)" },
  // Squiggles under what TypeScript found, in the site's own red.
  ".cm-lintRange": {
    backgroundImage: "none",
    paddingBottom: "0",
    textDecorationLine: "underline",
    textDecorationSkipInk: "none",
    textDecorationStyle: "wavy",
    textDecorationThickness: "1.5px",
    textUnderlineOffset: "3px",
  },
  ".cm-lintRange-error": {
    textDecorationColor: "var(--vocs-color-destructive, var(--vocs-color-red))",
  },
  ".cm-lintRange-warning": {
    textDecorationColor: "var(--vocs-color-yellow)",
  },
  ".cm-lintRange-info": { textDecorationColor: "var(--vocs-color-blue)" },
  ".cm-lintPoint:after": {
    borderBottomColor: "var(--vocs-color-destructive, var(--vocs-color-red))",
  },
  // Tooltips: hovers, diagnostics and completions, as the site's popovers.
  ".cm-tooltip": {
    backgroundColor: "var(--vocs-background-color-surface)",
    border: "1px solid var(--vocs-border-color-primary)",
    borderRadius: "var(--vocs-radius-md)",
    boxShadow: "0 6px 24px -8px rgb(0 0 0 / 0.25)",
    color: "var(--vocs-text-color-primary)",
    overflow: "hidden",
  },
  ".cm-tooltip.cm-tooltip-hover, .cm-tooltip-lint": { maxWidth: "34rem" },
  ".cm-diagnostic": {
    borderLeft: "3px solid var(--vocs-border-color-primary)",
    fontSize: "0.8125rem",
    padding: "0.375rem 0.75rem",
    whiteSpace: "pre-wrap",
  },
  ".cm-diagnostic-error": {
    borderLeftColor: "var(--vocs-color-destructive, var(--vocs-color-red))",
  },
  ".cm-diagnostic-warning": { borderLeftColor: "var(--vocs-color-yellow)" },
  ".cm-diagnostic-info": { borderLeftColor: "var(--vocs-color-blue)" },
  ".cm-diagnosticSource": {
    color: "var(--vocs-text-color-muted)",
    opacity: "1",
  },
  ".cm-tooltip-autocomplete > ul": {
    fontFamily: "var(--vocs-font-mono)",
    fontSize: "0.8125rem",
    maxHeight: "16rem",
  },
  ".cm-tooltip-autocomplete > ul > li": { padding: "0.125rem 0.5rem" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor:
      "color-mix(in srgb, var(--vocs-color-accent) 14%, transparent)",
    color: "var(--vocs-text-color-heading)",
  },
  ".cm-completionDetail": { color: "var(--vocs-text-color-muted)" },
  ".cm-completionMatchedText": {
    fontWeight: "var(--vocs-font-weight-semibold)",
    textDecoration: "none",
  },
  ".cm-completionIcon": { opacity: "0.6", width: "1.1em" },
  ".cm-tooltip.cm-completionInfo": { maxWidth: "28rem", padding: "0" },
});
