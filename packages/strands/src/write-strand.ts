import {
  isKnownFunction,
  logBase,
  spellRational,
  type Apply,
  type Bracket,
  type Node,
  type Rational,
} from "@math-libraries/structs";
import { bead } from "./bead-type.js";
import { char, fraction, radical, subsup } from "./bead-types.js";
import type { Bead, Strand } from "./strand.js";

// Structs → beads: the strand someone would type to write a struct, so an
// input can show it. The way back from what the parselets read.

/** The characters constants are written with. */
const constantText: Partial<Record<string, string>> = {
  pi: "π",
  e: "e",
  infinity: "∞",
};

/** How tightly a written node holds together, loosest first. */
const enum Binding {
  List = 0,
  Sum = 1,
  Negative = 2,
  Product = 3,
  Power = 4,
  Atom = 5,
}

/** Chars for each character of `text`. */
const chars = (text: string): Bead[] =>
  [...text].map((value) => bead(char, { value }));

/** The characters each bracket opens and closes with. */
const bracketText: Record<Bracket, [string, string]> = {
  round: ["(", ")"],
  square: ["[", "]"],
  curly: ["{", "}"],
};

/** `strand` in `bracket`, parentheses unless given. */
const bracketed = (strand: Strand, bracket: Bracket = "round"): Strand => {
  const [open, close] = bracketText[bracket];
  return [...chars(open), ...strand, ...chars(close)];
};

/**
 * Whether a rational is written with a minus in front, as −3 is but (−1)/2,
 * with its minus on the numerator, isn't.
 */
const isNegative = (node: Node) =>
  node.kind === "rational" &&
  node.numerator.startsWith("-") &&
  !(node.style?.notation === "fraction" && node.style.sign === "numerator");

/**
 * Whether a call is written without parentheses, as `sin x`: when its style
 * asks and its one argument is written as an atom, which the name reads up
 * to. Its argument would otherwise run on past where it ends.
 */
const isBareCall = (node: Node) =>
  node.kind === "call" &&
  node.style?.parentheses === false &&
  (node.args.length === 1 || logBase(node) !== undefined) &&
  binding(node.args[0]!) === Binding.Atom;

/** How tightly `node` holds together, as written. */
function binding(node: Node): Binding {
  if (node.style?.grouped) return Binding.Atom;
  if (node.kind === "tuple" && node.style?.brackets === "none") {
    return Binding.List;
  }
  if (isNegative(node)) return Binding.Negative;
  // `sin x` reads on over an implicit product or a power after it.
  if (isBareCall(node)) return Binding.Product;
  // 1.2×10³ is written as a product.
  if (node.kind === "rational" && node.style?.notation === "scientific") {
    return Binding.Product;
  }
  if (node.kind !== "apply") return Binding.Atom;
  switch (node.operator) {
    case "add":
      return Binding.Sum;
    case "negate":
    case "plusMinus":
      return Binding.Negative;
    case "divide":
      if (node.style?.notation !== "obelus") return Binding.Atom;
    // An obelus binds like a written product.
    // falls through
    case "multiply":
      return node.args[0] && binding(node.args[0]) === Binding.Negative
        ? Binding.Negative
        : Binding.Product;
    case "power":
      return Binding.Power;
    default:
      return Binding.Atom;
  }
}

/**
 * The beads of `root`, as someone would type it, or nothing for what this
 * can't write yet: numbers, symbols, π and e, sums (a negative term after
 * the first as subtraction, unless it's written after a plus, and a ± term
 * as `a ± b`), negatives, ±, products, quotients, powers, roots, absolute values, calls
 * and tuples. Operators are written as their style records: a product with
 * `×` or `·`, a quotient with `÷` (a slash is written as a fraction bar, as
 * by default), an absolute value as `abs(x)`, and a power on a function's
 * name as `sin²(x)`. A call is written without parentheses where its style
 * asks and that reads back, a logarithm's base as a subscript on `log`,
 * and a tuple in its own brackets. A rational is
 * written in the notation
 * its style records (an integer or a fraction by default, or a decimal,
 * mixed number, percent or scientific notation, with the places, scale and
 * sign the style asks for), and a product implicitly where that reads unambiguously,
 * as in `½π`, and with `·` otherwise.
 */
