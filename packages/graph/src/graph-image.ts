// Makes a finished image of a graph, as an SVG and its alt text.
import type { Scope } from "@bamboo-math/compute";
import { readStrand } from "@bamboo-math/input";
import {
  defaultGrammar,
  resolveGrammar,
  writeStrand,
  type Strand,
  type StructsParseResult,
} from "@bamboo-math/strands";
import { symbolKey, type Node } from "@bamboo-math/structs";
import { colorName, colorValue, graphColors } from "./colors.js";
import { describeLine, describePlane, type Subject } from "./describe.js";
import {
  drawLine,
  lineHeight,
  lineMargin,
  lineSet,
  type LineSet,
} from "./number-line.js";
import { exactStep, readText, valueOf, type GraphNumber } from "./numbers.js";
import { drawPlane, margins, type PlaneStyle } from "./plane.js";
import { plotRow, type Plot, type Range, type Window } from "./plot.js";
import { rowContext, rowMeaning, rowScope, type Message } from "./rows.js";
import { image, type Box } from "./svg.js";
import { comfortableStep, ticksOf, type Ticks } from "./ticks.js";

/**
 * Math to draw with {@link graphImage}: a string, such as `"y = x^2"`, or a
 * struct. A struct is an object that describes math, which is what you have if
 * the math came from a Bamboo input or another Bamboo package. Otherwise, use a
 * string.
 */
export type GraphMath = string | Node;

/**
 * One thing to draw on a graph, with a color or label you choose. In
 * {@link graphImage}'s `rows`, use this in place of plain math such as
 * `"y = x^2"` when you want to set how it looks.
 */
export interface GraphRow {
  /**
   * What to draw, such as `"y = x^2"`. It can also be a definition for other
   * rows to use, such as `"a = 2"`.
   */
  readonly math: GraphMath;
  /**
   * The color to draw it in: `#rrggbb`, or a name from {@link graphColors} such
   * as `"blue"`. Without one, the color depends on the row's place in the list.
   */
  readonly color?: string;
  /**
   * The name to write beside it, in images that label their rows (see
   * {@link GraphImageOptions.labels}). By default, a function such as
   * `f(x) = x^2` is labeled f, and other rows are A, B, C and so on.
   */
  readonly label?: string;
}

/**
 * The options for {@link graphImage}: the math to draw, the part of the graph
 * to show, and how it looks. Only `rows` is required.
 */
export interface GraphImageOptions {
  /**
   * The math to draw, such as `["y = x^2", "y < 3"]`. Each row is an equation,
   * an inequality, a function, some points or a definition. Rows can use each
   * other's definitions, so `"a = 2"` gives `a` its value in `"y = a x"`.
   */
  readonly rows: readonly (GraphMath | GraphRow)[];
  /**
   * Whether to draw a graph with an x-axis and a y-axis (`2`) or a number line
   * (`1`). A number line shows the values of x that solve each row, such as
   * `"x > 3"`. Defaults to `2`.
   */
  readonly dimension?: 1 | 2;
  /**
   * Where the x-axis starts and ends, such as `[0, 5]` or `["-2pi", "2pi"]`. On
   * a number line, it's where the line starts and ends. Defaults to −10 to 10.
   */
  readonly x?: readonly [from: GraphNumber, to: GraphNumber];
  /**
   * Where the y-axis starts and ends, such as `[0, 100]`. Defaults to −10 to
   * 10.
   */
  readonly y?: readonly [from: GraphNumber, to: GraphNumber];
  /**
   * The space between grid lines along the x-axis. By default, it's chosen to
   * suit the size of the graph.
   *
   * If you write it as a string with π or a fraction in it, such as `"pi/2"` or
   * `"1/4"`, the numbers along the axis are written that way too.
   */
  readonly xStep?: GraphNumber;
  /**
   * The space between grid lines along the y-axis. It works as `xStep` does.
   */
  readonly yStep?: GraphNumber;
  /** The width of the image in pixels, from 120 to 2000. Defaults to 480. */
  readonly width?: number;
  /**
   * The height of the image in pixels, from 120 to 2000. By default, it's
   * chosen so that one unit is the same length on both axes, and circles look
   * round. If that would make the image very tall or very wide, the units
   * differ instead. A number line's height is always chosen for you.
   */
  readonly height?: number;
  /** Whether to draw grid lines. Defaults to `true`. */
  readonly grid?: boolean;
  /** Whether to write the numbers along the axes. Defaults to `true`. */
  readonly numbers?: boolean;
  /**
   * The names to write at the ends of the axes, such as `["t", "d"]` for time
   * and distance, or `false` for none. They're only labels: write the math in x
   * and y whatever you call them. Defaults to `["x", "y"]`.
   */
  readonly axisNames?: readonly [x: string, y: string] | false;
  /**
   * Whether to use color. With `false`, everything is black and gray, for
   * printing and photocopying. Defaults to `true`.
   */
  readonly color?: boolean;
  /**
   * Whether to write a name beside each row's curve, region or points, so that
   * readers can tell them apart. By default, only a black and gray image with
   * more than one of them has labels. To choose a row's name, set its `label`
   * (see {@link GraphRow}).
   */
  readonly labels?: boolean;
  /**
   * Whether the alt text says what the equations are. By default it only
   * describes what the graph looks like, since saying the equation can give
   * away the answer to a question about the graph.
   */
  readonly altEquations?: boolean;
  /**
   * Alt text of your own, to use in place of the description written for you.
   */
  readonly alt?: string;
}

