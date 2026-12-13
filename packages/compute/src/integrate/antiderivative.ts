import {
  abs,
  call,
  children,
  constants,
  equals,
  freeSymbols,
  integer,
  keyOf,
  sqrt,
  substitute,
  symbol,
  symbolKey,
  type Call,
  type Node,
  type SymbolNode,
} from "@math-libraries/structs";
import {
  isNumber,
  one,
  over,
  pow,
  scaledBy,
  sum,
  times,
  zero,
} from "../building.js";
import { cancel } from "../cancel.js";
import { differentiate } from "../differentiate.js";
import { expand } from "../expand.js";
import { compileFloat } from "../float.js";
import { tidied } from "../likeTerms.js";
import { negated } from "../output.js";
import { isApply, isRational, termsOf } from "../polynomial.js";
import * as Q from "../q.js";
import { rewriteBottomUp } from "../walk.js";
import { presented, quotientOf } from "./present.js";
import {
  degree,
  divmod,
  factorPoly,
  mul,
  polyNode,
  polyOf,
  powPoly,
  scale,
  solveLinear,
  type Poly,
} from "./univariate.js";

// Finding an antiderivative by the methods of a calculus course: linearity,
// a table of known integrals with a linear inner argument, partial fractions,
// powers of trig functions, e^(ax) times sin or cos, integration by parts,
// substitution, and multiplying out. Each method proposes an antiderivative
// and it's kept only if its derivative agrees with the integrand at sample
// points, so a method that guesses wrong costs time, never a wrong answer.

/** How deep methods may call each other, as parts within substitution. */
const maxDepth = 10;
/** How many candidates for substitution are tried at each step. */
const maxSubstitutions = 12;

/** A search for antiderivatives in one variable. */
interface Search {
  readonly x: SymbolNode;
  readonly memo: Map<string, Node | null>;
  steps: number;
}

/**
 * An antiderivative of `f` in `x`, tidied, or nothing when the methods here
 * find none. Definitions must already be written out.
 */
export function antiderivative(f: Node, x: SymbolNode): Node | undefined {
  // Evaluating an integral at many points, as a graph of ∫₀ˣ does, asks
  // for the same antiderivative each time.
  const key = `${keyOf(x)} ${keyOf(f)}`;
  if (searched.has(key)) return searched.get(key) ?? undefined;
  const search: Search = { x, memo: new Map(), steps: 0 };
  const F = find(search, tidied(f), 0);
  const result = F && presented(tidied(F));
  if (searched.size >= maxRemembered) {
    searched.delete(searched.keys().next().value!);
  }
  searched.set(key, result ?? null);
  return result;
}

/** Antiderivatives already searched for, by variable and integrand. */
const searched = new Map<string, Node | null>();
/** How many searches are remembered, the oldest forgotten first. */
const maxRemembered = 200;

/** Whether `n` depends on the search's variable. */
const hasIn = (x: SymbolNode, n: Node) =>
  freeSymbols(n).some((s) => equals(s, x));

/** `ln|u|`. */
const lnAbs = (u: Node): Node => call.bare(constants.ln, abs(u));

/** `fn(arg)`, written as `like` was, with or without parentheses. */
const callLike = (like: Call | undefined, fn: Node, arg: Node): Node =>
  like?.style?.parentheses === false || like === undefined
    ? call.bare(fn, arg)
    : call(fn, arg);

/** √q for a rational q ≥ 0, with square factors taken out: √12 is 2√3. */
function sqrtOf(q: Q.Q): Node {
  const exact = Q.root(q, 2);
  if (exact) return Q.toRational(exact);
  // √(n/d) = √(nd)/d, then the largest square out of nd.
  let rest = q.n * q.d;
  let outside = 1n;
  for (let k = 2n; k * k <= rest; k++) {
    while (rest % (k * k) === 0n) {
      rest /= k * k;
      outside *= k;
    }
  }
  return times(Q.toRational(Q.q(outside, q.d)), sqrt(integer(rest)));
}

/** The factors `f` multiplies and divides by, with its sign. */
interface Split {
  readonly negative: boolean;
  readonly num: Node[];
  readonly den: Node[];
}