export function writeStrand(root: Node): Strand | undefined {
  /** `node`'s beads, in parentheses if it binds looser than `minimum`. */
  const wrap = (node: Node, minimum: Binding): Strand | undefined => {
    const written = write(node);
    if (!written) return undefined;
    return binding(node) < minimum ? bracketed(written) : written;
  };

  /** Each of `nodes` written, or nothing if any can't be. */
  const each = (
    nodes: readonly Node[],
    one: (node: Node, i: number) => Strand | undefined,
  ): Strand[] | undefined => {
    const written: Strand[] = [];
    for (const [i, n] of nodes.entries()) {
      const strand = one(n, i);
      if (!strand) return undefined;
      written.push(strand);
    }
    return written;
  };

  const write = (node: Node): Strand | undefined => {
    // Each pair of brackets, the first outermost.
    const written = writeUngrouped(node);
    return (
      written &&
      (node.style?.grouped ?? []).reduceRight(
        (inside, bracket) => bracketed(inside, bracket),
        written,
      )
    );
  };

  const writeUngrouped = (node: Node): Strand | undefined => {
    switch (node.kind) {
      case "rational":
        return writeRational(node);
      case "symbol": {
        if (!node.subscript) return chars(node.name);
        const sub = write(node.subscript);
        return sub && [...chars(node.name), bead(subsup, {}, { sub })];
      }
      case "constant": {
        const text =
          constantText[node.name] ??
          (isKnownFunction(node.name) ? node.name : undefined);
        return text === undefined ? undefined : chars(text);
      }
      case "call": {
        const function_ = write(node.function);
        // A logarithm's base is written as a subscript on its name, as in
        // log₂(8), which the name parselet reads as the second argument.
        const base = logBase(node);
        const sub = base && write(base);
        const args = each(base ? [node.args[0]!] : node.args, (arg) =>
          write(arg),
        );
        if (!function_ || !args || (base && !sub)) return undefined;
        const name = sub
          ? [...function_, bead(subsup, {}, { sub })]
          : function_;
        if (isBareCall(node)) return [...name, ...args[0]!];
        return [...name, ...bracketed(joined(args, ","))];
      }
      case "tuple": {
        const elements = each(node.elements, (e) => wrap(e, Binding.Sum));
        const brackets = node.style?.brackets ?? "round";
        const list = elements && joined(elements, ",");
        return list && (brackets === "none" ? list : bracketed(list, brackets));
      }
      case "apply":
        return writeApply(node);
      default:
        return undefined;
    }
  };

  const writeApply = (node: Node & { kind: "apply" }): Strand | undefined => {
    const { args } = node;
    switch (node.operator) {
      case "add": {
        const terms = each(args, (term, i) => {
          if (i === 0) return wrap(term, Binding.Sum);
          // A negative term is written as subtracting its opposite, which
          // may be negative itself, as in 3 − −2 (structs ADR 0001).
          const opposite = oppositeOf(term);
          if (opposite) {
            const written = wrap(opposite, Binding.Negative);
            return written && [...chars("−"), ...written];
          }
          // A ± term is written as `a ± b`, the same way (structs ADR 0001).
          if (isPlusMinus(term) && !term.style?.grouped) {
            const written = wrap(term.args[0]!, Binding.Negative);
            return written && [...chars("±"), ...written];
          }
          const written = wrap(term, Binding.Sum);
          return written && [...chars("+"), ...written];
        });
        return terms?.flat();
      }
      case "negate": {
        const written = args[0] && wrap(args[0], Binding.Product);
        return written && [...chars("−"), ...written];
      }
      case "plusMinus": {
        // A unary `±` takes scripts but not products: `±2x` is (±2)x.
        const written = args[0] && wrap(args[0], Binding.Power);
        return written && [...chars("±"), ...written];
      }
      case "multiply": {
        const factors = each(args, (factor, i) =>
          wrap(factor, i === 0 ? Binding.Negative : Binding.Product),
        );
        if (!factors) return undefined;
        const sign = node.style?.sign;
        return factors.flatMap((factor, i) => {
          if (i === 0) return factor;
          if (sign === "times") return [...chars("×"), ...factor];
          if (sign === "dot") return [...chars("·"), ...factor];
          // Implicit, as by default, where that reads unambiguously; `sin x`
          // would read the factor after it as its argument.
          const implicit =
            startsWithLetterOrBracket(factor) &&
            !(isBareCall(args[i - 1]!) && !args[i - 1]!.style?.grouped);
          return implicit ? factor : [...chars("·"), ...factor];
        });
      }
      case "divide": {
        if (node.style?.notation === "obelus") {
          const [a, b] = args;
          const left = a && wrap(a, Binding.Negative);
          const right = b && wrap(b, Binding.Product + 1);
          return left && right && [...left, ...chars("÷"), ...right];
        }
        // A slash isn't something the input reads, so it's a fraction bar
        // too, as by default.
        const [numerator, denominator] = args.map(write);
        return (
          numerator &&
          denominator && [bead(fraction, {}, { numerator, denominator })]
        );
      }
      case "power": {
        const [base, exponent] = args;
        if (node.style?.onFunction && base?.kind === "call") {
          // The exponent on the function's name, as in sin²(x).
          const name = write(base.function);
          const sup = exponent && write(exponent);
          const called = each(base.args, (arg) => write(arg));
          if (!name || !sup || !called) return undefined;
          return [
            ...name,
            bead(subsup, {}, { sup }),
            ...bracketed(joined(called, ",")),
          ];
        }
        const written = base && wrap(base, Binding.Atom);
        const sup = exponent && write(exponent);
        return written && sup && [...written, bead(subsup, {}, { sup })];
      }
      case "root": {
        const [radicand, index] = args.map(write);
        if (!radicand) return undefined;
        if (!index) return undefined;
        // An index of 2 is unwritten unless it's shown.
        const unwritten =
          !node.style?.showIndex &&
          args[1]?.kind === "rational" &&
          args[1].numerator === "2" &&
          args[1].denominator === "1";
        return [
          bead(radical, {}, unwritten ? { radicand } : { radicand, index }),
        ];
      }
      case "abs": {
        const inner = args[0] && write(args[0]);
        if (!inner) return undefined;
        return node.style?.notation === "function"
          ? [...chars("abs"), ...bracketed(inner)]
          : [...chars("|"), ...inner, ...chars("|")];
      }
      default:
        return undefined;
    }
  };

  return write(root);
}

