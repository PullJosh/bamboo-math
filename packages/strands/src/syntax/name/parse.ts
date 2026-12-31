import { defineLeafParselet, type Reader } from "@bamboo-math/parse";
import {
  call,
  constants,
  functionsOf,
  isKnownFunction,
  isLetterConstant,
  multiply,
  power,
  symbol,
  type Call,
  type Context,
  type FunctionDeclaration,
  type Node,
} from "@bamboo-math/structs";
import { subsup } from "../../bead-types.js";
import { longestNameAt } from "../../function-names.js";
import type { Bead } from "../../strand.js";
import { boundNames } from "../bound-names.js";
import { joinOperation } from "../infix-operator/parse.js";
import {
  bindingPowers,
  charOf,
  isBareTuple,
  isBead,
  isChar,
  isLetter,
  parseSlot,
  type StructsParselet,
} from "../shared.js";
import { readPair } from "../pair/parse.js";

/**
 * Configures how the parser splits letters into names. Pass it to
 * {@link namesGrammar}, or as the `names` option of {@link defaultGrammar}.
 */
export interface NameParseletOptions {
  /**
   * Variable names with more than one letter, such as `"speed"`. Without this,
   * every variable is a single letter, and `speed` would be five letters
   * multiplied together.
   *
   * The names are found anywhere in a run of letters, and the longest match
   * wins. If a function has the same name, the variable is chosen, unless the
   * function requires parentheses and is followed by them.
   */
  symbols?: readonly string[];
}

/** Characters that are each a constant on their own, by the constant's name. */
const constantChars: Readonly<Record<string, "pi" | "infinity">> = {
  π: "pi",
  "∞": "infinity",
};

/**
 * Makes a parselet for letters and for `π` and
 * `∞`. Each letter is a symbol of its own, and letters side by side
 * multiply. `π` is pi and `∞` is infinity. `e` and `i` are constants unless
 * the structs `Context` says otherwise (see `isLetterConstant`), or a sum or
 * an integral around them has them as its variable: in `∑_{i=1}^n i²`, `i` is
 * a symbol.
 *
 * Function names come from the context's `functions`, which default to the
 * `knownFunctions`. A function name is found anywhere in a run of letters,
 * longest first, so `xsinx` is x·sin(x). A known function's name stands for
 * its constant, such as `sin`; any other, such as `lcm`, stands for a
 * symbol of that name.
 *
 * A function whose parentheses are optional takes its argument from the
 * parentheses after it, or else from the implicit product after it, which
 * ends before `+`, `−`, `×`, a relation, a comma or another function name.
 * A superscript on the name raises the call to a power, and a subscript on
 * `log` is its base:
 *
 * - `sin 2x + 1` is sin(2x) + 1
 * - `sin x cos x` is sin(x)·cos(x)
 * - `sin²x` is (sin x)²
 * - `log₂ x` is the log of x to base 2
 *
 * A function whose parentheses are required, such as a user's `f`, is
 * called only when they follow it: `f(x)` is a call, and `f x` is a
 * product.
 *
 * @example
 * ```ts
 * import {
 *   chars,
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 * import { defaultFunctions } from "@bamboo-math/structs";
 *
 * // The default grammar's names piece passes `symbols` on to this.
 * const { parselets } = resolveGrammar([
 *   defaultGrammar({ names: { symbols: ["cost"] } }),
 * ]);
 * const context = {
 *   functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }],
 * };
 * parseStructs(chars("f(cost)"), parselets, context).result;
 * // → a call of f on the symbol cost
 * ```
 */
