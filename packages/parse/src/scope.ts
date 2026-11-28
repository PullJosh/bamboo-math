/**
 * AI-GENERATED DESCRIPTION: A value a parselet sets for everything parsed
 * inside it, such as how many absolute value bars are open. Nothing parsed
 * outside that parselet sees the value.
 *
 * A scope is identified by the object itself, so make it once with
 * {@link defineScope} and share it between the parselets that set it with
 * {@link Reader.withScope} and read it with {@link Reader.scope}.
 */
export interface Scope<Value> {
  /**
   * AI-GENERATED DESCRIPTION: The value wherever no parselet has set the
   * scope.
   */
  readonly initial: Value;
  /**
   * AI-GENERATED DESCRIPTION: Whether a value set outside a nested source,
   * one parsed with {@link Reader.parseChild}, is seen inside it.
   */
  readonly reachesNestedSources: boolean;
}

/** AI-GENERATED DESCRIPTION: Options for {@link defineScope}. */
export interface ScopeOptions {
  /**
   * AI-GENERATED DESCRIPTION: Whether a value set outside a nested source,
   * such as a slot of a bead, is seen inside it. When `false`, each nested
   * source starts with the scope's initial value. Defaults to `true`.
   *
   * A count of open absolute value bars sets this to `false`, because a bar
   * pairs only with bars in its own source.
   */
  reachesNestedSources?: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: Makes a {@link Scope} whose value is `initial`
 * wherever no parselet has set it.
 *
 * @example
 * ```ts
 * import { defineScope } from "@math-libraries/parse";
 *
 * const openBars = defineScope(0, { reachesNestedSources: false });
 * ```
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
