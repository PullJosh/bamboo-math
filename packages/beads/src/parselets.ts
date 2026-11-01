import {
  defineInfixParselet,
  defineJuxtapositionParselet,
  defineLeafParselet,
  definePostfixParselet,
  definePrefixParselet,
  defineScope,
  type InfixParselet,
  type Parselet,
  type Reader,
} from "@math-libraries/parse";
import {
  abs,
  apply,
  call,
  constant,
  decimal,
  divide,
  factorial,
  finiteSet,
  fraction,
  grouped,
  integer,
  interval,
  matrix,
  mixed,
  multiply,
  negate,
  operatorDefinition,
  plusMinus,
  power,
  root,
  sqrt,
  subtract,
  symbol,
  system,
  tuple,
  type Apply,
  type Call,
  type ApplyStyle,
  type Context,
  type GroupingBrackets,
  type Node,
  type Relation,
  type RelationOperator,
} from "@math-libraries/structs";
import type { BeadOf, BeadType } from "./bead-type.js";
import {
  fraction as fractionBead,
  integral as integralBead,
  limit as limitBead,
  matrix as matrixBead,
  piecewise as piecewiseBead,
  radical,
  subsup,
  sum as sumBead,
  system as systemBead,
} from "./bead-types.js";
import {
  functionNames,
  longestNameAt,
  type FunctionName,
} from "./function-names.js";
import type { SlotAddressOf } from "./layout.js";
import { slotStrand, type PathStep } from "./position.js";
import type { Bead } from "./strand.js";

/**
 * A parselet that reads beads and builds structs, given the structs `Context`
 * that says what symbols mean.
 */
export type StructsParselet = Parselet<Bead, Node, Context>;

// Binding powers of the built-in levels, from loosest to tightest. Leave room
// between them so a parselet author can place a level in between.

/** Comma lists: `1, 2` is a tuple. The loosest built-in level. */
export const commaBindingPower = 10;
/** Relations: `=`, `≠`, `<`, `≤`, `>` and `≥`. */
export const relationBindingPower = 20;
/** Sums: `+`, `−` and `±`. */
export const sumBindingPower = 30;
/** Products: `×`, `·`, `÷`, and operands side by side, as in `2x`. */
export const productBindingPower = 40;
/** Unary minus: `-x`, which takes scripts but not products, as in `-2²`. */
export const unaryMinusBindingPower = 50;
/**
 * Mixed numbers: digits followed by a fraction bead, as in 3⅝. Tighter than
 * unary minus, so `-3⅝` is −(3⅝), and looser than scripts.
 */
export const mixedNumberBindingPower = 55;
/** Scripts: a superscript or subscript on what comes before it. */
export const scriptBindingPower = 60;

/** The character a char bead holds, or nothing for any other bead. */
export function charOf(bead: Bead): string | undefined {
  return bead.type === "char" ? (bead.properties.value as string) : undefined;
}

/** A test for `consume` that passes char beads holding one of `values`. */
export function isChar(...values: string[]): (bead: Bead) => boolean {
  return (bead) => values.includes(charOf(bead) as string);
}

/** A bead taken by `consumeBead`, with a way to parse its slots. */
export interface ConsumedBead<T extends BeadType> {
  bead: BeadOf<T>;
  /**
   * Parses the strand in one of the bead's slots as a whole, and returns the
   * result, or nothing if the slot is absent or doesn't parse. Source ranges
   * in it point into the slot's strand.
   */
  parseSlot(address: SlotAddressOf<T["layout"]>): Node | undefined;
}

/**
 * Takes the next bead if it's of `type`, and returns it with a way to parse
 * its slots. Returns nothing, and takes nothing, otherwise.
 */
export function consumeBead<T extends BeadType>(
  reader: Reader<Bead, Node, Context>,
  type: T,
): ConsumedBead<T> | undefined {
  const index = reader.gap;
  const taken = reader.consume((bead) => bead.type === type.name);
  if (taken === undefined) return undefined;
  return {
    bead: taken as BeadOf<T>,
    parseSlot(address) {
      const strand = slotStrand(taken, address);
      if (!strand) return undefined;
      const step: PathStep = { bead: index, ...address };
      return reader.parseChild(strand, step);
    },
  };
}

const isDigit = (bead: Bead) => /^[0-9]$/.test(charOf(bead) ?? "");
const isLetter = (bead: Bead) => /^\p{L}$/u.test(charOf(bead) ?? "");

