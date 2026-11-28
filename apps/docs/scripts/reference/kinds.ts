// What the reference calls each kind of export, and the order it lists them
// in.

import { type DeclarationReflection, ReflectionKind } from "typedoc";

import { svelteComponentProps } from "./extract.ts";

export interface KindName {
  /** Where the kind's group comes in an overview or the sidebar. */
  order: number;
  plural: string;
  singular: string;
}

const kinds: [ReflectionKind, KindName][] = [
  [
    ReflectionKind.Function,
    { order: 0, plural: "Functions", singular: "Function" },
  ],
  [ReflectionKind.Class, { order: 1, plural: "Classes", singular: "Class" }],
  [
    ReflectionKind.Variable,
    { order: 2, plural: "Constants", singular: "Constant" },
  ],
  [
    ReflectionKind.Interface,
    { order: 3, plural: "Interfaces", singular: "Interface" },
  ],
  [ReflectionKind.TypeAlias, { order: 4, plural: "Types", singular: "Type" }],
  [ReflectionKind.Enum, { order: 5, plural: "Enums", singular: "Enum" }],
  [
    ReflectionKind.Namespace,
    { order: 6, plural: "Namespaces", singular: "Namespace" },
  ],
];

const other: KindName = { order: 7, plural: "Other", singular: "Export" };

export function kindName(reflection: DeclarationReflection): KindName {
  if (svelteComponentProps.has(reflection)) {
    return { order: -1, plural: "Components", singular: "Component" };
  }
  // A `let` is a variable, not a constant.
  if (reflection.kindOf(ReflectionKind.Variable) && !reflection.flags.isConst) {
    return { order: 2, plural: "Variables", singular: "Variable" };
  }
  return kinds.find(([kind]) => reflection.kindOf(kind))?.[1] ?? other;
}

/** Groups exports by kind, in the reference's order. */
export function groupByKind<T>(
  items: T[],
  reflectionOf: (item: T) => DeclarationReflection,
): { items: T[]; kind: KindName }[] {
  const groups = new Map<string, { items: T[]; kind: KindName }>();
  for (const item of items) {
    const kind = kindName(reflectionOf(item));
    const group = groups.get(kind.plural) ?? { items: [], kind };
    group.items.push(item);
    groups.set(kind.plural, group);
  }
  return [...groups.values()].sort((a, b) => a.kind.order - b.kind.order);
}
