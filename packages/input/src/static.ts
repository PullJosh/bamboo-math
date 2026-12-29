import type { Context } from "@bamboo-math/structs";
import {
  strandAt,
  type GrammarPiece,
  type PathStep,
  type Strand,
} from "@bamboo-math/strands";
import {
  addressKey,
  checkSlotsPlaced,
  describeBead,
  placeSlot,
  renderedBeadOf,
} from "./bead-drawing.js";
import { bracketGroups, type BracketGroup } from "./bracket-groups.js";
import type { InputConfig } from "./config.js";
import { bracketMark } from "./drawing.js";
import { parseContents } from "./parsing.js";
import type { MathPlugin, Overrides, PluginList } from "./plugin.js";
import { defaultPreferences } from "./preferences.js";
import { configOf, readStrand } from "./read-strand.js";
import type { Child, ElementDescription } from "./renderer.js";
import { styledRuns } from "./semantic-style.js";
import { plainTextOf } from "./clipboard-formats.js";
import { createState } from "./state.js";
import { charOf, slotStrand } from "./strand-helpers.js";
import type { PluginView, RangeAnchor } from "./view.js";

// Static math (#246, ADR 0040): a strand drawn as an input draws it, written
// as HTML with no DOM, so it can be rendered on a server and shown with no
// JavaScript on the page.

/**
 * The options {@link renderStatic} takes, all of
 * them optional. `plugins`, `grammar`, `overrides`, `structsContext` and
 * `font` are the options of the same names an input takes, with the same
 * defaults, so the math is drawn and read as an input made with them would
 * draw and read it.
 */
export interface RenderStaticOptions<
  Plugins extends PluginList = readonly MathPlugin[],
> {
  /**
   * The plugins whose bead types draw the strand,
   * and whose semantic styles are set on it. Defaults to `[defaults()]`.
   * Load the same plugins' stylesheets on the page.
   */
  plugins?: Plugins;
  /**
   * The grammar pieces the strand is parsed with,
   * for the semantic styles and the label. Defaults to
   * `[defaultGrammar()]`. With `null`, the strand isn't parsed.
   */
  grammar?: readonly GrammarPiece[] | null;
  /**
   * Replacements for how bead types are drawn and
   * read, keyed by bead type name, as an input's `overrides` are.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /**
   * What symbols mean when the strand is parsed,
   * such as which names are functions. Defaults to an empty context.
   */
  structsContext?: Context;
  /**
   * The math font to draw with, as an input's
   * `font` option: the name of a math font stylesheet loaded on the page,
   * such as `"stix-two"`. Defaults to the built-in drawing.
   */
  font?: string;
  /**
   * What screen readers say for the math. Defaults
   * to the strand read aloud as an input reads it, by
   * {@link readStrand}.
   */
  label?: string;
}

/**
 * Draws a strand as static math: as an input draws
 * it, but not editable, focusable or selectable bead by bead, written as an
 * HTML string. It needs no DOM, so it runs on a server too, and the page
 * that shows it needs no JavaScript. Use it for math that's only shown,
 * such as a worked example, an answer or a question's prompt.
 *
 * The page loads the same stylesheets an input with the same plugins
 * needs, `@bamboo-math/input/dom/base.css` and each plugin's, so the math
 * looks the same as in an input. It takes its size and color from the text
 * around it, as the input's contents do, without an input's border or
 * padding.
 *
 * Screen readers hear one label, the strand read aloud, and the drawing is
 * hidden from them. Copying it with the text around it copies the strand's
 * plain-text form, such as `(x+1)/2`.
 *
 * The HTML is only what the bead renderers draw, with what the beads hold
 * escaped, so it's safe to put in a page whatever the strand holds.
 *
 * @throws If a bead in the strand has a bead type none of the plugins
 * defines, or one whose renderer doesn't draw one element placing each of
 * its slots once, or gives a tag or attribute name HTML can't write.
 *
 * @example
 * ```ts
 * import { renderStatic } from "@bamboo-math/input";
 * import { bead, char, fraction } from "@bamboo-math/strands";
 *
 * const chars = (text: string) =>
 *   [...text].map((value) => bead(char, { value }));
 * const html = renderStatic([
 *   bead(fraction, {}, { numerator: chars("1"), denominator: chars("x") }),
 * ]);
 * // → '<span data-bamboo="static" role="math" aria-label="StartFraction 1
 * //    Over x EndFraction">…</span>'
 * ```
 */