/** `f` read as a product: what it multiplies, and what it divides by. */
function split(f: Node): Split {
  let negative = false;
  const num: Node[] = [];
  const den: Node[] = [];
  const walk = (n: Node, below: boolean) => {
    if (isApply(n, "negate")) {
      negative = !negative;
      walk(n.args[0]!, below);
    } else if (isApply(n, "multiply")) {
      n.args.forEach((a) => walk(a, below));
    } else if (isApply(n, "divide")) {
      walk(n.args[0]!, below);
      walk(n.args[1]!, !below);
    } else if (isRational(n) && Q.isNegative(Q.qOf(n))) {
      negative = !negative;
      walk(Q.toRational(Q.neg(Q.qOf(n))), below);
    } else if (isNumber(n, 1n)) {
      // Nothing to multiply by.
    } else if (
      isApply(n, "power") &&
      isRational(n.args[1]!) &&
      Q.isNegative(Q.qOf(n.args[1]))
    ) {
      const e = Q.neg(Q.qOf(n.args[1]));
      walk(Q.isOne(e) ? n.args[0]! : pow(n.args[0]!, Q.toRational(e)), !below);
    } else (below ? den : num).push(n);
  };
  walk(f, false);
  return { negative, num, den };
}

/** `num` over `den`, as products. */
const joined = (num: readonly Node[], den: readonly Node[]) =>
  den.length === 0 ? times(...num) : over(times(...num), times(...den));

/**
 * Whether `F′` agrees with `f` at sample points where both have values: at
 * least three of them, and nowhere they differ. Other symbols get fixed
 * values.
 */
function verifies(F: Node, f: Node, x: SymbolNode): boolean {
  let slope: Node;
  try {
    slope = differentiate(F, x);
  } catch {
    return false;
  }
  const scope: Record<string, number> = {};
  [...freeSymbols(f), ...freeSymbols(F)]
    .filter((s) => !equals(s, x))
    .forEach((s, i) => (scope[symbolKey(s)] = 0.61 + 0.37 * i));
  const name = symbolKey(x);
  const want = compileFloat(f, scope, name);
  const got = compileFloat(slope, scope, name);
  let checked = 0;
  for (const p of samplePoints) {
    const [a, b] = [want(p), got(p)];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a))) return false;
    checked++;
  }
  return checked >= 3;
}

const samplePoints = [
  -3.7, -2.6, -1.3, -0.55, -0.35, -0.2, -0.1, 0.05, 0.15, 0.25, 0.4, 0.7, 1.15,
  1.9, 2.6, 3.4, 4.7,
];

/** An antiderivative of `f`, or nothing, with the methods tried in order. */
function find(search: Search, f: Node, depth: number): Node | undefined {
  if (depth > maxDepth || search.steps++ > 4000) return undefined;
  const key = keyOf(f);
  const known = search.memo.get(key);
  if (known !== undefined) return known ?? undefined;
  // Mark it as in progress, so a method that comes back to it stops.
  search.memo.set(key, null);
  const found = findAnew(search, f, depth);
  search.memo.set(key, found ?? null);
  return found;
}

function findAnew(search: Search, f: Node, depth: number): Node | undefined {
  const { x } = search;
  const has = (n: Node) => hasIn(x, n);
  if (!has(f)) return times(f, x);
  if (equals(f, x)) return over(pow(x, integer(2)), integer(2));
  if (isApply(f, "add")) {
    // Linearity: term by term.
    const parts: Node[] = [];
    for (const term of termsOf(f)) {
      const F = find(search, term.node, depth);
      if (F === undefined) return undefined;
      parts.push(term.negative ? negated(F) : F);
    }
    return sum(...parts);
  }
  const { negative, num, den } = split(f);
  const fixed = [...num, ...den].some((n) => !has(n));
  if (negative || fixed) {
    // Constant factors come out.
    const c = joined(
      num.filter((n) => !has(n)),
      den.filter((n) => !has(n)),
    );
    const rest = joined(num.filter(has), den.filter(has));
    const F = find(search, rest, depth);
    if (F === undefined) return undefined;
    const scaled = times(c, F);
    return negative ? negated(scaled) : scaled;
  }
  const methods = [
    table,
    rationalFunction,
    trigPowers,
    expTimesTrig,
    byParts,
    bySubstitution,
    multipliedOut,
  ];
  for (const method of methods) {
    let F: Node | undefined;
    try {
      F = method(search, f, { num, den }, depth);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      F = undefined;
    }
    if (F !== undefined && verifies(F, f, x)) return F;
  }
  return undefined;
}

