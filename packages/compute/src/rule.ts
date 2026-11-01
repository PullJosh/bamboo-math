import type { Context, Node, SymbolNode } from "@math-libraries/structs";
import type {
  AnyStep,
  Description,
  Highlight,
  StepWith,
  Validity,
} from "./trace.js";

/**
 * Settings an operation passes to the rules it runs. Rules read the ones they
 * understand and ignore the rest, so custom rules can take part too.
 */
export interface RuleSettings {
  /** For factoring: factor a negative leading coefficient out as a negative GCF. */
  readonly negativeGcf?: boolean;
  /** For factoring: factor a rational GCF out of rational coefficients. */
  readonly rationalGcf?: boolean;
  /** For factoring completely: the methods to try, in order. */
  readonly methods?: readonly Rule[];
  /** For collecting: the variable to collect by. */
  readonly variable?: SymbolNode;
}

/** What a rule sees besides the node it is matching or rewriting. */
export interface RuleContext extends Context {
  /**
   * The node holding the one being matched, if it isn't the root. Lets a rule
   * act only on a whole sum rather than every piece of one.
   */
  readonly parent?: Node;
  readonly settings?: RuleSettings;
}

/**
 * What a rule's `rewrite` returns. Everything is local to the node being
 * rewritten: highlight paths are relative to it, and substeps are steps whose
 * snapshots are that node (as `applyRule` on the node returns them). The engine
 * turns them into whole-root paths and snapshots.
 */
export interface Rewrite {
  readonly result: Node;
  readonly highlights?: readonly Highlight[];
  readonly substeps?: readonly AnyStep[];
}

/**
 * A named kind of step: how to recognize where it applies, what it does, and
 * how to describe it in words. Define one with `defineRule`.
 */
export interface Rule<Id extends string = string, Details = unknown> {
  readonly id: Id;
  readonly validity: Validity;
  /** The details of a step at `node`, or undefined if the rule doesn't apply. */
  match(node: Node, context: RuleContext): Details | undefined;
  rewrite(node: Node, details: Details, context: RuleContext): Rewrite;
  describe(details: Details): Description;
}

/** The step type a rule produces. */
export type StepOf<R> =
  R extends Rule<infer Id, infer Details> ? StepWith<Id, Details> : never;

/**
 * Defines a rule. Built-in rules are defined with this too. Ids are dotted and
 * namespaced, such as `"factor.gcf"`.
 */
export function defineRule<Id extends string, Details>(
  rule: Rule<Id, Details>,
): Rule<Id, Details> {
  return rule;
}
