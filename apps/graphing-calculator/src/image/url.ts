// The addresses of images, such as
// `/v1/graph.png?eq=y=x^2&x=-5,5&y=-5,5`: what the editor writes and the
// server reads.
//
// People keep these links in documents and web pages, so whatever one gives
// now it must always give. Add parameters, but never change what one means or
// is when it's left out. A change that must do so needs a new `/v2/`.
import {
  graphImage,
  type GraphImage,
  type GraphImageOptions,
} from "@bamboo-math/graph";

/** Why an address can't be made into an image, in words for its writer. */
export class BadImageUrl extends Error {
  override name = "BadImageUrl";
}

/** An image an address asks for. */
export interface ImageRequest {
  readonly options: GraphImageOptions;
  /** How many pixels a PNG has for each of the image's own. */
  readonly scale: number;
}

const mostRows = 20;
const longestText = 500;

/** A query's parameters, in order. */
function parametersOf(query: string): [name: string, value: string][] {
  const text = query.replace(/^\?/, "");
  // Code that builds addresses, as `URLSearchParams` does, writes a space as
  // `+` and a plus as `%2B`. Someone typing one means a plus by `+`. Only
  // code writes these characters as codes, which nobody needs to type so.
  const encoded = /%(?:2[BCF89]|3[AD]|21)/i.test(text);
  const read = (part: string) => {
    try {
      return decodeURIComponent(encoded ? part.replaceAll("+", " ") : part);
    } catch {
      throw new BadImageUrl(`“${part}” isn't encoded properly.`);
    }
  };
  return text
    .split("&")
    .filter(Boolean)
    .map((part) => {
      const at = part.indexOf("=");
      return at < 0
        ? [read(part), ""]
        : [read(part.slice(0, at)), read(part.slice(at + 1))];
    });
}

const listOf = (value: string) => value.split(",").map((each) => each.trim());

function numberOf(name: string, value: string): number {
  const number = Number(value);
  if (value.trim() === "" || !Number.isFinite(number)) {
    throw new BadImageUrl(`${name} must be a number, as in ${name}=2.`);
  }
  return number;
}

function switchOf(name: string, value: string): boolean {
  if (value === "0" || value === "1") return value === "1";
  throw new BadImageUrl(`${name} must be 0 or 1.`);
}

function pairOf(name: string, value: string, example: string) {
  const list = listOf(value);
  if (list.length === 2) return list as [string, string];
  throw new BadImageUrl(
    `${name} must be two values with a comma between, as in ${name}=${example}.`,
  );
}

/** Reads the query of an image's address. */
export function readImageQuery(query: string): ImageRequest {
  const equations: string[] = [];
  const given = new Map<string, string>();
  for (const [name, value] of parametersOf(query)) {
    if (name === "eq") equations.push(value);
    else if (given.has(name)) {
      throw new BadImageUrl(`${name} is given twice.`);
    } else given.set(name, value);
  }
  if (equations.length === 0) {
    throw new BadImageUrl("There's nothing to graph. Add eq, as in ?eq=y=x^2.");
  }
  if (equations.length > mostRows) {
    throw new BadImageUrl(`There can be at most ${mostRows} of eq.`);
  }
  if (equations.some((text) => text.length > longestText)) {
    throw new BadImageUrl(`Each eq can be at most ${longestText} characters.`);
  }

  /** Reads a parameter once, if it's there. */
  const take = <T>(name: string, read: (value: string) => T) => {
    const value = given.get(name);
    given.delete(name);
    return value === undefined ? undefined : read(value);
  };
  const number = (name: string) => take(name, (v) => numberOf(name, v));
  const flag = (name: string) => take(name, (v) => switchOf(name, v));
  const dimension = number("dimension");
  if (dimension !== undefined && dimension !== 1 && dimension !== 2) {
    throw new BadImageUrl("dimension must be 1 or 2.");
  }
  const scale = number("scale") ?? 2;
  if (scale < 1 || scale > 4) {
    throw new BadImageUrl("scale must be from 1 to 4.");
  }
  const perRow = (name: string) => (value: string) => {
    const list = listOf(value);
    if (list.length <= equations.length) return list;
    throw new BadImageUrl(`There are more ${name} than there are of eq.`);
  };
  const colors = take("colors", perRow("colors"));
  const labels = take("labels", (value) =>
    value === "0" || value === "1" ? value === "1" : perRow("labels")(value),
  );
  const options = {
    rows: equations.map((math, i) => ({
      math,
      // Without its #, which would end the address.
      color: colors?.[i]?.replace(/^(?=[0-9a-f]{6}$)/i, "#") || undefined,
      label: (Array.isArray(labels) && labels[i]) || undefined,
    })),
    dimension,
    x: take("x", (v) => pairOf("x", v, "-10,10")),
    y: take("y", (v) => pairOf("y", v, "-10,10")),
    xStep: take("xstep", (v) => v),
    yStep: take("ystep", (v) => v),
    width: number("width"),
    height: number("height"),
    grid: flag("grid"),
    numbers: flag("numbers"),
    axisNames: take("names", (value) => {
      if (value === "0") return false as const;
      if (value === "1") return undefined;
      // A number line has only one name.
      if (dimension === 1 && !value.includes(",")) {
        return [value, "y"] as [string, string];
      }
      return pairOf("names", value, "t,h");
    }),
    color: flag("color"),
    labels: Array.isArray(labels) ? true : labels,
    altEquations: flag("equations"),
  };
  const [unknown] = given.keys();
  if (unknown !== undefined) {
    throw new BadImageUrl(
      `“${unknown}” isn't something an image has. If it's part of the math, write & as %26 and + as %2B.`,
    );
  }
  // What wasn't given is left out, not given as undefined.
  const found = Object.entries(options).filter(([, v]) => v !== undefined);
  return { options: Object.fromEntries(found) as typeof options, scale } as {
    options: GraphImageOptions;
    scale: number;
  };
}