type Method = (
  search: Search,
  f: Node,
  factors: { num: readonly Node[]; den: readonly Node[] },
  depth: number,
) => Node | undefined;

/** `u` as `a·x + b` with `a` and `b` free of `x` and `a` not zero. */
function linearIn(x: SymbolNode, u: Node): { a: Node; b: Node } | undefined {
  if (!hasIn(x, u)) return undefined;
  let slope: Node;
  try {
    slope = tidied(differentiate(u, x));
  } catch {
    return undefined;
  }
  if (hasIn(x, slope) || isNumber(slope, 0n)) return undefined;
  return { a: slope, b: tidied(substitute(u, x, 0)) };
}

/** The table's name for `n` when it's a call of a known function on one argument. */
function knownCall(
  n: Node,
): { name: string; arg: Node; call: Call } | undefined {
  if (n.kind !== "call" || n.function.kind !== "constant") return undefined;
  if (n.args.length !== 1) return undefined;
  return { name: n.function.name, arg: n.args[0]!, call: n };
}

// The table.

const table: Method = (search, _f, { num, den }) => {
  const { x } = search;
  if (num.length === 1 && den.length === 0) return single(x, num[0]!);
  if (num.length === 0 && den.length === 1) return reciprocal(x, den[0]!);
  if (num.length === 2 && den.length === 0) {
    return pair(x, num[0]!, num[1]!) ?? pair(x, num[1]!, num[0]!);
  }
  return undefined;
};

/** The integral of `u^n`, for `u` linear and `n` free of `x`. */
function powerRule(x: SymbolNode, u: Node, n: Node): Node | undefined {
  const lin = linearIn(x, u);
  if (!lin || hasIn(x, n)) return undefined;
  // n + 1 tidied, as n may be written −1 or −(1).
  const up = tidied(sum(n, one()));
  if (isNumber(up, 0n)) return over(lnAbs(u), lin.a);
  return over(pow(u, up), times(up, lin.a));
}

/** The integral of one factor, from the table. */
function single(x: SymbolNode, g: Node): Node | undefined {
  if (isApply(g, "power")) {
    const [base, exponent] = g.args as [Node, Node];
    if (!hasIn(x, exponent)) {
      const square = sqrtOfQuadratic(x, base, exponent);
      if (square) return square;
      const known = knownCall(base);
      if (known && isNumber(exponent, 2n)) {
        const lin = linearIn(x, known.arg);
        if (lin && known.name === "sec") {
          return over(callLike(known.call, constants.tan, known.arg), lin.a);
        }
        if (lin && known.name === "csc") {
          return negated(
            over(callLike(known.call, constants.cot, known.arg), lin.a),
          );
        }
      }
      return powerRule(x, base, exponent);
    }
    if (!hasIn(x, base)) {
      // An exponential: e^u, or b^u = e^(u ln b).
      const lin = linearIn(x, exponent);
      if (!lin) return undefined;
      const isE = base.kind === "constant" && base.name === "e";
      return over(g, isE ? lin.a : times(lin.a, call(constants.ln, base)));
    }
    return undefined;
  }
  if (isApply(g, "root")) {
    const [radicand, index] = g.args as [Node, Node];
    if (hasIn(x, index)) return undefined;
    const exponent = tidied(over(one(), index));
    return (
      sqrtOfQuadratic(x, radicand, exponent) ?? powerRule(x, radicand, exponent)
    );
  }
  const known = knownCall(g);
  if (!known) return undefined;
  const lin = linearIn(x, known.arg);
  if (!lin) return undefined;
  const u = known.arg;
  const like = (fn: Node) => callLike(known.call, fn, u);
  const c = constants;
  let F: Node | undefined;
  switch (known.name) {
    case "sin":
      F = negated(like(c.cos));
      break;
    case "cos":
      F = like(c.sin);
      break;
    case "tan":
      F = negated(lnAbs(like(c.cos)));
      break;
    case "cot":
      F = lnAbs(like(c.sin));
      break;
    case "sec":
      F = lnAbs(sum(like(c.sec), like(c.tan)));
      break;
    case "csc":
      F = negated(lnAbs(sum(like(c.csc), like(c.cot))));
      break;
    case "sinh":
      F = like(c.cosh);
      break;
    case "cosh":
      F = like(c.sinh);
      break;
    case "tanh":
      F = call.bare(c.ln, like(c.cosh));
      break;
    case "exp":
      F = g;
      break;
    case "ln":
      F = sum(times(u, g), negated(u));
      break;
    case "arctan":
      F = sum(
        times(u, g),
        negated(
          over(call.bare(c.ln, sum(one(), pow(u, integer(2)))), integer(2)),
        ),
      );
      break;
    case "arcsin":
      F = sum(times(u, g), sqrt(sum(one(), negated(pow(u, integer(2))))));
      break;
    case "arccos":
      F = sum(
        times(u, g),
        negated(sqrt(sum(one(), negated(pow(u, integer(2)))))),
      );
      break;
  }
  return F && over(F, lin.a);
}

