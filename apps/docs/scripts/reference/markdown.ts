// Turns doc comments and types into MDX.

import {
  type Comment,
  type CommentDisplayPart,
  type CommentTag,
  type ReferenceType,
  Reflection,
  ReflectionSymbolId,
  type SomeType,
  type Type,
} from "typedoc";

import type { Site } from "./model.ts";

/**
 * The prefix an AI-written doc comment starts with. See
 * docs/adr/0002-generated-reference-and-marked-ai-doc-comments.md.
 */
export const aiPrefix = "AI-GENERATED DESCRIPTION:";

/** Whether an AI wrote the comment and no person has rewritten it yet. */
export function isAiWritten(comment: Comment | undefined): boolean {
  const first = comment?.summary[0];
  return first?.kind === "text" && first.text.trimStart().startsWith(aiPrefix);
}

/** The parts of a comment's summary, without the AI prefix. */
export function summaryParts(
  comment: Comment | undefined,
): CommentDisplayPart[] {
  if (!comment) return [];
  if (!isAiWritten(comment)) return comment.summary;
  const [first, ...rest] = comment.summary;
  const text = (first as { text: string }).text
    .trimStart()
    .slice(aiPrefix.length);
  return [{ kind: "text", text: text.trimStart() }, ...rest];
}

/** A comment's summary as MDX. */
export function renderSummary(
  site: Site,
  comment: Comment | undefined,
): string {
  return renderParts(site, summaryParts(comment));
}

/** The first sentence of a comment's summary, for overview tables. */
export function renderBrief(site: Site, comment: Comment | undefined): string {
  const paragraph = renderSummary(site, comment).split(/\n\s*\n/)[0] ?? "";
  // Code blocks don't fit in a table cell.
  if (paragraph.startsWith("```")) return "";
  return firstSentence(paragraph.replace(/\s*\n\s*/g, " ")).replace(
    /\|/g,
    "\\|",
  );
}

/**
 * The Markdown up to the end of its first sentence: a full stop, question mark
 * or exclamation mark that's outside code and links, and is followed by a
 * capital letter or the end.
 */
