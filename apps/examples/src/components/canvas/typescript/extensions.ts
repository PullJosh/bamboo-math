// CodeMirror extensions for a code box: TypeScript completions, hover
// info, signature help and diagnostics from the worker, and the canvas's
// quiet editor theme.
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  type Completion,
  type CompletionContext,
  type CompletionResult,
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
import { linter } from "@codemirror/lint";
import {
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  hoverTooltip,
  keymap,
  showTooltip,
  tooltips,
  ViewPlugin,
  type Tooltip,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import type { CodeLanguage } from "../code";
import { typescript } from "./client";
import type { CompletionEntry, SignatureHelp } from "./protocol";

const completionTypes: Record<string, string> = {
  function: "function",
  method: "method",
  alias: "variable",
  const: "constant",
  let: "variable",
  var: "variable",
  "local var": "variable",
  property: "property",
  getter: "property",
  setter: "property",
  keyword: "keyword",
  class: "class",
  interface: "interface",
  type: "type",
  enum: "enum",
  "enum member": "enum",
  module: "namespace",
  string: "text",
};

/** The package's names first, then properties, then the language's own. */
function boostOf(sortText: string): number {
  if (sortText < "12") return 2;
  if (sortText < "15") return 1;
  return -1;
}

function infoNode(signature: string, documentation: string): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "ts-info";
  const code = document.createElement("code");
  code.textContent = signature;
  dom.append(code);
  if (documentation) {
    const text = document.createElement("p");
    text.textContent = documentation;
    dom.append(text);
  }
  return dom;
}

function completionSource(file: string) {
  return async (
    context: CompletionContext,
  ): Promise<CompletionResult | null> => {
    const word = context.matchBefore(/[\w$]*/)!;
    const before = context.state.sliceDoc(context.pos - 1, context.pos);
    if (!context.explicit && word.from === word.to && !/[."'`]/.test(before)) {
      return null;
    }
    const entries = await typescript.completions(file, context.pos);
    if (!entries || context.aborted) return null;
    const pos = context.pos;
    const options = entries.map((entry: CompletionEntry): Completion => ({
      label: entry.name,
      type: completionTypes[entry.kind] ?? "variable",
      apply: entry.insertText ?? entry.name,
      boost: boostOf(entry.sortText),
      info: async () => {
        const details = await typescript.details(file, pos, entry);
        return details
          ? infoNode(details.signature, details.documentation)
          : null;
      },
    }));
    // Inside a string, TypeScript says what the completions replace.
    const replacement = entries.find((e) => e.replacement)?.replacement;
    return {
      from: replacement ? replacement.from : word.from,
      to: replacement ? Math.max(replacement.to, pos) : undefined,
      options,
      validFor: /^[\w$]*$/,
    };
  };
}

function hoverInfo(file: string) {
  return hoverTooltip(
    async (_view, pos): Promise<Tooltip | null> => {
      const info = await typescript.quickInfo(file, pos);
      if (!info) return null;
      return {
        pos: info.from,
        end: info.to,
        above: true,
        create: () => ({ dom: infoNode(info.signature, info.documentation) }),
      };
    },
    { hoverTime: 350 },
  );
}

// Signature help: the call the caret is in, with the argument it's at in
// bold, shown above the caret while the editor has focus.

const setSignature = StateEffect.define<Tooltip | null>();

const signatureField = StateField.define<Tooltip | null>({
  create: () => null,
  update(tooltip, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setSignature)) return effect.value;
    }
    if (!tooltip) return null;
    if (transaction.docChanged) {
      return { ...tooltip, pos: transaction.changes.mapPos(tooltip.pos) };
    }
    return tooltip;
  },
  provide: (field) => showTooltip.from(field),
});