/** The integral of `1/g`, from the table. */
function reciprocal(x: SymbolNode, g: Node): Node | undefined {
  if (linearIn(x, g)) return powerRule(x, g, integer(-1));
  if (isApply(g, "power") && !hasIn(x, g.args[1]!)) {
    return single(x, pow(g.args[0]!, tidied(negated(g.args[1]!))));
  }
  if (isApply(g, "root") && !hasIn(x, g.args[1]!)) {
    const exponent = tidied(negated(over(one(), g.args[1]!)));
    return single(x, pow(g.args[0]!, exponent));
  }
  const known = knownCall(g);
  const flip: Record<string, Node> = {
    sin: constants.csc,
    cos: constants.sec,
    tan: constants.cot,
    csc: constants.sin,
    sec: constants.cos,
    cot: constants.tan,
  };
  if (known && flip[known.name]) {
    return single(x, callLike(known.call, flip[known.name]!, known.arg));
  }
  return undefined;
}

/** The integral of a product of two factors, from the table. */
function pair(x: SymbolNode, a: Node, b: Node): Node | undefined {
  const [p, q] = [knownCall(a), knownCall(b)];
  if (!p || !q || keyOf(p.arg) !== keyOf(q.arg)) return undefined;
  const lin = linearIn(x, p.arg);
  if (!lin) return undefined;
  if (p.name === "sec" && q.name === "tan") return over(a, lin.a);
  if (p.name === "csc" && q.name === "cot") return negated(over(a, lin.a));
  return undefined;
}

/**
 * The integral of `(c ± k x²)^(±1/2)`: √(c − kx²) and its reciprocal give
 * arcsin, and √(kx² + c) and its reciprocal a logarithm.
 */
function sqrtOfQuadratic(
  x: SymbolNode,
  base: Node,
  exponent: Node,
): Node | undefined {
  const half = isNumber(exponent, 0n)
    ? undefined
    : isRational(exponent) && Q.qOf(exponent);
  if (!half || half.d !== 2n || (half.n !== 1n && half.n !== -1n)) return;
  const p = polyOf(base, x);
  if (!p || degree(p) !== 2 || !Q.isZero(p[1]!)) return undefined;
  const [c, , k] = p as [Q.Q, Q.Q, Q.Q];
  const root = sqrt(base);
  if (Q.isNegative(k) && !Q.isNegative(c) && !Q.isZero(c)) {
    // √(c − kx²): arcsin(√k x/√c).
    const kk = Q.neg(k);
    const angle = call.bare(
      constants.arcsin,
      over(times(sqrtOf(kk), x), sqrtOf(c)),
    );
    if (half.n === -1n) return over(angle, sqrtOf(kk));
    return sum(
      over(times(x, root), integer(2)),
      over(times(Q.toRational(c), angle), times(integer(2), sqrtOf(kk))),
    );
  }
  if (!Q.isNegative(k) && !Q.isZero(c)) {
    // √(kx² + c): ln|√k x + √(kx² + c)|.
    const log = lnAbs(sum(times(sqrtOf(k), x), root));
    if (half.n === -1n) return over(log, sqrtOf(k));
    return sum(
      over(times(x, root), integer(2)),
      over(times(Q.toRational(c), log), times(integer(2), sqrtOf(k))),
    );
  }
  return undefined;
}

