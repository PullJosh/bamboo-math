// Code with parts folded away: `add(multiply(…), 1)`. A short piece of code
// is shown whole; a longer one shows the outer calls, as much as fits, with
// the deeper ones folded to their names. Each fold opens on its own.
import { compact, keyOf, type Doc } from "./print-code";

/** A folded part: what it shows, and where it is in the code. */
export interface Fold {
  readonly text: string;
  readonly path: string;
}

export type Segment = string | Fold;

type Shown =
  | string
  | Fold
  | { readonly call: string; readonly args: readonly Shown[] }
  | { readonly array: readonly Shown[] }
  | { readonly object: readonly (readonly [string, Shown])[] }
  | { readonly spread: Shown };

const isFold = (shown: Shown): shown is Fold =>
  typeof shown === "object" && "path" in shown;

/** What a part shows when folded: its call's name, or its brackets. */
function foldText(doc: Exclude<Doc, string>): string {
  if ("call" in doc) return `${doc.call}(…)`;
  if ("array" in doc) return "[…]";
  if ("spread" in doc) return "…";
  return "{…}";
}

/** Whether folding a part saves enough to be worth it. */
const foldable = (doc: Doc): doc is Exclude<Doc, string> =>
  typeof doc !== "string" &&
  !("spread" in doc) &&
  compact(doc).length > foldText(doc).length + 8;

function shown(doc: Doc, open: ReadonlySet<string>, path = ""): Shown {
  if (typeof doc === "string") return doc;
  if (path !== "" && foldable(doc) && !open.has(path)) {
    return { text: foldText(doc), path };
  }
  const at = (i: number | string) => `${path}/${i}`;
  if ("call" in doc) {
    return {
      call: doc.call,
      args: doc.args.map((arg, i) => shown(arg, open, at(i))),
    };
  }
  if ("array" in doc) {
    return { array: doc.array.map((item, i) => shown(item, open, at(i))) };
  }
  if ("spread" in doc) return { spread: shown(doc.spread, open, at("s")) };
  return {
    object: doc.object.map(([k, v], i) => [k, shown(v, open, at(i))]),
  };
}

/** The paths of every part that can fold. */
function foldPaths(doc: Doc, path = "", into: string[] = []): string[] {
  if (typeof doc === "string") return into;
  if (path !== "" && foldable(doc)) into.push(path);
  const at = (i: number | string) => `${path}/${i}`;
  if ("call" in doc) doc.args.forEach((arg, i) => foldPaths(arg, at(i), into));
  else if ("array" in doc) {
    doc.array.forEach((item, i) => foldPaths(item, at(i), into));
  } else if ("spread" in doc) foldPaths(doc.spread, at("s"), into);
  else doc.object.forEach(([, v], i) => foldPaths(v, at(i), into));
  return into;
}

/** Every fold open: the whole code. */
export const allOpen = (doc: Doc): Set<string> => new Set(foldPaths(doc));

const depthOf = (path: string) => path.split("/").length;

/**
 * The folds open at first: the outermost ones, a level at a time, while the
 * code still fits in `budget` characters on one line.
 */
export function firstOpen(doc: Doc, budget = 150): Set<string> {
  const open = new Set<string>();
  const paths = foldPaths(doc).sort((a, b) => depthOf(a) - depthOf(b));
  for (const path of paths) {
    // A fold inside one left shut stays shut.
    const parent = paths.find(
      (other) => path.startsWith(other + "/") && !open.has(other),
    );
    if (parent) continue;
    open.add(path);
    if (flat(shown(doc, open)).length > budget) open.delete(path);
  }
  return open;
}

// Laying the code out, as the printer does, with folds as single pieces.

const length = (segments: readonly Segment[]) =>
  segments.reduce(
    (n, s) => n + (typeof s === "string" ? s.length : s.text.length),
    0,
  );

function joined(parts: Segment[][], separator: string): Segment[] {
  return parts.flatMap((part, i) => (i === 0 ? part : [separator, ...part]));
}

function oneLine(doc: Shown): Segment[] {
  if (typeof doc === "string" || isFold(doc)) return [doc];
  if ("call" in doc) {
    return [`${doc.call}(`, ...joined(doc.args.map(oneLine), ", "), ")"];
  }
  if ("array" in doc)
    return ["[", ...joined(doc.array.map(oneLine), ", "), "]"];
  if ("spread" in doc) return ["...", ...oneLine(doc.spread)];
  if (doc.object.length === 0) return ["{}"];
  return [
    "{ ",
    ...joined(
      doc.object.map(([k, v]) => [`${keyOf(k)}: `, ...oneLine(v)]),
      ", ",
    ),
    " }",
  ];
}

const flat = (doc: Shown) =>
  oneLine(doc)
    .map((s) => (typeof s === "string" ? s : s.text))
    .join("");

function laidOut(doc: Shown, width: number, indent = ""): Segment[] {
  const line = oneLine(doc);
  if (
    typeof doc === "string" ||
    isFold(doc) ||
    indent.length + length(line) <= width
  ) {
    return line;
  }
  const inner = indent + "  ";
  const lines = (items: Segment[][], open: string, close: string) => [
    `${open}\n`,
    ...items.flatMap((item) => [inner, ...item, ",\n"]),
    `${indent}${close}`,
  ];
  if ("spread" in doc) return ["...", ...laidOut(doc.spread, width, indent)];
  if ("call" in doc) {
    return lines(
      doc.args.map((arg) => laidOut(arg, width, inner)),
      `${doc.call}(`,
      ")",
    );
  }
  if ("array" in doc) {
    return lines(
      doc.array.map((item) => laidOut(item, width, inner)),
      "[",
      "]",
    );
  }
  return lines(
    doc.object.map(([k, v]) => [`${keyOf(k)}: `, ...laidOut(v, width, inner)]),
    "{",
    "}",
  );
}

/** The code with only the `open` folds open, broken to fit `width`. */
export function outline(
  doc: Doc,
  open: ReadonlySet<string>,
  width = 52,
): Segment[] {
  const segments: Segment[] = [];
  for (const segment of laidOut(shown(doc, open), width)) {
    const last = segments.at(-1);
    if (typeof segment === "string" && typeof last === "string") {
      segments[segments.length - 1] = last + segment;
    } else segments.push(segment);
  }
  return segments;
}