export function defineNameParselet(
  options: NameParseletOptions = {},
): StructsParselet {
  const symbols = options.symbols ?? [];
  const namesIn = namesOf(symbols);

  /**
   * The function named `name` in the context. A declared symbol is never
   * called without parentheses, so it's a function only if they're required.
   * A bound name is never a function.
   */
  function functionNamed(
    reader: Reader<Bead, Node, Context>,
    name: string,
  ): FunctionDeclaration | undefined {
    if (reader.scope(boundNames).has(name)) return undefined;
    const fn = namesIn(reader.context).functions.get(name);
    if (fn && symbols.includes(name) && !fn.parenthesesRequired) {
      return undefined;
    }
    return fn;
  }

  /**
   * The name of what starts at the next bead, without taking it: a function,
   * a declared symbol, a letter, or a constant character. Nothing if it's
   * none of those.
   */
  function nameAhead(reader: Reader<Bead, Node, Context>): string | undefined {
    const { names, longest } = namesIn(reader.context);
    const name = longestNameAt(ahead(reader, longest), 0, names);
    if (name !== undefined) return name;
    const next = reader.peek();
    if (next === undefined) return undefined;
    const value = charOf(next);
    if (isLetter(next) || (value !== undefined && value in constantChars)) {
      return value;
    }
    return undefined;
  }

  /**
   * Whether a function starts at the next bead: a function name, followed by
   * `(` if its parentheses are required.
   */
  function startsFunction(reader: Reader<Bead, Node, Context>): boolean {
    const name = nameAhead(reader);
    if (name === undefined) return false;
    const fn = functionNamed(reader, name);
    if (fn === undefined) return false;
    if (!fn.parenthesesRequired) return true;
    const after = reader.peek([...name].length);
    return after !== undefined && charOf(after) === "(";
  }

  return defineLeafParselet({
    parse(reader) {
      const name = nameAhead(reader);
      if (name === undefined) return undefined;
      for (const _ of name) reader.consume();
      const fn = functionNamed(reader, name);
      if (fn !== undefined && !fn.parenthesesRequired) {
        return functionCall(reader, name, startsFunction);
      }
      const constantChar = constantChars[name];
      if (constantChar !== undefined) return constants[constantChar];
      if (reader.scope(boundNames).has(name)) return symbol(name);
      if (fn === undefined && isLetterConstant(name, reader.context)) {
        return constants[name];
      }
      const named = functionNode(name);
      if (fn !== undefined && startsWith(reader, "(")) {
        reader.giveRange(named);
        const args = parenthesizedArguments(reader);
        return args && call(named, ...args);
      }
      return named;
    },
  });
}

/** The names a name parselet finds in a run of letters, in one context. */
interface Names {
  /** The context's functions, by name. */
  readonly functions: ReadonlyMap<string, FunctionDeclaration>;
  /** The declared symbols, then the function names. */
  readonly names: readonly string[];
  /** How many letters the longest of `names` has, at least 1. */
  readonly longest: number;
}

/**
 * Finds the names in a context for a name parselet with these declared
 * symbols, worked out once for each list of functions.
 */
function namesOf(symbols: readonly string[]): (context: Context) => Names {
  const byFunctions = new WeakMap<readonly FunctionDeclaration[], Names>();
  return (context) => {
    const declared = functionsOf(context);
    let found = byFunctions.get(declared);
    if (found === undefined) {
      const functions = new Map(declared.map((fn) => [fn.name, fn]));
      // Declared symbols come first, so one that's also a function is a
      // symbol: a name of the same length given first wins.
      const names = [...symbols, ...functions.keys()];
      const longest = Math.max(1, ...names.map((name) => [...name].length));
      found = { functions, names, longest };
      byFunctions.set(declared, found);
    }
    return found;
  };
}
/**
 * What a function's name stands for: a known function's name its constant,
 * and any other a symbol of that name.
 */
const functionNode = (name: string): Node =>
  isKnownFunction(name) ? constants[name] : symbol(name);

/**
 * The call of the function `name`, just consumed, on what follows it: an
 * optional script on the name, then the argument. A known function name is
 * its constant, and any other a symbol of that name. A superscript is a power of
 * the call, as in `sin²x` for (sin x)², and a subscript on `log` its base, as
 * in `log₂ x`. A subscript on any other name is `unsupported`. With nothing
 * to call it on, as in `sin + 1`, it's a `missingOperand`.
 */
