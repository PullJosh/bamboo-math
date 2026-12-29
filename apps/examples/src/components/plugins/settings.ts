// What the controls on the plugins page choose, and the plugin list, and the
// code for it, that those choices make.
import {
  defaults,
  matrixResizing,
  scrubbableDecimals,
  type FractionsOptions,
  type MatrixResizingOptions,
  type PluginList,
} from "@bamboo-math/input";

type DefaultsOptions = NonNullable<Parameters<typeof defaults>[0]>;

export type DefaultsPlugin = keyof DefaultsOptions;
export type ExtraPlugin = "matrixResizing" | "scrubbableDecimals";
export type PluginName = DefaultsPlugin | ExtraPlugin;

/** The plugins `defaults()` has turned off. */
export const offInDefaults: readonly DefaultsPlugin[] = ["bracketDepth"];

/** A few `numeratorRule`s for `fractions`, each with its code. */
export const numeratorRules: readonly {
  readonly code: string;
  readonly rule: NonNullable<FractionsOptions["numeratorRule"]>;
}[] = [
  { code: "(_, gap) => gap", rule: (_, gap) => gap },
  {
    code: "(_, gap) => Math.max(0, gap - 1)",
    rule: (_, gap) => Math.max(0, gap - 1),
  },
  { code: "() => 0", rule: () => 0 },
];

export interface Settings {
  /** The plugins that are on. */
  readonly on: ReadonlySet<PluginName>;
  /** Each plugin's options, without those left at their defaults. */
  readonly options: {
    readonly [Name in DefaultsPlugin]?: Exclude<
      DefaultsOptions[Name],
      boolean | undefined
    >;
  } & { readonly matrixResizing?: MatrixResizingOptions };
}

/** The list the settings make: `defaults(…)`, then the plugins outside it. */
export function pluginsFrom(settings: Settings): PluginList {
  const { on, options } = settings;
  return [
    defaults(defaultsOptions(settings)),
    on.has("matrixResizing") && matrixResizing(options.matrixResizing),
    on.has("scrubbableDecimals") && scrubbableDecimals(),
  ];
}

/** The code for the same list, without the plugins that are off. */
export function codeFor(settings: Settings): string {
  const { on, options } = settings;
  const calls = [
    call("defaults", defaultsOptions(settings)),
    ...(on.has("matrixResizing")
      ? [call("matrixResizing", options.matrixResizing)]
      : []),
    ...(on.has("scrubbableDecimals") ? ["scrubbableDecimals()"] : []),
  ];
  return `input.plugins = [\n${calls.map((c) => `  ${c},\n`).join("")}];`;
}

/** The options for `defaults`, naming only what differs from `defaults()`. */
function defaultsOptions({ on, options }: Settings): DefaultsOptions {
  const { matrixResizing: _, ...configured } = options;
  const given: Partial<Record<DefaultsPlugin, object | boolean>> = {};
  for (const name of defaultsPlugins) {
    const own = configured[name];
    const startsOff = offInDefaults.includes(name);
    if (!on.has(name)) {
      if (!startsOff) given[name] = false;
    } else if (own && Object.keys(own).length > 0) {
      given[name] = own;
    } else if (startsOff) {
      given[name] = true;
    }
  }
  return given as DefaultsOptions;
}

function call(name: string, options: object = {}): string {
  const empty = Object.keys(options).length === 0;
  return `${name}(${empty ? "" : print(options, "  ")})`;
}

function print(value: unknown, indent: string): string {
  if (typeof value === "function") {
    return numeratorRules.find(({ rule }) => rule === value)!.code;
  }
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  const inner = `${indent}  `;
  const lines = Object.entries(value).map(([key, item]) => {
    const name = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
    return `${inner}${name}: ${print(item, inner)},\n`;
  });
  return `{\n${lines.join("")}${indent}}`;
}

/** What each plugin in `defaults()` does, in the order it has them. */
export const defaultsDescriptions: Record<DefaultsPlugin, string> = {
  typing: "Characters, and typing them. greek, radicals and symbols need it.",
  editing:
    "The arrow keys, Backspace and Delete, undo and redo, copy and paste, and the keys that add rows and columns.",
  screenReader:
    "Keys that read the math aloud and open the help screen, and numbers and names read as whole words. Its effect is in the reading under the input.",
  fractions: "Fractions, and the / key that makes one.",
  scripts: "Superscripts and subscripts, and the ^ and _ keys.",
  radicals: "Roots: type sqrt, cbrt or root.",
  sums: "Sums: type sum.",
  products: "Products over an index: type prod.",
  integrals: "Integrals: type int.",
  limits: "Limits: type lim.",
  matrices: "Matrices: type matrix or [].",
  systems:
    "Systems of equations. No key makes one, but Enter adds an equation.",
  piecewiseFunctions:
    "Piecewise functions. No key makes one, but Enter adds a case.",
  greek: "Greek letters by name, such as theta.",
  symbols: "Symbols such as inf, <=, != and ->.",
  uprightNames:
    "Sets function names, constants and word subscripts upright, such as sin, π and the max in v_max.",
  spacing:
    "Spaces a sign apart from an operation, and a function from its argument, as in −sin x.",
  names:
    'Tags each name for an app\'s own CSS. It draws nothing itself: this page colors [data-bamboo-name="g"] green.',
  parameters:
    "Tags bound variables, such as the x and y of f(x, y): f is a function here because the input's structsContext says so. Their colors come from parameter-colors.css, a stylesheet defaults.css leaves out.",
  bracketDepth: "Colors brackets by how deeply they're nested.",
  caretMatches:
    "While the input has focus, marks the partner of the bracket at the caret, or every use of the variable there.",
};

export const defaultsPlugins = Object.keys(
  defaultsDescriptions,
) as DefaultsPlugin[];

export const extraDescriptions: Record<ExtraPlugin, string> = {
  matrixResizing:
    "Drag the handle at a matrix's corner to add or take away rows and columns. It needs matrices.",
  scrubbableDecimals:
    "Drag a number left or right to change it. Hold Shift for finer steps.",
};

export const extraPlugins = Object.keys(extraDescriptions) as ExtraPlugin[];

/** The plugins on to start with: `defaults()` and the ones outside it. */
export const startingSettings: Settings = {
  on: new Set<PluginName>([
    ...defaultsPlugins.filter((name) => !offInDefaults.includes(name)),
    ...extraPlugins,
  ]),
  options: {},
};