/**
 * Makes the image a query asks for. Nobody looks at it before it's used, so
 * one that isn't all there is refused.
 */
export function imageFromQuery(query: string): {
  image: GraphImage;
  scale: number;
} {
  const { options, scale } = readImageQuery(query);
  let image: GraphImage;
  try {
    image = graphImage(options);
  } catch (error) {
    if (error instanceof RangeError) throw new BadImageUrl(error.message);
    throw error;
  }
  const [problem] = image.problems;
  if (problem) {
    const { math } = options.rows[problem.row] as { math: string };
    throw new BadImageUrl(`eq=${math}: ${problem.message}`);
  }
  return { image, scale };
}

/** What the editor asks for in an address. Math is plain text. */
export interface LinkOptions extends Omit<GraphImageOptions, "rows"> {
  readonly rows: readonly { math: string; color: string }[];
}

/**
 * Writes a value with only what must be encoded, so an address can be read
 * and edited. Brackets and quotes are safe in an address, but not in the
 * Markdown and HTML around one.
 */
const encoded = (value: string) =>
  encodeURIComponent(value)
    .replaceAll("%3D", "=")
    .replaceAll("%2C", ",")
    .replaceAll("%2F", "/")
    .replace(
      /[!'()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    );

/** Writes the query that asks for an image, leaving out what's usual. */
export function writeImageQuery(
  options: LinkOptions,
  usualColors: readonly string[],
): string {
  const { rows, dimension, x, y, axisNames } = options;
  const parameters: [string, string][] = rows.map(({ math }) => ["eq", math]);
  const add = (name: string, value: string | number | undefined) => {
    if (value !== undefined) parameters.push([name, String(value)]);
  };
  const flag = (name: string, value: boolean | undefined, usual: boolean) =>
    add(name, value === undefined || value === usual ? undefined : +value);
  if (dimension === 1) add("dimension", 1);
  add("x", x?.join(","));
  if (dimension !== 1) add("y", y?.join(","));
  add("xstep", options.xStep);
  if (dimension !== 1) add("ystep", options.yStep);
  add("width", options.width === 480 ? undefined : options.width);
  add("height", options.height);
  flag("grid", options.grid, true);
  flag("numbers", options.numbers, true);
  if (axisNames === false) add("names", 0);
  else add("names", axisNames?.join(","));
  flag("color", options.color, true);
  const isUsual = rows.every(
    ({ color }, i) => color === usualColors[i % usualColors.length],
  );
  if (options.color !== false && !isUsual) {
    add("colors", rows.map(({ color }) => color.replace("#", "")).join(","));
  }
  flag("equations", options.altEquations, false);
  return parameters
    .map(([name, value]) => `${name}=${encoded(value)}`)
    .join("&");
}
