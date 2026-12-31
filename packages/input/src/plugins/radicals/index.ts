import { bead, char, radical } from "@bamboo-math/strands";
import { type SlotAddressOf } from "../../strand-helpers.js";
import { defineBead } from "../../define-bead.js";
import { beside, mark } from "../../drawing.js";
import { definePlugin } from "../../plugin.js";
import { nestingDepth, readSlot, type Speech } from "../../reading.js";
import { h, renderSlot } from "../../renderer.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `radicals` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `radicals.css`, beside it.

/** "Nest", "NestTwice", "Nest3" … by depth past the first. */
function nestPrefix(depth: number): string {
  if (depth <= 1) return "";
  if (depth === 2) return "Nest";
  if (depth === 3) return "NestTwice";
  return `Nest${depth - 1}`;
}

/** "Nested", "NestedTwice", "Nested3" … by depth past the first. */
function nestedPrefix(depth: number): string {
  return nestPrefix(depth).replace(/^Nest/, "Nested");
}

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: "Structures" });

/** A caret at the start of a slot of the first bead of the replacement. */
const inFirst = (slot: string) => ({ path: [{ bead: 0, slot }], gap: 0 });

/**
 * Draws a radical sign beside the radicand, which gives the baseline, with
 * the index standing in the sign's crook, above its hook.
 *
 * Reads a root as MathSpeak does: "StartRoot x EndRoot", with an index
 * "RootIndex 3 StartRoot x EndRoot" (never "cube root"); superbrief "Root …
 * EndRoot" and "Index 3 Root …". A root with roots directly inside it is
 * nested by the deepest: verbose "NestedStartRoot … NestedEndRoot", brief
 * "NestStartRoot", superbrief "NestRoot".
 */
export const radicalBead = defineBead({
  ...radical,
  render: ({ slots }) => {
    const radicand = renderSlot("radicand", {
      class: "bamboo-radical-radicand",
    });
    if (!slots.index) {
      return beside([mark("√"), radicand], { class: "bamboo-radical" });
    }
    return h(
      "span",
      { class: "bamboo-radical bamboo-radical-indexed" },
      h(
        "span",
        { class: "bamboo-radical-crook" },
        renderSlot("index", { size: "script", class: "bamboo-radical-index" }),
      ),
      beside([mark("√"), radicand], { class: "bamboo-radical-root" }),
    );
  },
  read: {
    name: "root",
    slots: {
      index: { name: "index", short: "index" },
      radicand: { name: "radicand", short: "radicand" },
    },
    speech: (root, { verbosity }) => {
      const depth = nestingDepth(root, "radical");
      const nest =
        verbosity === "verbose" ? nestedPrefix(depth) : nestPrefix(depth);
      const superbrief = verbosity === "superbrief";
      const speech: Speech<SlotAddressOf<typeof radical.layout>> = [
        `${nest}${superbrief ? "Root" : "StartRoot"}`,
        readSlot("radicand"),
        `${nest}EndRoot`,
      ];
      if (root.slots.index === null) return speech;
      return [
        `${nest}${superbrief ? "Index" : "RootIndex"}`,
        readSlot("index"),
        ...speech,
      ];
    },
  },
});

/**
 * The shorthands for roots: `sqrt` makes a square
 * root, `cbrt` a root with 3 already in its index, and `root` a root with an
 * empty index.
 *
 * `sqrt` and `cbrt` put the caret in the radicand, and `root` puts it in the
 * index. They're listed on the help screen as "Square root", "Cube root" and
 * "Root with an index".
 */
export const radicalShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "sqrt",
    help: structure("Square root"),
    replace: [bead(radical)],
    caret: inFirst("radicand"),
  }),
  defineShorthand({
    match: "cbrt",
    help: structure("Cube root"),
    replace: () => [bead(radical, {}, { index: [bead(char, { value: "3" })] })],
    caret: inFirst("radicand"),
  }),
  defineShorthand({
    match: "root",
    help: structure("Root with an index"),
    replace: [bead(radical, {}, { index: [] })],
    caret: inFirst("index"),
  }),
];

/**
 * Lets people type square roots and other roots. Typing `sqrt` makes a square
 * root, `cbrt` makes a cube root, and `root` makes a root with an empty space
 * for its index, the small number in front of the sign.
 *
 * These replacements happen as soon as the word is complete. The 3 in a cube
 * root is ordinary text that the user can change.
 *
 * You already have this plugin if you use `defaults()`. In your own list of
 * plugins, it needs {@link typing} beside it and its stylesheet,
 * `@bamboo-math/input/dom/radicals.css`.
 *
 * Screen readers hear a square root as "StartRoot x EndRoot". A root with an
 * index says the index first, as in "RootIndex 3 StartRoot x EndRoot", and is
 * never shortened to "cube root". These phrases come from MathSpeak, a standard
 * for speaking math.
 */
export const radicals = definePlugin("radicals", () => ({
  beads: [radicalBead],
  shorthands: radicalShorthands,
  requires: ["typing"],
}));