/**
 * Explains why {@link graphImage} couldn't draw some of the math it was given,
 * such as a row that uses a letter with no value. You'll find these in the
 * `problems` of the image.
 */
export interface GraphProblem {
  /** The index of the row in `rows`, counting from 0. */
  readonly row: number;
  /**
   * What's wrong, such as "b isn't defined.", in a sentence you can show to
   * whoever wrote the math.
   */
  readonly message: string;
}

/**
 * A finished picture of a graph, as {@link graphImage} returns it: the SVG, its
 * alt text and size, and a list of anything that couldn't be drawn.
 */
export interface GraphImage {
  /**
   * The image, as the text of an SVG file. Save it as a `.svg` file or put it
   * straight into a page. It needs no fonts, since its text is drawn as shapes,
   * and it already contains the alt text.
   */
  readonly svg: string;
  /**
   * A description of the image in words, for people who can't see it. Use it as
   * the `alt` of an `<img>`.
   */
  readonly alt: string;
  /** The width of the image in pixels. */
  readonly width: number;
  /** The height of the image in pixels. */
  readonly height: number;
  /**
   * What couldn't be drawn, and why. It's empty if everything was. The image
   * still shows the rest, so if nobody will look at the image before it's used,
   * check that this is empty.
   */
  readonly problems: readonly GraphProblem[];
}

const { writers } = resolveGrammar([defaultGrammar()]);

interface ReadRow {
  readonly parsed: StructsParseResult | undefined;
  readonly strand: () => Strand | undefined;
  readonly color: string;
  readonly label: string | undefined;
  readonly problem?: string;
}

/** Reads each row's math, and gives it its color. */
function readRows(rows: GraphImageOptions["rows"]): ReadRow[] {
  return rows.map((row, i) => {
    const given = typeof row === "object" && "math" in row ? row : undefined;
    const math = given ? given.math : (row as GraphMath);
    const color = given?.color
      ? colorValue(given.color)
      : graphColors[i % graphColors.length]!.value;
    const style = { color, label: given?.label };
    if (typeof math !== "string") {
      const written = () => {
        const { result, issues } = writeStrand(math, writers, rowContext);
        return issues.length === 0 ? result : undefined;
      };
      const parsed = { result: math, issues: [], fragments: [] };
      return {
        ...style,
        parsed: parsed as unknown as StructsParseResult,
        strand: written,
      };
    }
    const { strand, parsed, unread } = readText(math);
    return {
      ...style,
      parsed,
      strand: () => strand,
      ...(unread && { problem: `“${math}” couldn't be read as math.` }),
    };
  });
}

/** The name of the function a row defines, as `f` in `f(x) = x²`. */
function definedName(node: Node | undefined): string | undefined {
  if (node?.kind !== "relation") return undefined;
  const [left] = node.operands;
  return left?.kind === "call" && left.function.kind === "symbol"
    ? symbolKey(left.function)
    : undefined;
}