/** A run of digits is an integer. */
export const integerParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    let digits = "";
    let digit;
    while ((digit = reader.consume(isDigit)) !== undefined) {
      digits += charOf(digit);
    }
    return digits === "" ? undefined : integer(digits);
  },
});

/**
 * Digits with one decimal point before, between or after them, such as `.5`,
 * `3.14` or `30.`, are a decimal, with its digits kept as written. Digits with
 * no point are left to `integerParselet`. A decimal ends before a second
 * point, and one starting with a point doesn't come right after another
 * operand, so in `1.2.3` the parse gets stuck on the second point and it's
 * `unexpected`.
 */
export const decimalParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    let digits = "";
    let bead;
    while ((bead = reader.consume(isDigit)) !== undefined) {
      digits += charOf(bead);
    }
    // A point right after an operand, as in `1.2.3`, doesn't start another
    // decimal, so the point is `unexpected` instead of a factor.
    if (digits === "" && reader.juxtaposed) return undefined;
    if (reader.consume(isChar(".")) === undefined) return undefined;
    digits += ".";
    while ((bead = reader.consume(isDigit)) !== undefined) {
      digits += charOf(bead);
    }
    return digits === "." ? undefined : decimal(digits);
  },
});

/**
 * A fraction bead of two integers is a rational with fraction style, such as
 * ½. Any other fraction bead, such as x over 2, is a division with fraction
 * style.
 */
export const fractionParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, fractionBead);
    if (consumed === undefined) return undefined;
    const numerator = consumed.parseSlot({ slot: "numerator" });
    const denominator = consumed.parseSlot({ slot: "denominator" });
    if (numerator === undefined || denominator === undefined) return undefined;
    if (
      isPlainInteger(numerator) &&
      isPlainInteger(denominator) &&
      denominator.numerator !== "0"
    ) {
      return fraction(numerator.numerator, denominator.numerator);
    }
    return divide.fraction(numerator, denominator);
  },
});

/**
 * A radical bead with no index is a square root, and with an index a root of
 * that index.
 */
export const radicalParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, radical);
    if (consumed === undefined) return undefined;
    const radicand = consumed.parseSlot({ slot: "radicand" });
    if (radicand === undefined) return undefined;
    if (consumed.bead.slots.index === null) return sqrt(radicand);
    const index = consumed.parseSlot({ slot: "index" });
    return index && root(radicand, index);
  },
});

/**
 * A script bead after a symbol: a subscript becomes the symbol's subscript and
 * a superscript a power, and both together a power of the subscripted symbol.
 * A superscript after anything else is a power too, and a subscript after
 * anything else is `unsupported`.
 */
export const scriptParselet: StructsParselet = definePostfixParselet({
  bindingPower: scriptBindingPower,
  parse(reader, left) {
    const consumed = consumeBead(reader, subsup);
    if (consumed === undefined) return undefined;
    const { sub, sup } = consumed.bead.slots;
    let base = left;
    if (sub !== null) {
      if (
        left.kind !== "symbol" ||
        left.subscript !== undefined ||
        left.style?.grouped !== undefined
      ) {
        return reader.decline("unsupported");
      }
      const subscript = consumed.parseSlot({ slot: "sub" });
      if (subscript === undefined) return undefined;
      base = symbol(left.name, subscript);
    }
    if (sup === null) return sub === null ? undefined : base;
    const exponent = consumed.parseSlot({ slot: "sup" });
    return exponent && power(base, exponent);
  },
});

/**
 * `!` after an operand is its factorial. It binds as tightly as a script, so
 * `2n!` is 2·(n!) and `-3!` is −(3!).
 */
export const factorialParselet: StructsParselet = definePostfixParselet({
  bindingPower: scriptBindingPower,
  parse(reader, left) {
    if (reader.consume(isChar("!")) === undefined) return undefined;
    return factorial(left);
  },
});

/** A matrix bead is a matrix of what's in its entries. */
export const matrixParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, matrixBead);
    if (consumed === undefined) return undefined;
    const rows = consumed.bead.slots.cells.map((cells, row) =>
      cells.map((_, col) =>
        consumed.parseSlot({ array: "cells", row, col, slot: "entry" }),
      ),
    );
    const entries = rows.flat();
    if (entries.some((entry) => entry === undefined)) return undefined;
    if (rows.some((row) => row.length !== rows[0]!.length)) return undefined;
    return matrix(rows as Node[][]);
  },
});

