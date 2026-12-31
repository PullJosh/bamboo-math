import {
  add,
  call,
  constants,
  emptySet,
  eq,
  finiteSet,
  freeSymbols,
  integer,
  interval,
  substitute,
  multiply,
  negate,
  setBuilder,
  subtract,
  symbol,
  divide,
  equals,
  union,
  visit,
  type Condition,
  type Node,
  type Relation,
  type SetBuilder,
  type SymbolNode,
  symbolKey,
} from "@bamboo-math/structs";
import { exactlyKnown, exactlyWritten } from "./exact.js";
import { factor } from "./factor/index.js";
import * as E from "./exactNumber.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { tidyConditions } from "./conditions.js";
import { holds, relationsOf } from "./holds.js";
import { tidied } from "./likeTerms.js";
import { restrictions } from "./restrictions.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";
import { solveFor, type SolveProblem } from "./solve.js";
import { isApply } from "./polynomial.js";

// Solving an equation for every value of a variable, as a set: a finite set
// for what `solveFor` solves, and a set-builder over the integers for the
// endless solutions of a trigonometric equation, such as
// `{π/2 + kπ | k ∈ ℤ}` for `cos x = 0`.

/**
 * A `SetSolving` is what {@link solveSet} returns: either the `set` of
 * solutions, or a `problem` that says why they couldn't be found. Check
 * `problem` first.
 *
 * - `set` holds every solution. It can be a finite set such as `{−2, 2}`, a
 *   rule for endless solutions such as `{kπ | k ∈ ℤ}` (`kπ` for every whole
 *   number `k`), an interval such as `[2, ∞)`, or several of these joined
 *   together. If there are no solutions, it's the empty set.
 * - `where` lists the conditions on other letters under which the set is right.
 *   For example, `ax = 1` gives `{1/a}` where `a ≠ 0`. It's often empty.
 *
 * The `kind` of a `problem` is one of these, or one of those listed at
 * {@link SolveProblem}:
 *
 * - `endless`: an inequality switches between true and false forever, as
 *   `sin x < ½` does, so its solutions can't be listed as intervals.
 * - `otherSymbols`: an inequality has letters besides the variable, as `ax < 1`
 *   does. Its solutions depend on their values.
 */
export type SetSolving = (
  | {
      /**
       * Every solution, as a set. It can be a finite set, an interval, a
       * set-builder over the integers such as `{kπ | k ∈ ℤ}`, or a union of
       * these, and it's empty when there are no solutions.
       */
      readonly set: Node;
      readonly problem?: undefined;
    }
  | {
      readonly set?: undefined;
      /**
       * Why the equation or inequality couldn't be solved. For an inequality, a
       * {@link SolveProblem} can come from solving for one of the points where
       * it changes between true and false.
       */
      readonly problem:
        | SolveProblem
        | { readonly kind: "endless" }
        | { readonly kind: "otherSymbols" };
    }
) & {
  /**
   * The conditions on the other letters under which `set` is right, as in
   * `ax = 1` giving `{1/a}` where `a ≠ 0`. A condition on the whole number in a
   * set-builder is inside the set, not here.
   */
  readonly where: readonly Condition[];
};

/** The integer `node` is exactly, if it's one. */
function integerOf(node: Node): bigint | undefined {
  const value = exactlyKnown(node, {});
  const q = value && E.rationalOf(value);
  return q && Q.isInteger(q) ? q.n : undefined;
}

/**
 * A number in its one exact spelling (`√8/2` is `√2`), or `node` as it is
 * when it has symbols in it or no exact value.
 */
const exactly = (node: Node): Node =>
  (freeSymbols(node).length === 0 && exactlyWritten(node, {})) || node;

/**
 * `sets`' solutions together, as one set: the finite sets' elements in one
 * finite set, each once, and any other sets beside it in a union.
 */
function unionOf(sets: readonly Node[]): Node {
  const elements: Node[] = [];
  const others: Node[] = [];
  for (const s of sets) {
    if (s.kind !== "finiteSet") others.push(s);
    else {
      for (const e of s.elements) {
        if (!elements.some((seen) => equals(seen, e))) elements.push(e);
      }
    }
  }
  const all =
    elements.length > 0 ? [finiteSet(...elements), ...others] : others;
  if (all.length === 0) return emptySet();
  if (all.length === 1) return all[0]!;
  return union(...all);
}

