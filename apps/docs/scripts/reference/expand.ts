// How the pages show types no entry point exports (root ADR 0004 keeps types
// authors never name out of the entry). They have no page, so each is
// expanded where it's used: an object's fields are listed, and any other type
// is shown as what it stands for.

import type {
  Comment,
  DeclarationReflection,
  ReferenceType,
  SomeType,
} from "typedoc";

import type { Site } from "./model.ts";

import { unexportedTarget } from "./extract.ts";

/**
 * The declaration `type` names, if no entry point exports it. A type another
 * package exports has a page there, even though this package's TypeDoc run
 * only converted it as unexported.
 */
export function unexportedDeclaration(
  site: Site,
  type: SomeType | undefined,
): DeclarationReflection | undefined {
  const target = unexportedTarget(type);
  return target && !site.urlFor(target) ? target : undefined;
}

/** What a parameter or property shows as its type. */
export interface ShownType {
  type: SomeType | undefined;
  /**
   * The unexported alias `type` stands in for, whose comment the page adds
   * under the parameter's or property's own.
   */
  alias?: DeclarationReflection;
}

/**
 * Shows a reference to an unexported type that isn't an object, such as a
 * union of literals, as what it stands for. Everything else is shown as is,
 * since an object's fields are listed instead.
 */
export function shownType(site: Site, type: SomeType | undefined): ShownType {
  const target = unexportedDeclaration(site, type);
  if (target && shownByComment(target)) return { type, alias: target };
  if (
    !target?.type ||
    target.typeParameters?.length ||
    objectFields(site, target.type, undefined, new Set([target]))
  ) {
    return { type };
  }
  const inner = shownType(site, target.type);
  return { type: inner.type, alias: inner.alias ?? target };
}

/**
 * Where a type's fields are being listed, for the error when they can't be.
 * Only a parameter, and the fields inside one, are checked: a return type
 * or other plumbing may stay an unlinked name.
 */
export type Checked = string | undefined;

const problems: string[] = [];

/** A member's comment, which a method or getter keeps on its signature. */
export function memberComment(
  member: DeclarationReflection,
): Comment | undefined {
  return (
    member.comment ??
    member.getSignature?.comment ??
    member.signatures?.[0]?.comment
  );
}

/**
 * The fields to list under a parameter's or property's heading. An inline
 * object's are listed only if a comment says more than the type line, which
 * prints it in full; an unexported type's always are, since its type line is
 * a name with no page. A reference to an exported type lists nothing, since
 * its page does.
 *
 * An unexported type whose fields can't be listed, such as a mapped type or
 * one generic in a type parameter, is recorded as a problem when `checked`
 * says where it is.
 */
export function fieldsOf(
  site: Site,
  type: SomeType | undefined,
  checked: Checked,
  { parameter = false } = {},
): DeclarationReflection[] {
  const inline = inlineObject(type);
  if (inline) {
    const children = inline.declaration.children ?? [];
    return parameter || children.some(memberComment) ? children : [];
  }
  return objectFields(site, type, checked, new Set(), parameter) ?? [];
}

/**
 * The inline object a type is or holds, as in `{ … }[]` or
 * `{ … } | boolean`, if any.
 */