/**
 * A system bead is a system of the relations in its lines. A line that isn't
 * a relation, such as `2`, is a `notARelation` issue, for the whole bead.
 */
export const systemParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, systemBead);
    if (consumed === undefined) return undefined;
    const lines = consumed.bead.slots.equations.map((_, item) =>
      consumed.parseSlot({ array: "equations", item, slot: "equation" }),
    );
    if (lines.some((line) => line === undefined)) return undefined;
    const relations = lines.filter(
      (line): line is Relation => line?.kind === "relation",
    );
    if (relations.length < lines.length) return reader.decline("notARelation");
    return system(...relations);
  },
});

/** Whether a node is an integer written as one, with no brackets. */
function isPlainInteger(node: Node): node is Node & { kind: "rational" } {
  return (
    node.kind === "rational" &&
    node.style?.notation === "integer" &&
    node.style.grouped === undefined
  );
}

/**
 * A `sum`, `integral`, `limit` or `piecewise` bead is `unsupported` until
 * structs has kinds for them.
 */
export const unsupportedBeadParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const unsupported = [sumBead, integralBead, limitBead, piecewiseBead];
    if (!unsupported.some((type) => consumeBead(reader, type))) {
      return undefined;
    }
    return reader.decline("unsupported");
  },
});

export interface LetterParseletOptions {
  /**
   * Which of the letters `e` and `i` are constants, Euler's number and the
   * imaginary unit. The others are symbols. By default `e` is a constant and
   * `i` a symbol.
   */
  constants?: readonly ("e" | "i")[];
  /**
   * Names longer than one letter that are one symbol, such as `speed`. They're
   * found as function names are, the longest first, and one that's also a
   * function name is a symbol. By default every symbol is one letter. Give
   * the same options to the input's `defineFunctionNames`, so a declared name
   * is read aloud as the symbol it's parsed as.
   */
  symbolNames?: readonly string[];
}

/**
 * Makes a parselet for letters. Each letter is its own symbol, and letters
 * side by side multiply. `π` is always pi, and `e` and `i` are constants as
 * the options say.
 *
 * A function name from the shared `functionNames` is found anywhere in a run
 * of letters, the longest first, as the input's function-name run reader
 * finds it: `sinx` is sin(x). It takes an optional script on the name and
 * its argument: what's in the parentheses after it, or else the implicit
 * product after it, which stops before `+`, `−`, a relation, a comma or
 * another function. So `sin 2x + 1` is sin(2x) + 1, `sin x cos x` is
 * sin(x)·cos(x), `sin²x` is (sin x)², and `log₂ x` is a log with base 2.
 *
 * A symbol is a function only when the structs `Context` lists it in
 * `functions`, and only with parentheses: then `f(x)` is a call, and `f x` is
 * a product.
 */