/**
 * Finds every solution of an equation or inequality, and returns them as one
 * set. For example, `x² = 4` gives `{−2, 2}`, and `x² ≥ 4` gives
 * `(−∞, −2] ∪ [2, ∞)`.
 *
 * Use it for inequalities, for equations that {@link solveFor} can't handle,
 * and whenever you want the solutions as a set. An equation such as `cos x = 0`
 * has endless solutions, so its set is a rule: `{π/2 + kπ | k ∈ ℤ}` means
 * `π/2 + kπ` for every whole number `k`. Pass the set to
 * {@link elementsBetween} to list the solutions in a range. To rearrange a
 * formula, `solveFor` is simpler.
 *
 * **Equations.** It solves everything `solveFor` does, and also:
 *
 * - `sin u = c`, `cos u = c` and `tan u = c`, where `c` doesn't contain the
 *   variable
 * - equations that factor, such as `x³ = x`, which gives `{−1, 0, 1}`
 * - products, fractions, roots, positive powers and absolute values equal to
 *   `0`, such as `x sin x = 0`
 *
 * In each case, `u` and the factors must be something it can solve in turn.
 * Solutions where the equation has no value are left out, so `x²/x = 0` gives
 * the empty set.
 *
 * **Inequalities.** It solves an inequality, a `≠`, or a chain such as
 * `1 < 2x + 3 ≤ 7`. It does this by finding every point where the statement
 * could change between true and false, then testing the points and the gaps
 * between them. So it needs to be able to solve for those points, there can
 * only be finitely many, and the variable must be the only letter. `ax < 1` and
 * `sin x < ½` give a `problem`.
 *
 * A few details to know about:
 *
 * - Numbers in a finite set are in increasing order.
 * - Solutions aren't checked to be real, so `x² + 1 = 0` gives
 *   `{√(−1), −√(−1)}`. Any like these come after the real ones, and
 *   `elementsBetween` leaves them out.
 * - The whole number in a rule is named `k`, or `k₁`, `k₂` and so on if the
 *   equation already uses `k`. Rules can have conditions of their own:
 *   `sin x / x = 0` gives `{kπ | k ∈ ℤ, k ≠ 0}`.
 * - An equation that's always false, such as `1 = 0`, gives the empty set. One
 *   where the variable cancels out or is missing, such as `1 = 1` or
 *   `x + 1 = x + 2`, gives a `noVariable` problem.
 *
 * @param equation - The equation or inequality, as a struct (an object that
 *   describes what math means).
 * @param variable - The variable to solve for, usually as its name, such as
 *   `"x"`.
 * @returns The `set` of solutions, or a `problem`. Check `problem` first.
 *
 * @example
 * ```ts
 * import { elementsBetween, solveSet } from "@bamboo-math/compute";
 * import { call, constants, eq, ge, power } from "@bamboo-math/structs";
 *
 * // x² ≥ 4
 * solveSet(ge(power("x", 2), 4), "x").set; // → (−∞, −2] ∪ [2, ∞)
 *
 * // cos x = 0
 * const { set } = solveSet(eq(call(constants.cos, "x"), 0), "x");
 * // set → {π/2 + kπ | k ∈ ℤ}
 * if (set) elementsBetween(set, {}, -4, 4)?.map((e) => e.exact);
 * // → [−π/2, π/2]
 * ```
 */
export function solveSet(
  equation: Node,
  variable: SymbolNode | string,
): SetSolving {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  if (
    equation.kind === "relation" &&
    equation.operators.some((operator) => operator !== "eq")
  ) {
    return solveInequality(equation, v);
  }
  const solving = solveAll(equation, v);
  if (!solving.set) return solving;
  return { ...solving, set: ordered(withinDomain(solving.set, equation, v)) };
}

/** Each link of a chain of relations, made an equation. */
export const linksOf = ({ operands }: Relation): Relation[] =>
  operands.slice(1).map((operand, i) => eq(operands[i]!, operand));

/** What each `sign` in `node` is the sign of: where it jumps, it's 0. */
export function signsIn(node: Node): Node[] {
  const found: Node[] = [];
  visit(node, (n) => {
    if (isApply(n, "sign")) found.push(n.args[0]!);
  });
  return found;
}

/**
 * Solves an inequality, or a chain with one in it, for `v`, from its
 * boundary points, as {@link solveSet} says.
 */
