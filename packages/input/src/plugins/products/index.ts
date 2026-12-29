import { bead, product } from "@bamboo-math/strands";
import {
  bigOperator,
  emptyLimitKeyHandlers,
  limitSlots,
  underOver,
} from "../../big-operator.js";
import { defineBead } from "../../define-bead.js";
import { definePlugin } from "../../plugin.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `products` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `products.css`, beside it.

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: "Structures" });

/** A caret at the start of a slot of the first bead of the replacement. */
const inFirst = (slot: string) => ({ path: [{ bead: 0, slot }], gap: 0 });

/**
 * Draws a product sign with its limits above and below.
 *
 * Reads a product as MathSpeak does, with its limits as Underscript and
 * Overscript: "product Underscript n equals 1 Overscript 10
 * Endscripts", at every verbosity.
 */
export const productBead = defineBead({
  ...product,
  role: "operator",
  render: () => bigOperator("bamboo-product", "∏", "0em"),
  read: {
    name: "product",
    slots: limitSlots,
    speech: ({ slots }) => underOver("product", { slots }),
  },
});

/**
 * The shorthand that turns `prod` into a product
 * sign with empty upper and lower limits and the caret in the lower one,
 * listed on the help screen as "Product".
 */
export const productShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "prod",
    help: structure("Product"),
    replace: [bead(product, {}, { upper: [], lower: [] })],
    caret: inFirst("lower"),
  }),
];

/**
 * Backspace and Delete in an empty limit of a
 * product, which remove just that limit and keep the sign.
 */
export const productLimitKeyHandlers = emptyLimitKeyHandlers(product.name);

/**
 * The plugin that brings the product bead type, the
 * `prod` shorthand that makes one, and Backspace and Delete that remove an
 * empty limit and keep the sign.
 *
 * A product is drawn as ∏ with its limits above and below, and read as MathSpeak
 * does: "product Underscript n equals 1 Overscript 10 Endscripts".
 * The default grammar's `productsGrammar` reads it, with the product after it, as
 * a product over its index. Its styles are in `@bamboo-math/input/dom/products.css`.
 */
export const products = definePlugin("products", () => ({
  beads: [productBead],
  shorthands: productShorthands,
  keyHandlers: productLimitKeyHandlers,
}));
