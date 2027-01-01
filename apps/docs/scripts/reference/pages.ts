// Renders the reference's pages as MDX.

import { readFileSync } from "node:fs";
import path from "node:path";
import {
  type Comment,
  type DeclarationReflection,
  type ParameterReflection,
  ReflectionKind,
  type SignatureReflection,
  type SomeType,
} from "typedoc";

import type { ConnectionsFile } from "./connections.ts";
import type { ExportPage, Site, SiteEntryPoint, SitePackage } from "./model.ts";

import { findConnections, sourceOf } from "./connections.ts";
import {
  declarationSource,
  formatDeclaration,
  parameterName,
  renderSignature,
} from "./declarations.ts";
import {
  type Checked,
  fieldsOf,
  memberComment,
  reportProblems,
  shownType,
} from "./expand.ts";
import {
  type Demonstration,
  demonstrations,
  examplesIndexFor,
  findExamples,
  renderExamples,
  scopeFor,
  strandsWriter,
} from "./examples.ts";
import { svelteComponentProps } from "./extract.ts";
import { groupByKind, kindName } from "./kinds.ts";
import {
  escapeText,
  inlineCode,
  renderBrief,
  renderSummary,
  renderTag,
  renderType,
} from "./markdown.ts";
import { referenceRoot } from "./model.ts";
import { repoRoot } from "./packages.ts";

const repositoryUrl = "https://github.com/PullJosh/bamboo-math";

/** A Vocs callout. Its content is Markdown. */
function callout(variant: "note" | "warning", content: string): string {
  return `<Callout variant="${variant}">\n\n${content}\n\n</Callout>`;
}

export interface RenderedPage {
  /** The page's path below the pages directory, with its extension. */
  file: string;
  content: string;
}

export async function renderSite(site: Site): Promise<RenderedPage[]> {
  const pages: RenderedPage[] = [
    { content: renderIndex(site), file: `${referenceRoot.slice(1)}/index.mdx` },
    { content: connectionsPage, file: `${connectionsUrl.slice(1)}.mdx` },
  ];
  const writer = await strandsWriter();
  for (const sitePackage of site.packages) {
    const examples = findExamples(sitePackage.pkg);
    // The Examples pages each of the package's own exports is shown on.
    const shownOn = new Map<string, Demonstration[]>();
    let examplesIndex: string | undefined;
    if (examples) {
      const url = examplesUrl(sitePackage);
      const scope = await scopeFor(sitePackage.pkg);
      const rendered = renderExamples(examples, url, scope, writer);
      for (const { content, path: subpath } of rendered) {
        pages.push({
          content,
          file: `${url.slice(1)}/${subpath || "index"}.mdx`,
        });
      }
      for (const demonstration of demonstrations(examples, url, scope)) {
        for (const name of demonstration.names) {
          shownOn.set(name, [...(shownOn.get(name) ?? []), demonstration]);
        }
      }
      examplesIndex = examplesIndexFor(examples, url);
    }
    pages.push({
      content: renderPackage(site, sitePackage, examplesIndex),
      file: `${sitePackage.url.slice(1)}/index.mdx`,
    });
    for (const siteEntryPoint of sitePackage.entryPoints) {
      const main = siteEntryPoint.entryPoint.subpath === ".";
      for (const page of siteEntryPoint.pages) {
        pages.push({
          content: await renderExport(
            site,
            page,
            (main && shownOn.get(page.name)) || [],
          ),
          file: `${page.route}.mdx`,
        });
      }
    }
  }
  reportProblems();
  return pages;
}

/** Where a package's Examples index is, if it has an `examples.md`. */
export function examplesUrl(sitePackage: SitePackage): string {
  return `${referenceRoot}/${sitePackage.pkg.dirName}/examples`;
}

/**
 * The page of every export, by the path it's imported from and its name.
 * The docs' code blocks link the exports they import with it.
 */
export function exportLinks(
  site: Site,
): Record<string, Record<string, string>> {
  const links: Record<string, Record<string, string>> = {};
  for (const { entryPoints } of site.packages) {
    for (const { entryPoint, pages, reexports } of entryPoints) {
      const names = (links[entryPoint.importPath] ??= {});
      for (const page of pages) names[page.name] = page.url;
      for (const { name, page } of reexports) names[name] = page.url;
    }
  }
  return links;
}

/** The page that draws how all the packages' exports use each other. */
export const connectionsUrl = `${referenceRoot}/connections`;

