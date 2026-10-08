import type { Node, PathStep } from "@math-libraries/structs";

// The trace types are provisional, like everything in structs: they are open
// to change as compute, check, and apps use them. They live in compute because
// only compute and check produce or read traces for now. They are plain types,
// so moving them into structs later is cheap.

/** The property names and array indices leading from a root to a node in it. */
export type Path = readonly PathStep[];

/**
 * Whether a step's `after` is mathematically equal to its `before`. Every step
 * compute takes is `"valid"`; `"invalid"` is reserved for showing common
 * mistakes.
 */
export type Validity = "valid" | "invalid";

/**
 * A correspondence between the two sides of a step: the parts at `before`
 * became the parts at `after`. Paths are from the root of the step's trees.
 */
export interface Highlight {
  readonly before: readonly Path[];
  readonly after: readonly Path[];
  /** A rule-specific label, such as `"gcf"`, `"a"`, or `"likeTerms"`. */
  readonly role?: string;
}

/**
 * One rewrite of a tree by one rule. `before` and `after` are the whole root,
 * and `at` is the path of the rewritten part, the same in both. Steps nest:
 * `substeps`, when present, take `before` to `after` in finer steps, and each
 * of their snapshots is also the whole root.
 */
export interface StepWith<Id extends string = string, Details = unknown> {
  readonly rule: Id;
  readonly validity: Validity;
  readonly details: Details;
  readonly before: Node;
  readonly after: Node;
  readonly at: Path;
  readonly highlights: readonly Highlight[];
  readonly substeps?: readonly AnyStep[];
}

/** A step of any rule, built-in or custom. */
export type AnyStep = StepWith<string, unknown>;

/** What a compute function returns: the resulting node and its trace. */
export interface Computation<S = AnyStep> {
  readonly result: Node;
  readonly steps: readonly S[];
}

/** A step's description in words, with math kept as nodes for typesetting. */
export type Description = readonly (string | { readonly math: Node })[];
