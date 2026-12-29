import {
  defineInfixParselet,
  defineJuxtapositionParselet,
  defineLeafParselet,
  type Parselet,
  type Reader,
} from "@bamboo-math/parse";
import {
  bead,
  chars,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  product,
  sum,
  system,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import { isKnownFunction } from "@bamboo-math/structs";
import { scriptIn, wordChars, type PlainTextToken } from "./tokens.js";

type PlainTextParselet = Parselet<PlainTextToken, Strand, unknown>;
type PlainTextReader = Reader<PlainTextToken, Strand, unknown>;

// How far a slash reaches is all that binding powers decide here. To its
// left it takes everything back to an operator, so `2x/3` is one fraction;
// to its right, one number, name or group, so `1/2x` is ½x.
const operatorPower = 10;
const slashPower = 20;
const sequencePower = 30;

/** Symbols written as other characters, as the input types them. */
const symbolChars: Readonly<Record<string, string>> = {
  "-": "−",
  "*": "⋅",
  "'": "′",
  "+-": "±",
  "-+": "∓",
  "!=": "≠",
  "<=": "≤",
  ">=": "≥",
  "~~": "≈",
  "->": "→",
  "...": "…",
  "⩽": "≤",
  "≦": "≤",
  "⩾": "≥",
  "≧": "≥",
  "‐": "−",
  "‑": "−",
  "∙": "⋅",
  "’": "′",
  "″": "′′",
  "‴": "′′′",
  // The variants, which are characters of their own in a math input.
  "𝜖": "ϵ",
  "𝜙": "ϕ",
};

/**
 * Copies of letters that a math input draws the same as the letter: italic
 * ones, as math copied from a page has, and the micro and ohm signs. Bold and
 * other styles aren't, since those can mean something else.
 */
const letterCopies =
  /^[\u{1D434}-\u{1D467}\u{1D6E2}-\u{1D6FA}\u{1D6FC}-\u{1D714}ℎⅆⅇⅈµΩ]$/u;

/** Characters, as written in beads, that a slash or a sum never reaches past. */
const operatorChars = new Set("+−±∓×⋅·∗÷=≠<>≤≥≈~→↦∈∪∩∖∧∨,;:|");

const written = ({ value }: PlainTextToken) =>
  symbolChars[value] ??
  (letterCopies.test(value) ? value.normalize("NFKC") : value);

/** A bar with a partner is an absolute value's, not an operator. */
const isOperator = (token: PlainTextToken) =>
  token.partner === undefined && operatorChars.has(written(token));

const isSymbol =
  (...values: string[]) =>
  (token: PlainTextToken) =>
    token.kind === "symbol" && values.includes(token.value);

const isSlash = isSymbol("/", "⁄", "∕");

/** Primes and factorials, which go on what's before them. */
const isPostfix = isSymbol("!", "'", "’", "′", "″", "‴");

/** Whether a token is a script, or a `^` or `_` that starts one. */
const isScript = (token: PlainTextToken) =>
  token.kind === "script" || isSymbol("^", "_")(token);

/** `^` for a token that writes or starts a superscript, and `_` for a subscript. */
const scriptSign = (token: PlainTextToken) =>
  token.kind === "script" ? scriptIn(token).sign : token.value;

/** Whether `next` can't start an operand: the end, a closer, or an operator. */
const endsOperand = (reader: PlainTextReader) => {
  const next = reader.peek();
  return (
    next === undefined ||
    (next.partner !== undefined && next.partner < reader.gap) ||
    isOperator(next) ||
    isSlash(next)
  );
};

const charOf = (one: Bead | undefined) =>
  one?.type === "char" ? (one.properties.value as string) : undefined;

/**
 * The beads of a slot: `strand` without the brackets that only group it, as
 * `x+1` for `(x+1)`.
 */
function ungrouped(strand: Strand, [open, close] = "()"): Strand {
  if (charOf(strand[0]) !== open || charOf(strand.at(-1)) !== close) {
    return strand;
  }
  let depth = 0;
  for (const [i, one] of strand.entries()) {
    if (charOf(one) === open) depth++;
    if (charOf(one) === close) depth--;
    if (depth === 0 && i < strand.length - 1) return strand;
  }
  return strand.slice(1, -1);
}

/**
 * Parses one number, letter, name or group that's next, without any script
 * after it.
 */
const parseAtom = (reader: PlainTextReader): Strand | undefined =>
  endsOperand(reader)
    ? reader.decline("missingOperand")
    : reader.parseRight({ bindingPower: Infinity });

/** {@link parseAtom}, with a sign allowed in front, as in `x^-1`. */
function parseSignedAtom(reader: PlainTextReader): Strand | undefined {
  const sign = reader.consume(isSymbol("-", "−", "+"));
  const atom = parseAtom(reader);
  return atom && [...(sign ? chars(written(sign)) : []), ...atom];
}

/**
 * Parses what a slash takes on its right: an atom with its scripts, primes
 * and factorials.
 */
function parseDenominator(
  reader: PlainTextReader,
  left: Strand,
): Strand | undefined {
  // `dy/dx` is one fraction, not `dy/d` times x.
  const [d, variable] = [reader.peek(), reader.peek(1)];
  const isDifferential =
    d !== undefined &&
    written(d) === "d" &&
    variable?.kind === "symbol" &&
    /^\p{L}$/u.test(variable.value) &&
    !variable.spaced &&
    left.some((one) => charOf(one) === "d");
  if (isDifferential) reader.consume();
  let result = parseSignedAtom(reader);
  if (result === undefined) return undefined;
  if (isDifferential) result = [...chars("d"), ...result];
  for (;;) {
    const next = reader.peek();
    if (next === undefined) return result;
    if (isScript(next)) {
      const scripts = parseScripts(reader);
      if (scripts === undefined) return undefined;
      result = [...result, bead(subsup, {}, scripts)];
    } else if (isPostfix(next)) {
      result = [...result, ...chars(written(reader.consume()!))];
    } else {
      return result;
    }
  }
}

/**
 * Parses the run of `^`, `_` and raised or lowered characters that's next, at
 * most one of each kind, in either order. A second of the same kind raises the
 * first: `x^2^3` is x^(2^3).
 */
function parseScripts(
  reader: PlainTextReader,
): { sup: Strand | null; sub: Strand | null } | undefined {
  let sup: Strand | null = null;
  let sub: Strand | null = null;
  for (;;) {
    const script = reader.consume(isScript);
    if (script === undefined) return { sup, sub };
    const sign = scriptSign(script);
    let argument: Strand;
    if (script.kind === "script") argument = chars(scriptIn(script).text);
    else {
      const atom = parseSignedAtom(reader);
      if (atom === undefined) return undefined;
      argument = ungrouped(ungrouped(atom), "{}");
    }
    const next = reader.peek();
    if (next && isScript(next) && scriptSign(next) === sign) {
      const nested = parseScripts(reader);
      if (nested === undefined) return undefined;
      argument = [...argument, bead(subsup, {}, nested)];
    }
    if (sign === "^") sup = [...(sup ?? []), ...argument];
    else sub = [...(sub ?? []), ...argument];
  }
}

/** Things side by side write their beads side by side. */
const sequenceParselet: PlainTextParselet = defineJuxtapositionParselet({
  bindingPower: sequencePower,
  combine: (left, right) => [...left, ...right],
});

/** `a/b` writes a fraction, dropping parentheses around either part. */
const slashParselet: PlainTextParselet = defineInfixParselet({
  bindingPower: slashPower,
  associativity: "left",
  operator: isSlash,
  parse(reader, left) {
    const right = parseDenominator(reader, left);
    if (right === undefined) return undefined;
    return [
      bead(
        fraction,
        {},
        { numerator: ungrouped(left), denominator: ungrouped(right) },
      ),
    ];
  },
});

/** The beads of `first` and any operators after it, then what they join. */
function parseAfterOperator(
  reader: PlainTextReader,
  first: PlainTextToken,
): Strand | undefined {
  const operators = [first];
  let next;
  while ((next = reader.consume(isOperator))) operators.push(next);
  const beads = operators.flatMap((token) => chars(written(token)));
  // Nothing after it is fine: text can be half written, as `x+` is.
  next = reader.peek();
  if (
    next === undefined ||
    (next.partner !== undefined && next.partner < reader.gap)
  ) {
    return beads;
  }
  const right = reader.parseRight({ bindingPower: operatorPower });
  return right && [...beads, ...right];
}

/** Operators, relations, commas and lone bars, between things or after them. */
const operatorParselet: PlainTextParselet = defineInfixParselet({
  bindingPower: operatorPower,
  associativity: "left",
  operator: isOperator,
  parse(reader, left, operator) {
    const right = parseAfterOperator(reader, operator);
    return right && [...left, ...right];
  },
});

/** An operator with nothing before it, such as a sign. */
const leadingOperatorParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    if (reader.juxtaposed) return undefined;
    const operator = reader.consume(isOperator);
    return operator && parseAfterOperator(reader, operator);
  },
});

