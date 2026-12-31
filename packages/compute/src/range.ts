import {
  freeSymbols,
  logBase,
  symbolKey,
  type Node,
} from "@bamboo-math/structs";
import { carriedOut } from "./differentiate.js";
import { evaluateFloat } from "./float.js";
import { inline } from "./inline.js";
import { powerExponent, rootExponent, type RealExponent } from "./realPower.js";
import type { Scope } from "./scope.js";

// Interval arithmetic: bounds on all the values an expression has between two
// values of its variable, and not only at the places it's sampled. The bounds
// can be too wide, since each part of the expression is bounded on its own, as
// if `x − x` were two different numbers. They're never too narrow, but for
// rounding.

/** Bounds on the values an expression has over an interval. */
export interface Range {
  /** No value is less. Over `high` if there are no values at all. */
  readonly low: number;
  /** No value is greater. */
  readonly high: number;
  /** Whether there's sure to be a value everywhere in the interval. */
  readonly whole: boolean;
}

const none: Range = { low: Infinity, high: -Infinity, whole: false };
const everything: Range = { low: -Infinity, high: Infinity, whole: false };
const isEmpty = ({ low, high }: Range) => !(low <= high);

/** A range whose ends may have overflowed, or have no value from ∞ − ∞. */
function range(low: number, high: number, whole: boolean): Range {
  return {
    low: Number.isNaN(low)
      ? -Infinity
      : low === Infinity
        ? Number.MAX_VALUE
        : low,
    high: Number.isNaN(high)
      ? Infinity
      : high === -Infinity
        ? -Number.MAX_VALUE
        : high,
    whole,
  };
}

/** The part of a range from `low` to `high`, for a function only defined there. */
function within(r: Range, low: number, high: number): Range {
  if (r.low >= low && r.high <= high) return r;
  const cut = { low: Math.max(r.low, low), high: Math.min(r.high, high) };
  return cut.low <= cut.high ? { ...cut, whole: false } : none;
}

const union = (a: Range, b: Range): Range =>
  isEmpty(a)
    ? { ...b, whole: false }
    : isEmpty(b)
      ? { ...a, whole: false }
      : {
          low: Math.min(a.low, b.low),
          high: Math.max(a.high, b.high),
          whole: a.whole && b.whole,
        };

const negated = ({ low, high, whole }: Range): Range => ({
  low: -high,
  high: -low,
  whole,
});

const sum = (a: Range, b: Range) =>
  range(a.low + b.low, a.high + b.high, a.whole && b.whole);

