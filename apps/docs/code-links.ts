// A Shiki transformer that links the package exports a code block imports to
// their pages in the reference. In
//
//   import { add, negate } from "@math-libraries/structs";
//   add(1, negate("x"));
//
// `add` and `negate` link to /reference/structs/add and …/negate, in the
// import and wherever else they're code. Strings and property names don't
// link, so `apply("add", …)` and `x.add` don't. A name imported `as` another
// links under its new name.
//
// A block can also name entry points in its meta, ```ts
// links-from="@math-libraries/compute @math-libraries/structs"```, to link
// every export of them, as the reference's declarations do so that their
// types link.
//
// The pages come from src/reference-links.gen.json, which scripts/reference
// writes with the reference. It's read again when it changes, so a new export
// links without restarting the dev server.

import { readFileSync, statSync } from "node:fs";
import path from "node:path";

// Shiki's types, as far as this uses them: the docs app doesn't depend on
// shiki itself, only on Vocs, which does.
interface Element {
  children: unknown[];
  properties: Record<string, unknown>;
  tagName: string;
  type: "element";
}
interface Text {
  type: "text";
  value: string;
}
interface Context {
  options: { meta?: { __raw?: string } };
  source: string;
}

const linksFile = path.join(
  import.meta.dirname,
  "src/reference-links.gen.json",
);

export function codeLinks() {
  return {
    name: "math-libraries:code-links",
    // The finished tree, after every other transformer: Twoslash finds its
    // hovers by the tokens' spans, so these are left as they are until then.
    root(this: Context, root: { children: unknown[] }) {
      const links = linksIn(this.source, this.options.meta?.__raw);
      if (links.size === 0) return;
      let previous = "";
      const visit = (parent: { children: unknown[] }) => {
        parent.children = parent.children.flatMap((child): unknown[] => {
          if (isElement(child)) {
            // Twoslash's hover popups hold types, not the code.
            if (child.tagName === "a" || isPopup(child)) return [child];
            visit(child);
            return [child];
          }
          if (!isText(child)) return [child];
          const linked = linkNames(child.value, links, previous);
          previous = child.value.at(-1) ?? previous;
          return linked;
        });
      };
      visit(root);
    },
  };
}

/**
 * A piece of the code's text, with the names in it linked. Shiki merges
 * neighbouring tokens of one colour, so a piece can hold several names, as in
 * ` { add, negate } `. A string's piece starts with its quote, and none of its
 * words are names; and after a `.`, a name is a property, not the export.
 */
function linkNames(
  value: string,
  links: Map<string, string>,
  previous: string,
): (Element | Text)[] {
  if (/^\s*["'`]/.test(value)) return [text(value)];
  const pieces: (Element | Text)[] = [];
  let last = 0;
  for (const match of value.matchAll(/[A-Za-z_$][\w$]*/g)) {
    const href = links.get(match[0]);
    const before = match.index > 0 ? value[match.index - 1] : previous;
    if (!href || before === ".") continue;
    if (match.index > last) pieces.push(text(value.slice(last, match.index)));
    pieces.push({
      children: [text(match[0])],
      properties: { className: ["ml-code-link"], href },
      tagName: "a",
      type: "element",
    });
    last = match.index + match[0].length;
  }
  if (pieces.length === 0) return [text(value)];
  if (last < value.length) pieces.push(text(value.slice(last)));
  return pieces;
}

function isElement(node: unknown): node is Element {
  return (node as { type?: unknown }).type === "element";
}

function isText(node: unknown): node is Text {
  return (node as { type?: unknown }).type === "text";
}

function isPopup(element: Element): boolean {
  const className = element.properties.className;
  const names = Array.isArray(className) ? className : [className];
  return names.some(
    (name) => typeof name === "string" && name.startsWith("twoslash-popup"),
  );
}

function text(value: string): Text {
  return { type: "text", value };
}

const importPattern =
  /\bimport\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;

const byBlock = new Map<string, Map<string, string>>();

/**
 * The names a block imports from the packages, or all of its `links-from`
 * entry point's, and the page of each.
 */
function linksIn(source: string, meta = ""): Map<string, string> {
  const pages = exportPages();
  const key = `${meta}\n${source}`;
  let links = byBlock.get(key);
  if (links) return links;
  // Entry points earlier in the list win a name they share with a later one.
  const scope = /(?:^|\s)links-from="([^"]*)"/.exec(meta)?.[1] ?? "";
  links = new Map(
    scope
      .split(/\s+/)
      .filter(Boolean)
      .reverse()
      .flatMap((entry) => Object.entries(pages[entry] ?? {})),
  );
  for (const [, list = "", from = ""] of source.matchAll(importPattern)) {
    const exports = pages[from];
    if (!exports) continue;
    for (const item of list.split(",")) {
      const [name, local = name] = item
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/);
      const href = name && exports[name];
      if (href && local) links.set(local, href);
    }
  }
  byBlock.set(key, links);
  return links;
}

let pages: Record<string, Record<string, string>> = {};
let pagesVersion = -1;
let checked = 0;

/** The reference's export pages, as the generator last wrote them. */
function exportPages(): Record<string, Record<string, string>> {
  // Shiki asks for every token, so the file is checked every few seconds.
  if (Date.now() - checked < 2000) return pages;
  checked = Date.now();
  let version: number;
  try {
    version = statSync(linksFile).mtimeMs;
  } catch {
    // Not generated yet: `pnpm reference` writes it.
    return pages;
  }
  if (version !== pagesVersion) {
    pages = JSON.parse(readFileSync(linksFile, "utf8")) as typeof pages;
    pagesVersion = version;
    byBlock.clear();
  }
  return pages;
}