export function firstSentence(markdown: string): string {
  let code = false;
  let brackets = 0;
  for (let i = 0; i < markdown.length; i++) {
    const char = markdown[i]!;
    if (char === "`") code = !code;
    else if (code) continue;
    else if (char === "[" || char === "(") brackets++;
    else if (char === "]" || char === ")") brackets = Math.max(0, brackets - 1);
    else if (
      ".!?".includes(char) &&
      brackets === 0 &&
      /^(\s+[\p{Lu}`[]|\s*$)/u.test(markdown.slice(i + 1))
    ) {
      return markdown.slice(0, i + 1);
    }
  }
  return markdown;
}

export function renderTag(
  site: Site,
  tag: CommentTag,
  options?: { example?: boolean },
) {
  return renderParts(site, tag.content, options);
}

/** Renders comment text, which is Markdown, as MDX. */
export function renderParts(
  site: Site,
  parts: readonly CommentDisplayPart[],
  options: { example?: boolean } = {},
): string {
  return parts
    .map((part) => {
      switch (part.kind) {
        case "text":
          return escapeText(part.text);
        case "code":
          return options.example ? typecheckExample(part.text) : part.text;
        case "inline-tag":
          return renderInlineTag(site, part);
        case "relative-link":
          return escapeText(part.text);
      }
    })
    .join("")
    .trim();
}

function renderInlineTag(
  site: Site,
  part: Extract<CommentDisplayPart, { kind: "inline-tag" }>,
): string {
  if (!["@link", "@linkcode", "@linkplain"].includes(part.tag)) {
    return escapeText(part.text);
  }
  const url =
    part.target instanceof Reflection
      ? site.urlFor(part.target)
      : part.target instanceof ReflectionSymbolId
        ? site.urlForSymbol(part.target)
        : part.target;
  const asCode =
    part.tag === "@linkcode" ||
    (part.tag === "@link" && /^[\w$.]+(\(\))?$/.test(part.text));
  const text = asCode ? inlineCode(part.text) : escapeText(part.text);
  return url ? `[${text}](${url})` : text;
}

/**
 * Typechecks TypeScript examples with Twoslash, so an example that no longer
 * compiles fails the docs build.
 */
function typecheckExample(code: string): string {
  return code.replace(
    /^(\s*```)(ts|tsx|typescript)(?![\w-])([^\n]*)/,
    (whole, fence: string, lang: string, meta: string) =>
      /\btwoslash\b/.test(meta) ? whole : `${fence}${lang} twoslash${meta}`,
  );
}

/**
 * Escapes the characters MDX would read as JSX or expressions. Comment text is
 * otherwise Markdown, and stays that way.
 */
export function escapeText(text: string): string {
  return text.replace(/[{}<]/g, (char) => `\\${char}`);
}

export function inlineCode(text: string): string {
  const longest = Math.max(
    0,
    ...(text.match(/`+/g) ?? []).map((run) => run.length),
  );
  const fence = "`".repeat(longest + 1);
  const pad = text.startsWith("`") || text.endsWith("`") ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

/**
 * A type as inline code whose named types link to their pages. Each piece of
 * text is a JSX string, so nothing in the type is read as Markdown.
 */
export function renderType(
  site: Site,
  type: SomeType | Type | undefined,
): string {
  if (!type) return "";
  const links = new Map<string, string>();
  collectLinks(site, type as SomeType, links);
  const text = type.toString();
  if (links.size === 0) return inlineCode(text);

  const names = [...links.keys()].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(?<![\\w$.])(${names.map(escapeRegExp).join("|")})(?![\\w$])`,
    "g",
  );
  let jsx = "";
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    jsx += jsxText(text.slice(last, match.index));
    // The attributes and component Vocs gives Markdown links and code, which
    // it doesn't give JSX written in MDX.
    jsx += `<Link data-v data-v-link to=${JSON.stringify(links.get(match[1]!))}>${jsxText(match[1]!)}</Link>`;
    last = match.index + match[0].length;
  }
  jsx += jsxText(text.slice(last));
  return `<code data-v>${jsx}</code>`;
}

function jsxText(text: string): string {
  return text ? `{${JSON.stringify(text)}}` : "";
}

/** Finds every named type in `type` that has a page. */
function collectLinks(site: Site, type: SomeType, links: Map<string, string>) {
  type.visit({
    reference(reference) {
      const url = urlForReference(site, reference);
      if (url && !links.has(reference.name)) links.set(reference.name, url);
      reference.typeArguments?.forEach((argument) =>
        collectLinks(site, argument, links),
      );
    },
    array: (array) => collectLinks(site, array.elementType, links),
    conditional(conditional) {
      for (const part of [
        conditional.checkType,
        conditional.extendsType,
        conditional.trueType,
        conditional.falseType,
      ]) {
        collectLinks(site, part, links);
      }
    },
    indexedAccess(access) {
      collectLinks(site, access.objectType, links);
      collectLinks(site, access.indexType, links);
    },
    intersection: (intersection) =>
      intersection.types.forEach((part) => collectLinks(site, part, links)),
    mapped(mapped) {
      collectLinks(site, mapped.parameterType, links);
      collectLinks(site, mapped.templateType, links);
    },
    optional: (optional) => collectLinks(site, optional.elementType, links),
    predicate: (predicate) =>
      predicate.targetType && collectLinks(site, predicate.targetType, links),
    query: (query) => collectLinks(site, query.queryType, links),
    reflection(reflection) {
      const declaration = reflection.declaration;
      for (const child of declaration.children ?? []) {
        if (child.type) collectLinks(site, child.type, links);
      }
      for (const signature of declaration.signatures ?? []) {
        for (const parameter of signature.parameters ?? []) {
          if (parameter.type) collectLinks(site, parameter.type, links);
        }
        if (signature.type) collectLinks(site, signature.type, links);
      }
    },
    rest: (rest) => collectLinks(site, rest.elementType, links),
    tuple: (tuple) =>
      tuple.elements.forEach((part) => collectLinks(site, part, links)),
    namedTupleMember: (member) => collectLinks(site, member.element, links),
    typeOperator: (operator) => collectLinks(site, operator.target, links),
    union: (union) =>
      union.types.forEach((part) => collectLinks(site, part, links)),
  });
}

export function urlForReference(
  site: Site,
  reference: ReferenceType,
): string | undefined {
  if (reference.refersToTypeParameter) return undefined;
  if (reference.reflection) return site.urlFor(reference.reflection);
  if (reference.symbolId) return site.urlForSymbol(reference.symbolId);
  return undefined;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
