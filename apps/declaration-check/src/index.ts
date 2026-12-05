// Everything here is exported with an inferred type, as a third-party
// library of extensions would export it. If a type its declaration needs
// isn't on a package's entry, `tsc` reports TS2883 (root ADR 0004's
// amendment).

import { defineLeafParselet } from "@math-libraries/parse";
import { apply } from "@math-libraries/structs";
import {
  bead,
  bracketsGrammar,
  col,
  colArray,
  defaultGrammar,
  defineBeadType,
  defineGrammarPiece,
  defineGrammarPreset,
  fractionsGrammar,
  grid,
  isBead,
  matricesGrammar,
  namesGrammar,
  numbersGrammar,
  operatorsGrammar,
  parseSlot,
  radicalsGrammar,
  row,
  rowArray,
  scriptsGrammar,
  slot,
  systemsGrammar,
  type StructsParselet,
  type StructsWriter,
} from "@math-libraries/strands";
import {
  beside,
  bracketDepth,
  caretMatches,
  defaults,
  defineBead,
  defineKeyHandler,
  definePlugin,
  definePreset,
  defineShorthand,
  editing,
  fractions,
  greek,
  integrals,
  limits,
  mark,
  matrices,
  matrixResizing,
  names,
  parameters,
  piecewiseFunctions,
  radicals,
  renderSlot,
  screenReader,
  scripts,
  scrubbableDecimals,
  sums,
  symbols,
  systems,
  typing,
  uprightNames,
} from "@math-libraries/input";

// Bead types, with each kind of layout.

export const binomial = defineBeadType({
  name: "binomial",
  layout: row(col(slot("n"), slot("k"))),
  serialize: {
    plainText: (_, write) => ({
      text: `C(${write({ slot: "n" }).text}, ${write({ slot: "k" }).text})`,
      closed: true,
    }),
    latex: (_, write) =>
      `\\binom{${write({ slot: "n" })}}{${write({ slot: "k" })}}`,
  },
});

export const table = defineBeadType({
  name: "table",
  layout: grid("cells", slot("entry")),
  serialize: {
    plainText: () => ({ text: "table", closed: true }),
    latex: () => "\\text{table}",
  },
});

export const tuple = defineBeadType({
  name: "tuple",
  layout: rowArray("items", slot("item")),
  serialize: {
    plainText: () => ({ text: "tuple", closed: true }),
    latex: () => "\\text{tuple}",
  },
});

export const cases = defineBeadType({
  name: "cases",
  layout: colArray("cases", row(slot("value"), slot("condition"))),
  serialize: {
    plainText: () => ({ text: "cases", closed: true }),
    latex: () => "\\text{cases}",
  },
});

/**
 * AI-GENERATED DESCRIPTION: A layout helper whose item layout is only known to
 * be a template.
 */
export const itemsOf = (template: Parameters<typeof rowArray>[1]) =>
  rowArray("items", template);

// A parselet, a writer, a grammar piece and a grammar preset.

export const binomialParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(binomial));
    if (taken === undefined) return undefined;
    const n = parseSlot(reader, taken, { slot: "n" });
    const k = parseSlot(reader, taken, { slot: "k" });
    return n && k && apply("binomial", [n, k]);
  },
});

export const binomialWriter: StructsWriter = {
  write: (node, w) =>
    node.kind === "apply" && node.operator === "binomial"
      ? [
          bead(
            binomial,
            {},
            { n: w.slot(node.args[0]!), k: w.slot(node.args[1]!) },
          ),
        ]
      : undefined,
};

export const binomialsGrammar = defineGrammarPiece(
  "binomials",
  (_options?: { strict?: boolean }) => ({
    beadTypes: ["binomial"],
    parselets: [binomialParselet],
    writers: [binomialWriter],
  }),
);

export const myGrammar = defineGrammarPreset("myGrammar", [
  numbersGrammar,
  namesGrammar,
  binomialsGrammar,
]);

export const myConfiguredGrammar = myGrammar({ binomials: { strict: true } });

// A bead, a plugin and a preset.

export const binomialBead = defineBead({
  ...binomial,
  render: () =>
    beside([mark("("), renderSlot("n"), renderSlot("k"), mark(")")]),
  read: { name: "binomial", slots: { n: { name: "n" }, k: { name: "k" } } },
});

export const tableBead = defineBead({
  ...table,
  render: () => mark("table"),
  read: {
    name: "table",
    slots: { entry: { name: "entry" } },
    arrays: { cells: { item: "cell" } },
  },
});

export const tupleBead = defineBead({
  ...tuple,
  render: () => mark("tuple"),
  read: {
    name: "tuple",
    slots: { item: { name: "item" } },
    arrays: { items: { item: "item" } },
  },
});

export const casesBead = defineBead({
  ...cases,
  render: () => mark("cases"),
  read: {
    name: "cases",
    slots: { value: { name: "value" }, condition: { name: "condition" } },
    arrays: { cases: { item: "case" } },
  },
});

export const binomialKey = defineKeyHandler({
  keys: "Ctrl+b",
  handle: () => {},
});

export const binomialShorthand = defineShorthand({
  match: "binom",
  replace: () => [],
});

export const binomials = definePlugin(
  "binomials",
  (_options?: { shorthand?: boolean }) => ({
    beads: [binomialBead],
    keyHandlers: [binomialKey],
    shorthands: [binomialShorthand],
  }),
);

export const myPreset = definePreset("myPreset", [
  typing,
  fractions,
  binomials,
]);

export const myConfiguredPreset = myPreset({ fractions: false });

// The built-in units, called with and without options.

export const strandsUnits = [
  defaultGrammar(),
  bracketsGrammar(),
  fractionsGrammar(),
  matricesGrammar(),
  namesGrammar(),
  numbersGrammar(),
  operatorsGrammar(),
  radicalsGrammar(),
  scriptsGrammar(),
  systemsGrammar(),
] as const;

export const typingUnit = typing({ keyMap: { "/": "÷" } });
export const fractionsUnit = fractions({ slashKey: false });
export const screenReaderUnit = screenReader({ spokenFunctions: {} });
export const matrixResizingUnit = matrixResizing({ handle: "grip" });
export const uprightNamesUnit = uprightNames();
export const defaultsUnit = defaults({ sums: false });

export const inputUnits = [
  typing(),
  editing(),
  screenReader(),
  greek(),
  uprightNames(),
  symbols(),
  names(),
  bracketDepth(),
  fractions(),
  scripts(),
  radicals(),
  matrices(),
  matrixResizing(),
  parameters(),
  scrubbableDecimals(),
  systems(),
  piecewiseFunctions(),
  sums(),
  integrals(),
  limits(),
  caretMatches(),
  defaults(),
] as const;