const connectionsPage = `---
title: Connections
description: An interactive web of every export in the Bamboo packages, with arrows to the exports each one uses.
layout: minimal
outline: false
showFeedback: false
content:
  width: full
---

import { Connections } from "../../connections/Connections.tsx";

<Connections />
`;

/** What the Connections page draws. */
export async function connectionsFile(site: Site): Promise<ConnectionsFile> {
  const exported = site.packages.flatMap(({ entryPoints, pkg }) =>
    entryPoints.flatMap(({ pages }) => pages.map((page) => ({ page, pkg }))),
  );
  return {
    connections: findConnections(
      site.packages.flatMap(({ entryPoints }) =>
        entryPoints.map(({ entryPoint, pages }) => ({
          exports: new Map(
            pages.map((page) => [
              page.name,
              exported.findIndex((each) => each.page === page),
            ]),
          ),
          file: sourceOf(entryPoint.file),
          importPath: entryPoint.importPath,
        })),
      ),
    ),
    exports: await Promise.all(
      exported.map(async ({ page, pkg }) => ({
        declaration: svelteComponentProps.has(page.reflection)
          ? `<${page.name} />`
          : shortened(
              await formatDeclaration(
                declarationSource(page.reflection, page.name),
              ),
            ),
        description: plainParagraph(site, commentOf(page.reflection)),
        importPath: page.entryPoint.importPath,
        kind: kindName(page.reflection).singular,
        name: page.name,
        package: pkg.dirName,
        url: page.url,
      })),
    ),
  };
}

/** The first lines of a long declaration, which its own page has in full. */
function shortened(declaration: string): string {
  const lines = declaration.trim().split("\n");
  return lines.length > 24
    ? [...lines.slice(0, 22), "…"].join("\n")
    : lines.join("\n");
}

function renderIndex(site: Site): string {
  const rows = site.packages.map(({ entryPoints, pkg }) => {
    const links = entryPoints
      .map(
        ({ entryPoint, url }) =>
          `[${inlineCode(entryPoint.importPath)}](${url})`,
      )
      .join("<br />");
    return `| ${links} | ${escapeText(pkg.description ?? "")} |`;
  });
  return [
    "# API reference",
    "",
    "Bamboo is a set of packages for typing, understanding and calculating with math. Most apps start with [`@bamboo-math/input`](/reference/input), which adds math inputs to a page, or its [React](/reference/input-react) or [Svelte](/reference/input-svelte) version.",
    "",
    "Two words come up throughout. A [strand](/representations/strands) is math as it was typed, such as the contents of an input. A [struct](/representations/structs) is an object that describes what the math means, which you can evaluate, simplify or solve.",
    "",
    "| Package | Description |",
    "| --- | --- |",
    ...rows,
    "",
    `To explore how everything in these packages fits together, see the [web of connections](${connectionsUrl}).`,
    "",
  ].join("\n");
}

/**
 * A package's page, which lists everything the package exports. When there's
 * more than one path to import from, each has a section, and the introduction
 * ends with links to them.
 */
function renderPackage(
  site: Site,
  sitePackage: SitePackage,
  examplesIndex: string | undefined,
): string {
  const { entryPoints, pkg } = sitePackage;
  const { description } = pkg;
  const lines = [
    ...(description
      ? [`---\ndescription: ${JSON.stringify(description)}\n---`, ""]
      : []),
    ...(examplesIndex ? ['import { Link } from "vocs";', ""] : []),
    `# ${pkg.name}`,
    "",
  ];
  if (description) lines.push(escapeText(description), "");
  const [main, ...others] = entryPoints;
  if (others.length > 0) {
    lines.push(
      `Most of it is imported from ${inlineCode(pkg.name)}. Some parts have an import path of their own:`,
      "",
      ...others.map(
        ({ comment, entryPoint, url }) =>
          `- [${inlineCode(entryPoint.importPath)}](${url}): ${renderBrief(site, comment)}`,
      ),
      "",
    );
  }
  if (examplesIndex) lines.push("## Examples", "", examplesIndex, "");

  if (others.length === 0) {
    lines.push(renderExportTables(site, main!, 2));
    return lines.join("\n");
  }
  for (const siteEntryPoint of entryPoints) {
    lines.push(`## ${siteEntryPoint.entryPoint.importPath}`, "");
    // The main entry point is described by its package, at the top.
    if (siteEntryPoint !== main) {
      const introduction = renderSummary(site, siteEntryPoint.comment);
      if (introduction) lines.push(introduction, "");
    }
    lines.push(renderExportTables(site, siteEntryPoint, 3));
  }
  return lines.join("\n");
}