/** The token at `index` of the source. */
const tokenAt = (reader: PlainTextReader, index: number) =>
  reader.peek(index - reader.gap);

/** The range of tokens inside a bracket, or of an item in a comma list. */
type Range = readonly [start: number, end: number];

/** The items, split at commas, between the bracket at `index` and its partner. */
function itemsIn(reader: PlainTextReader, index: number): Range[] {
  const end = tokenAt(reader, index)!.partner!;
  const items: Range[] = [];
  let start = index + 1;
  for (let i = start; i < end; i++) {
    const token = tokenAt(reader, i)!;
    if (token.partner !== undefined) i = token.partner;
    else if (token.value === ",") {
      items.push([start, i]);
      start = i + 1;
    }
  }
  return [...items, [start, end]];
}

/**
 * The cells of a group of groups, such as `[[a,b],[c,d]]`: one list for each
 * inner group, which must open with `open` and close with `close` and all be
 * as long. `undefined` if the bracket at the reader's gap isn't one.
 */
function cellsIn(
  reader: PlainTextReader,
  open: string,
  close: string,
): Range[][] | undefined {
  const rows: Range[][] = [];
  for (const [start, end] of itemsIn(reader, reader.gap)) {
    const first = tokenAt(reader, start);
    if (first?.value !== open || first.partner !== end - 1) return undefined;
    if (tokenAt(reader, end - 1)!.value !== close) return undefined;
    rows.push(itemsIn(reader, start));
  }
  return rows.every((row) => row.length === rows[0]!.length) ? rows : undefined;
}

