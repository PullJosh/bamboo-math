// Turns a package's `examples.md` into its Examples pages.
//
// `examples.md` sits at the root of a package. It is Markdown: front matter
// with a `description`, a `#` title and its intro, then `##` sections, each a
// page of its own, and `###` examples within them. An index page links to the
// sections. Each example is drawn as an `Example` card
// (src/components/Example.tsx): its math, its note, then its code and JSON
// behind two toggles.
//
// An example is its `###` heading, then optionally display math (`$$ … $$`)
// written by hand, then at most one code block marked `ts run`, then prose,
// its note. The block is run against the package and the math packages it
// depends on, with all their exports in scope, and the card shows what it
// gave:
//
// - The block's result is the value of its last statement, which must be an
//   expression. The card captions itself with that expression when it's short.
// - A block that declares `const input = …` shows that input, then the result.
// - A block that declares `const context = …` has its structs written in that
//   context.
// - A block marked `ts run throws` must throw, and the card shows the error.
// - Where the example has math written by hand, a struct the block returns
//   isn't written again; its JSON is a toggle away.
//
// A block that throws when it shouldn't, or doesn't when it should, fails the
// generator, so a stale example fails the docs build and the docs tests.

import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";

import type { Figure } from "../../src/components/example-display.ts";
import type { Package } from "./packages.ts";

import {
  formatJson,
  renderLatex,
  toDisplay,
  unwrittenIn,
  type Writer,
} from "./examples-display.ts";
import { escapeText } from "./markdown.ts";

export { strandsWriter, type Writer } from "./examples-display.ts";

export interface ExamplesFile {
  file: string;
  pkg: Package;
  source: string;
}

/** The package's `examples.md`, if it has one. */
export function findExamples(pkg: Package): ExamplesFile | undefined {
  const file = path.join(pkg.root, "examples.md");
  if (!existsSync(file)) return undefined;
  return { file, pkg, source: readFileSync(file, "utf8") };
}

export interface Block {
  code: string;
  /** The heading the block is under, to say where a failure is. */
  heading: string;
  /** The line of the opening fence, counted from 1. */
  line: number;
  throws: boolean;
}

interface Parsed {
  /** The Markdown with each run block replaced by a `\0<index>\0` marker. */
  body: string;
  blocks: Block[];
  frontMatter: Record<string, string>;
  title: string;
}

const fencePattern = /^```ts run( throws)?[ \t]*\n([\s\S]*?)^```[ \t]*$/gm;

