/**
 * A value a parselet sets for everything parsed inside it, which nothing
 * outside it sees, such as how many absolute value bars are open. A scope is
 * known by its identity: make one with `defineScope` and share the object
 * between the parselets that set and read it.
 */
export interface Scope<Value> {
  /** The value wherever no parselet has set the scope. */
  readonly initial: Value;
  /** Whether the value reaches a nested source, parsed with `parseChild`. */
  readonly reachesNestedSources: boolean;
}

export interface ScopeOptions {
  /**
   * Whether the value a parselet sets reaches a nested source it parses, such
   * as a slot of a bead (the default), or each nested source starts over with
   * the starting value. How many bars are open doesn't reach one, because a
   * bar pairs only with bars in its own source.
   */
  reachesNestedSources?: boolean;
}

/**
 * Makes a scope with the value it has wherever no parselet has set it, and
 * in every nested source if `reachesNestedSources` is false.
 */
export function defineScope<Value>(
  initial: Value,
  options: ScopeOptions = {},
): Scope<Value> {
  return {
    initial,
    reachesNestedSources: options.reachesNestedSources ?? true,
  };
}