export function defineLetterParselet(
  options: LetterParseletOptions = {},
): StructsParselet {
  const constants: readonly string[] = options.constants ?? ["e"];
  const symbolNames = options.symbolNames ?? [];
  // Declared names come first, so one that's also a function name is a
  // symbol: a name of the same length given first wins.
  const names = [...symbolNames, ...functionNames];
  const longest = Math.max(...names.map((name) => [...name].length));
  const isFunctionName = (name: string): name is FunctionName =>
    !symbolNames.includes(name) &&
    (functionNames as readonly string[]).includes(name);

  /**
   * The name of what starts at the next bead, without taking it: a function
   * name, a declared symbol name, or a letter. Nothing if it's not a letter.
   */
  function nameAhead(reader: Reader<Bead, Node, Context>): string | undefined {
    const name = longestNameAt(ahead(reader, longest), 0, names);
    if (name !== undefined) return name;
    const next = reader.peek();
    return next !== undefined && isLetter(next) ? charOf(next) : undefined;
  }

  /**
   * Whether a function starts at the next bead: a function name, or a symbol
   * the context lists as a function followed by `(`.
   */
  function startsFunction(reader: Reader<Bead, Node, Context>): boolean {
    const name = nameAhead(reader);
    if (name === undefined) return false;
    if (isFunctionName(name)) return true;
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
      if (isFunctionName(name)) {
        return functionCall(reader, name, startsFunction);
      }
      if (name === "π") return constant("pi");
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
 * optional script on the name, then the argument. A superscript is a power of
 * the call, as in `sin²x` for (sin x)², and a subscript on `log` its base, as
 * in `log₂ x`. A subscript on any other name is `unsupported`. With nothing
 * to call it on, as in `sin + 1`, it's a `missingOperand`.
 */
function functionCall(
  reader: Reader<Bead, Node, Context>,
  name: FunctionName,
  startsFunction: (reader: Reader<Bead, Node, Context>) => boolean,
): Node | undefined {
  const fn = constant(name);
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
 * a relation or a comma, and before another function name, as in
 * `sin x cos x`.
 */
function bareArgument(
  reader: Reader<Bead, Node, Context>,
  startsFunction: (reader: Reader<Bead, Node, Context>) => boolean,
): Node | undefined {
  let argument = reader.parseRight({ bindingPower: productBindingPower });
  while (argument !== undefined && !startsFunction(reader)) {
    const factor = reader.parseRight({
      bindingPower: productBindingPower,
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
  if (inner === undefined) {
    return reader.peek() === undefined
      ? reader.decline("unmatchedBracket")
      : undefined;
  }
  if (reader.consume(isChar(")")) === undefined) {
    return reader.decline("unmatchedBracket");
  }
  return isBareTuple(inner) ? [...inner.elements] : [inner];
}

/**
 * Letters with the default options: `e` is a constant and `i` a symbol, and
 * every symbol is one letter.
 */
export const defaultLetterParselet = defineLetterParselet();

/** `∞` is infinity. */
export const infinityParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume(isChar("∞")) === undefined) return undefined;
    return constant("infinity");
  },
});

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

/** Each opening bracket, with its partner and the grouping it writes. */
const brackets: Record<string, { close: string; grouping: GroupingBrackets }> =
  {
    "(": { close: ")", grouping: "round" },
    "[": { close: "]", grouping: "square" },
    "{": { close: "}", grouping: "curly" },
  };
const openingBrackets = Object.keys(brackets);
const closingBrackets = Object.values(brackets).map(({ close }) => close);

export interface BracketParseletOptions {
  /**
   * What a pair in parentheses, as in `(a, b)`, is: a `"tuple"` with round
   * grouping, such as a point (the default), or an open `"interval"`.
   */
  roundPair?: "tuple" | "interval";
}

/**
 * Makes a parselet for brackets and what's between them. Brackets around
 * something keep it as written, as its grouping, except around a comma list:
 *
 * - `[a, b]`, `(a, b]` and `[a, b)` are intervals, and so is `(a, b)` with
 *   `roundPair: "interval"`.
 * - `{…}` around a comma list is a finite set, and `{}` the empty set.
 * - Any other comma list keeps its brackets as its grouping: `(a, b)` is a
 *   point.
 *
 * `()` and `[]` are `empty`, and a bracket without its partner, as in `(1` or
 * `(1]`, is an `unmatchedBracket`.
 */
export function defineBracketParselet(
  options: BracketParseletOptions = {},
): StructsParselet {
  const roundPair = options.roundPair ?? "tuple";
  return defineLeafParselet({
    parse(reader) {
      const opener = reader.consume(isChar(...openingBrackets));
      if (opener === undefined) return undefined;
      const open = charOf(opener)!;
      const { close, grouping } = brackets[open]!;
      if (reader.consume(isChar(close)) !== undefined) {
        return open === "{" ? finiteSet() : reader.decline("empty");
      }
      if (reader.consume(isChar(...closingBrackets)) !== undefined) {
        return reader.decline("unmatchedBracket");
      }
      const inner = reader.parseRight();
      if (inner === undefined) {
        // Nothing follows, so the bracket has no partner. Otherwise what
        // follows didn't parse, and that's the issue.
        return reader.peek() === undefined
          ? reader.decline("unmatchedBracket")
          : undefined;
      }
      const closer = reader.consume(isChar(...closingBrackets));
      if (closer === undefined) return reader.decline("unmatchedBracket");
      const closed = charOf(closer)!;
      if (isBareTuple(inner) && inner.elements.length === 2) {
        const [lower, upper] = inner.elements as [Node, Node];
        const isInterval =
          open !== "{" &&
          closed !== "}" &&
          (open !== "(" || closed !== ")" || roundPair === "interval");
        if (isInterval) {
          return interval(open as "(" | "[", lower, upper, closed as ")" | "]");
        }
      }
      if (closed !== close) return reader.decline("unmatchedBracket");
      if (open === "{" && isBareTuple(inner)) {
        return finiteSet(...inner.elements);
      }
      return grouped(inner, grouping);
    },
  });
}

/**
 * Brackets with the default options: `(a, b)` is a point, a tuple with round
 * grouping.
 */
export const defaultBracketParselet = defineBracketParselet();

/** How many absolute value bars are open around what's being parsed. */
const openBars = defineScope(0);

/**
 * `|` and what follows, up to the `|` that closes it, is an absolute value.
 * A `|` opens a bar where an operand is expected (at the start, or after an
 * operator or an opening bracket) or when no bar is open; otherwise it closes
 * the innermost open bar. So `|a|b|c|` is |a|·b·|c| and `||x|−|y||` is
 * ||x|−|y||. A bar without its partner, as in `|x`, is an
 * `unmatchedBracket`.
 */
export const absoluteValueParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const bars = reader.scope(openBars);
    // Right after an operand, inside a bar, this `|` closes that bar, so
    // leave it to the bar parselet that opened it.
    if (reader.juxtaposed && bars > 0) return undefined;
    if (reader.consume(isChar("|")) === undefined) return undefined;
    const inner = reader.withScope(openBars, bars + 1, () =>
      reader.parseRight(),
    );
    if (inner === undefined) {
      // Nothing follows, so the bar has no partner. Otherwise what follows
      // didn't parse, and that's the issue.
      return reader.peek() === undefined
        ? reader.decline("unmatchedBracket")
        : undefined;
    }
    if (reader.consume(isChar("|")) === undefined) {
      return reader.decline("unmatchedBracket");
    }
    return abs(inner);
  },
});