/** The bounds of `of` at every pair of ends, which it's furthest at. */
function corners(a: Range, b: Range, of: (x: number, y: number) => number) {
  let [low, high] = [Infinity, -Infinity];
  for (const x of [a.low, a.high]) {
    for (const y of [b.low, b.high]) {
      const value = of(x, y);
      if (Number.isNaN(value)) return { ...everything };
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  return range(low, high, a.whole && b.whole);
}

const product = (a: Range, b: Range) =>
  corners(a, b, (x, y) => (x === 0 || y === 0 ? 0 : x * y));

function inverse({ low, high, whole }: Range): Range {
  if (low > 0 || high < 0) return range(1 / high, 1 / low, whole);
  if (low === 0 && high === 0) return none;
  if (low === 0) return range(1 / high, Infinity, false);
  if (high === 0) return range(-Infinity, 1 / low, false);
  return everything;
}

/** An increasing function's range, for one defined from `from` to `to`. */
const increasing =
  (of: (x: number) => number, from = -Infinity, to = Infinity) =>
  (r: Range): Range => {
    const { low, high, whole } = within(r, from, to);
    return low <= high ? range(of(low), of(high), whole) : none;
  };

/** Whether any of `first + k · every` is in a range. */
const passes = ({ low, high }: Range, first: number, every: number) =>
  !(Math.ceil((low - first) / every) * every + first > high);

function cosine(r: Range): Range {
  const { low, high, whole } = r;
  // Past where a float can tell one wave from the next, it's all of them.
  if (!(high - low < 2 * Math.PI)) return { low: -1, high: 1, whole };
  const [a, b] = [Math.cos(low), Math.cos(high)];
  return {
    low: passes(r, Math.PI, 2 * Math.PI) ? -1 : Math.min(a, b),
    high: passes(r, 0, 2 * Math.PI) ? 1 : Math.max(a, b),
    whole,
  };
}

function sine(r: Range): Range {
  const { low, high, whole } = r;
  if (!(high - low < 2 * Math.PI)) return { low: -1, high: 1, whole };
  const [a, b] = [Math.sin(low), Math.sin(high)];
  return {
    low: passes(r, -Math.PI / 2, 2 * Math.PI) ? -1 : Math.min(a, b),
    high: passes(r, Math.PI / 2, 2 * Math.PI) ? 1 : Math.max(a, b),
    whole,
  };
}

/** A function with a pole every π, from `first`, that goes one way between. */
const poled =
  (of: (x: number) => number, first: number) =>
  (r: Range): Range => {
    if (!(r.high - r.low < Math.PI) || passes(r, first, Math.PI)) {
      return everything;
    }
    const [a, b] = [of(r.low), of(r.high)];
    return { low: Math.min(a, b), high: Math.max(a, b), whole: r.whole };
  };

function absolute(r: Range): Range {
  if (r.low >= 0) return r;
  if (r.high <= 0) return negated(r);
  return { low: 0, high: Math.max(-r.low, r.high), whole: r.whole };
}

const functions: Partial<Record<string, (r: Range) => Range>> = {
  sin: sine,
  cos: cosine,
  tan: poled(Math.tan, Math.PI / 2),
  cot: poled((x) => 1 / Math.tan(x), 0),
  sec: (r) => inverse(cosine(r)),
  csc: (r) => inverse(sine(r)),
  arcsin: increasing(Math.asin, -1, 1),
  arccos: (r) => {
    const { low, high, whole } = within(r, -1, 1);
    return low <= high ? range(Math.acos(high), Math.acos(low), whole) : none;
  },
  arctan: increasing(Math.atan),
  sinh: increasing(Math.sinh),
  cosh: (r) => increasing(Math.cosh)(absolute(r)),
  tanh: increasing(Math.tanh),
  sech: (r) => inverse(increasing(Math.cosh)(absolute(r))),
  csch: (r) => inverse(increasing(Math.sinh)(r)),
  coth: (r) => inverse(increasing(Math.tanh)(r)),
  ln: increasing(Math.log, 0),
  log: increasing(Math.log10, 0),
  exp: increasing(Math.exp),
};

/** A base to a power that doesn't change. */
function power(base: Range, { value, oddDenominator }: RealExponent): Range {
  if (Number.isNaN(value) || isEmpty(base)) return none;
  const ofPositive = (r: Range): Range => {
    if (isEmpty(r)) return none;
    const [a, b] = [r.low ** value, r.high ** value];
    // 0 to a negative power has no value.
    const whole = r.whole && !(value < 0 && r.low === 0);
    return range(Math.min(a, b), Math.max(a, b), whole);
  };
  if (base.low >= 0) return ofPositive(base);
  const positive = ofPositive(within(base, 0, Infinity));
  if (!oddDenominator) return { ...positive, whole: false };
  const mirrored = ofPositive(within(negated(base), 0, Infinity));
  const negative = oddDenominator.evenNumerator ? mirrored : negated(mirrored);
  if (base.high < 0) return { ...negative, whole: base.whole };
  return { ...union(positive, negative), whole: base.whole && value >= 0 };
}

type Compiled = (variable: Range) => Range;

/**
 * Prepares bounds on `node`'s values between any two values of `variable`, or
 * nothing if part of it can't be bounded, as a limit or an integral can't.
 */
export function compileRange(
  node: Node,
  scope: Scope,
  variable: string,
): ((from: number, to: number) => Range) | undefined {
  const compile = (part: Node): Compiled | undefined => {
    if (!freeSymbols(part).some((s) => symbolKey(s) === variable)) {
      const value = evaluateFloat(part, scope);
      const fixed = Number.isNaN(value)
        ? none
        : { low: value, high: value, whole: Number.isFinite(value) };
      return () => fixed;
    }
    if (part.kind === "symbol") return (v) => v;
    if (part.kind === "derivative") {
      const out = carriedOut(part, scope, [variable]);
      return out && out.kind !== "derivative" ? compile(out) : undefined;
    }
    if (part.kind !== "apply" && part.kind !== "call") return undefined;
    const args = part.args.map(compile);
    if (!args.every((arg) => arg !== undefined)) return undefined;
    /** With no values if any argument has none. */
    const of =
      (combine: (...ranges: Range[]) => Range): Compiled =>
      (v) => {
        const ranges = args.map((arg) => arg(v));
        return ranges.some(isEmpty) ? none : combine(...ranges);
      };
    if (part.kind === "call") {
      if (logBase(part) !== undefined) {
        const ln = functions.ln!;
        return of((x, base) => {
          const [a, b] = [ln(x!), ln(base!)];
          return isEmpty(a) || isEmpty(b) ? none : product(a, inverse(b));
        });
      }
      const fn = part.function;
      const found = fn.kind === "constant" ? functions[fn.name] : undefined;
      return found && args.length === 1 ? of((x) => found(x!)) : undefined;
    }
    switch (part.operator) {
      case "add":
        return of((...all) => all.reduce(sum));
      case "multiply":
        return of((...all) => all.reduce(product));
      case "divide":
        return of((a, b) => {
          const under = inverse(b!);
          return isEmpty(under) ? none : product(a!, under);
        });
      case "negate":
        return of((a) => negated(a!));
      case "abs":
        return of((a) => absolute(a!));
      case "sign":
        return of((a) => increasing(Math.sign)(a!));
      case "power":
      case "root": {
        const isRoot = part.operator === "root";
        const second = part.args[1]!;
        const value = evaluateFloat(second, scope);
        if (!Number.isNaN(value)) {
          const real = isRoot
            ? rootExponent(value)
            : powerExponent(second, scope, value);
          return of((a) => power(a!, real));
        }
        // With an exponent that varies, only a positive base has values that
        // aren't only dense.
        return of((a, b) => {
          const base = within(a!, 0, Infinity);
          const exponent = isRoot ? inverse(b!) : b!;
          if (isEmpty(base) || isEmpty(exponent)) return none;
          return corners(base, exponent, (x, y) => x ** y);
        });
      }
      default:
        return undefined;
    }
  };
  const written = inline(node, scope, [variable]) ?? node;
  const compiled = compile(written);
  return (
    compiled && ((from, to) => compiled({ low: from, high: to, whole: true }))
  );
}