const skipTo = (reader: PlainTextReader, index: number) => {
  while (reader.gap < index) reader.consume();
};

/** Parses all of `range`, which is ahead, or nothing at all if it's empty. */
function parseRange(
  reader: PlainTextReader,
  [start, end]: Range,
): Strand | undefined {
  skipTo(reader, start);
  if (start === end) return [];
  const result = reader.parseRight({ bindingPower: -Infinity, end });
  return reader.gap === end ? result : undefined;
}

/** Parses each of `rows` of cells, and takes the bracket that ends them. */
function parseCells(
  reader: PlainTextReader,
  rows: readonly Range[][],
): Strand[][] | undefined {
  const end = reader.peek()!.partner!;
  const parsed: Strand[][] = [];
  for (const row of rows) {
    const cells: Strand[] = [];
    for (const range of row) {
      const cell = parseRange(reader, range);
      if (cell === undefined) return undefined;
      cells.push(cell);
    }
    parsed.push(cells);
  }
  skipTo(reader, end + 1);
  return parsed;
}

/** `[[a,b],[c,d]]` writes a matrix bead. */
const matrixParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const next = reader.peek();
    if (next?.value !== "[" || next.partner === undefined) return undefined;
    if (tokenAt(reader, next.partner)!.value !== "]") return undefined;
    const ranges = cellsIn(reader, "[", "]");
    const rows = ranges && parseCells(reader, ranges);
    if (rows === undefined) return undefined;
    const cells = rows.map((row) => row.map((entry) => ({ entry })));
    return [bead(matrix, {}, { cells })];
  },
});

/**
 * Whether `range` is only the word "otherwise" or "else", in double quotes or
 * not. The word is letters among the tokens, since anywhere else that's what
 * it means.
 */
function isOtherwise(reader: PlainTextReader, [start, end]: Range): boolean {
  let text = "";
  for (let i = start; i < end; i++) text += tokenAt(reader, i)!.value;
  return /^(["“]?)(otherwise|else)(["”]?)$/.test(text);
}

/**
 * `{(x, if x>=0),(-x, if x<0):}` writes a piecewise bead, and
 * `{(x+y=1),(x-y=3):}`, with one part in each group, a system bead. In
 * `{(1, if x>0),(0, otherwise):}`, the last value is the bead's `otherwise`.
 */
const casesParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const next = reader.peek();
    if (next?.value !== "{" || next.partner === undefined) return undefined;
    if (tokenAt(reader, next.partner)!.value !== ":}") return undefined;
    const ranges = cellsIn(reader, "(", ")");
    const width = ranges?.[0]!.length;
    if (ranges === undefined || (width !== 1 && width !== 2)) return undefined;
    if (width === 1) {
      const lines = parseCells(reader, ranges);
      const equations = lines?.map(([equation]) => ({ equation: equation! }));
      return equations && [bead(system, {}, { equations })];
    }
    const hasOtherwise =
      ranges.length > 1 && isOtherwise(reader, ranges.at(-1)![1]!);
    const conditions = ranges.map(([, condition]) => condition!);
    if (hasOtherwise) conditions.pop();
    const startsWithIf = conditions.every(
      ([start]) => tokenAt(reader, start)?.value === "if",
    );
    const rows = parseCells(
      reader,
      ranges.map(([value], i) => {
        const condition = conditions[i];
        if (!condition) return [value!];
        const [start, end] = condition;
        return [value!, [startsWithIf ? start + 1 : start, end]];
      }),
    );
    const otherwise = hasOtherwise ? rows?.pop()![0] : undefined;
    const cases = rows?.map(([value, condition]) => ({
      value: value!,
      condition: condition!,
    }));
    const separator = startsWithIf ? "if" : ",";
    return cases && [bead(piecewise, { separator }, { cases, otherwise })];
  },
});

const isDigits = (strand: Strand) =>
  strand.length > 0 && strand.every((one) => /^\d$/.test(charOf(one) ?? ""));

/** A lone fraction, or a mixed number: what plain text must bracket to place. */
const isFraction = (strand: Strand) =>
  strand.at(-1)?.type === "fraction" &&
  (strand.length === 1 || isDigits(strand.slice(0, -1)));

/**
 * Brackets and absolute value bars, with what's between them. Parentheses
 * that only keep a fraction apart from what's beside it, as in `(1/2)x`, are
 * dropped, since a fraction bead needs none. They're kept after a name or a
 * number, where `f(1/2)` is a call, and before a script.
 */
const groupParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const { juxtaposed, gap } = reader;
    const open = reader.consume(
      ({ partner }) => partner !== undefined && partner > gap,
    );
    if (open === undefined) return undefined;
    const inner = parseRange(reader, [gap + 1, open.partner!]);
    if (inner === undefined) return undefined;
    const close = reader.consume()!;
    const next = reader.peek();
    const besideFactor =
      reader.peek(gap - 1 - reader.gap)?.value === "*" ||
      next?.value === "*" ||
      !endsOperand(reader);
    if (
      `${open.value}${close.value}` === "()" &&
      isFraction(inner) &&
      !juxtaposed &&
      besideFactor &&
      !(next && (isScript(next) || isPostfix(next)))
    ) {
      return inner;
    }
    // `:}` closes cases. Around anything else it's a colon and a brace.
    return [...chars(open.value), ...inner, ...chars(close.value)];
  },
});

/** Scripts write a subsup bead on what comes before them. */
const scriptParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const next = reader.peek();
    if (next === undefined || !isScript(next)) return undefined;
    const scripts = parseScripts(reader);
    return scripts && [bead(subsup, {}, scripts)];
  },
});

/** Whether a paired `(` is next, `offset` tokens ahead. */
const isGroupNext = (reader: PlainTextReader, offset = 0) => {
  const next = reader.peek(offset);
  return (
    next?.value === "(" && (next.partner ?? -Infinity) > reader.gap + offset
  );
};

/** Root signs with an index in them, and the index. */
const rootSigns: Readonly<Record<string, string>> = { "∛": "3", "∜": "4" };

/** `sqrt(x)`, `sqrt x`, `√x` or `∛x`, and `root(3)(x)`, write a radical bead. */
const radicalParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const name = reader.consume(
      ({ kind, value }) =>
        value === "√" ||
        Object.hasOwn(rootSigns, value) ||
        (kind === "word" && (value === "sqrt" || value === "root")),
    );
    if (name === undefined) return undefined;
    if (name.value !== "root") {
      // With nothing under it, it's only the word or sign.
      if (endsOperand(reader)) return chars(name.value);
      const radicand = parseAtom(reader);
      const index = rootSigns[name.value];
      return (
        radicand && [
          bead(
            radical,
            {},
            {
              radicand: ungrouped(radicand),
              ...(index && { index: chars(index) }),
            },
          ),
        ]
      );
    }
    const first = reader.peek();
    const both =
      isGroupNext(reader) &&
      isGroupNext(reader, first!.partner! + 1 - reader.gap);
    if (!both) return chars("root");
    const index = parseAtom(reader);
    const radicand = index && parseAtom(reader);
    return (
      radicand && [
        bead(
          radical,
          {},
          { index: ungrouped(index), radicand: ungrouped(radicand) },
        ),
      ]
    );
  },
});