/** An entry point's exports, in a table for each kind. */
function renderExportTables(
  site: Site,
  siteEntryPoint: SiteEntryPoint,
  level: number,
): string {
  const { entryPoint } = siteEntryPoint;
  const heading = "#".repeat(level);
  const lines: string[] = [];
  for (const { items, kind } of groupByKind(
    siteEntryPoint.pages,
    (page) => page.reflection,
  )) {
    lines.push(
      `${heading} ${kind.plural}`,
      "",
      `| ${kind.singular} | Description |`,
      "| --- | --- |",
    );
    for (const page of items) {
      lines.push(
        `| [${inlineCode(page.name)}](${page.url}) | ${renderBrief(site, commentOf(page.reflection))} |`,
      );
    }
    lines.push("");
  }

  if (siteEntryPoint.reexports.length > 0) {
    lines.push(
      `${heading} Re-exports`,
      "",
      `The following are items belonging to other packages that are re-exported by ${inlineCode(entryPoint.importPath)}.`,
      "",
    );
    const byPackage = new Map<string, typeof siteEntryPoint.reexports>();
    for (const reexport of siteEntryPoint.reexports) {
      const from = reexport.page.entryPoint.importPath;
      byPackage.set(from, [...(byPackage.get(from) ?? []), reexport]);
    }
    for (const [from, reexports] of [...byPackage].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      lines.push(
        `${heading}# From ${inlineCode(from)}`,
        "",
        "| Export | Description |",
        "| --- | --- |",
      );
      for (const { name, page } of reexports.sort((a, b) =>
        a.name.localeCompare(b.name),
      )) {
        const renamed = name === page.name ? "" : ` (${inlineCode(page.name)})`;
        lines.push(
          `| [${inlineCode(name)}](${page.url})${renamed} | ${renderBrief(site, commentOf(page.reflection))} |`,
        );
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}

/**
 * An export's page. `shownOn` are the Examples pages that demonstrate it,
 * linked below its summary.
 */
async function renderExport(
  site: Site,
  page: ExportPage,
  shownOn: Demonstration[],
): Promise<string> {
  const { reflection } = page;
  const kind = kindName(reflection);
  const comment = commentOf(reflection);
  const sections: string[] = [];

  const description = plainBrief(site, comment);
  if (description) {
    sections.push(`---\ndescription: ${JSON.stringify(description)}\n---`);
  }
  sections.push('import { Badge, Callout, Link } from "vocs";');
  sections.push(`# ${escapeText(page.name)}`);

  const badges = [
    `<Badge variant="note">${kind.singular}</Badge>`,
    ...modifierBadges(comment),
  ];
  sections.push(badges.join(" "));

  const deprecated = comment?.getTag("@deprecated");
  if (deprecated) {
    const reason = renderTag(site, deprecated);
    sections.push(
      callout("warning", `**Deprecated.**${reason ? ` ${reason}` : ""}`),
    );
  }

  const summary = renderSummary(site, comment);
  if (summary) sections.push(summary);
  if (shownOn.length > 0) {
    const links = shownOn.map(
      ({ title, url }) => `[${escapeText(title)}](${url})`,
    );
    sections.push(`See examples: ${links.join(", ")}.`);
  }

  const scope = linkScope(site, page);
  const typeOnly =
    reflection.kindOf(ReflectionKind.Interface) ||
    reflection.kindOf(ReflectionKind.TypeAlias);
  sections.push(
    [
      "```ts",
      `import ${typeOnly ? "type " : ""}{ ${page.name} } from "${page.entryPoint.importPath}";`,
      "```",
    ].join("\n"),
  );

  const props = svelteComponentProps.get(reflection);
  // An overloaded function shows each overload in its own section instead,
  // and a Svelte component's declaration is svelte-package's internals.
  if ((reflection.signatures?.length ?? 0) <= 1 && !props) {
    sections.push(
      [
        `\`\`\`ts ${linksFrom(scope)}`,
        await formatDeclaration(declarationSource(reflection, page.name)),
        "```",
      ].join("\n"),
    );
  }

  if (reflection.kindOf(ReflectionKind.Function)) {
    const signatures = reflection.signatures ?? [];
    if (signatures.length === 1) {
      sections.push(renderSignatureDetails(site, signatures[0]!, 2));
    } else {
      for (const [i, signature] of signatures.entries()) {
        sections.push(`## Overload ${i + 1}`);
        sections.push(await signatureBlock(page.name, signature, scope));
        // Overloads often share one comment, which the page already shows.
        const signatureSummary = renderSummary(site, signature.comment);
        if (signatureSummary && signatureSummary !== summary) {
          sections.push(signatureSummary);
        }
        sections.push(renderSignatureDetails(site, signature, 3));
      }
    }
  }

  if (reflection.typeParameters?.length) {
    sections.push(renderTypeParameters(site, reflection, 2));
  }

  if (props) sections.push(renderProps(site, props));

  const members = props ? [] : membersOf(reflection);
  if (reflection.kindOf(ReflectionKind.Enum)) {
    sections.push(renderEnumMembers(site, members));
  } else if (members.length > 0) {
    sections.push(await renderMembers(site, reflection, members, scope));
  }

  sections.push(...renderBlockTags(site, comment, 2));

  const footer = renderFooter(page);
  if (footer) sections.push(footer);

  return `${sections.filter(Boolean).join("\n\n")}\n`;
}

/** A Svelte component's props, from each part of its props type. */
function renderProps(site: Site, props: SomeType): string {
  const parts = props.type === "intersection" ? props.types : [props];
  const sections = ["## Props"];
  const others: string[] = [];
  for (const part of parts) {
    if (part.type === "reflection") {
      for (const child of part.declaration.children ?? []) {
        sections.push(renderProperty(site, child, 3));
      }
    } else {
      others.push(renderType(site, part));
    }
  }
  if (others.length > 0) {
    sections.push(`It also takes the props of ${others.join(" and ")}.`);
  }
  return sections.join("\n\n");
}

/** The parameters, type parameters and return value of one signature. */
function renderSignatureDetails(
  site: Site,
  signature: SignatureReflection,
  level: number,
): string {
  const heading = "#".repeat(level);
  const parts: string[] = [];
  const parameters = signature.parameters ?? [];
  if (parameters.length > 0) {
    parts.push(`${heading} Parameters`);
    for (const parameter of parameters) {
      parts.push(renderParameter(site, parameter, level + 1));
    }
  }
  if (signature.typeParameters?.length) {
    parts.push(renderTypeParameters(site, signature, level));
  }
  if (signature.type) {
    parts.push(`${heading} Returns`);
    parts.push(renderType(site, signature.type));
    const returns = signature.comment?.getTag("@returns");
    if (returns) parts.push(renderTag(site, returns));
  }
  return parts.join("\n\n");
}

function renderParameter(
  site: Site,
  parameter: ParameterReflection,
  level: number,
): string {
  const name = `${parameter.flags.isRest ? "..." : ""}${parameterName(parameter)}`;
  const shown = shownType(site, parameter.type);
  const facts = [renderType(site, shown.type)];
  if (parameter.flags.isOptional) facts.push("Optional");
  if (parameter.defaultValue && parameter.defaultValue !== "...") {
    facts.push(`Default: ${inlineCode(parameter.defaultValue)}`);
  }
  const parts = [`${"#".repeat(level)} ${inlineCode(name)}`, facts.join(" · ")];
  const summary = renderSummary(site, parameter.comment);
  if (summary) parts.push(summary);
  const aliasSummary = renderSummary(site, shown.alias?.comment);
  if (aliasSummary) parts.push(aliasSummary);
  // The fields of an options object, inline or a type the package doesn't
  // export, documented where it's passed.
  const checked = `${parameter.parent?.name ?? "?"}(${name})`;
  const fields = fieldsOf(site, parameter.type, checked, { parameter: true });
  for (const child of fields) {
    parts.push(
      renderProperty(site, child, level + 1, `${name}.`, `${checked}.`),
    );
  }
  return parts.join("\n\n");
}

/**
 * The facts line under a property's or field's name: its type, flags,
 * default and badges.
 */
function propertyFacts(
  site: Site,
  member: DeclarationReflection,
  type: SomeType | undefined,
  comment: Comment | undefined,
): string[] {
  // A field written as a method has a signature in place of a type.
  const method = type ? undefined : member.signatures?.[0];
  const facts = [
    method
      ? inlineCode(renderSignature(method, " =>"))
      : renderType(site, type),
  ];
  if (member.flags.isOptional) facts.push("Optional");
  if (member.flags.isReadonly || (member.getSignature && !member.setSignature))
    facts.push("Read-only");
  if (member.flags.isStatic) facts.push("Static");
  if (member.flags.isProtected) facts.push("Protected");
  const defaultTag =
    comment?.getTag("@defaultValue") ?? comment?.getTag("@default");
  if (defaultTag)
    facts.push(`Default: ${renderTag(site, defaultTag).replace(/\n/g, " ")}`);
  facts.push(...inheritance(site, member), ...modifierBadges(comment));
  return facts;
}

/**
 * The fields of an object inside a field, as a nested list rather than
 * headings: one item per field, its facts and then its description.
 */
function renderFieldList(
  site: Site,
  fields: DeclarationReflection[],
  checked: Checked,
  depth = 0,
): string {
  // Deep enough for any real options; also stops a recursive type.
  if (depth > 5) return "";
  return fields
    .map((field) => {
      const comment = memberComment(field);
      const type = field.type ?? field.getSignature?.type;
      const shown = shownType(site, type);
      const facts = propertyFacts(site, field, shown.type, comment);
      const paragraphs = [renderSummary(site, comment)]
        .concat(renderSummary(site, shown.alias?.comment))
        .join("\n\n")
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);
      let first = `- ${[inlineCode(field.name), ...facts].join(" · ")}`;
      // A plain first paragraph reads on the same line; a block can't.
      if (paragraphs[0] && !/^(```|[-*>#|]|\d+\.)/.test(paragraphs[0])) {
        first += ` — ${paragraphs.shift()!.replace(/\s*\n\s*/g, " ")}`;
      }
      const nested = renderFieldList(
        site,
        fieldsOf(site, type, checked && `${checked}${field.name}.`),
        checked && `${checked}${field.name}.`,
        depth + 1,
      );
      return [first, ...paragraphs, nested]
        .filter(Boolean)
        .map((block, i) => (i === 0 ? block : indent(block)))
        .join("\n\n");
    })
    .join("\n");
}

function indent(text: string): string {
  return text.replace(/^(?=.)/gm, "  ");
}

function renderTypeParameters(
  site: Site,
  owner: DeclarationReflection | SignatureReflection,
  level: number,
): string {
  const heading = "#".repeat(level);
  const parts = [`${heading} Type parameters`];
  for (const parameter of owner.typeParameters ?? []) {
    const facts: string[] = [];
    if (parameter.type)
      facts.push(`Extends ${renderType(site, parameter.type)}`);
    if (parameter.default)
      facts.push(`Default: ${renderType(site, parameter.default)}`);
    parts.push(`${heading}# ${inlineCode(parameter.name)}`);
    if (facts.length > 0) parts.push(facts.join(" · "));
    const summary = renderSummary(site, parameter.comment);
    if (summary) parts.push(summary);
  }
  return parts.join("\n\n");
}

async function renderMembers(
  site: Site,
  owner: DeclarationReflection,
  members: DeclarationReflection[],
  from: string[],
): Promise<string> {
  const groups: [string, DeclarationReflection[]][] = [
    [
      "Constructor",
      members.filter((member) => member.kindOf(ReflectionKind.Constructor)),
    ],
    [
      "Properties",
      members.filter(
        (member) =>
          member.kindOf(ReflectionKind.Property) ||
          member.kindOf(ReflectionKind.Accessor),
      ),
    ],
    [
      "Methods",
      members.filter((member) => member.kindOf(ReflectionKind.Method)),
    ],
  ];
  const parts: string[] = [];
  for (const [title, group] of groups) {
    if (group.length === 0) continue;
    parts.push(`## ${title}`);
    for (const member of group) {
      parts.push(
        member.kindOf(ReflectionKind.Property) ||
          member.kindOf(ReflectionKind.Accessor)
          ? renderProperty(site, member, 3)
          : await renderMethod(site, owner, member, from),
      );
    }
  }
  return parts.join("\n\n");
}

function renderProperty(
  site: Site,
  member: DeclarationReflection,
  level: number,
  prefix = "",
  checked: Checked = undefined,
): string {
  const comment = memberComment(member);
  const type = member.type ?? member.getSignature?.type;
  const shown = shownType(site, type);
  const facts = propertyFacts(site, member, shown.type, comment);

  const parts = [
    `${"#".repeat(level)} ${inlineCode(prefix + member.name)}`,
    facts.join(" · "),
  ];
  const summary = renderSummary(site, comment);
  if (summary) parts.push(summary);
  const aliasSummary = renderSummary(site, shown.alias?.comment);
  if (aliasSummary) parts.push(aliasSummary);
  parts.push(
    ...renderBlockTags(site, comment, level + 1, ["@defaultValue", "@default"]),
  );
  // An object inside a field: its fields as a list, not more headings.
  const fieldChecked = checked && `${checked}${member.name}.`;
  const fieldList = renderFieldList(
    site,
    fieldsOf(site, type, fieldChecked),
    fieldChecked,
  );
  if (fieldList) parts.push(fieldList);
  // A function-valued property: document its parameters too.
  const signature =
    type?.type === "reflection"
      ? type.declaration.signatures?.[0]
      : member.signatures?.[0];
  if (signature?.parameters?.some((parameter) => parameter.comment)) {
    parts.push(renderSignatureDetails(site, signature, level + 1));
  }
  return parts.join("\n\n");
}

async function renderMethod(
  site: Site,
  owner: DeclarationReflection,
  member: DeclarationReflection,
  from: string[],
): Promise<string> {
  const parts: string[] = [];
  const name = member.kindOf(ReflectionKind.Constructor)
    ? `new ${owner.name}()`
    : `${member.name}()`;
  parts.push(`### ${inlineCode(name)}`);
  for (const signature of member.signatures ?? []) {
    const facts = [
      ...inheritance(site, member),
      ...modifierBadges(signature.comment),
    ];
    if (member.flags.isStatic) facts.unshift("Static");
    if (member.flags.isOptional) facts.unshift("Optional");
    parts.push(await signatureBlock(member.name, signature, from));
    if (facts.length > 0) parts.push(facts.join(" · "));
    const summary = renderSummary(site, signature.comment);
    if (summary) parts.push(summary);
    parts.push(renderSignatureDetails(site, signature, 4));
    parts.push(...renderBlockTags(site, signature.comment, 4));
  }
  return parts.join("\n\n");
}

function renderEnumMembers(
  site: Site,
  members: DeclarationReflection[],
): string {
  const rows = members.map(
    (member) =>
      `| ${inlineCode(member.name)} | ${member.type ? inlineCode(member.type.toString()) : ""} | ${renderBrief(site, member.comment)} |`,
  );
  return [
    "## Members",
    "",
    "| Member | Value | Description |",
    "| --- | --- | --- |",
    ...rows,
  ].join("\n");
}

/** `@remarks`, `@example`, `@throws` and `@see`, in that order. */
function renderBlockTags(
  site: Site,
  comment: Comment | undefined,
  level: number,
  skip: string[] = [],
): string[] {
  if (!comment) return [];
  const heading = "#".repeat(level);
  const parts: string[] = [];
  const section = (
    tag: string,
    title: string,
    options?: { example?: boolean },
  ) => {
    if (skip.includes(tag)) return;
    const tags = comment.getTags(tag as `@${string}`);
    if (tags.length === 0) return;
    parts.push(
      `${heading} ${tags.length > 1 && title === "Example" ? "Examples" : title}`,
    );
    for (const found of tags) {
      if (found.name && title === "Example") {
        parts.push(`**${escapeText(found.name)}**`);
      }
      parts.push(renderTag(site, found, options));
    }
  };
  section("@remarks", "Remarks");
  section("@example", "Example", { example: true });
  section("@throws", "Throws");
  section("@see", "See also");
  return parts;
}

function renderFooter(page: ExportPage): string {
  const lines: string[] = [];
  if (page.aliases.length > 0) {
    const aliases = page.aliases.map(({ entryPoint, name }) =>
      name === page.name
        ? inlineCode(entryPoint.importPath)
        : `${inlineCode(entryPoint.importPath)} (as ${inlineCode(name)})`,
    );
    lines.push(`Also exported from ${aliases.join(", ")}.`);
  }
  const source = sourceUrl(page.reflection);
  if (source) lines.push(`[View source](${source})`);
  return lines.length > 0 ? `---\n\n${lines.join("\n\n")}` : "";
}

function sourceUrl(reflection: DeclarationReflection): string | undefined {
  const source = reflection.sources?.[0];
  if (!source) return undefined;
  const file = path.relative(repoRoot, source.fullFileName);
  // Built files aren't in the repository.
  if (file.startsWith("..") || file.split(path.sep).includes("dist"))
    return undefined;
  return `${repositoryUrl}/blob/main/${file.split(path.sep).join("/")}#L${source.line}`;
}

function inheritance(site: Site, member: DeclarationReflection): string[] {
  const from = member.inheritedFrom;
  if (!from) return [];
  const owner = from.name.split(".")[0]!;
  const url = from.reflection
    ? site.urlFor(from.reflection.parent ?? from.reflection)
    : undefined;
  return [
    `Inherited from ${url ? `[${inlineCode(owner)}](${url})` : inlineCode(owner)}`,
  ];
}

/** Badges for `@alpha`, `@beta`, `@experimental` and the like. */
function modifierBadges(comment: Comment | undefined): string[] {
  const badges: string[] = [];
  for (const tag of comment?.modifierTags ?? []) {
    if (["@alpha", "@beta", "@experimental"].includes(tag)) {
      badges.push(`<Badge variant="warning">${tag.slice(1)}</Badge>`);
    }
  }
  if (comment?.getTag("@deprecated"))
    badges.push('<Badge variant="danger">deprecated</Badge>');
  return badges;
}

/** The comment that describes an export as a whole. */
export function commentOf(
  reflection: DeclarationReflection,
): Comment | undefined {
  return (
    reflection.comment ??
    reflection.signatures?.[0]?.comment ??
    reflection.getSignature?.comment
  );
}

/** The members a page documents: an interface's, a class's, or an object's. */
function membersOf(reflection: DeclarationReflection): DeclarationReflection[] {
  if (reflection.children?.length) return reflection.children;
  const type: SomeType | undefined = reflection.type;
  if (
    type?.type === "reflection" &&
    !reflection.kindOf(ReflectionKind.Function) &&
    type.declaration.children?.length
  ) {
    return type.declaration.children;
  }
  return [];
}

/**
 * The entry points whose exports a page's declarations link to: its own,
 * then the main entry of each math package its package depends on, whose
 * types (structs' `Node`, say) its declarations use.
 */
function linkScope(site: Site, page: ExportPage): string[] {
  const own = site.packages.find(
    ({ pkg }) => pkg.name === page.entryPoint.packageName,
  );
  const json = own
    ? (JSON.parse(
        readFileSync(path.join(own.pkg.root, "package.json"), "utf8"),
      ) as { dependencies?: Record<string, string> })
    : {};
  const dependencies = Object.keys(json.dependencies ?? {}).filter((name) =>
    name.startsWith("@bamboo-math/"),
  );
  return [page.entryPoint.importPath, ...dependencies];
}

/**
 * A code block's meta that links every export of these entry points, as
 * though the block imported them all (code-links.ts), so a declaration's
 * types link to their pages. Where two export one name, the first wins.
 */
function linksFrom(scope: string[]): string {
  return `links-from="${scope.join(" ")}"`;
}

/** A signature as TypeScript, formatted, named `name`. */
async function signatureBlock(
  name: string,
  signature: SignatureReflection,
  from: string[],
): Promise<string> {
  const source = await formatDeclaration(
    `declare function ${name}${renderSignature(signature, ":")};`,
  );
  return [
    `\`\`\`ts ${linksFrom(from)}`,
    source.replace(/^function /gm, "").replace(/;$/, ""),
    "```",
  ].join("\n");
}

/** The first sentence of a comment as plain text, for the page's metadata. */
function plainBrief(site: Site, comment: Comment | undefined): string {
  const text = plainText(renderBrief(site, comment));
  // Search engines show about one sentence.
  return /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
}

/** The first paragraph of a comment as plain text. */
function plainParagraph(site: Site, comment: Comment | undefined): string {
  const paragraph = renderSummary(site, comment).split(/\n\s*\n/)[0]!;
  return plainText(paragraph.replace(/\s*\n\s*/g, " "));
}

/** The text of some of a page's MDX, without its marks. */
function plainText(mdx: string): string {
  return (
    mdx
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]*>|\{"|"\}/g, "")
      // Drop the Markdown marks, but keep `_` and `\` in code, and escaped marks.
      .replace(/`([^`]*)`|\\(.)|[*_`]/g, "$1$2")
      .trim()
  );
}