function solveInequality(node: Relation, v: SymbolNode): SetSolving {
  const name = symbolKey(v);
  if (freeSymbols(node).some((s) => symbolKey(s) !== name)) {
    return { problem: { kind: "otherSymbols" }, where: [] };
  }
  // Where the inequality can change from true to false. Each side is
  // continuous apart from these, so between them it holds everywhere or
  // nowhere.
  const boundaries = [
    ...linksOf(node),
    ...node.operands
      .flatMap((side) => restrictions(side, {}, name))
      .flatMap(relationsOf)
      .flatMap(linksOf),
    ...signsIn(node).map((u) => eq(u, 0)),
  ];
  return setWhere(boundaries, v, (value) => holds(node, { [name]: value }));
}

/**
 * The set of numbers where `test` is true, found from the points where it
 * can change: the solutions of `boundaries`, equations in `v` alone.
 * Between two of those points `test` must be true everywhere or nowhere, so
 * it's asked at each point and once between each pair. A problem solving a
 * boundary comes back instead of the set, and `endless` when a boundary has
 * endless solutions.
 */
export function setWhere(
  boundaries: readonly Relation[],
  v: SymbolNode,
  test: (value: number | Node) => boolean | undefined,
): SetSolving {
  const found: SetElement[] = [];
  for (const boundary of boundaries) {
    const solving = solveSet(boundary, v);
    // Sides that are equal whatever the variable is, as in `x + 1 < x + 2`,
    // never cross.
    if (solving.problem?.kind === "noVariable") continue;
    if (solving.problem) return { problem: solving.problem, where: [] };
    const elements = elementsBetween(solving.set, {}, -Infinity, Infinity);
    if (!elements) return { problem: { kind: "endless" }, where: [] };
    found.push(...elements);
  }
  const points = found
    .sort((a, b) => a.at - b.at)
    .filter(
      (p, i, all) =>
        i === 0 ||
        Math.abs(p.at - all[i - 1]!.at) > 1e-12 * Math.max(1, Math.abs(p.at)),
    );

  /** Each stretch between boundary points, and each point, in order. */
  const infinity = constants.infinity;
  const at = (value: number | Node) => test(value) === true;
  const pieces: {
    included: boolean;
    lower: Node;
    upper: Node;
    point: boolean;
  }[] = [];
  points.forEach((p, i) => {
    const before = points[i - 1];
    pieces.push({
      included: at(before ? (before.at + p.at) / 2 : p.at - 1),
      lower: before?.exact ?? negate(infinity),
      upper: p.exact,
      point: false,
    });
    pieces.push({
      included: at(p.exact),
      lower: p.exact,
      upper: p.exact,
      point: true,
    });
  });
  const last = points.at(-1);
  pieces.push({
    included: at(last ? last.at + 1 : 0),
    lower: last?.exact ?? negate(infinity),
    upper: infinity,
    point: false,
  });

  // Each run of pieces where it holds is an interval, or a lone point.
  const sets: Node[] = [];
  for (let i = 0; i < pieces.length; i++) {
    if (!pieces[i]!.included) continue;
    let j = i;
    while (pieces[j + 1]?.included) j++;
    const [first, end] = [pieces[i]!, pieces[j]!];
    if (i === 0 && j === pieces.length - 1) sets.push(constants.reals);
    else if (i === j && first.point) sets.push(finiteSet(first.lower));
    else {
      sets.push(
        interval(
          first.point ? "[" : "(",
          first.lower,
          end.upper,
          end.point ? "]" : ")",
        ),
      );
    }
    i = j;
  }
  const set =
    sets.length === 0
      ? emptySet()
      : sets.length === 1
        ? sets[0]!
        : union(...sets);
  return { set, where: [] };
}

/**
 * `set` with each finite set's numbers in increasing order, and any with no
 * real value after them, as they were. A finite set with symbols in it is
 * left as it is.
 */
function ordered(set: Node): Node {
  if (isApply(set, "union")) return unionOf(set.args.map(ordered));
  if (set.kind !== "finiteSet") return set;
  if (set.elements.some((e) => freeSymbols(e).length > 0)) return set;
  const at = (e: Node) => {
    const value = evaluateFloat(e, {});
    return Number.isNaN(value) ? Infinity : value;
  };
  const sorted = set.elements
    .map((element, i) => ({ element, i, at: at(element) }))
    .sort((a, b) => a.at - b.at || a.i - b.i);
  return sorted.every(({ i }, j) => i === j)
    ? set
    : finiteSet(...sorted.map(({ element }) => element));
}