const bigOperators = {
  sum,
  "∑": sum,
  prod: product,
  "∏": product,
  int: integral,
  "∫": integral,
  lim: limit,
} as const;

/**
 * `sum`, `prod`, `int` and `lim`, or `∑`, `∏` and `∫`, write their beads, with the scripts
 * after them as limits: `sum_(i=1)^n`. A slash after one doesn't take it into the fraction.
 */
const bigOperatorParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const word = reader.consume(({ value }) =>
      Object.hasOwn(bigOperators, value),
    );
    if (word === undefined) return undefined;
    const scripts = parseScripts(reader);
    if (scripts === undefined) return undefined;
    const type = bigOperators[word.value as keyof typeof bigOperators];
    const sign = bead(type, {}, { upper: scripts.sup, lower: scripts.sub });
    if (endsOperand(reader)) return [sign];
    const body = reader.parseRight({ bindingPower: operatorPower });
    return body && [sign, ...body];
  },
});

/**
 * The name of a function, with its scripts and the group after it, so that
 * `1/sin(x)` has all of `sin(x)` in its denominator.
 */
const functionParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const name = reader.consume(
      ({ kind, value }) => kind === "word" && isKnownFunction(value),
    );
    if (name === undefined) return undefined;
    const letters = chars(name.value);
    const next = reader.peek();
    let scripts: Strand = [];
    if (next && isScript(next)) {
      const parsed = parseScripts(reader);
      if (parsed === undefined) return undefined;
      scripts = [bead(subsup, {}, parsed)];
    }
    if (!isGroupNext(reader)) return [...letters, ...scripts];
    const group = reader.parseRight({
      bindingPower: Infinity,
      juxtaposed: true,
    });
    return group && [...letters, ...scripts, ...group];
  },
});

/**
 * A number. After a space and another operand, a number starts its own
 * fraction, so `2 1/3` is a mixed number and `x 1/2` is x times ½.
 */
const numberParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const number = reader.consume(({ kind }) => kind === "number");
    if (number === undefined) return undefined;
    const digits = chars(number.value);
    const [slash, below] = [reader.peek(), reader.peek(1)];
    if (
      reader.juxtaposed &&
      number.spaced &&
      slash &&
      isSlash(slash) &&
      below?.kind === "number"
    ) {
      reader.consume();
      reader.consume();
      const denominator = chars(below.value);
      return [bead(fraction, {}, { numerator: digits, denominator })];
    }
    return digits;
  },
});

/**
 * A character that is a whole fraction, such as `½`. A script after it goes on
 * all of it, which takes parentheses, as `(1/2)^2` does.
 */
const fractionCharParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const token = reader.consume(({ value }) => /^[¼-¾⅐-⅞↉]$/.test(value));
    if (token === undefined) return undefined;
    const [above, below] = token.value.normalize("NFKD").split("⁄");
    const half = bead(
      fraction,
      {},
      { numerator: chars(above!), denominator: chars(below!) },
    );
    const next = reader.peek();
    return next && (isScript(next) || isPostfix(next))
      ? [...chars("("), half, ...chars(")")]
      : [half];
  },
});

/** Any other word or symbol writes its characters. */
const characterParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const token = reader.consume(
      (next) =>
        !isSlash(next) &&
        !isSymbol("^", "_")(next) &&
        !isOperator(next) &&
        next.partner === undefined,
    );
    if (token === undefined) return undefined;
    if (token.kind === "word") {
      return chars(
        Object.hasOwn(wordChars, token.value)
          ? wordChars[token.value]!
          : token.value,
      );
    }
    // A whole grapheme is one char, even where it's several code points.
    const value = written(token);
    return value !== token.value || chars(value).length === 1 || value === ":}"
      ? chars(value)
      : [{ ...chars("x")[0]!, properties: { value } }];
  },
});

/** The parselets that read plain text into beads, in the order they're tried. */
export const plainTextParselets: readonly PlainTextParselet[] = [
  matrixParselet,
  casesParselet,
  groupParselet,
  radicalParselet,
  bigOperatorParselet,
  functionParselet,
  numberParselet,
  fractionCharParselet,
  scriptParselet,
  leadingOperatorParselet,
  characterParselet,
  slashParselet,
  operatorParselet,
  sequenceParselet,
];