// Partial fractions.

/** The antiderivative of a polynomial, as one. */
const polyIntegral = (p: Poly): Poly => [
  Q.ZERO,
  ...p.map((c, k) => Q.div(c, Q.q(BigInt(k + 1)))),
];

/**
 * The integral of a polynomial over a polynomial, both with rational
 * coefficients: the polynomial part from dividing, then partial fractions
 * over the denominator's linear and quadratic factors.
 */
const rationalFunction: Method = (search, _f, { num, den }) => {
  const { x } = search;
  const top = polyOf(times(...num), x);
  const bottom = polyOf(times(...den), x);
  if (!top || !bottom || bottom.length === 0) return undefined;
  if (degree(bottom) === 0) {
    return polyNode(polyIntegral(scale(top, Q.div(Q.ONE, bottom[0]!))), x);
  }
  // A polynomial on its own is a sum, a power or x, which the table and
  // linearity already take; a quotient needs a denominator with x in it.
  const [quotient, remainder] = divmod(top, bottom);
  const factored = factorPoly(bottom);
  if (!factored) return undefined;
  const { constant, factors } = factored;
  // The denominator over its constant, and the remainder over it too.
  const monic = factors.reduce<Poly>(
    (p, { factor, multiplicity }) => mul(p, powPoly(factor, multiplicity)),
    [Q.ONE],
  );
  const target = scale(remainder, Q.div(Q.ONE, constant));
  // One unknown for each power of each linear factor, and two, B x + C, for
  // each power of each quadratic one.
  const basis: { poly: Poly; term: (a: Q.Q) => Node | undefined }[] = [];
  for (const { factor, multiplicity } of factors) {
    const node = polyNode(factor, x);
    for (let i = 1; i <= multiplicity; i++) {
      const [rest] = divmod(monic, powPoly(factor, i));
      if (degree(factor) === 1) {
        basis.push({ poly: rest, term: (a) => linearTerm(a, node, i) });
      } else {
        basis.push({ poly: mul(rest, [Q.ZERO, Q.ONE]), term: () => undefined });
        basis.push({ poly: rest, term: () => undefined });
      }
    }
  }
  const size = degree(monic);
  if (basis.length !== size) return undefined;
  const rows = Array.from({ length: size }, (_, row) =>
    basis.map((b) => b.poly[row] ?? Q.ZERO),
  );
  const rhs = Array.from({ length: size }, (_, row) => target[row] ?? Q.ZERO);
  const solved = solveLinear(rows, rhs);
  if (!solved) return undefined;
  const terms: Node[] = [];
  if (quotient.length > 0) terms.push(polyNode(polyIntegral(quotient), x));
  let next = 0;
  for (const { factor, multiplicity } of factors) {
    for (let i = 1; i <= multiplicity; i++) {
      if (degree(factor) === 1) {
        const t = basis[next]!.term(solved[next]!);
        if (t === undefined) return undefined;
        terms.push(t);
        next++;
      } else {
        if (i !== 1) return undefined;
        const t = quadraticTerm(x, factor, solved[next]!, solved[next + 1]!);
        terms.push(t);
        next += 2;
      }
    }
  }
  return terms.length === 0 ? zero() : sum(...terms);
};

/** The integral of `a/(x − r)^i`, with `node` the factor `x − r`. */
function linearTerm(a: Q.Q, node: Node, i: number): Node {
  if (i === 1) return scaledBy(a, lnAbs(node));
  // a/(x − r)^i integrates to −a / ((i − 1)(x − r)^(i − 1)).
  const c = Q.div(Q.neg(a), Q.q(BigInt(i - 1)));
  const power = pow(node, integer(i - 1));
  return over(Q.toRational(Q.q(c.n)), times(Q.toRational(Q.q(c.d)), power));
}