/**
 * A closing bracket after an operand that no bracket before it pairs with, as
 * in `1)`, is an `unmatchedBracket`. It's tried after any operand, whatever
 * binds it, and the bracket that pairs with a closing bracket takes it first.
 */
export const unmatchedClosingBracketParselet: StructsParselet =
  definePostfixParselet({
    bindingPower: Infinity,
    parse(reader) {
      if (reader.consume(isChar(...closingBrackets)) === undefined) {
        return undefined;
      }
      return reader.decline("unmatchedBracket");
    },
  });

/**
 * A closing bracket at the start of a strand, as in `)1`, has no bracket
 * before it to pair with, so it's an `unmatchedBracket`. Elsewhere where an
 * operand starts, as in `1+)`, the operator's issue is reported instead:
 * after the parse skips the `(` of `(1+)`, its `)` does have a partner.
 */
export const leadingClosingBracketParselet: StructsParselet =
  defineLeafParselet({
    parse(reader) {
      if (reader.gap !== 0) return undefined;
      if (reader.consume(isChar(...closingBrackets)) === undefined) {
        return undefined;
      }
      return reader.decline("unmatchedBracket");
    },
  });

/** The relation each relation character is written for. */
const relationOperators: Record<string, RelationOperator> = {
  "=": "eq",
  "≠": "ne",
  "<": "lt",
  "≤": "le",
  ">": "gt",
  "≥": "ge",
};

/** The characters `-` and `−`, which subtract or negate. */
const minusChars = ["−", "-"];

/**
 * `−` or `-` where an operand starts is unary minus, which takes scripts but
 * not products: `-x` negates x, `-2²` negates 2², and `-2x` is the product of
 * −2 and x. A minus directly on a number written in digits gives a negative
 * number, as in `-2` and `3 − −2`; on anything else, such as `--2` or a
 * fraction bead, it's a negation. Right after an operand a minus is
 * subtraction, never the start of a factor, so this declines there.
 */
export const unaryMinusParselet: StructsParselet = definePrefixParselet({
  bindingPower: unaryMinusBindingPower,
  parse(reader) {
    if (reader.juxtaposed) return undefined;
    if (reader.consume(isChar(...minusChars)) === undefined) return undefined;
    const next = reader.peek();
    const onDigits = next !== undefined && (isDigit(next) || isChar(".")(next));
    const operand = reader.parseRight();
    if (operand === undefined) return reader.decline("missingOperand");
    return (onDigits && negative(operand)) || negate(operand);
  },
});

/**
 * The negative of a number written in digits with no brackets, or nothing
 * for anything else.
 */