function signatureNode(help: SignatureHelp): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "ts-info ts-signature";
  const code = document.createElement("code");
  code.append(help.prefix);
  help.parameters.forEach((parameter, i) => {
    if (i > 0) code.append(help.separator);
    if (i === help.active) {
      const strong = document.createElement("strong");
      strong.textContent = parameter;
      code.append(strong);
    } else {
      code.append(parameter);
    }
  });
  code.append(help.suffix);
  dom.append(code);
  if (help.overloads > 1) {
    const more = document.createElement("span");
    more.className = "ts-overloads";
    more.textContent = ` +${help.overloads - 1} overload${help.overloads > 2 ? "s" : ""}`;
    dom.append(more);
  }
  if (help.documentation) {
    const text = document.createElement("p");
    text.textContent = help.documentation;
    dom.append(text);
  }
  return dom;
}

function signatureHelp(file: string): Extension {
  const plugin = ViewPlugin.define((view) => {
    let request = 0;
    const refresh = async (state: EditorState) => {
      const id = ++request;
      const pos = state.selection.main.head;
      const help = view.hasFocus
        ? await typescript.signatureHelp(file, pos)
        : null;
      if (id !== request || view.state !== state) return;
      const tooltip: Tooltip | null = help && {
        pos,
        above: true,
        strictSide: false,
        create: () => ({ dom: signatureNode(help) }),
      };
      view.dispatch({ effects: setSignature.of(tooltip) });
    };
    return {
      update(update) {
        if (update.docChanged || update.selectionSet || update.focusChanged) {
          // Wait for the worker to have the new code before asking.
          queueMicrotask(() => void refresh(update.state));
        }
      },
    };
  });
  return [signatureField, plugin];
}

const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: "#8a3ab9" },
  { tag: [tags.string, tags.special(tags.string)], color: "#2f7d4a" },
  { tag: [tags.number, tags.bool, tags.null], color: "#b35c00" },
  { tag: tags.comment, color: "#999", fontStyle: "italic" },
  { tag: tags.function(tags.variableName), color: "#2d70b3" },
  { tag: tags.propertyName, color: "#555" },
  { tag: tags.typeName, color: "#8a3ab9" },
  { tag: tags.invalid, color: "#c22" },
]);

const theme = EditorView.theme({
  "&": {
    fontSize: "12.5px",
    backgroundColor: "transparent",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    lineHeight: "1.55",
  },
  ".cm-content": { padding: "8px 0", caretColor: "#222" },
  ".cm-line": { padding: "0 12px" },
  ".cm-selectionBackground": { backgroundColor: "#dbe7f3 !important" },
  ".cm-matchingBracket": {
    backgroundColor: "transparent",
    outline: "1px solid #c4d4e4",
  },
});

/** Tooltips (completions, hover, signatures, lint) are styled in the page. */
export function codeExtensions(
  file: string,
  language: CodeLanguage,
  onchange: (code: string) => void,
): Extension {
  return [
    history(),
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    javascript({ typescript: true }),
    syntaxHighlighting(highlight),
    EditorView.lineWrapping,
    theme,
    // In the body, so the canvas's zoom doesn't move or scale them.
    tooltips({ parent: document.body }),
    autocompletion({
      override: [completionSource(file)],
      icons: false,
      activateOnTypingDelay: 50,
    }),
    hoverInfo(file),
    signatureHelp(file),
    linter(
      async () => {
        const diagnostics = await typescript.diagnostics(file);
        return (diagnostics ?? []).map((d) => ({ ...d }));
      },
      { delay: 250 },
    ),
    keymap.of([
      ...closeBracketsKeymap,
      ...completionKeymap,
      {
        key: "Escape",
        run: (view) => {
          if (!view.state.field(signatureField)) return false;
          view.dispatch({ effects: setSignature.of(null) });
          return true;
        },
      },
      ...historyKeymap,
      ...defaultKeymap,
      indentWithTab,
    ]),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      const code = update.state.doc.toString();
      void typescript.update(file, language.scope, code);
      onchange(code);
    }),
  ];
}