function functionCall(
  reader: Reader<Bead, Node, Context>,
  name: string,
  startsFunction: (reader: Reader<Bead, Node, Context>) => boolean,
): Node | undefined {
  const fn = functionNode(name);
  reader.giveRange(fn);
  let base: Node | undefined;
  let exponent: Node | undefined;
  const script = reader.consume(isBead(subsup));
  if (script !== undefined) {
    const { sub, sup } = script.slots;
    if (sub !== null) {
      if (name !== "log") return reader.decline("unsupported");
      base = parseSlot(reader, script, { slot: "sub" });
      if (base === undefined) return undefined;
    }
    if (sup !== null) {
      exponent = parseSlot(reader, script, { slot: "sup" });
      if (exponent === undefined) return undefined;
    }
  }
  let called: Call;
  if (startsWith(reader, "(")) {
    const args = parenthesizedArguments(reader);
    if (args === undefined) return undefined;
    called = base === undefined ? call(fn, ...args) : call(fn, ...args, base);
  } else {
    const argument = bareArgument(reader, startsFunction);
    if (argument === undefined) return reader.decline("missingOperand");
    called = call.bare(fn, argument, base);
  }
  return exponent === undefined ? called : power.onFunction(called, exponent);
}

/**
 * The argument of a function written without parentheses, consuming it: the
 * implicit product after the name, as in `sin 2x`. It stops where the next
 * factor can't be written side by side with the last one, as before `+`, `−`,
 * `×`, a relation or a comma, and before another function name, as in
 * `sin x cos x`. It takes the factors side by side itself, one at a time, so
 * each factor is parsed at the level of implicit products and takes only what
 * binds tighter, such as a script.
 */
function bareArgument(
  reader: Reader<Bead, Node, Context>,
  startsFunction: (reader: Reader<Bead, Node, Context>) => boolean,
): Node | undefined {
  let argument = reader.parseRight({
    bindingPower: bindingPowers.implicitProduct,
  });
  while (argument !== undefined && !startsFunction(reader)) {
    const factor = reader.parseRight({
      bindingPower: bindingPowers.implicitProduct,
      juxtaposed: true,
    });
    if (factor === undefined) break;
    argument = joinOperation(
      argument,
      factor,
      multiply.implicit,
      reader.context,
    );
  }
  return argument;
}

/** Whether the next bead is a char bead holding `value`. */
function startsWith(reader: Reader<Bead, Node, Context>, value: string) {
  const next = reader.peek();
  return next !== undefined && charOf(next) === value;
}

/**
 * The arguments of a call written in parentheses, consuming them: what's
 * inside, or each element of a comma list inside, as in `log(8, 2)`. `()` is
 * `empty`, and a `(` without its `)` an `unmatchedBracket`.
 */
function parenthesizedArguments(
  reader: Reader<Bead, Node, Context>,
): Node[] | undefined {
  reader.consume(isChar("("));
  const pair = readPair(reader, { closes: isChar(")") });
  if (pair === undefined) return undefined;
  const { inner } = pair;
  if (inner === undefined) return reader.decline("empty");
  return isBareTuple(inner) ? [...inner.elements] : [inner];
}

/**
 * The name parselet with default options, in
 * which every symbol is one letter. Made with {@link defineNameParselet}.
 */
export const defaultNameParselet = defineNameParselet();

/** Up to the next `count` beads, without taking them. */
function ahead(reader: Reader<Bead, Node, Context>, count: number): Bead[] {
  const beads: Bead[] = [];
  let next;
  while (
    beads.length < count &&
    (next = reader.peek(beads.length)) !== undefined
  ) {
    beads.push(next);
  }
  return beads;
}