function negative(node: Node): Node | undefined {
  if (node.kind !== "rational" || node.style?.grouped !== undefined) {
    return undefined;
  }
  switch (node.style?.notation) {
    case "integer":
      return integer(`-${node.numerator}`);
    case "decimal":
      return decimal(`-${node.style.digits}`);
    case "mixed": {
      const { whole, numerator, denominator } = node.style;
      return mixed(`-${whole}`, numerator, denominator);
    }
    default:
      return undefined;
  }
}

/** An infix parselet made with `defineInfixOperatorParselet`. */
export interface InfixOperatorParselet extends InfixParselet<
  Bead,
  Node,
  Context
> {
  /** The characters the operator is written with. */
  readonly chars: readonly string[];
}

export interface InfixOperatorOptions {
  /** The characters the operator is written with, any one of them. */
  chars: readonly string[];
  /** How tightly it holds its operands: higher binds tighter. */
  bindingPower: number;
  /**
   * Builds the result from the operands and the character the operator was
   * written with, or returns nothing to decline.
   */
  build(left: Node, right: Node, written: string): Node | undefined;
}

/**
 * Makes an infix parselet for an operator written as one char bead, such as
 * `+`, that groups to the left. An operation that's associative (in the
 * structs `Context`) takes more operands written the same way, as
 * `joinOperation` says: `1+2+3` is one sum of three terms. With nothing on
 * its right, as in `2+`, it's a `missingOperand`.
 */
export function defineInfixOperatorParselet(
  options: InfixOperatorOptions,
): InfixOperatorParselet {
  const { chars, build } = options;
  const parselet = defineInfixParselet<Bead, Node, Context>({
    bindingPower: options.bindingPower,
    associativity: "left",
    parse(reader, left) {
      const written = reader.consume(isChar(...chars));
      if (written === undefined) return undefined;
      const right = reader.parseRight();
      if (right === undefined) return reader.decline("missingOperand");
      return joinOperation(
        left,
        right,
        (left, right) => build(left, right, charOf(written)!),
        reader.context,
      );
    },
  });
  return { ...parselet, chars };
}

/**
 * The operation `build` makes of `left` and `right`, or nothing if it makes
 * none. If it's an operation that's associative (in the structs `Context`),
 * with the same operator and style as `left`, `left` takes `right` as one
 * more operand instead: `1+2+3` is one sum of three terms, and `2xy` one
 * product of three factors.
 */
export function joinOperation(
  left: Node,
  right: Node,
  build: (left: Node, right: Node) => Node | undefined,
  context: Context,
): Node | undefined {
  const built = build(left, right);
  if (
    built?.kind === "apply" &&
    left.kind === "apply" &&
    left.operator === built.operator &&
    sameStyle(left.style, built.style) &&
    operatorDefinition(built.operator, context)?.associative
  ) {
    return apply(built.operator, [...left.args, right], built.style);
  }
  return built;
}

