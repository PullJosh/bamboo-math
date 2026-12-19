// A value's JSON, highlighted as Vocs highlights the site's code blocks:
// Shiki, with the same version, themes and colours, in the same markup, so
// Vocs's own code block styles apply. The examples' JSON is a code block in
// their Markdown, which Vocs highlights itself. The editor (src/editor)
// shows a value's JSON with this, so the two look alike.

import {
  createHighlighterCore,
  type HighlighterCore,
  type ShikiTransformer,
} from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

let highlighter: Promise<HighlighterCore> | undefined;

/** Marks the block up as Vocs's are, for its code block styles. */
const vocsMarkup: ShikiTransformer = {
  code(node) {
    node.properties["data-language"] = "json";
    node.properties["data-v"] = "true";
  },
  pre(node) {
    node.properties["data-v"] = "true";
    node.properties.tabindex = "0";
  },
};

/** The JSON as the HTML of a highlighted code block. */
export async function jsonHtml(json: string): Promise<string> {
  highlighter ??= createHighlighterCore({
    engine: createJavaScriptRegexEngine(),
    langs: [import("shiki/langs/json.mjs")],
    themes: [
      import("shiki/themes/github-light.mjs"),
      import("shiki/themes/github-dark-dimmed.mjs"),
    ],
  });
  const html = (await highlighter).codeToHtml(json, {
    defaultColor: "light-dark()",
    lang: "json",
    themes: { dark: "github-dark-dimmed", light: "github-light" },
    transformers: [vocsMarkup],
  });
  return `<div data-v-code-container="true">${html}</div>`;
}
