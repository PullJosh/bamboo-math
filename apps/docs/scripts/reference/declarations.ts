// Writes an export's declaration as TypeScript, for the code block at the top
// of its page.

import { format } from "prettier";
import {
  type DeclarationReflection,
  type ParameterReflection,
  ReflectionKind,
  type SignatureReflection,
  type TypeParameterReflection,
} from "typedoc";

export function declarationSource(
  reflection: DeclarationReflection,
  name: string,
): string {
  const typeParameters = renderTypeParameters(reflection.typeParameters);
  if (reflection.kindOf(ReflectionKind.Function)) {
    return (reflection.signatures ?? [])
      .map(
        (signature) =>
          `declare function ${name}${renderSignature(signature, ":")};`,
      )
      .join("\n");
  }
  if (reflection.kindOf(ReflectionKind.Variable)) {
    const keyword = reflection.flags.isConst ? "const" : "let";
    return `declare ${keyword} ${name}: ${reflection.type?.toString() ?? "unknown"};`;
  }
  if (reflection.kindOf(ReflectionKind.TypeAlias)) {
    return `type ${name}${typeParameters} = ${reflection.type?.toString() ?? "unknown"};`;
  }
  if (reflection.kindOf(ReflectionKind.Interface)) {
    const heritage = reflection.extendedTypes?.length
      ? ` extends ${reflection.extendedTypes.join(", ")}`
      : "";
    return `interface ${name}${typeParameters}${heritage} {\n${renderMembers(reflection)}}`;
  }
  if (reflection.kindOf(ReflectionKind.Class)) {
    const abstract = reflection.flags.isAbstract ? "abstract " : "";
    const extended = reflection.extendedTypes?.length
      ? ` extends ${reflection.extendedTypes.join(", ")}`
      : "";
    const implemented = reflection.implementedTypes?.length
      ? ` implements ${reflection.implementedTypes.join(", ")}`
      : "";
    return `declare ${abstract}class ${name}${typeParameters}${extended}${implemented} {\n${renderMembers(reflection)}}`;
  }
  if (reflection.kindOf(ReflectionKind.Enum)) {
    const members = (reflection.children ?? [])
      .map((member) =>
        member.type
          ? `${propertyName(member.name)} = ${member.type.toString()},`
          : `${member.name},`,
      )
      .join("\n");
    return `declare enum ${name} {\n${members}\n}`;
  }
  if (reflection.kindOf(ReflectionKind.Namespace)) {
    return `declare namespace ${name} {}`;
  }
  return `declare const ${name}: ${reflection.type?.toString() ?? "unknown"};`;
}

function renderMembers(reflection: DeclarationReflection): string {
  const lines: string[] = [];
  for (const signature of reflection.indexSignatures ?? []) {
    lines.push(`${renderIndexSignature(signature)};`);
  }
  for (const member of reflection.children ?? []) {
    const modifiers = [
      member.flags.isProtected ? "protected " : "",
      member.flags.isStatic ? "static " : "",
      member.flags.isAbstract ? "abstract " : "",
      member.flags.isReadonly ? "readonly " : "",
    ].join("");
    const name = propertyName(member.name);
    if (member.kindOf(ReflectionKind.Constructor)) {
      for (const signature of member.signatures ?? []) {
        lines.push(`constructor(${renderParameters(signature.parameters)});`);
      }
    } else if (member.kindOf(ReflectionKind.Method)) {
      const optional = member.flags.isOptional ? "?" : "";
      for (const signature of member.signatures ?? []) {
        lines.push(
          `${modifiers}${name}${optional}${renderSignature(signature, ":")};`,
        );
      }
    } else if (member.kindOf(ReflectionKind.Accessor)) {
      if (member.getSignature) {
        lines.push(
          `${modifiers}get ${name}(): ${member.getSignature.type?.toString() ?? "unknown"};`,
        );
      }
      if (member.setSignature) {
        lines.push(
          `${modifiers}set ${name}(${renderParameters(member.setSignature.parameters)});`,
        );
      }
    } else {
      const optional = member.flags.isOptional ? "?" : "";
      lines.push(
        `${modifiers}${name}${optional}: ${member.type?.toString() ?? "unknown"};`,
      );
    }
  }
  return lines.map((line) => `${line}\n`).join("");
}

export function renderSignature(
  signature: SignatureReflection,
  arrow: ":" | " =>",
): string {
  return `${renderTypeParameters(signature.typeParameters)}(${renderParameters(signature.parameters)})${arrow} ${signature.type?.toString() ?? "void"}`;
}

function renderIndexSignature(signature: SignatureReflection): string {
  const parameter = signature.parameters?.[0];
  return `[${parameter?.name ?? "key"}: ${parameter?.type?.toString() ?? "string"}]: ${signature.type?.toString() ?? "unknown"}`;
}

function renderParameters(
  parameters: ParameterReflection[] | undefined,
): string {
  return (parameters ?? [])
    .map(
      (parameter) =>
        `${parameter.flags.isRest ? "..." : ""}${parameterName(parameter)}${parameter.flags.isOptional ? "?" : ""}: ${parameter.type?.toString() ?? "unknown"}`,
    )
    .join(", ");
}

function renderTypeParameters(
  typeParameters: TypeParameterReflection[] | undefined,
): string {
  if (!typeParameters?.length) return "";
  const rendered = typeParameters.map((parameter) =>
    [
      parameter.flags.isConst ? "const " : "",
      parameter.varianceModifier ? `${parameter.varianceModifier} ` : "",
      parameter.name,
      parameter.type ? ` extends ${parameter.type.toString()}` : "",
      parameter.default ? ` = ${parameter.default.toString()}` : "",
    ].join(""),
  );
  return `<${rendered.join(", ")}>`;
}

/**
 * A destructured parameter has no name of its own, so TypeDoc calls it
 * `__namedParameters`. The reference calls it after its type instead.
 */
export function parameterName(parameter: ParameterReflection): string {
  if (parameter.name !== "__namedParameters") return parameter.name;
  return /Options$/.test(parameter.type?.toString() ?? "")
    ? "options"
    : "params";
}

function propertyName(name: string): string {
  return /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name) ? name : JSON.stringify(name);
}

const formatted = new Map<string, string>();

/**
 * Formats a declaration with Prettier, narrow enough to read without
 * scrolling. Results are kept, since watch mode formats the same
 * declarations again and again.
 */
export async function formatDeclaration(source: string): Promise<string> {
  const cached = formatted.get(source);
  if (cached !== undefined) return cached;
  let result: string;
  try {
    result = await format(source, { parser: "typescript", printWidth: 64 });
  } catch {
    // TypeDoc writes a few types TypeScript can't parse back, such as
    // `unique symbol` outside a declaration. Show those as TypeDoc writes them.
    result = source;
  }
  result = result.trimEnd().replace(/^declare /gm, "");
  formatted.set(source, result);
  return result;
}
