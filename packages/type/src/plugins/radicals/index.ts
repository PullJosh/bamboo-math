import {
  bead,
  char,
  radical,
  radicalParselet,
  type SlotAddressOf,
} from "@math-libraries/strands";
import { defineBead } from "../../define-bead.js";
import { beside, mark, radicalShape } from "../../drawing.js";
import { definePlugin } from "../../plugin.js";
import { nestingDepth, readSlot, type Speech } from "../../reading.js";
import { renderSlot } from "../../renderer.js";
import { structuresSection } from "../../shortcuts.js";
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
const structure = (name: string) => ({ name, section: structuresSection });

/** A caret at the start of a slot of the first bead of the replacement. */
const inFirst = (slot: string) => ({ path: [{ bead: 0, slot }], gap: 0 });

/**
 * Draws a radical sign beside the radicand, which gives the baseline, with
 * the index tucked into the sign's crook.
 *
 * Reads a root as MathSpeak does: "StartRoot x EndRoot", with an index
 * "RootIndex 3 StartRoot x EndRoot" (never "cube root"); superbrief "Root …
 * EndRoot" and "Index 3 Root …". A root with roots directly inside it is
 * nested by the deepest: verbose "NestedStartRoot … NestedEndRoot", brief
 * "NestStartRoot", superbrief "NestRoot".
 */
export const radicalBead = defineBead({
  ...radical,
  render: () =>
    beside(
      [
        renderSlot("index", { size: "script", class: "math-radical-index" }),
        mark(radicalShape),
        renderSlot("radicand", { class: "math-radical-radicand" }),
      ],
      { class: "math-radical" },
    ),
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

/** Shorthands for roots: `sqrt`, `cbrt` and `root`. */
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

/** Roots: `sqrt`, `cbrt`, whose index is a typed 3, and `root`. */
export const radicals = definePlugin("radicals", () => ({
  beads: [radicalBead],
  shorthands: radicalShorthands,
  parselets: [radicalParselet],
  requires: ["typing"],
}));