export function parseExamples(source: string): Parsed {
  const frontMatter: Record<string, string> = {};
  let body = source;
  const front = /^---\n([\s\S]*?)\n---\n/.exec(source);
  if (front) {
    for (const line of front[1]!.split("\n")) {
      const match = /^(\w+):\s*(.*)$/.exec(line);
      if (match) frontMatter[match[1]!] = match[2]!.trim();
    }
    body = source.slice(front[0].length);
  }
  const offset = front ? front[0].split("\n").length - 1 : 0;
  const blocks: Block[] = [];
  body = body.replace(
    fencePattern,
    (_whole, throws: string | undefined, code: string, index: number) => {
      const before = body.slice(0, index);
      const headings = [...before.matchAll(/^#{1,6} (.*)$/gm)];
      blocks.push({
        code: code.replace(/\n$/, ""),
        heading: headings.at(-1)?.[1] ?? "(top)",
        line: offset + before.split("\n").length,
        throws: throws !== undefined,
      });
      return `\0${blocks.length - 1}\0`;
    },
  );
  const title = /^# (.*)$/m.exec(body)?.[1] ?? "Examples";
  return { blocks, body, frontMatter, title };
}

// Running

/** The exports a page's code has in scope, and where each is imported from. */
export interface Scope {
  /** The package each name is imported from. */
  from: Map<string, string>;
  values: Map<string, unknown>;
}

const require = createRequire(import.meta.url);

/**
 * The exports of the package and of every math package it depends on. Each
 * name must come from one package, so the imports a page adds are certain.
 */
export async function scopeFor(pkg: Package): Promise<Scope> {
  const json = JSON.parse(
    readFileSync(path.join(pkg.root, "package.json"), "utf8"),
  ) as { dependencies?: Record<string, string> };
  const names = [
    ...Object.keys(json.dependencies ?? {}).filter((name) =>
      name.startsWith("@math-libraries/"),
    ),
    pkg.name,
  ];
  const scope: Scope = { from: new Map(), values: new Map() };
  for (const name of names) {
    // Resolved from the docs app, which depends on every package.
    const module = (await import(require.resolve(name))) as Record<
      string,
      unknown
    >;
    for (const [exported, value] of Object.entries(module)) {
      const other = scope.from.get(exported);
      if (other && other !== name) {
        throw new Error(`${other} and ${name} both export ${exported}.`);
      }
      scope.from.set(exported, name);
      scope.values.set(exported, value);
    }
  }
  return scope;
}

/**
 * What a block did. `input` and `context` are what it declared, when it got
 * that far, so a block that throws still has its input.
 */
export type Outcome = { context: unknown; input: unknown } & (
  { ok: true; value: unknown } | { error: Error; ok: false }
);

/** Runs a block's code with the scope's exports as globals. */
export function runBlock(block: Block, scope: Scope): Outcome {
  let compiled: (...args: unknown[]) => unknown;
  try {
    compiled = new Function(...scope.values.keys(), bodyOf(block.code)) as (
      ...args: unknown[]
    ) => unknown;
  } catch (error) {
    throw new Error(`Couldn't compile the block: ${String(error)}`);
  }
  const out = compiled(...scope.values.values()) as {
    context?: unknown;
    error?: unknown;
    input?: unknown;
    threw: boolean;
    value?: unknown;
  };
  const { context, input } = out;
  if (!out.threw) return { context, input, ok: true, value: out.value };
  const error =
    out.error instanceof Error ? out.error : new Error(String(out.error));
  return { context, error, input, ok: false };
}

/**
 * The code as a function body that returns its last expression, with the
 * `input` and `context` it declares as soon as it declares them.
 */
function bodyOf(code: string): string {
  const javascript = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.Preserve,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const file = ts.createSourceFile(
    "block.js",
    javascript,
    ts.ScriptTarget.ES2022,
  );
  const last = file.statements.at(-1);
  if (!last || !ts.isExpressionStatement(last)) {
    throw new Error(
      "A block's last statement must be the expression it shows.",
    );
  }
  const statements = file.statements.map((statement) => {
    const text = statement.getText(file);
    if (statement === last) {
      return `__out.value = (${last.expression.getText(file)});`;
    }
    if (!ts.isVariableStatement(statement)) return text;
    const kept = statement.declarationList.declarations.flatMap(
      (declaration) =>
        ts.isIdentifier(declaration.name) &&
        ["context", "input"].includes(declaration.name.text)
          ? [`__out.${declaration.name.text} = ${declaration.name.text};`]
          : [],
    );
    return [text, ...kept].join("\n");
  });
  return [
    "const __out = { threw: false };",
    "try {",
    ...statements,
    "} catch (error) {",
    "  __out.threw = true;",
    "  __out.error = error;",
    "}",
    "return __out;",
  ].join("\n");
}

// Pages

/** One `##` section of a package's examples, which gets a page of its own. */
export interface ExamplesSection {
  /** How many examples it has. */
  count: number;
  slug: string;
  title: string;
}

/** The sections of an `examples.md`, in order. */
export function examplesSections(source: string): ExamplesSection[] {
  return splitSections(parseExamples(source).body).sections.map(
    ({ content, slug, title }) => ({
      count: splitExamples(content).examples.length,
      slug,
      title,
    }),
  );
}

/** A heading's text as an id for a URL. */
function slugOf(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

/** Ids for headings, each unique on its page. */
function uniqueSlugs(): (text: string) => string {
  const used = new Set<string>();
  return (text) => {
    const base = slugOf(text) || "example";
    let slug = base;
    for (let i = 2; used.has(slug); i++) slug = `${base}-${i}`;
    used.add(slug);
    return slug;
  };
}

/**
 * The Markdown split at its `##` headings: what comes before the first, less
 * the `#` title, and each section with its heading taken off.
 */
function splitSections(body: string): {
  intro: string;
  sections: { content: string; slug: string; title: string }[];
} {
  const [intro = "", ...parts] = body.split(/^## /m);
  const slugs = new Set<string>();
  const sections = parts.map((part) => {
    const newline = part.indexOf("\n");
    const title = (newline < 0 ? part : part.slice(0, newline)).trim();
    const slug = slugOf(title);
    if (slugs.has(slug)) throw new Error(`Two sections are named "${title}".`);
    slugs.add(slug);
    return { content: newline < 0 ? "" : part.slice(newline + 1), slug, title };
  });
  return { intro: intro.replace(/^# .*\n/m, ""), sections };
}

/**
 * Links to each section's page, as cards: the index's, and the package's
 * reference page's. The page imports `Link` from Vocs.
 */
function examplesIndex(
  sections: { content: string; slug: string; title: string }[],
  url: string,
): string {
  return [
    '<nav className="ml-examples-index" aria-label="Examples">',
    "<ul>",
    ...sections.map((section) => {
      const count = splitExamples(section.content).examples.length;
      return `<li><Link to=${JSON.stringify(`${url}/${section.slug}`)}>${jsx(section.title)}<span>${count}</span></Link></li>`;
    }),
    "</ul>",
    "</nav>",
  ].join("\n");
}

/** The links to a package's Examples pages, for its reference page. */
export function examplesIndexFor(examples: ExamplesFile, url: string): string {
  return examplesIndex(
    splitSections(parseExamples(examples.source).body).sections,
    url,
  );
}

/** A page of examples, and the exports it shows at work. */
export interface Demonstration {
  /** The exports the section demonstrates. */
  names: string[];
  title: string;
  url: string;
}

/**
 * The exports each section of a package's examples demonstrates: those of the
 * package its intro names in code (by a code span's leading name, so
 * `` `constants.pi` `` names `constants`) that its examples' code uses too.
 * A name the intro only mentions in passing isn't one.
 */
export function demonstrations(
  examples: ExamplesFile,
  url: string,
  scope: Scope,
): Demonstration[] {
  const { blocks, body } = parseExamples(examples.source);
  const own = (name: string) => scope.from.get(name) === examples.pkg.name;
  return splitSections(body).sections.map(({ content, slug, title }) => {
    const intro = splitExamples(content).intro;
    const used = new Set<string>();
    for (const [, index] of content.matchAll(/\0(\d+)\0/g)) {
      for (const name of identifiersIn(blocks[Number(index)]!.code)) {
        if (own(name)) used.add(name);
      }
    }
    const named = [
      ...intro
        .replace(/```[\s\S]*?```/g, "")
        .matchAll(/`([A-Za-z_$][\w$]*)[^`\n]*`/g),
    ].map(([, name]) => name!);
    return {
      names: [...new Set(named)].filter((name) => used.has(name)),
      title,
      url: `${url}/${slug}`,
    };
  });
}

/** The variables the code names: identifiers that aren't property names. */
function identifiersIn(code: string): Set<string> {
  const names = new Set<string>();
  const file = ts.createSourceFile(
    "block.ts",
    code,
    ts.ScriptTarget.ES2022,
    true,
  );
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && !isPropertyName(node)) names.add(node.text);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return names;
}

/** One `###` example: its prose before and after its run block, if any. */
interface ExampleSource {
  after: string;
  before: string;
  block: number | undefined;
  slug: string;
  title: string;
}

/** A section's Markdown split at its `###` headings. */
function splitExamples(content: string): {
  examples: ExampleSource[];
  intro: string;
} {
  const [intro = "", ...parts] = content.split(/^### /m);
  const slug = uniqueSlugs();
  const examples = parts.map((part) => {
    const newline = part.indexOf("\n");
    const title = (newline < 0 ? part : part.slice(0, newline)).trim();
    const body = newline < 0 ? "" : part.slice(newline + 1);
    const markers = [...body.matchAll(/\0(\d+)\0/g)];
    if (markers.length > 1) {
      throw new Error(
        `"${title}" has ${markers.length} ts run blocks; an example has one at most.`,
      );
    }
    const marker = markers[0];
    return {
      after: marker ? body.slice(marker.index + marker[0].length) : "",
      before: marker ? body.slice(0, marker.index) : body,
      block: marker ? Number(marker[1]) : undefined,
      slug: slug(title),
      title,
    };
  });
  return { examples, intro };
}

export interface ExamplesPage {
  /** The page's path below the Examples URL: `""` for the index. */
  path: string;
  content: string;
}

/** Where the `Example` component is, from a section's page. */
const componentImport = "../../../../components/Example.tsx";

/**
 * A package's Examples pages: an index linking to a page for each `##`
 * section. Throws when a block doesn't do what it says, naming the file,
 * line and heading.
 */
export function renderExamples(
  examples: ExamplesFile,
  url: string,
  scope: Scope,
  writer: Writer,
): ExamplesPage[] {
  const { blocks, body, frontMatter, title } = parseExamples(examples.source);
  const outcomes = blocks.map((block) => {
    const outcome = runBlock(block, scope);
    const where = `${examples.file}:${block.line} (${block.heading})`;
    if (block.throws === outcome.ok) {
      throw new Error(
        block.throws
          ? `${where}: expected the block to throw, but it returned a value.`
          : `${where}: the block threw ${(outcome as { error: Error }).error}`,
      );
    }
    return outcome;
  });
  const frontMatterOf = (description: string) =>
    ["---", `description: ${JSON.stringify(description)}`, "---", ""].join(
      "\n",
    );

  const { intro, sections } = splitSections(body);
  const index = [
    frontMatterOf(
      frontMatter.description ?? `Examples of ${examples.pkg.name} at work.`,
    ),
    'import { Link } from "vocs";',
    "",
    `# ${title}`,
    "",
    escapeProse(intro.trim()),
    "",
    examplesIndex(sections, url),
    "",
  ].join("\n");

  return [
    { content: index, path: "" },
    ...sections.map((section) => {
      const parts = splitExamples(section.content);
      return {
        content: [
          frontMatterOf(
            `${section.title}: examples of ${examples.pkg.name} at work.`,
          ),
          `import { Example } from ${JSON.stringify(componentImport)};`,
          "",
          `# ${section.title}`,
          "",
          escapeProse(parts.intro.trim()),
          "",
          ...parts.examples.map((example) =>
            renderExample(
              example,
              example.block === undefined
                ? undefined
                : {
                    block: blocks[example.block]!,
                    outcome: outcomes[example.block]!,
                  },
              scope,
              writer,
            ),
          ),
        ].join("\n"),
        path: section.slug,
      };
    }),
  ];
}

/** One example, as an `Example` card. */
function renderExample(
  example: ExampleSource,
  ran: { block: Block; outcome: Outcome } | undefined,
  scope: Scope,
  writer: Writer,
): string {
  // Display math before the code is the example's math, written by hand.
  const math: string[] = [];
  const before = example.before.replace(
    /^\$\$\n([\s\S]*?)\n\$\$\s*$/gm,
    (_whole, latex: string) => {
      math.push(renderLatex(latex, true));
      return "";
    },
  );
  const note = [before.trim(), example.after.trim()]
    .filter(Boolean)
    .join("\n\n");

  const figure: Figure = {};
  if (math.length > 0) figure.math = math;
  let json: unknown;
  let hasJson = false;
  if (ran) {
    const { outcome } = ran;
    const { context, input } = outcome;
    if (writer.isNode(input)) figure.input = toDisplay(input, writer, context);
    if (!outcome.ok) {
      figure.result = {
        kind: "error",
        message: outcome.error.message,
        name: outcome.error.name,
      };
    } else {
      const { value } = outcome;
      if (writer.isNode(input) && value === input) {
        figure.result = { kind: "same" };
      } else if (!(math.length > 0 && writer.isNode(value))) {
        // Math written by hand already shows a struct the code builds.
        figure.result = toDisplay(value, writer, context);
      }
      // JSON adds something wherever the value isn't shown whole above it.
      hasJson =
        typeof value === "object" &&
        value !== null &&
        !(figure.result?.kind === "value") &&
        !(
          figure.result?.kind === "record" &&
          figure.result.fields.every((field) => field.value.kind === "value")
        );
      json = value;
    }
  }

  const unwritten = [
    ...new Set([...unwrittenIn(figure.input), ...unwrittenIn(figure.result)]),
  ];
  const panels = [...(ran ? ["code"] : []), ...(hasJson ? ["json"] : [])];
  const props = [
    `id=${JSON.stringify(example.slug)}`,
    `title={${JSON.stringify(example.title)}}`,
    ...(ran && callOf(ran.block.code)
      ? [`call={${JSON.stringify(callOf(ran.block.code))}}`]
      : []),
    `figure={${JSON.stringify(figure)}}`,
    `panels={${JSON.stringify(panels)}}`,
    ...(unwritten.length > 0
      ? [`unwritten={${JSON.stringify(unwritten)}}`]
      : []),
    ...(figure.result?.kind === "json" ? ["jsonOpen"] : []),
  ];
  return [
    `<Example ${props.join(" ")}>`,
    "",
    ...(note
      ? [
          '<div data-example-part="note">',
          "",
          escapeProse(note),
          "",
          "</div>",
          "",
        ]
      : []),
    ...(ran
      ? [
          `<div data-example-part="code" id=${JSON.stringify(`${example.slug}-code`)}>`,
          "",
          codeWithImports(ran.block.code, scope),
          "",
          "</div>",
          "",
        ]
      : []),
    ...(hasJson
      ? [
          `<div data-example-part="json" id=${JSON.stringify(`${example.slug}-json`)}>`,
          "",
          "```json\n" + formatJson(json) + "\n```",
          "",
          "</div>",
          "",
        ]
      : []),
    "</Example>",
    "",
  ].join("\n");
}

/** The code's last expression, where it's one short line, to caption it. */
function callOf(code: string): string | undefined {
  const file = ts.createSourceFile("block.ts", code, ts.ScriptTarget.ES2022);
  const last = file.statements.at(-1);
  if (!last) return undefined;
  const text = last.getText(file).replace(/;$/, "");
  return text.includes("\n") || text.length > 72 ? undefined : text;
}

/** Text as a JSX expression, so nothing in it is read as MDX. */
function jsx(text: string): string {
  return `{${JSON.stringify(text)}}`;
}

/** The code, with an import of every package export it uses. */
function codeWithImports(code: string, scope: Scope): string {
  const used = new Map<string, Set<string>>();
  for (const name of identifiersIn(code)) {
    const from = scope.from.get(name);
    if (from) used.set(from, (used.get(from) ?? new Set()).add(name));
  }
  const imports = [...used]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([from, names]) =>
        `import { ${[...names].sort().join(", ")} } from "${from}";`,
    );
  const source = [...imports, ...(imports.length ? [""] : []), code].join("\n");
  // code-links.ts links the exports the imports name to their pages.
  return "```ts\n" + source + "\n```";
}

/** Whether the identifier names a property, so isn't a variable. */
function isPropertyName(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isBindingElement(parent) && parent.propertyName === node)
  );
}

/**
 * Escapes the prose's `{`, `}` and `<` for MDX, outside code and math, which
 * MDX reads as they are. The prose is Markdown, written to be read as
 * Markdown.
 */
function escapeProse(markdown: string): string {
  return markdown.replace(
    /(```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]*\$)|([{}<])/g,
    (_whole, kept: string | undefined, char: string | undefined) =>
      kept ?? escapeText(char!),
  );
}
