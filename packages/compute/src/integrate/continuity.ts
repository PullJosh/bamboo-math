import {
  freeSymbols,
  logBase,
  symbolKey,
  type Node,
} from "@bamboo-math/structs";
import {
  floatExponent,
  powerExponent,
  realPower,
  rootExponent,
} from "../realPower.js";
import type { Scope } from "../scope.js";

// A quick way to a limit at a break, where a function is continuous: a
// function built only from operations continuous on their domains has as
// its limit at a point of its domain its value there. The value is worked
// out in floating point, so it's trusted only when nothing in it is near
// where floats could hide a break: no divisor near 0, no tangent near a
// pole, no logarithm near 0, no 0⁰ and nothing huge.

/** How near 0 a divisor may come before a value isn't trusted. */
const nearZero = 1e-8;

/** How large a part may be before a value isn't trusted. */
const huge = 1e12;

/** Functions continuous on their domains, as floats work them out. */
const continuous: Readonly<
  Partial<Record<string, (t: number) => number | undefined>>
> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: (t) => (Math.abs(Math.cos(t)) < nearZero ? undefined : Math.tan(t)),
  sec: (t) => (Math.abs(Math.cos(t)) < nearZero ? undefined : 1 / Math.cos(t)),
  csc: (t) => (Math.abs(Math.sin(t)) < nearZero ? undefined : 1 / Math.sin(t)),
  cot: (t) => (Math.abs(Math.sin(t)) < nearZero ? undefined : 1 / Math.tan(t)),
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sech: (t) => 1 / Math.cosh(t),
  csch: (t) => (Math.abs(t) < nearZero ? undefined : 1 / Math.sinh(t)),
  coth: (t) => (Math.abs(t) < nearZero ? undefined : 1 / Math.tanh(t)),
  ln: (t) => (t < nearZero ? undefined : Math.log(t)),
  log: (t) => (t < nearZero ? undefined : Math.log10(t)),
  exp: Math.exp,
};

/**
 * `node`'s value where `variable` is `at`, when it's built only from
 * operations continuous on their domains and nothing in it is near a place
 * floats could hide a break, so its value there is its limit there from
 * any side its domain reaches. Nothing otherwise.
 */
export function continuousValue(
  node: Node,
  variable: string,
  at: number,
  scope: Scope,
): number | undefined {
  const value = (n: Node): number | undefined => {
    const found = valueOf(n);
    return found !== undefined &&
      Number.isFinite(found) &&
      Math.abs(found) < huge
      ? found
      : undefined;
  };
  /** A power's exponent, valued `at`: only its float is known if it varies. */
  const exponentOf = (n: Node, float: number) =>
    freeSymbols(n).some((s) => symbolKey(s) === variable)
      ? floatExponent(float)
      : powerExponent(n, scope, float);
  const valueOf = (n: Node): number | undefined => {
    switch (n.kind) {
      case "rational":
        return Number(n.numerator) / Number(n.denominator);
      case "approximate":
        return Number(n.value);
      case "symbol": {
        const name = symbolKey(n);
        if (name === variable) return at;
        const given = scope[name];
        return typeof given === "number" ? given : undefined;
      }
      case "constant":
        return n.name === "pi" ? Math.PI : n.name === "e" ? Math.E : undefined;
      case "apply": {
        const args: number[] = [];
        for (const arg of n.args) {
          const v = value(arg);
          if (v === undefined) return undefined;
          args.push(v);
        }
        const [a = NaN, b = NaN] = args;
        switch (n.operator) {
          case "add":
            return args.reduce((sum, v) => sum + v, 0);
          case "multiply":
            return args.reduce((product, v) => product * v, 1);
          case "negate":
            return -a;
          case "divide":
            return Math.abs(b) < nearZero ? undefined : a / b;
          case "power":
            if (a === 0 && !(b > 0)) return undefined;
            if (Math.abs(a) < nearZero && b < 0) return undefined;
            return realPower(a, exponentOf(n.args[1]!, b));
          case "root":
            return realPower(a, rootExponent(b));
          case "abs":
            return Math.abs(a);
          default:
            return undefined;
        }
      }
      case "call": {
        const fn = n.function;
        if (fn.kind !== "constant" || n.args.length !== 1) return undefined;
        if (logBase(n) !== undefined) return undefined;
        const real = continuous[fn.name];
        const arg = value(n.args[0]!);
        return real && arg !== undefined ? real(arg) : undefined;
      }
      default:
        return undefined;
    }
  };
  return value(node);
}