/**
 * `set` without the solutions where `equation` has no value: the finite
 * ones, as 0 for `x²/x = 0`, and a set-builder's by conditions on its
 * integer, as `k ≠ 0` in `{kπ | k ∈ ℤ, k ≠ 0}` for `sin x / x = 0`. A finite
 * solution with other symbols in it, where that can't be told, is kept.
 */
function withinDomain(set: Node, equation: Node, v: SymbolNode): Node {
  if (equation.kind !== "relation") return set;
  const name = symbolKey(v);
  const domain = equation.operands.flatMap((side) =>
    restrictions(side, {}, name),
  );
  if (domain.length === 0) return set;
  const keep = (element: Node) =>
    domain.every((r) => holds(r, { [name]: element }) !== false);
  const filtered = (s: Node): Node => {
    if (s.kind === "finiteSet") {
      const kept = s.elements.filter(keep);
      return kept.length === s.elements.length ? s : finiteSet(...kept);
    }
    if (isApply(s, "union")) {
      return unionOf(s.args.map(filtered));
    }
    if (s.kind === "setBuilder") {
      const added = tidyConditions(
        domain
          .map((r) => substitute(r, v, s.element))
          .filter((r): r is Relation => r.kind === "relation"),
      ).filter((c) => !s.conditions.some((d) => equals(c, d)));
      if (added.length === 0) return s;
      return setBuilder(
        s.element,
        s.bindings.map((b) => [b.variable, b.domain ?? constants.reals]),
        [...s.conditions, ...added],
      );
    }
    return s;
  };
  return filtered(set);
}

/**
 * `solveSet` before solutions outside the domain are
 * left out.
 */
