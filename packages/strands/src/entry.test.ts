import { expect, test } from "vitest";
import * as strands from "./index.js";

// Issue #218 decided which names the entry keeps. Types are checked below
// with `@ts-expect-error`, since only values exist at run time.
test("the entry exports exactly the values it keeps", () => {
  expect(Object.keys(strands).sort()).toEqual(
    [
      "bead",
      "bindingPowers",
      "bracketsGrammar",
      "char",
      "chars",
      "col",
      "colArray",
      "defaultGrammar",
      "defineBeadType",
      "defineGrammarPiece",
      "defineGrammarPreset",
      "fraction",
      "fractionsGrammar",
      "grid",
      "integral",
      "isBead",
      "isChar",
      "limit",
      "matricesGrammar",
      "matrix",
      "namesGrammar",
      "numbersGrammar",
      "operatorsGrammar",
      "optional",
      "parseSlot",
      "parseStructs",
      "piecewise",
      "radical",
      "radicalsGrammar",
      "resolveGrammar",
      "row",
      "rowArray",
      "samePath",
      "scriptsGrammar",
      "serializeLatex",
      "serializePlainText",
      "slot",
      "strandAt",
      "subsup",
      "sum",
      "system",
      "systemsGrammar",
      "unknownBeadType",
      "writeStrand",
    ].sort(),
  );
});

// Each line names a type the entry keeps; it must resolve.
export type Kept = [
  strands.Bead,
  strands.Strand,
  strands.SlotContents,
  strands.SlotArrayItem,
  strands.BeadType,
  strands.BeadOf<typeof strands.fraction>,
  strands.BeadSerializers,
  strands.LayoutNode,
  strands.Grammar,
  strands.GrammarPiece,
  strands.StructsParselet,
  strands.Position,
  strands.PathStep,
  strands.SlotAddress,
  strands.StructsParseResult,
  strands.StructsIssue,
  strands.StructsFragment,
  strands.LocatedNode,
  strands.PositionRange,
  strands.NodeRange,
  strands.BeadGroup,
  strands.SymbolBinding,
];

// Each line names a type that went private; it must not resolve.
export type Private = [
  // @ts-expect-error ConsumedBead is private: use isBead and parseSlot.
  strands.ConsumedBead<typeof strands.fraction>,
  // @ts-expect-error BracketParseletOptions is private: use bracketsGrammar.
  strands.BracketParseletOptions,
  // @ts-expect-error NameParseletOptions is private: use namesGrammar.
  strands.NameParseletOptions,
  // @ts-expect-error InfixOperatorOptions is private.
  strands.InfixOperatorOptions,
  // @ts-expect-error InfixOperatorParselet is private.
  strands.InfixOperatorParselet,
  // @ts-expect-error PlainText is private.
  strands.PlainText,
  // @ts-expect-error SerializeLatexOptions is private.
  strands.SerializeLatexOptions,
  // @ts-expect-error PropertiesSchema is private.
  strands.PropertiesSchema,
  // @ts-expect-error GrammarNames is private.
  strands.GrammarNames,
  // @ts-expect-error GrammarPieceContents is private.
  strands.GrammarPieceContents,
  // @ts-expect-error GrammarPieceFactory is private.
  strands.GrammarPieceFactory,
  // @ts-expect-error SlotLocation is private.
  strands.SlotLocation,
  // @ts-expect-error SlotNode is private.
  strands.SlotNode,
  // @ts-expect-error RowNode is private.
  strands.RowNode,
  // @ts-expect-error ColNode is private.
  strands.ColNode,
  // @ts-expect-error RowArrayNode is private.
  strands.RowArrayNode,
  // @ts-expect-error ColArrayNode is private.
  strands.ColArrayNode,
  // @ts-expect-error GridNode is private.
  strands.GridNode,
  // @ts-expect-error TemplateNode is private.
  strands.TemplateNode,
  // @ts-expect-error ArrayTemplate is private.
  strands.ArrayTemplate,
  // @ts-expect-error ArrayLimits is private.
  strands.ArrayLimits,
  // @ts-expect-error GridLimits is private.
  strands.GridLimits,
  // @ts-expect-error SlotAddressOf is private.
  strands.SlotAddressOf<typeof strands.fraction>,
  // @ts-expect-error SlotNamesOf is private.
  strands.SlotNamesOf<typeof strands.fraction>,
  // @ts-expect-error ArrayNamesOf is private.
  strands.ArrayNamesOf<typeof strands.fraction>,
  // @ts-expect-error KnownFunction is structs': import it from there.
  strands.KnownFunction,
];