function rangeOf(
  given: readonly [GraphNumber, GraphNumber] | undefined,
  axis: "x" | "y",
): Range {
  if (!given) return [-10, 10];
  const from = valueOf(given[0], `The ${axis}-axis's start`);
  const to = valueOf(given[1], `The ${axis}-axis's end`);
  if (from >= to) {
    throw new RangeError(`The ${axis}-axis's end must be after its start.`);
  }
  // Closer together, neighboring numbers are too few to draw between.
  if (to - from < 1e-9 * Math.max(Math.abs(from), Math.abs(to), 1e-3)) {
    throw new RangeError(`The ${axis}-axis is too short to draw.`);
  }
  return [from, to];
}

function sizeOf(given: number | undefined, usual: number, what: string) {
  if (given === undefined) return usual;
  if (!(given >= 120 && given <= 2000)) {
    throw new RangeError(`The ${what} must be from 120 to 2000 pixels.`);
  }
  return given;
}

function axisTicks(
  range: Range,
  scale: number,
  given: GraphNumber | undefined,
  axis: "x" | "y",
): Ticks {
  if (given === undefined) return ticksOf(range, comfortableStep(scale), {});
  const step = valueOf(given, `The ${axis}-axis's step`);
  if (step <= 0)
    throw new RangeError(`The ${axis}-axis's step must be over 0.`);
  return ticksOf(range, step, { given: true, exact: exactStep(given, step) });
}

/**
 * How tall the window is drawn for its width: with units as long up as across,
 * within reason. Where they're so different that they must measure different
 * things, as in y = 100x, it's the usual shape of a graph in a book.
 */
function shapeOf(x: Range, y: Range): number {
  const ratio = (y[1] - y[0]) / (x[1] - x[0]);
  if (ratio > 3 || ratio < 0.17) return 0.75;
  return Math.min(Math.max(ratio, 0.35), 1.5);
}

/** What an image says about a message written for an interactive graph. */
function problemOf({ text, needs }: Message, dimension: 1 | 2): string {
  if (needs === undefined) return text;
  if (needs === 1) return "This can only be drawn on a number line.";
  return dimension === 1
    ? "This can't be drawn on a number line."
    : "This needs three dimensions, which images can't show yet.";
}

/**
 * Draws a graph of the math you give it, as an SVG image with alt text. Use it
 * to make pictures for a worksheet, a test or a web page. It doesn't need a
 * browser, so it also runs on a server.
 *
 * Give it `rows` of math, as on a graphing calculator: equations, inequalities,
 * functions, points, and definitions such as `a = 2` that other rows can use.
 * By default the graph shows −10 to 10 on both axes. Set `x` and `y` to show
 * another part.
 *
 * Details are drawn as in a textbook. Holes are open circles, asymptotes are
 * dashed lines, and curves stop at the edges of the graph.
 *
 * If some of the math can't be drawn, the image shows the rest, and `problems`
 * says what's missing and why. Some math takes a long time to work out, and
 * nothing else can run in the meantime. If the math comes from your users, call
 * this in a worker.
 *
 * @param options - What to draw, in `rows`, and how it looks. Only `rows` is
 * required.
 * @returns The image as SVG text, its alt text and size, and anything that
 * couldn't be drawn.
 *
 * @throws {RangeError} If an option makes no sense, such as an x-axis that ends
 * before it starts. Math that can't be drawn doesn't throw: it's in `problems`.
 *
 * @example
 * ```ts
 * import { graphImage } from "@bamboo-math/graph";
 *
 * const { svg, alt } = graphImage({
 *   rows: ["y = x^2 - 4x + 3"],
 *   x: [-3, 7],
 *   y: [-3, 7],
 * });
 * // alt → "Graph on a coordinate plane, with the x-axis from −3 to 7 and the
 * //   y-axis from −3 to 7. From the top edge at about x = −0.8, the curve
 * //   falls to a low point at (2, −1), then rises to …"
 * ```
 */