function solveAll(equation: Node, v: SymbolNode): SetSolving {
  const solving = solveFor(equation, v);
  if (!solving.problem) {
    return {
      set: finiteSet(...solving.solutions.map(exactly)),
      where: solving.where,
    };
  }
  const unsolved: SetSolving = { problem: solving.problem, where: [] };
  if (equation.kind !== "relation" || equation.operators.join() !== "eq") {
    return unsolved;
  }
  const has = (n: Node) =>
    freeSymbols(n).some((s) => symbolKey(s) === symbolKey(v));
  // An equation with nothing in it but numbers that's false, as `1 = 0`
  // from `1/(x − 2) = 0`, has no solutions. One that's true is left a
  // problem: every number solves it but where it has no value, which a
  // set here can't leave out.
  if (freeSymbols(equation).length === 0 && holds(equation) === false) {
    return { set: emptySet(), where: [] };
  }
  let [left, right] = equation.operands as [Node, Node];
  // What factors into more than one factor with the variable in it is
  // solved by its factors, as `x³ − x = 0` is `x(x − 1)(x + 1) = 0`.
  // `factor` gives back what it can't factor by identity, so the product
  // is solved below, not factored again.
  const difference = integerOf(right) === 0n ? left : subtract(left, right);
  const factored = factor(difference);
  if (
    factored !== difference &&
    isApply(factored, "multiply") &&
    factored.args.filter(has).length > 1
  ) {
    const found = solveAll(eq(factored, 0), v);
    if (!found.problem) return found;
  }
  if (has(right) && !has(left)) [left, right] = [right, left];
  if (has(right)) return unsolved;

  const used = freeSymbols(equation).map(symbolKey);
  let k = symbol("k");
  for (let i = 1; used.includes(symbolKey(k)); i++) k = symbol("k", i);
  const kKey = symbolKey(k);
  const hasK = (c: Condition) =>
    freeSymbols(c).some((s) => symbolKey(s) === kKey);

  /** The union of `parts`' sets with all their conditions, or the first problem. */
  const together = (parts: readonly SetSolving[]): SetSolving => {
    const sets: Node[] = [];
    const where: Condition[] = [];
    for (const part of parts) {
      if (part.problem) return part;
      sets.push(part.set);
      where.push(...part.where);
    }
    return { set: unionOf(sets), where: tidyConditions(where) };
  };
  /**
   * Solves `u = value`, with `value` holding `k`, over the integers. What
   * solving needs of `k` goes in each set-builder's conditions.
   */
  const family = (u: Node, value: Node): SetSolving => {
    const inner = solveFor(eq(u, value), v);
    if (inner.problem) return { problem: inner.problem, where: [] };
    const sets = inner.solutions.map((s) =>
      setBuilder(s, [[k, constants.integers]], inner.where.filter(hasK)),
    );
    return {
      set: unionOf(sets),
      where: inner.where.filter((c) => !hasK(c)),
    };
  };
  const families = (u: Node, values: readonly Node[]): SetSolving =>
    together(values.map((value) => family(u, value)));
  const pi = constants.pi;
  const kPi = multiply(k, pi);
  const twoKPi = multiply(2, k, pi);

  if (left.kind === "call" && left.function.kind === "constant") {
    const [u] = left.args;
    if (!u || left.args.length !== 1) return unsolved;
    const c = right;
    const n = integerOf(c);
    switch (left.function.name) {
      case "sin":
        if (n === 0n) return family(u, kPi);
        if (n === 1n) return family(u, add(divide(pi, 2), twoKPi));
        if (n === -1n) return family(u, add(negate(divide(pi, 2)), twoKPi));
        return families(u, [
          add(call(constants.arcsin, c), twoKPi),
          add(subtract(pi, call(constants.arcsin, c)), twoKPi),
        ]);
      case "cos":
        if (n === 0n) return family(u, add(divide(pi, 2), kPi));
        if (n === 1n) return family(u, twoKPi);
        if (n === -1n) return family(u, add(pi, twoKPi));
        return families(u, [
          add(call(constants.arccos, c), twoKPi),
          add(negate(call(constants.arccos, c)), twoKPi),
        ]);
      case "tan":
        if (n === 0n) return family(u, kPi);
        return family(u, add(call(constants.arctan, c), kPi));
    }
    return unsolved;
  }
  if (left.kind === "apply" && integerOf(right) === 0n) {
    const [a, b] = left.args;
    switch (left.operator) {
      case "abs":
      case "sign":
        return solveAll(eq(a!, 0), v);
      case "divide":
        // Where the denominator is 0 is left out with the domain.
        return solveAll(eq(a!, 0), v);
      case "root":
      case "power": {
        // ⁿ√u is u^(1/n), so both are 0 where u is when the index or exponent
        // is positive. They're never 0 when it's zero or negative, nor with
        // the variable in it, which needs a positive base.
        const value = exactlyKnown(b!, {});
        const sign = value && E.signOf(value);
        if (sign === 1) return solveAll(eq(a!, 0), v);
        return has(b!) || sign !== undefined
          ? { set: emptySet(), where: [] }
          : unsolved;
      }
      case "multiply":
        return together(
          left.args.filter(has).map((f) => solveAll(eq(f, 0), v)),
        );
    }
  }
  return unsolved;
}
/**
 * A `SetElement` is one number from a set, given both as a JavaScript number
 * and in exact form. You get these from {@link elementsBetween}.
 */
export interface SetElement {
  /**
   * The number as an ordinary JavaScript number, such as `1.5707963267948966`.
   * Use it for calculating or for placing a point on a graph.
   */
  readonly at: number;
  /**
   * The same number in exact form, as a struct, such as `π/2`. Use it for
   * display. If it has no exact value that {@link evaluateExact} can write,
   * it's an expression with its arithmetic done as far as possible.
   */
  readonly exact: Node;
}

/**
 * Elements already written exactly, so a graph listing the same set frame
 * after frame writes each once: a finite set's by element, and a
 * set-builder's by scope, set-builder and integer.
 */
const writtenElements = new WeakMap<Node, Node>();
const writtenFamilies = new WeakMap<Scope, WeakMap<Node, Map<number, Node>>>();

/** A finite set's element in its one exact spelling, as `exactly` gives it. */
function writtenElement(element: Node): Node {
  let written = writtenElements.get(element);
  if (!written) writtenElements.set(element, (written = exactly(element)));
  return written;
}

