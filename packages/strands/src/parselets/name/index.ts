import { defineLeafParselet, type Reader } from "@math-libraries/parse";
import {
  call,
  constant,
  multiply,
  power,
  symbol,
  type Call,
  type Context,
  type Node,
} from "@math-libraries/structs";
import { subsup } from "../../bead-types.js";
import {
  isKnownFunction,
  knownFunctions,
  longestNameAt,
} from "../../function-names.js";
import type { Bead } from "../../strand.js";
import { joinOperation } from "../infix-operator/index.js";
import {
  charOf,
  consumeBead,
  declineUnclosed,
  isBareTuple,
  isChar,
  isLetter,
  implicitProductBindingPower,
  type StructsParselet,
} from "../shared.js";

export interface NameParseletOptions {
  /**
   * Which of the letters `e` and `i` are constants, Euler's number and the
   * imaginary unit. The others are symbols. By default `e` is a constant and
   * `i` a symbol.
   */
  constants?: readonly ("e" | "i")[];
  /**
   * Names longer than one letter that are one symbol, such as `speed`. They're
   * found as functions are, the longest first, and one that's also a function
   * is a symbol. By default every symbol is one letter.
   */
  symbols?: readonly string[];
  /**
   * The names that are functions, such as `sin`. By default, the
   * `knownFunctions`. One of those is its known constant: `sin x` calls the
   * constant `sin`. Any other, such as `lcm`, is a function with no known
   * meaning, called as a symbol of that name: `lcm(4, 6)` calls the symbol
   * `lcm`.
   */
  functions?: readonly string[];
}

/** Characters that are each a constant on their own, by the constant's name. */
const constantChars: Readonly<Record<string, "pi" | "infinity">> = {
  π: "pi",
  "∞": "infinity",
};

/**
 * Makes a parselet for names: letters, and the characters `π` and `∞`. Each
 * letter is its own symbol, and letters side by side multiply. `π` is always
 * pi, `∞` infinity, and `e` and `i` are constants as the options say.
 *
 * A function from the `functions` option is found anywhere in a run of
 * letters, the longest first, as the input's `names` plugin reads it aloud:
 * `sinx` is sin(x). It takes an optional script on the name and its
 * argument: what's in the parentheses after it, or else the implicit
 * product after it, which stops before `+`, `−`, a relation, a comma or
 * another function. So `sin 2x + 1` is sin(2x) + 1, `sin x cos x` is
 * sin(x)·cos(x), `sin²x` is (sin x)², and `log₂ x` is a log with base 2.
 *
 * A symbol is a function only when the structs `Context` lists it in
 * `functions`, and only with parentheses: then `f(x)` is a call, and `f x` is
 * a product.
 */
export function defineNameParselet(
  options: NameParseletOptions = {},
): StructsParselet {
  const constants: readonly string[] = options.constants ?? ["e"];
  const symbols = options.symbols ?? [];
  const functions = options.functions ?? knownFunctions;
  // Declared symbols come first, so one that's also a function is a symbol:
  // a name of the same length given first wins.
  const names = [...symbols, ...functions];
  const longest = Math.max(1, ...names.map((name) => [...name].length));
  const isFunction = (name: string) =>
    !symbols.includes(name) && functions.includes(name);

  /**
   * The name of what starts at the next bead, without taking it: a function,
   * a declared symbol, a letter, or a constant character. Nothing if it's
   * none of those.
   */
  function nameAhead(reader: Reader<Bead, Node, Context>): string | undefined {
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
   * Whether a function starts at the next bead: a function name, or a symbol
   * the context lists as a function followed by `(`.
   */
  function startsFunction(reader: Reader<Bead, Node, Context>): boolean {
    const name = nameAhead(reader);
    if (name === undefined) return false;
    if (isFunction(name)) return true;
    const after = reader.peek([...name].length);
    return (
      namesFunction(reader.context, name) &&
      after !== undefined &&
      charOf(after) === "("
    );
  }

  return defineLeafParselet({
    parse(reader) {
      const name = nameAhead(reader);
      if (name === undefined) return undefined;
      for (const _ of name) reader.consume();
      if (isFunction(name)) {
        return functionCall(reader, name, startsFunction);
      }
      const constantChar = constantChars[name];
      if (constantChar !== undefined) return constant(constantChar);
      if ((name === "e" || name === "i") && constants.includes(name)) {
        return constant(name);
      }
      const named = symbol(name);
      if (namesFunction(reader.context, name) && startsWith(reader, "(")) {
        const args = parenthesizedArguments(reader);
        return args && call(named, ...args);
      }
      return named;
    },
  });
}

/**
 * Whether the structs `Context` lists the symbol `name`, with no subscript, as
 * a function.
 */
function namesFunction(context: Context, name: string): boolean {
  return (
    context.functions?.some(
      (fn) => fn.name === name && fn.subscript === undefined,
    ) ?? false
  );
}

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
  const fn = isKnownFunction(name) ? constant(name) : symbol(name);
  let base: Node | undefined;
  let exponent: Node | undefined;
  const script = consumeBead(reader, subsup);
  if (script !== undefined) {
    const { sub, sup } = script.bead.slots;
    if (sub !== null) {
      if (name !== "log") return reader.decline("unsupported");
      base = script.parseSlot({ slot: "sub" });
      if (base === undefined) return undefined;
    }
    if (sup !== null) {
      exponent = script.parseSlot({ slot: "sup" });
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
    bindingPower: implicitProductBindingPower,
  });
  while (argument !== undefined && !startsFunction(reader)) {
    const factor = reader.parseRight({
      bindingPower: implicitProductBindingPower,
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
  if (reader.consume(isChar(")")) !== undefined) return reader.decline("empty");
  const inner = reader.parseRight();
  if (inner === undefined) return declineUnclosed(reader);
  if (reader.consume(isChar(")")) === undefined) {
    return reader.decline("unmatchedBracket");
  }
  return isBareTuple(inner) ? [...inner.elements] : [inner];
}

/**
 * The name parselet with the default options: `e` is a constant and `i` a
 * symbol, every symbol is one letter, and the functions are the
 * `knownFunctions`.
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