/**
 * The integral of `(B x + C)/(x² + px + s)`, for a monic quadratic with no
 * rational roots: a logarithm for the part that's a multiple of its
 * derivative, and arctan, or a logarithm when its roots are real, for the
 * rest.
 */
function quadraticTerm(x: SymbolNode, q: Poly, B: Q.Q, C: Q.Q): Node {
  const [s, p] = q as [Q.Q, Q.Q];
  const node = polyNode(q, x);
  const disc = Q.sub(Q.mul(p, p), Q.mul(Q.q(4n), s));
  // B x + C = (B/2)(2x + p) + (C − Bp/2).
  const half = Q.div(B, Q.q(2n));
  const rest = Q.sub(C, Q.mul(half, p));
  const terms: Node[] = [];
  if (!Q.isZero(half)) {
    const log = Q.isNegative(disc)
      ? call.bare(constants.ln, node)
      : lnAbs(node);
    terms.push(scaledBy(half, log));
  }
  if (!Q.isZero(rest)) {
    const inner = polyNode([p, Q.q(2n)], x);
    if (Q.isNegative(disc)) {
      // 2/√(−Δ) · arctan((2x + p)/√(−Δ)).
      const w = sqrtOf(Q.neg(disc));
      const angle = call.bare(constants.arctan, over(inner, w));
      terms.push(over(times(Q.toRational(Q.mul(rest, Q.q(2n))), angle), w));
    } else {
      // 1/√Δ · ln|(2x + p − √Δ)/(2x + p + √Δ)|.
      const w = sqrtOf(disc);
      const log = lnAbs(over(sum(inner, negated(w)), sum(inner, w)));
      terms.push(over(times(Q.toRational(rest), log), w));
    }
  }
  return terms.length === 0 ? zero() : sum(...terms);
}

// Powers of trig functions.

/** A fresh variable for substitutions, which no integrand has in it. */
const w = symbol("w", "∫");

/**
 * `(1/a) · ∫ P(w) dw` with `w` put back as `back`: the end of a
 * substitution whose integrand is the polynomial `P`.
 */
function polySubstitution(P: Poly, back: Node, a: Node): Node {
  return over(substitute(polyNode(polyIntegral(P), w), w, back), a);
}

/** `fn(u)^k` read as the function's name, its argument and its power. */
function trigPower(
  n: Node,
): { name: string; arg: Node; call: Call; k: number } | undefined {
  let base = n;
  let k = 1;
  if (isApply(n, "power")) {
    const e = n.args[1]!;
    if (!isRational(e) || !Q.isInteger(Q.qOf(e))) return undefined;
    k = Number(Q.qOf(e).n);
    if (k < 1) return undefined;
    base = n.args[0]!;
  }
  const known = knownCall(base);
  return known && { ...known, k };
}

/**
 * The integral of `sinᵐ u cosⁿ u` or `tanᵐ u secⁿ u`, for one linear `u`:
 * an odd power gives a substitution, even powers of sine and cosine are
 * halved into cosines of 2u, and powers of tan or sec alone are reduced.
 */