/** A fraction bead of two strands of digits. */
const fractionBead = (numerator: string, denominator: string): Bead =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

/**
 * A rational in the notation its style asks for: an integer or a fraction by
 * default, or a decimal, mixed number, percent or scientific notation, with
 * the formatting choices the style records.
 */
function writeRational(node: Rational): Strand {
  const spelling = spellRational(node);
  const sign = spelling.negative ? chars("−") : [];
  switch (spelling.notation) {
    case "integer":
    case "decimal":
      return [...sign, ...chars(spelling.digits)];
    case "fraction":
      return spelling.signOnNumerator
        ? [fractionBead(`−${spelling.numerator}`, spelling.denominator)]
        : [...sign, fractionBead(spelling.numerator, spelling.denominator)];
    case "mixed":
      return [
        ...sign,
        ...chars(spelling.whole),
        fractionBead(spelling.numerator, spelling.denominator),
      ];
    case "percent":
      return [...sign, ...chars(`${spelling.digits}%`)];
    case "scientific": {
      const { exponent } = spelling;
      const power = exponent < 0 ? `−${-exponent}` : String(exponent);
      return [
        ...sign,
        ...chars(`${spelling.mantissa}×10`),
        bead(subsup, {}, { sup: chars(power) }),
      ];
    }
  }
}

/**
 * `node`'s opposite when it's written as a negative after a minus: −a, or
 * −3. A negation written after a plus, as in `a + −b`, isn't.
 */
function oppositeOf(node: Node): Node | undefined {
  if (node.style?.grouped) return undefined;
  if (node.kind === "apply" && node.operator === "negate") {
    return node.style?.afterPlus ? undefined : node.args[0];
  }
  if (isNegative(node) && node.kind === "rational") {
    // Style holds formatting only, so the opposite keeps it.
    return { ...node, numerator: node.numerator.slice(1) };
  }
  return undefined;
}

/** Whether `node` is a unary `±`. */
const isPlusMinus = (node: Node): node is Apply<"plusMinus"> =>
  node.kind === "apply" && node.operator === "plusMinus";

/** `strands` with a char between each two. */
function joined(strands: readonly Strand[], separator: string): Strand {
  return strands.flatMap((strand, i) =>
    i === 0 ? strand : [...chars(separator), ...strand],
  );
}

/**
 * Whether a factor can follow another with nothing between them: it starts
 * with a letter, a bracket or a root, as `π`, `(x + 1)` and `√2` do, not a
 * digit or a fraction, which would run into the number before it.
 */
function startsWithLetterOrBracket(strand: Strand): boolean {
  const [first] = strand;
  if (!first) return false;
  if (first.type === "radical") return true;
  if (first.type !== "char") return false;
  const value = (first.properties as { value: string }).value;
  return /^[\p{L}([|]$/u.test(value);
}