function inlineObject(
  type: SomeType | undefined,
): (SomeType & { type: "reflection" }) | undefined {
  switch (type?.type) {
    case "reflection":
      return type;
    case "array":
    case "optional":
      return inlineObject(type.elementType);
    case "union": {
      const objects = type.types.filter(isObjectLike);
      return objects.length === 1 ? inlineObject(objects[0]) : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * The fields of an object type, or `undefined` for a type that isn't one or
 * whose fields its own page lists.
 */
function objectFields(
  site: Site,
  type: SomeType | undefined,
  checked: Checked,
  seen: ReadonlySet<DeclarationReflection>,
  parameter = false,
): DeclarationReflection[] | undefined {
  if (!type) return undefined;
  switch (type.type) {
    case "reflection":
      return type.declaration.children?.length
        ? type.declaration.children
        : undefined;
    case "union": {
      // Options that can also be a flag, such as `Options | boolean`, list
      // the options' fields. A choice between several shapes, such as a
      // union of node types, isn't one set of options and lists nothing.
      const objects = type.types.filter(isObjectLike);
      return objects.length === 1
        ? objectFields(site, objects[0], checked, seen, parameter)
        : undefined;
    }
    case "intersection": {
      const parts = type.types.map((part) =>
        objectFields(site, part, checked, seen, parameter),
      );
      return parts.some(Boolean) ? parts.flatMap((part) => part ?? []) : [];
    }
    case "array":
    case "optional":
      return objectFields(site, type.elementType, checked, seen, parameter);
    case "reference":
      return referenceFields(site, type, checked, seen, parameter);
    default:
      return undefined;
  }
}

function referenceFields(
  site: Site,
  type: ReferenceType,
  checked: Checked,
  seen: ReadonlySet<DeclarationReflection>,
  parameter: boolean,
): DeclarationReflection[] | undefined {
  if (type.refersToTypeParameter) return undefined;
  const utility = utilityFields(site, type, checked, seen, parameter);
  if (utility) return utility;
  const target = unexportedDeclaration(site, type);
  // Already being listed further up: a recursive type.
  if (!target || seen.has(target)) return undefined;
  const inside = new Set(seen).add(target);
  // Its comment, shown by `shownType`, says what its keys or shapes are.
  if (shownByComment(target)) return undefined;
  // An interface's fields are declared, even when it's generic, such as
  // `createInput`'s options: their types name its type parameters.
  if (target.children) return target.children;
  if (target.typeParameters?.length) {
    return unlistable(target, checked, "it's generic");
  }
  if (!target.type) return undefined;
  const fields = objectFields(site, target.type, checked, inside);
  if (fields) return fields;
  return listable(target.type)
    ? undefined
    : unlistable(target, checked, `it's a ${target.type.type} type`);
}

/**
 * Whether an unexported generic type is shown by its
 * own comment rather than by fields. That's a generic mapped type, such as a
 * preset's options with one key per part of the preset, whose keys come from
 * the type arguments at each call; and a generic choice between several shapes,
 * such as a shorthand's `match`, which isn't one set of fields. Its comment has
 * to say what the keys or the shapes are.
 */
function shownByComment(target: DeclarationReflection): boolean {
  if (!target.typeParameters?.length) return false;
  const { type } = target;
  if (type?.type === "mapped") return true;
  return type?.type === "union" && type.types.filter(isObjectLike).length > 1;
}

/**
 * The fields of `Pick`, `Omit`, `Partial`, `Required` or `Readonly` applied
 * to a type whose fields are known. Optionality and read-only flags are shown
 * as the original declares them. Applied to an exported type, they're listed
 * only for a function's own parameter, where they're its options; elsewhere
 * the exported type's page lists them.
 */
function utilityFields(
  site: Site,
  type: ReferenceType,
  checked: Checked,
  seen: ReadonlySet<DeclarationReflection>,
  parameter: boolean,
): DeclarationReflection[] | undefined {
  if (type.package !== "typescript") return undefined;
  const [of, keys] = type.typeArguments ?? [];
  if (!of) return undefined;
  if (!parameter && of.type === "reference" && of.reflection) {
    if (site.urlFor(of.reflection)) return undefined;
  }
  const fields =
    of.type === "reference" && of.reflection?.isDeclaration()
      ? (of.reflection.children ??
        objectFields(site, of.reflection.type, checked, seen))
      : objectFields(site, of, checked, seen);
  if (!fields) return undefined;
  switch (type.name) {
    case "Partial":
    case "Required":
    case "Readonly":
      return fields;
    case "Pick":
    case "Omit": {
      const names = literalNames(keys);
      if (!names) return undefined;
      const picked = type.name === "Pick";
      return fields.filter((field) => names.has(field.name) === picked);
    }
    default:
      return undefined;
  }
}

/** The names in a union of string literals, such as `Pick`'s keys. */
function literalNames(type: SomeType | undefined): Set<string> | undefined {
  if (type?.type === "literal" && typeof type.value === "string") {
    return new Set([type.value]);
  }
  if (type?.type !== "union") return undefined;
  const names = new Set<string>();
  for (const part of type.types) {
    if (part.type !== "literal" || typeof part.value !== "string") return;
    names.add(part.value);
  }
  return names;
}

/** Whether a union's part could have fields, as a literal or `null` can't. */
function isObjectLike(type: SomeType): boolean {
  switch (type.type) {
    case "intrinsic":
    case "literal":
    case "templateLiteral":
      return false;
    case "reference":
      return !type.refersToTypeParameter;
    case "reflection":
      return !type.declaration.signatures?.length;
    default:
      return true;
  }
}

/**
 * Whether a type that isn't an object can be shown as it is, as a union of
 * literals can. A mapped or conditional type holds fields the page can't
 * show.
 */
function listable(type: SomeType): boolean {
  switch (type.type) {
    case "mapped":
    case "conditional":
    case "indexedAccess":
    case "query":
    case "typeOperator":
    case "inferred":
    case "unknown":
      return false;
    case "union":
    case "intersection":
      return type.types.every(listable);
    case "array":
    case "optional":
      return listable(type.elementType);
    default:
      return true;
  }
}

function unlistable(
  target: DeclarationReflection,
  checked: Checked,
  why: string,
): [] {
  if (checked) {
    problems.push(
      `${checked}: can't list the fields of \`${target.name}\`, because ${why}.`,
    );
  }
  return [];
}

/**
 * Fails the build if any parameter's options couldn't be listed, so none go
 * undocumented without anyone noticing.
 */
export function reportProblems(): void {
  if (problems.length === 0) return;
  const list = [...new Set(problems.splice(0))].map(
    (problem) => `  - ${problem}`,
  );
  throw new Error(
    "Reference: some parameters' types aren't exported and can't be listed " +
      "as fields. Export the type, if authors name it, or teach " +
      "apps/docs/scripts/reference/expand.ts its shape.\n" +
      list.join("\n"),
  );
}
