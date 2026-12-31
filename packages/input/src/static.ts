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
 * Changes how {@link renderStatic} draws math and what screen readers say for
 * it. Every option can be left out. You only need them when the math uses
 * features that aren't in the defaults, or when it should match an input that
 * you've customized: give both the same `plugins`, `grammar`, `overrides`,
 * `structsContext` and `font`.
 */
export interface RenderStaticOptions<
  Plugins extends PluginList = readonly MathPlugin[],
> {
  /**
   * The features needed to draw the math, such as fractions. Each is a plugin.
   * Defaults to `[defaults()]`, which draws everything that can be typed in a
   * standard input. If you change this, load the same plugins' stylesheets on
   * the page.
   */
  plugins?: Plugins;
  /**
   * The rules for working out what the math means, as for {@link createInput}.
   * The meaning affects how some of it looks and is spoken, such as drawing the
   * name `sin` upright. Defaults to `[defaultGrammar()]`. With `null`, the
   * meaning isn't used.
   */
  grammar?: readonly GrammarPiece[] | null;
  /**
   * Changes how a structure is drawn or spoken, by bead type (the name of its
   * kind, such as `fraction`), as for {@link createInput}.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /**
   * What the names in the math stand for, such as whether `f` is a function.
   * Defaults to an empty context, in which only well-known functions such as
   * `sin` are.
   */
  structsContext?: Context;
  /**
   * The math font to draw with, such as `"stix-two"`. Load the font's
   * stylesheet on the page too, such as
   * `@bamboo-math/input/fonts/stix-two.css`. Defaults to the built-in drawing.
   */
  font?: string;
  /**
   * What screen readers say for the math. Defaults to the math read aloud the
   * way an input reads it, as {@link readStrand} gives it.
   */
  label?: string;
}

/**
 * Turns math into HTML that you can show on a page, for math that's only read
 * and never edited, such as a question, a worked example or an answer. It looks
 * just like math in an input, without the box around it.
 *
 * It works on a server as well as in a browser, and the page needs no
 * JavaScript to show the result. It does need the stylesheet,
 * `@bamboo-math/input/dom/defaults.css`. If you use your own list of plugins,
 * load `@bamboo-math/input/dom/base.css` and each plugin's stylesheet.
 *
 * The math takes its size and color from the text around it. Screen readers
 * read it aloud as words. When someone selects it along with the text around it
 * and copies, they get plain text such as `(x+1)/2`.
 *
 * Text in the math is escaped, so the HTML is safe to put on a page even if the
 * math came from a user. In React or Svelte, use the `MathStatic` component
 * from `@bamboo-math/input-react` or `@bamboo-math/input-svelte` instead.
 *
 * @param strand - The math to show, as a strand: Bamboo's list of typed
 *   characters and structures. It can come from an input's `value`, or from
 *   LaTeX as in the example.
 * @param options - Changes to how the math is drawn and spoken. The defaults
 *   match a standard input.
 * @returns The HTML, as a string: one `<span>` with the math inside.
 * @throws If the math uses a bead type (a kind of structure) that none of the
 *   plugins has. Also if a plugin draws one incorrectly, by leaving out one of
 *   its slots or using a tag or attribute name that HTML doesn't allow.
 *
 * @example
 * ```ts
 * import { renderStatic } from "@bamboo-math/input";
 * import { latex } from "@bamboo-math/latex";
 *
 * // `result` is undefined if the LaTeX has a mistake in it.
 * const math = latex().read("\\frac{1}{x}").result ?? [];
 * const html = renderStatic(math);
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
