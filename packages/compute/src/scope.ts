import type { Node } from "@math-libraries/structs";

/**
 * What symbols stand for when evaluating, by name. A value is a number, or a
 * node evaluated in the same scope: an expression for a symbol (`a` is
 * `2b`), or a lambda for a function (`f` is `x ↦ x²`). A symbol is keyed by
 * structs' `symbolKey`, so `x₁` is `"x_1"`.
 */
export type Scope = Readonly<Record<string, number | Node>>;