const trigPowers: Method = (search, _f, { num, den }, depth) => {
  const { x } = search;
  if (den.length > 0 || num.length === 0) return undefined;
  const powers = num.map(trigPower);
  if (powers.some((p) => p === undefined)) return undefined;
  const all = powers as NonNullable<(typeof powers)[number]>[];
  const u = all[0]!.arg;
  if (all.some((p) => keyOf(p.arg) !== keyOf(u))) return undefined;
  const lin = linearIn(x, u);
  if (!lin) return undefined;
  const count: Record<string, number> = {};
  for (const p of all) count[p.name] = (count[p.name] ?? 0) + p.k;
  const names = Object.keys(count);
  const like = (fn: Node) => callLike(all[0]!.call, fn, u);
  const c = constants;

  if (names.every((n) => n === "sin" || n === "cos")) {
    const m = count.sin ?? 0;
    const n = count.cos ?? 0;
    if (m + n < 2) return undefined;
    // (1 − w²)^k, as a polynomial in w.
    const unit = (k: number, sign: bigint) =>
      powPoly([Q.ONE, Q.ZERO, Q.q(sign)], k);
    const wPower = (k: number) => [...Array<Q.Q>(k).fill(Q.ZERO), Q.ONE];
    if (m % 2 === 1) {
      // w = cos u, dw = −a sin u dx.
      const P = mul(unit((m - 1) / 2, -1n), wPower(n));
      return negated(polySubstitution(P, like(c.cos), lin.a));
    }
    if (n % 2 === 1) {
      // w = sin u, dw = a cos u dx.
      const P = mul(unit((n - 1) / 2, -1n), wPower(m));
      return polySubstitution(P, like(c.sin), lin.a);
    }
    // sin² u = (1 − cos 2u)/2 and cos² u = (1 + cos 2u)/2.
    const double = callLike(all[0]!.call, c.cos, tidied(times(integer(2), u)));
    const halves = times(
      pow(over(sum(one(), negated(double)), integer(2)), integer(m / 2)),
      pow(over(sum(one(), double), integer(2)), integer(n / 2)),
    );
    return find(search, tidied(expand(halves)), depth + 1);
  }

  if (names.every((n) => n === "tan" || n === "sec")) {
    const m = count.tan ?? 0;
    const n = count.sec ?? 0;
    const wPower = (k: number) => [...Array<Q.Q>(k).fill(Q.ZERO), Q.ONE];
    if (n >= 2 && n % 2 === 0) {
      // w = tan u, sec² u = 1 + w².
      const P = mul(wPower(m), powPoly([Q.ONE, Q.ZERO, Q.ONE], (n - 2) / 2));
      return polySubstitution(P, like(c.tan), lin.a);
    }
    if (m % 2 === 1 && n >= 1) {
      // w = sec u, tan² u = w² − 1.
      const P = mul(
        powPoly([Q.q(-1n), Q.ZERO, Q.ONE], (m - 1) / 2),
        wPower(n - 1),
      );
      return polySubstitution(P, like(c.sec), lin.a);
    }
    if (n === 0 && m >= 2) {
      // ∫ tanᵐ = tanᵐ⁻¹/((m − 1)a) − ∫ tanᵐ⁻².
      const rest = find(
        search,
        m === 2 ? one() : pow(like(c.tan), integer(m - 2)),
        depth + 1,
      );
      if (rest === undefined) return undefined;
      return sum(
        over(pow(like(c.tan), integer(m - 1)), times(integer(m - 1), lin.a)),
        negated(rest),
      );
    }
    if (m === 0 && n >= 3) {
      // ∫ secⁿ = secⁿ⁻² tan/((n − 1)a) + (n − 2)/(n − 1) ∫ secⁿ⁻².
      const lower = n === 3 ? like(c.sec) : pow(like(c.sec), integer(n - 2));
      const rest = find(search, lower, depth + 1);
      if (rest === undefined) return undefined;
      return sum(
        over(
          times(
            n === 3 ? like(c.sec) : pow(like(c.sec), integer(n - 2)),
            like(c.tan),
          ),
          times(integer(n - 1), lin.a),
        ),
        scaledBy(Q.q(BigInt(n - 2), BigInt(n - 1)), rest),
      );
    }
    if (m >= 2 && m % 2 === 0 && n % 2 === 1) {
      // tan² u = sec² u − 1, multiplied out into powers of sec.
      const rewritten = times(
        pow(sum(pow(like(c.sec), integer(2)), integer(-1)), integer(m / 2)),
        pow(like(c.sec), integer(n)),
      );
      return find(search, tidied(expand(rewritten)), depth + 1);
    }
  }
  return undefined;
};

// e^(ax) times sin or cos.

/** The integral of `e^u sin v` or `e^u cos v`, for linear `u` and `v`. */
const expTimesTrig: Method = (search, _f, { num, den }) => {
  const { x } = search;
  if (num.length !== 2 || den.length > 0) return undefined;
  for (const [e, t] of [num, [...num].reverse()] as [Node, Node][]) {
    const exponent =
      isApply(e, "power") &&
      e.args[0]!.kind === "constant" &&
      e.args[0].name === "e"
        ? e.args[1]!
        : knownCall(e)?.name === "exp"
          ? knownCall(e)!.arg
          : undefined;
    const trig = knownCall(t);
    if (!exponent || !trig || (trig.name !== "sin" && trig.name !== "cos")) {
      continue;
    }
    const [p, q] = [linearIn(x, exponent), linearIn(x, trig.arg)];
    if (!p || !q) continue;
    const sin = callLike(trig.call, constants.sin, trig.arg);
    const cos = callLike(trig.call, constants.cos, trig.arg);
    const bottom = tidied(sum(pow(p.a, integer(2)), pow(q.a, integer(2))));
    const top =
      trig.name === "sin"
        ? sum(times(p.a, sin), negated(times(q.a, cos)))
        : sum(times(p.a, cos), times(q.a, sin));
    return over(times(e, top), bottom);
  }
  return undefined;
};