export function graphImage(options: GraphImageOptions): GraphImage {
  const { dimension = 2, color = true, grid = true, numbers = true } = options;
  const { axisNames = ["x", "y"], altEquations = false } = options;
  const rows = readRows(options.rows);
  const { scope, repeated } = rowScope(
    rows.map(({ parsed }) => parsed?.result),
  );
  const width = sizeOf(options.width, 480, "width");
  const x = rangeOf(options.x, "x");

  const problems: GraphProblem[] = [];
  const read = rows.map((row, i) => {
    if (row.problem !== undefined) {
      problems.push({ row: i, message: row.problem });
      return { row, meaning: {} };
    }
    const meaning = rowMeaning(row.parsed, scope, repeated, dimension);
    const { message } = meaning;
    if (message?.warning) {
      problems.push({ row: i, message: problemOf(message, dimension) });
    } else if (dimension === 2 && meaning.region?.dense) {
      const text = "Its solutions are dense, so images can't shade them yet.";
      problems.push({ row: i, message: text });
    }
    return { row, meaning };
  });
  const shown = read.filter(({ meaning }) =>
    dimension === 1
      ? meaning.line !== undefined
      : meaning.curves || meaning.region || meaning.points,
  );
  const labeled = options.labels ?? (!color && shown.length > 1);
  let letters = 0;
  const named = shown.map(({ row, meaning }) => {
    const label =
      row.label ??
      definedName(row.parsed?.result) ??
      String.fromCharCode(65 + (letters++ % 26));
    return { row, meaning, label };
  });
  const inkOf = (row: ReadRow) => (color ? row.color : "#000000");
  /** What each row is called in the alt text. */
  const subjectOf = (
    { row, label }: (typeof named)[number],
    i: number,
    kind: string,
  ): Subject => {
    const strand = altEquations ? row.strand() : undefined;
    const colored = color ? colorName(row.color) : undefined;
    const several = named.length > 1;
    return {
      name: labeled
        ? `${kind} ${label}`
        : several
          ? `${kind} ${i + 1}${colored ? `, in ${colored},` : ""}`
          : undefined,
      equation: strand && readStrand(strand, { structsContext: rowContext }),
    };
  };
  const finish = (height: number, described: string, drawing: string[]) => {
    const alt = options.alt ?? described;
    const svg = image(width, height, alt, drawing);
    return { svg, alt, width, height, problems };
  };

  if (dimension === 1) {
    const scale = (width - 2 * lineMargin) / (x[1] - x[0]);
    const ticks = axisTicks(x, scale, options.xStep, "x");
    const sets = named.map((each): LineSet =>
      lineSet(each.meaning.line!, scope, x, 1 / scale),
    );
    const drawn = named.map(({ row, label }, i) => ({
      set: sets[i]!,
      color: inkOf(row),
      ...(labeled && { label }),
    }));
    const name = axisNames ? axisNames[0] : undefined;
    const alt = describeLine(
      named.map((each, i) => ({
        set: sets[i]!,
        subject: subjectOf(each, i, "set"),
      })),
      x,
      ticks,
    );
    return finish(
      lineHeight(drawn, ticks),
      alt,
      drawLine(drawn, x, ticks, { numbers, name }, width),
    );
  }

  const y = rangeOf(options.y, "y");
  const style: PlaneStyle = { grid, numbers, names: axisNames || undefined };
  const layOut = (margin: Box) => {
    const across = width - margin.left - margin.right;
    const beside = margin.top + margin.bottom;
    const height = sizeOf(
      options.height,
      Math.round(across * shapeOf(x, y) + beside),
      "height",
    );
    const up = height - beside;
    const scale = [across / (x[1] - x[0]), up / (y[1] - y[0])] as const;
    const ticks = {
      x: axisTicks(x, scale[0], options.xStep, "x"),
      y: axisTicks(y, scale[1], options.yStep, "y"),
    };
    return { margin, across, up, height, scale, ticks };
  };
  // The numbers' size decides the space around the window, and the other way
  // around, so it's laid out roughly first.
  const rough = layOut(margins({ x, y }, style));
  const layout = layOut(margins({ x, y }, style, rough));
  const { margin, across, up, height, scale, ticks } = layout;
  const window: Window = { x, y, scale };
  const plots = named.map(({ meaning }): Plot =>
    plotRow(meaning as Parameters<typeof plotRow>[0], scope as Scope, window),
  );
  const alt = describePlane(
    named.map((each, i) => {
      const { region, points } = plots[i]!;
      const kind = region ? "region" : points.length > 0 ? "set" : "curve";
      return { plot: plots[i]!, subject: subjectOf(each, i, kind) };
    }),
    window,
    ticks,
    axisNames || ["x", "y"],
  );
  const drawing = drawPlane(
    named.map(({ row, label }, i) => ({
      plot: plots[i]!,
      color: inkOf(row),
      ...(labeled && { label }),
    })),
    window,
    ticks,
    style,
    { margin, width: across, height: up },
  );
  return finish(height, alt, drawing);
}