export function renderStatic<const Plugins extends PluginList>(
  strand: Strand,
  options: RenderStaticOptions<Plugins> = {},
): string {
  const { structsContext, font } = options;
  const config = configOf(options);
  const root = drawStrand(strand, config, {
    tag: "span",
    attributes: [
      ["data-root", ""],
      ["aria-hidden", "true"],
    ],
  });
  for (const { at, name, value } of styledRuns(
    config,
    viewOf(strand, config, structsContext),
    report,
  )) {
    for (const node of beadNodesAt(root, at)) setAttribute(node, name, value);
  }
  for (const group of bracketGroups(strand, () =>
    parseContents(strand, config, structsContext),
  )) {
    drawGroup(root, strand, group);
  }
  const label = options.label ?? readStrand(strand, options);
  const attributes: [string, string][] = [
    ["data-bamboo", "static"],
    ...(font === undefined
      ? []
      : [["data-bamboo-font", font] as [string, string]]),
    ["role", "math"],
    ["aria-label", label],
  ];
  const copy = plainTextOf(strand, config, structsContext);
  return (
    `<span${attributesHtml(attributes)}>` +
    nodeHtml(root.node) +
    `<span data-bamboo-copy="" aria-hidden="true">${escapeText(copy)}</span>` +
    `</span>`
  );
}

/** An element being written: its tag, attributes in order, and children. */
interface HtmlNode {
  tag: string;
  attributes: [string, string][];
  children: (HtmlNode | string)[];
}

/** A strand as written, with each bead's node and its slots, by key. */
interface WrittenStrand {
  node: HtmlNode;
  beads: { node: HtmlNode; slots: Map<string, WrittenStrand> }[];
}

/**
 * Writes a strand into `node` as the input draws it (dom/draw.ts): each
 * bead's element, marked with its type, and `data-empty` on an empty
 * strand.
 */
function drawStrand(
  strand: Strand,
  config: InputConfig,
  node: Omit<HtmlNode, "children">,
): WrittenStrand {
  const written: WrittenStrand = {
    node: { ...node, children: [] },
    beads: [],
  };
  for (const bead of strand) {
    const drawing = describeBead(bead, renderedBeadOf(bead, config), config);
    const slots = new Map<string, WrittenStrand>();
    const build = (child: Child): HtmlNode | string | undefined => {
      if (typeof child === "string") return child;
      if (child.kind === "slot") {
        const key = placeSlot(drawing, child);
        if (key === undefined) return undefined;
        const slot = drawStrand(slotStrand(bead, child.address)!, config, {
          tag: "span",
          attributes: [
            ...attributesOf(bead.type, child.attributes),
            ["data-slot", key],
          ],
        });
        slots.set(key, slot);
        return slot.node;
      }
      return element(child);
    };
    const element = (description: ElementDescription): HtmlNode => ({
      tag: checkName(bead.type, "tag", description.tag),
      attributes: attributesOf(bead.type, description.attributes),
      children: description.children.flatMap((child) => build(child) ?? []),
    });
    const beadNode = element(drawing.description);
    checkSlotsPlaced(drawing);
    beadNode.attributes.push(["data-bead", bead.type]);
    written.node.children.push(beadNode);
    written.beads.push({ node: beadNode, slots });
  }
  if (strand.length === 0) written.node.attributes.push(["data-empty", ""]);
  return written;
}

/** Sets an attribute, in place of any value it has. */
function setAttribute(node: HtmlNode, name: string, value: string): void {
  const at = node.attributes.find(([given]) => given === name);
  if (at) at[1] = value;
  else node.attributes.push([name, value]);
}

/** The nodes of the beads in a run, if it's in the strand. */
function beadNodesAt(root: WrittenStrand, at: RangeAnchor): HtmlNode[] {
  const written = writtenAt(root, at.path);
  return written?.beads.slice(at.start, at.end).map((b) => b.node) ?? [];
}

