// What the Connections page draws: the exports as dots, the connections as
// arrows between them, and which of them are showing.

import type { SimulationNodeDatum } from "d3-force";

import type {
  ConnectedExport,
  ConnectionKind,
  ConnectionsFile,
} from "../../scripts/reference/connections.ts";

export interface Dot extends ConnectedExport, SimulationNodeDatum {
  /** How many direct connections it has, either way. */
  degree: number;
  radius: number;
  x: number;
  y: number;
}

export interface Arrow {
  kind: ConnectionKind;
  source: Dot;
  target: Dot;
  via?: string[];
}

export interface Web {
  arrows: Arrow[];
  dots: Dot[];
  packages: string[];
}

export interface Filters {
  hidden: ReadonlySet<string>;
  kinds: ReadonlySet<ConnectionKind>;
  /** Whether to show only the selected export and what it's connected to. */
  only: boolean;
  selected: Dot | undefined;
}

/** What the filters leave. */
export interface Showing {
  arrows: Arrow[];
  dots: Dot[];
  selected: Dot | undefined;
}

export interface PackageStyle {
  dark: string;
  light: string;
  /** Where its dots are pulled to, around a center of 0, 0. */
  x: number;
  y: number;
}

// A new package is gray, in the middle, until it gets a line here. Packages
// that use each other are close together, and neighbors differ in color.
const styles: Record<string, PackageStyle> = {
  braille: { dark: "#2fd0c0", light: "#008a80", x: 690, y: -330 },
  compute: { dark: "#b98aff", light: "#8a3ffc", x: -620, y: 170 },
  "context-menu": { dark: "#c3ccd8", light: "#5b6472", x: 780, y: 560 },
  graph: { dark: "#ff7ccb", light: "#d6298f", x: -560, y: -330 },
  input: { dark: "#5aa9ff", light: "#1769e0", x: 480, y: 330 },
  "input-react": { dark: "#7fe6ff", light: "#0090b8", x: 150, y: 560 },
  "input-svelte": { dark: "#d3a684", light: "#8a5a3c", x: 330, y: 640 },
  latex: { dark: "#a9da4c", light: "#5f8f00", x: 20, y: -460 },
  parse: { dark: "#ffa94d", light: "#b86a00", x: 330, y: -400 },
  "plain-text": { dark: "#45cf7f", light: "#1e8a4c", x: -210, y: -330 },
  strands: { dark: "#f0d94a", light: "#a08a00", x: 330, y: -60 },
  structs: { dark: "#ff6f66", light: "#d0342c", x: -120, y: 120 },
};
const unstyled: PackageStyle = { dark: "#999", light: "#777", x: 0, y: 0 };

export function styleOf(name: string): PackageStyle {
  return styles[name] ?? unstyled;
}

export function createWeb(file: ConnectionsFile): Web {
  const degrees = file.exports.map(() => 0);
  for (const { from, kind, to } of file.connections) {
    if (kind === "private") continue;
    degrees[from]!++;
    degrees[to]!++;
  }
  const placed = new Map<string, number>();
  const dots = file.exports.map((each, i): Dot => {
    // Each package starts as a spiral of dots, which the layout then loosens.
    const n = placed.get(each.package) ?? 0;
    placed.set(each.package, n + 1);
    const { x, y } = styleOf(each.package);
    const distance = 9 * Math.sqrt(n + 0.5);
    return {
      ...each,
      degree: degrees[i]!,
      radius: 4 + 1.75 * Math.sqrt(degrees[i]!),
      x: x + distance * Math.cos(2.4 * n),
      y: y + distance * Math.sin(2.4 * n),
    };
  });
  return {
    arrows: file.connections.map(({ from, kind, to, via }) => ({
      kind,
      source: dots[from]!,
      target: dots[to]!,
      via,
    })),
    dots,
    packages: [...placed.keys()],
  };
}

export function showing(web: Web, filters: Filters): Showing {
  const { hidden, kinds, only, selected } = filters;
  let arrows = web.arrows.filter(
    ({ kind, source, target }) =>
      kinds.has(kind) &&
      !hidden.has(source.package) &&
      !hidden.has(target.package),
  );
  let dots = web.dots.filter((dot) => !hidden.has(dot.package));
  if (only && selected) {
    arrows = arrows.filter(
      ({ source, target }) => source === selected || target === selected,
    );
    const near = new Set([selected, ...arrows.flatMap(endsOf)]);
    dots = dots.filter((dot) => near.has(dot));
  }
  return { arrows, dots, selected };
}

function endsOf({ source, target }: Arrow): Dot[] {
  return [source, target];
}

/** Whether it's a type, which is drawn as a ring. */
export function isType({ kind }: ConnectedExport): boolean {
  return kind === "Type" || kind === "Interface";
}

/** The exports whose names have `query` in them, the best matches first. */
export function search(web: Web, query: string): Dot[] {
  const text = query.trim().toLowerCase();
  if (!text) return [];
  const rank = (dot: Dot) => {
    const name = dot.name.toLowerCase();
    return name === text ? 0 : name.startsWith(text) ? 1 : 2;
  };
  return web.dots
    .filter((dot) => dot.name.toLowerCase().includes(text))
    .sort((a, b) => rank(a) - rank(b) || b.degree - a.degree)
    .slice(0, 30);
}