// Integration by parts.

/** How good a factor is to differentiate: logs, inverse trig, then algebra. */
function partsRank(x: SymbolNode, n: Node): number | undefined {
  const known = knownCall(n);
  if (known?.name === "ln" || known?.name === "log") return 0;
  if (known && ["arctan", "arcsin", "arccos"].includes(known.name)) return 1;
  const p = polyOf(n, x);
  if (p && degree(p) >= 1) return 2;
  return undefined;
}

/** ∫ u dv = u v − ∫ v du, differentiating a log, inverse trig or polynomial. */
const byParts: Method = (search, _f, { num, den }, depth) => {
  const { x } = search;
  if (den.length > 0 || num.length < 2) return undefined;
  let best: number | undefined;
  for (const [i, n] of num.entries()) {
    const rank = partsRank(x, n);
    if (rank === undefined) continue;
    if (best === undefined || rank < partsRank(x, num[best]!)!) best = i;
  }
  if (best === undefined) return undefined;
  const u = num[best]!;
  const dv = times(...num.filter((_, i) => i !== best));
  const V = find(search, dv, depth + 1);
  if (V === undefined) return undefined;
  const du = differentiate(u, x);
  const W = find(search, tidied(cancel(times(du, V))), depth + 1);
  if (W === undefined) return undefined;
  return sum(times(u, V), negated(W));
};

// Substitution.

/** Every part of `f` with `x` in it that a substitution could be for. */
function substitutionCandidates(x: SymbolNode, f: Node): Node[] {
  const found = new Map<string, Node>();
  const walk = (n: Node) => {
    for (const [child] of children(n)) walk(child);
    if (n === f || !hasIn(x, n) || equals(n, x) || linearIn(x, n)) return;
    if (n.kind !== "apply" && n.kind !== "call") return;
    const key = keyOf(n);
    if (!found.has(key)) found.set(key, n);
  };
  walk(f);
  // The largest first: the outermost function's inside.
  return [...found.values()]
    .sort((a, b) => size(b) - size(a))
    .slice(0, maxSubstitutions);
}

const size = (n: Node): number =>
  1 + children(n).reduce((total, [child]) => total + size(child), 0);

/** `n` with every part identical to `g` replaced by `t`. */
function replaced(n: Node, g: Node, t: Node): Node {
  const key = keyOf(g);
  return rewriteBottomUp(n, (m) => (keyOf(m) === key ? t : m));
}

/**
 * u-substitution: for a part `g` of the integrand, `f/g′` written in terms
 * of `g` alone is integrated in a new variable, and `g` put back.
 */
const bySubstitution: Method = (search, f, _factors, depth) => {
  const { x } = search;
  for (const g of substitutionCandidates(x, f)) {
    let dg: Node;
    try {
      dg = tidied(differentiate(g, x));
    } catch {
      continue;
    }
    if (isNumber(dg, 0n)) continue;
    const quotient = tidied(cancel(quotientOf(f, dg)));
    const inT = tidied(replaced(quotient, g, w));
    if (hasIn(x, inT)) continue;
    const sub: Search = { x: w, memo: new Map(), steps: search.steps };
    const F = find(sub, inT, depth + 1);
    search.steps = sub.steps;
    if (F !== undefined) return substitute(F, w, g);
  }
  return undefined;
};

// Multiplying out.

/** The integral of `f` multiplied out, when that changes it. */
const multipliedOut: Method = (search, f, _factors, depth) => {
  const out = tidied(expand(f));
  if (keyOf(out) === keyOf(f)) return undefined;
  return find(search, out, depth + 1);
};