function sameStyle(a: ApplyStyle | undefined, b: ApplyStyle | undefined) {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

/** `+` is addition. */
export const plusParselet = defineInfixOperatorParselet({
  chars: ["+"],
  bindingPower: sumBindingPower,
  build: (left, right) => apply("add", [left, right]),
});
/** `±` is plus or minus, at the level of sums: `a±2b` is a ± 2b. */
export const plusMinusParselet = defineInfixOperatorParselet({
  chars: ["±"],
  bindingPower: sumBindingPower,
  build: (left, right) => plusMinus(left, right),
});
/** `−` and `-` are subtraction. */
export const minusParselet = defineInfixOperatorParselet({
  chars: minusChars,
  bindingPower: sumBindingPower,
  build: (left, right) => subtract(left, right),
});
/** `×` and `*` are multiplication with times style. */
export const timesParselet = defineInfixOperatorParselet({
  chars: ["×", "*"],
  bindingPower: productBindingPower,
  build: (left, right) => multiply.times(left, right),
});
/** `·` and `⋅` are multiplication with dot style. */
export const dotParselet = defineInfixOperatorParselet({
  chars: ["·", "⋅"],
  bindingPower: productBindingPower,
  build: (left, right) => multiply.dot(left, right),
});
/** `÷` is division with obelus style. */
export const obelusParselet = defineInfixOperatorParselet({
  chars: ["÷"],
  bindingPower: productBindingPower,
  build: (left, right) => divide.obelus(left, right),
});

/**
 * A comma list is a tuple with no brackets: `1, 2, 3` is one tuple of three
 * elements. With nothing after a comma, as in `1,`, it's a `missingOperand`.
 */
export const commaParselet = defineInfixOperatorParselet({
  chars: [","],
  bindingPower: commaBindingPower,
  build: (left, right) =>
    isBareTuple(left) ? tuple(...left.elements, right) : tuple(left, right),
});

/**
 * Any run of `=`, `≠`, `<`, `≤`, `>` and `≥` is one relation chain, even one
 * that changes direction: `1 < x ≤ 3` and `1 < x > 0` are both one chain.
 * With nothing after a relation, as in `x =`, it's a `missingOperand`.
 */
export const relationParselet = defineInfixOperatorParselet({
  chars: Object.keys(relationOperators),
  bindingPower: relationBindingPower,
  build(left, right, written) {
    const operator = relationOperators[written]!;
    const chained = left.kind === "relation" && left.style === undefined;
    const relation: Relation = {
      kind: "relation",
      operators: chained ? [...left.operators, operator] : [operator],
      operands: chained ? [...left.operands, right] : [left, right],
    };
    return relation;
  },
});

/**
 * Makes a parselet for the `operators` written with nothing on their left,
 * as in `×3`: a `missingOperand`. Right after an operand an operator isn't
 * missing anything on its left, so it declines there. An operator that's
 * also a prefix, as minus is, is missing nothing when its prefix parselet
 * takes it: `-3` is a negative number.
 */
export function defineMissingLeftOperandParselet(
  operators: readonly InfixOperatorParselet[],
): StructsParselet {
  const chars = operators.flatMap((operator) => operator.chars);
  return defineLeafParselet({
    parse(reader) {
      if (reader.juxtaposed) return undefined;
      if (reader.consume(isChar(...chars)) === undefined) return undefined;
      return reader.decline("missingOperand");
    },
  });
}

/** The built-in infix operators, in the order they're tried. */
const infixOperatorParselets = [
  plusParselet,
  minusParselet,
  plusMinusParselet,
  timesParselet,
  dotParselet,
  obelusParselet,
  relationParselet,
  commaParselet,
];

/** The built-in infix operators, written with nothing on their left. */
export const missingLeftOperandParselet = defineMissingLeftOperandParselet(
  infixOperatorParselets,
);
/** Whether a node is a comma list with no brackets. */
function isBareTuple(node: Node): node is Node & { kind: "tuple" } {
  return node.kind === "tuple" && node.style?.grouped === undefined;
}

/**
 * Operands side by side are a product with implicit style: `2x`, `xy`, and
 * `x2` too. Like other products, `2xy` is one product of three factors.
 */
export const implicitProductParselet: StructsParselet =
  defineJuxtapositionParselet({
    bindingPower: productBindingPower,
    combine: (left, right, context) =>
      joinOperation(left, right, multiply.implicit, context),
  });

/**
 * Digits followed by a fraction bead whose numerator is a whole number and
 * whose denominator is a natural number, both written only in digits, are a
 * mixed number: 3⅝, or 3 with 0 over 5. Anything else, such as 3 with 4 over
 * 0 or with x over 2, is left to `implicitProductParselet`, and so is a mixed
 * number when this parselet is removed.
 */
export const mixedNumberParselet: StructsParselet = defineJuxtapositionParselet(
  {
    bindingPower: mixedNumberBindingPower,
    combine(left, right) {
      if (!isPlainInteger(left) || !isDigits(left.numerator)) return undefined;
      if (right.kind !== "rational" || right.style?.grouped !== undefined) {
        return undefined;
      }
      if (right.style?.notation !== "fraction") return undefined;
      const { numerator, denominator } = right.style;
      if (!isDigits(numerator) || !isDigits(denominator)) return undefined;
      if (/^0+$/.test(denominator)) return undefined;
      return mixed(left.numerator, numerator, denominator);
    },
  },
);

const isDigits = (text: string) => /^[0-9]+$/.test(text);

/** The built-in parselets, in the order they're tried. */
export const defaultParselets: readonly StructsParselet[] = [
  decimalParselet,
  integerParselet,
  fractionParselet,
  radicalParselet,
  matrixParselet,
  systemParselet,
  defaultBracketParselet,
  absoluteValueParselet,
  defaultLetterParselet,
  infinityParselet,
  unsupportedBeadParselet,
  leadingClosingBracketParselet,
  missingLeftOperandParselet,
  unaryMinusParselet,
  ...infixOperatorParselets,
  unmatchedClosingBracketParselet,
  scriptParselet,
  factorialParselet,
  mixedNumberParselet,
  implicitProductParselet,
];