/** The written strand a path leads to, if there is one. */
function writtenAt(
  root: WrittenStrand,
  path: readonly PathStep[],
): WrittenStrand | undefined {
  let written: WrittenStrand | undefined = root;
  for (const { bead, ...address } of path) {
    written = written?.beads[bead]?.slots.get(addressKey(address));
  }
  return written;
}

/**
 * Draws a pair of brackets grown, as the input does (ADR 0041, `Drawer.group`
 * in dom/draw.ts). Groups are drawn innermost first, so an inner group is one
 * of the nodes between the brackets.
 */
function drawGroup(
  root: WrittenStrand,
  contents: Strand,
  { path, open: from, close: to }: BracketGroup,
): void {
  const written = writtenAt(root, path)!;
  const open = written.beads[from]!.node;
  const close = written.beads[to]!.node;
  const { children } = written.node;
  const start = children.indexOf(open);
  const end = children.indexOf(close);
  // Pairs that cross can't both be groups: the inner one is.
  if (start === -1 || end === -1) return;
  const body: HtmlNode = {
    tag: "span",
    attributes: [["class", "bamboo-brackets-body"]],
    children: children.slice(start + 1, end),
  };
  const strand = strandAt(contents, path);
  open.children = [plainNode(bracketMark(charOf(strand[from])!))];
  close.children = [plainNode(bracketMark(charOf(strand[to])!))];
  children.splice(start, end - start + 1, {
    tag: "span",
    attributes: [["class", "bamboo-beside bamboo-brackets"]],
    children: [open, body, close],
  });
}

/** An element description with no slots, as written. */
function plainNode({
  tag,
  attributes,
  children,
}: ElementDescription<never>): HtmlNode {
  return {
    tag,
    attributes: attributesOf("char", attributes),
    children: children.map((child) =>
      typeof child === "string"
        ? child
        : plainNode(child as ElementDescription<never>),
    ),
  };
}

/**
 * What a plugin's semantic styles are worked out from: an input that holds
 * the strand, can't be changed and doesn't have focus.
 */
function viewOf(
  strand: Strand,
  config: InputConfig,
  structsContext: Context | undefined,
): PluginView {
  return {
    state: createState(strand),
    get parsed() {
      return parseContents(strand, config, structsContext);
    },
    structsContext,
    config,
    preferences: defaultPreferences,
    focused: false,
    readOnly: true,
    disabled: false,
    drag: undefined,
  };
}

/**
 * Reports a styler's error, as the input does, without stopping the
 * drawing: on a page as an uncaught error is, and on a server to the
 * console.
 */
function report(error: unknown): void {
  if (typeof globalThis.reportError === "function") reportError(error);
  else console.error(error);
}

/** The attributes an element description sets, in order, as written. */
function attributesOf(
  type: string,
  attributes: ElementDescription["attributes"],
): [string, string][] {
  const written: [string, string][] = [];
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) continue;
    checkName(type, "attribute", name);
    written.push([name, value === true ? "" : String(value)]);
  }
  return written;
}

const tagName = /^[a-zA-Z][a-zA-Z0-9-]*$/;
// HTML's attribute names, less the few characters a browser would read as
// something else.
const attributeName = /^[^\s"'>/=\x00-\x1f\x7f]+$/;

function checkName(
  type: string,
  kind: "tag" | "attribute",
  name: string,
): string {
  if (!(kind === "tag" ? tagName : attributeName).test(name)) {
    throw new Error(
      `The bead renderer for "${type}" gives ${kind === "tag" ? "a tag" : "an attribute"} named "${name}", which HTML can't write.`,
    );
  }
  return name;
}

// HTML's void elements, which have no end tag.
const voidTags = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

function nodeHtml(node: HtmlNode | string): string {
  if (typeof node === "string") return escapeText(node);
  const open = `<${node.tag}${attributesHtml(node.attributes)}>`;
  if (voidTags.has(node.tag)) return open;
  return `${open}${node.children.map(nodeHtml).join("")}</${node.tag}>`;
}

function attributesHtml(attributes: readonly (readonly [string, string])[]) {
  return attributes
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join("");
}

function escapeText(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttribute(value: string): string {
  return escapeText(value).replaceAll('"', "&quot;");
}