/** A set-builder's element at the integer `k`, exactly. */
function familyElement(set: SetBuilder, k: number, scope: Scope): Node {
  let sets = writtenFamilies.get(scope);
  if (!sets) writtenFamilies.set(scope, (sets = new WeakMap()));
  let byK = sets.get(set);
  if (!byK) sets.set(set, (byK = new Map()));
  let written = byK.get(k);
  if (!written) {
    const element = substitute(
      set.element,
      set.bindings[0]!.variable,
      integer(k),
    );
    written = exactlyWritten(element, scope) ?? tidied(element);
    byK.set(k, written);
  }
  return written;
}

/**
 * Lists the numbers in a set that fall within a range, from smallest to
 * largest.
 *
 * It's made for the sets {@link solveSet} returns. The solutions of `cos x = 0`
 * go on forever, as `{π/2 + kπ | k ∈ ℤ}` (`π/2 + kπ` for every whole number
 * `k`). This tells you which of them are between, say, `−4` and `4`.
 *
 * It works on finite sets, on rules like the one above whose numbers are evenly
 * spaced, and on several of these joined together. Each number is listed once,
 * and any that aren't real, such as `arcsin 2`, are left out.
 *
 * It returns `undefined` when it can't list them:
 *
 * - when the numbers aren't evenly spaced, as in `{±√(kπ) | k ∈ ℤ}`
 * - when the set has whole intervals in it, as the solutions of an inequality
 *   do
 * - when there are more than `limit` numbers in the range
 *
 * @param set - The set, usually `set` from the result of `solveSet`.
 * @param scope - The values of any other letters in the set, such as
 *   `{ a: 2 }`. Pass `{}` if there are none.
 * @param from - The start of the range, which is included.
 * @param to - The end of the range, which is included.
 * @param limit - The most numbers to list. Defaults to 4096.
 *
 * @example
 * ```ts
 * import { elementsBetween, solveSet } from "@bamboo-math/compute";
 * import { call, constants, eq } from "@bamboo-math/structs";
 *
 * // cos x = 0
 * const { set } = solveSet(eq(call(constants.cos, "x"), 0), "x");
 * if (set) elementsBetween(set, {}, -4, 4);
 * // → [{ at: −1.57…, exact: −π/2 }, { at: 1.57…, exact: π/2 }]
 * ```
 */
export function elementsBetween(
  set: Node,
  scope: Scope,
  from: number,
  to: number,
  limit = 4096,
): SetElement[] | undefined {
  const found: SetElement[] = [];
  const collect = (s: Node): boolean => {
    switch (s.kind) {
      case "finiteSet":
        for (const element of s.elements) {
          const at = evaluateFloat(element, scope);
          if (Number.isFinite(at) && at >= from && at <= to) {
            found.push({ at, exact: writtenElement(element) });
          }
        }
        return found.length <= limit;
      case "apply":
        return s.operator === "union" && s.args.every(collect);
      case "setBuilder": {
        const [binding] = s.bindings;
        const integers =
          binding?.domain?.kind === "constant" &&
          binding.domain.name === "integers";
        if (s.bindings.length !== 1 || !integers) return false;
        const kKey = symbolKey(binding.variable);
        const at = compileFloat(s.element, scope, kKey);
        const [x0, x1, x2] = [at(0), at(1), at(2)];
        if ([x0, x1, x2].some(Number.isNaN)) return true;
        const step = x1 - x0;
        const even =
          Math.abs(x2 - x1 - step) <= 1e-9 * Math.max(1, Math.abs(step));
        if (!even || step === 0 || !Number.isFinite(step)) return false;
        const [a, b] = [(from - x0) / step, (to - x0) / step];
        const [first, last] = [
          Math.ceil(Math.min(a, b)),
          Math.floor(Math.max(a, b)),
        ];
        if (last - first + 1 + found.length > limit) return false;
        for (let k = first; k <= last; k++) {
          const value = at(k);
          if (value < from || value > to) continue;
          const kScope = { ...scope, [kKey]: k };
          if (s.conditions.some((c) => holds(c, kScope) === false)) continue;
          found.push({ at: value, exact: familyElement(s, k, scope) });
        }
        return true;
      }
      default:
        return false;
    }
  };
  if (!collect(set)) return undefined;
  // A union can give one element twice, as x sin x = 0 does 0.
  const sorted = found.sort((a, b) => a.at - b.at);
  return sorted.filter(
    (e, i) =>
      i === 0 ||
      Math.abs(e.at - sorted[i - 1]!.at) > 1e-12 * Math.max(1, Math.abs(e.at)),
  );
}
