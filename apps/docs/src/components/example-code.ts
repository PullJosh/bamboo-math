// Code as the examples and the editor run it. The reference generator runs
// each example's code when it builds the Examples pages, and the editor
// (src/editor) runs what's written in it, the same way: with the packages'
// exports in scope and the last expression's value shown.
//
// The editor has two parts: the struct, code whose last expression builds
// the struct (`input`), with structs' exports in scope, and the computation,
// code whose last expression gives the result, with compute's exports in
// scope too. An example's code is the two run as one: `const input = …`
// declares the struct, and what follows computes with it.

import ts from "typescript";

/** What's written in the editor: the struct, then code that computes. */
export interface Draft {
  /**
   * Code ending in an expression, which builds the struct. The struct is
   * `input` in `compute`.
   */
  struct: string;
  /**
   * Code ending in an expression, the result. The names the struct's code
   * declares are in scope.
   */
  compute: string;
}

/** A part whose code can't give a value: its last statement isn't an expression. */
export interface Problem {
  part: keyof Draft;
  message: string;
}

/** What running a program's body returns. */
export interface Out {
  threw: boolean;
  error?: unknown;
  /** The part that was running when it threw. */
  stage?: keyof Draft;
  input?: unknown;
  context?: unknown;
  /** Whether `compute` gave a value: its last statement ran. */
  hasValue?: boolean;
  value?: unknown;
}

/**
 * The draft as a JavaScript function body that runs the struct's code, then
 * the computation's, and returns an `Out`: the struct, the result, and the
 * `input` and `context` they declare, as soon as they declare them, so code
 * that throws still has its input. The packages' exports are left to the
 * function's parameters. With `report`, the body calls `__report(out)` once
 * the struct is built, before the computation runs: the function takes
 * `__report` too.
 */
export function programOf(
  draft: Draft,
  { report = false }: { report?: boolean } = {},
): {
  body: string;
  problems: Problem[];
} {
  const problems: Problem[] = [];
  const lines = [
    "const __out = { threw: false };",
    "try {",
    ...partOf(draft.struct, "struct", problems),
    ...(report ? ["__report(__out);"] : []),
    ...partOf(draft.compute, "compute", problems),
    "} catch (error) {",
    "  __out.threw = true;",
    "  __out.error = error;",
    "}",
    "return __out;",
  ];
  return { body: lines.join("\n"), problems };
}

/** One part's statements, with its last expression's value kept. */
function partOf(
  code: string,
  part: keyof Draft,
  problems: Problem[],
): string[] {
  const javascript = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.Preserve,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const file = ts.createSourceFile(
    `${part}.js`,
    javascript,
    ts.ScriptTarget.ES2022,
  );
  // TypeScript adds "use strict" to code that isn't a module.
  const statements = file.statements.filter(
    (statement) =>
      !(
        ts.isExpressionStatement(statement) &&
        ts.isStringLiteral(statement.expression) &&
        statement.expression.text === "use strict"
      ),
  );
  // Nothing written, or only comments.
  if (statements.length === 0) return [];
  const last = statements.at(-1);
  const shown = last && ts.isExpressionStatement(last) ? last : undefined;
  if (!shown) {
    problems.push({
      message:
        part === "struct"
          ? "The struct's code ends in an expression: the struct it builds."
          : "The code ends in an expression: the value it shows.",
      part,
    });
  }
  return [
    `__out.stage = ${JSON.stringify(part)};`,
    ...statements.map((statement) => {
      const text = statement.getText(file);
      if (statement === shown) {
        const expression = shown.expression.getText(file);
        return part === "struct"
          ? `const input = (${expression});\n__out.input = input;`
          : `__out.value = (${expression});\n__out.hasValue = true;`;
      }
      if (!ts.isVariableStatement(statement)) return text;
      const kept = statement.declarationList.declarations.flatMap(
        (declaration) =>
          ts.isIdentifier(declaration.name) &&
          ["context", "input"].includes(declaration.name.text)
            ? [`__out.${declaration.name.text} = ${declaration.name.text};`]
            : [],
      );
      return [text, ...kept].join("\n");
    }),
  ];
}

/**
 * An example's code split as the editor shows it. Code that declares
 * `const input = …` is split there: the struct is the code up to it, ending
 * in what it declares `input` as, and the computation is the code after it.
 * Code with no input is the struct's when it uses only structs' exports, and
 * otherwise the computation's. So is code whose input needs more than
 * structs to build.
 */
export function splitExample(
  code: string,
  isStructs: (name: string) => boolean,
  isExport: (name: string) => boolean,
): Draft {
  const file = ts.createSourceFile(
    "example.ts",
    code,
    ts.ScriptTarget.ES2022,
    true,
  );
  const onlyStructs = (text: string) =>
    [...identifiersIn(text)].every(
      (name) => !isExport(name) || isStructs(name),
    );
  const declaration = file.statements.find(
    (statement): statement is ts.VariableStatement =>
      ts.isVariableStatement(statement) &&
      statement.declarationList.declarations.length === 1 &&
      ts.isIdentifier(statement.declarationList.declarations[0]!.name) &&
      statement.declarationList.declarations[0]!.name.text === "input",
  );
  const initializer = declaration?.declarationList.declarations[0]!.initializer;
  if (declaration && initializer) {
    const struct = (
      code.slice(0, declaration.getStart(file)) + initializer.getText(file)
    ).trim();
    if (onlyStructs(struct)) {
      return { compute: code.slice(declaration.end).trim(), struct };
    }
    return { compute: code, struct: "" };
  }
  return onlyStructs(code)
    ? { compute: "", struct: code }
    : { compute: code, struct: "" };
}

/** The variables the code names: identifiers that aren't property names. */
export function identifiersIn(code: string): Set<string> {
  const names = new Set<string>();
  const file = ts.createSourceFile(
    "block.ts",
    code,
    ts.ScriptTarget.ES2022,
    true,
  );
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && !isPropertyName(node)) names.add(node.text);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return names;
}

/** Whether the identifier names a property, so isn't a variable. */
function isPropertyName(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isBindingElement(parent) && parent.propertyName === node)
  );
}
