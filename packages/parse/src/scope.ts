/**
 * A value a parselet sets for everything parsed inside it, which nothing
 * outside it sees, such as how many absolute value bars are open. A scope is
 * known by its identity: make one with `defineScope` and share the object
 * between the parselets that set and read it.
 */
export interface Scope<Value> {
  /** The value wherever no parselet has set the scope. */
  readonly initial: Value;
}

/** Makes a scope with the value it has wherever no parselet has set it. */
export function defineScope<Value>(initial: Value): Scope<Value> {
  return { initial };
}
