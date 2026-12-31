import { copyOtherSpelling } from "./copy-other-spelling.js";
import { latex } from "@bamboo-math/latex";
import { nemeth } from "@bamboo-math/nemeth";
import { plainText } from "@bamboo-math/plain-text";
import type { Format } from "@bamboo-math/strands";
import { ueb } from "@bamboo-math/ueb";
import { clipboardUse, type FormatUse } from "./clipboard-formats.js";
import type { InputConfig } from "./config.js";
import type { KeyHandler } from "./key-handler.js";
import {
  resolvePlugins,
  type MathPlugin,
  type PluginList,
  type UntypedOverrides,
} from "./plugin.js";
import type { PreferenceOption, PreferenceOptions } from "./preferences.js";

// Editing modes (ADR 0043): the named ways one input can be edited, which
// share its contents, grammar and bead types.

/** What every editing mode has. */
interface ModeBase {
  /**
   * The mode's name, such as `"latex"`, which has to be different from the
   * input's other modes. It's the value of the user's `editingMode` preference
   * while they're using the mode.
   */
  readonly name: string;
  /**
   * What users see and hear the mode called, such as "LaTeX", on the help
   * screen and when they switch to it.
   */
  readonly label: string;
}

/**
 * A `RichMode` is a way of editing math as it's drawn, with real fractions and
 * exponents, instead of as text. It's what most people picture as a math input.
 * {@link richMode} makes one, and it goes in the `modes` of
 * {@link createInput}.
 */
export interface RichMode extends ModeBase {
  /** Always `"rich"`. It tells this apart from a {@link TextMode}. */
  readonly kind: "rich";
  /** Extra features the input has in this mode, on top of its own `plugins`. */
  readonly plugins: PluginList;
}

/**
 * A `TextMode` is a way of editing math by typing it as text, such as LaTeX or
 * braille, instead of editing it as it's drawn. {@link textMode} makes one, and
 * it goes in the `modes` of {@link createInput}.
 */
export interface TextMode extends ModeBase {
  /** Always `"text"`. It tells this apart from a {@link RichMode}. */
  readonly kind: "text";
  /** The way of writing math that the user types in, such as LaTeX. */
  readonly format: Format;
  /** Whether the drawn math shows below the text while the user is typing. */
  readonly preview: boolean;
}

/**
 * An `EditingMode` is one of the ways people can edit the math in an input,
 * either as it's drawn or as text such as LaTeX. An input can offer several,
 * and the user switches between them.
 *
 * Make one with {@link richMode}, for drawn math, or {@link textMode}, for
 * text. Then list it in the `modes` of {@link createInput}. Inputs already
 * offer the modes in {@link defaultModes}.
 */
export type EditingMode = RichMode | TextMode;

/**
 * Changes what a mode made with {@link richMode} is called, and which features
 * it adds. Both options can be left out.
 */
export interface RichModeOptions {
  /**
   * What users see and hear the mode called, on the help screen and when they
   * switch to it. Defaults to its name.
   */
  label?: string;
  /**
   * Extra features for this mode, on top of the input's own `plugins`. Defaults
   * to none. Don't repeat a plugin that the input already has, including those
   * in {@link defaults}: that's an error.
   *
   * Their keyboard shortcuts, shorthands and overlays work only in this mode.
   * Anything new they let people type can be shown and read aloud in every
   * mode, because all the modes share the same math.
   */
  plugins?: PluginList;
}

/**
 * Makes a way of editing math as it's drawn, with real fractions and exponents.
 * Every input has one already, named `"math"`.
 *
 * Use this for two things. To offer only drawn math, without the option to type
 * LaTeX or braille, give {@link createInput} `modes: [richMode("math")]`. To
 * offer a second version with extra features, such as Greek letters for a
 * physics class, give it more plugins, as in the example.
 *
 * @param name - A name for the mode, different from the input's other modes.
 *   It's saved as the user's choice.
 * @param options - What to call the mode, and what features it adds.
 *
 * @example
 * ```ts
 * import { defaults, greek, richMode } from "@bamboo-math/input";
 * import { createInput } from "@bamboo-math/input/dom";
 *
 * createInput("#answer", {
 *   plugins: [defaults({ greek: false })],
 *   modes: [
 *     richMode("math", { label: "Math" }),
 *     // Typing "theta" makes θ only in this mode.
 *     richMode("physics", { label: "Physics", plugins: [greek()] }),
 *   ],
 * });
 * ```
 */
export function richMode(
  name: string,
  { label = name, plugins = [] }: RichModeOptions = {},
): RichMode {
  return { kind: "rich", name, label, plugins };
}

/**
 * Says which text format people type in a mode made with {@link textMode}, and
 * how the mode looks. Only `format` is required.
 */
export interface TextModeOptions {
  /**
   * The way of writing math that the user types in, such as `latex()` from
   * `@bamboo-math/latex`.
   */
  format: Format;
  /**
   * What users see and hear the mode called, on the help screen and when they
   * switch to it. Defaults to its name.
   */
  label?: string;
  /**
   * Whether to show the drawn math below the text while the user is typing. It
   * isn't shown while the text is empty, and screen readers skip it. Defaults
   * to `true`.
   */
  preview?: boolean;
}

/**
 * Makes a way of editing math by typing it as text, such as LaTeX. Inputs
 * already offer plain text, LaTeX, and Nemeth and UEB braille, so you only need
 * this to choose which of them to offer, or to add a format of your own.
 *
 * The input still holds the same kind of math whichever way the user types it.
 * Its `value` is updated as they type, and never becomes a string. Any text
 * that can't be understood is kept in the math as an `unread` bead, and
 * {@link Input.issues} says what's wrong with it.
 *
 * @param name - A name for the mode, different from the input's other modes.
 *   It's saved as the user's choice.
 * @param options - The format to type in, what to call the mode, and whether to
 *   show a preview.
 *
 * @example
 * ```ts
 * import { richMode, textMode } from "@bamboo-math/input";
 * import { createInput } from "@bamboo-math/input/dom";
 * import { latex } from "@bamboo-math/latex";
 *
 * // Offers drawn math and LaTeX, and nothing else.
 * createInput("#answer", {
 *   modes: [
 *     richMode("math", { label: "Math" }),
 *     textMode("latex", { label: "LaTeX", format: latex() }),
 *   ],
 * });
 * ```
 */
export function textMode(
  name: string,
  { format, label = name, preview = true }: TextModeOptions,
): TextMode {
  return { kind: "text", name, label, format, preview };
}

/**
 * Lists the ways people can edit math in an input unless you choose others: as
 * drawn math, or as plain text, LaTeX, Nemeth braille or UEB braille. Users
 * start with drawn math, and switch with Alt+Shift+F (Option+Shift+F on a Mac)
 * or on the help screen.
 *
 * You don't need to pass this to an input, which uses it already. Use it when
 * you want to add a mode of your own, as in the example. The modes are named
 * `"math"`, `"plain-text"`, `"latex"`, `"nemeth"` and `"ueb"`, in that order.
 *
 * To offer only drawn math, pass `[richMode("math")]` as the input's `modes`
 * instead.
 *
 * @example
 * ```ts
 * import {
 *   defaultModes,
 *   richMode,
 *   scrubbableDecimals,
 * } from "@bamboo-math/input";
 * import { createInput } from "@bamboo-math/input/dom";
 *
 * createInput("#answer", {
 *   modes: [
 *     ...defaultModes,
 *     // Drawn math in which numbers can also be changed by dragging them.
 *     richMode("explore", {
 *       label: "Explore",
 *       plugins: [scrubbableDecimals()],
 *     }),
 *   ],
 * });
 * ```
 */
export const defaultModes: readonly EditingMode[] = [
  richMode("math", { label: "Math" }),
  textMode("plain-text", { label: "Plain Text", format: plainText() }),
  textMode("latex", { label: "LaTeX", format: latex() }),
  textMode("nemeth", { label: "Nemeth Braille", format: nemeth() }),
  textMode("ueb", { label: "UEB Braille", format: ueb() }),
];

/** A mode, and the config an input has while it's on. */
export interface ResolvedMode {
  readonly mode: EditingMode;
  readonly config: InputConfig;
}

/**
 * The config of each mode of an input, by the mode's name. What the contents
 * are made of is the same in all of them: the bead types, run readers, format
 * pieces and semantic styles of every mode's plugins. The rest is only the
 * mode's own.
 */
export function resolveModes(
  plugins: PluginList,
  overrides: UntypedOverrides | undefined,
  modes: readonly EditingMode[],
): ReadonlyMap<string, ResolvedMode> {
  if (modes.length === 0) {
    throw new Error(
      `An input needs at least one editing mode. Leave out modes for the default ones.`,
    );
  }
  const resolved = new Map<string, ResolvedMode>();
  const all = allPlugins(plugins, modes);
  const shared = resolvePlugins(all, overrides);
  for (const mode of modes) {
    if (resolved.has(mode.name)) {
      throw new Error(
        `Two editing modes are named "${mode.name}". Give each its own name.`,
      );
    }
    if (mode.kind === "rich" && all.length === plugins.length) {
      resolved.set(mode.name, { mode, config: shared });
      continue;
    }
    const own =
      mode.kind === "rich"
        ? resolvePlugins([...plugins, ...mode.plugins])
        : textConfig(resolvePlugins(plugins), mode.format);
    const config: InputConfig = {
      ...own,
      beadTypes: shared.beadTypes,
      runReaders: shared.runReaders,
      formatPieces: shared.formatPieces ?? [],
      semanticStyles: shared.semanticStyles ?? [],
    };
    resolved.set(mode.name, { mode, config });
  }
  return resolved;
}

/**
 * The input's plugins and every mode's. Two modes can each have the same
 * plugin, which is only counted once.
 */
export function allPlugins(
  plugins: PluginList,
  modes: readonly EditingMode[],
): PluginList {
  const added = new Map<string, MathPlugin>();
  for (const mode of modes) {
    if (mode.kind !== "rich") continue;
    for (const plugin of mode.plugins) {
      if (plugin && !added.has(plugin.name)) added.set(plugin.name, plugin);
    }
  }
  return [...plugins, ...added.values()];
}

/**
 * What a text mode keeps of the input's own config: the key handlers that say
 * they work there. The rest of the keys are the text field's. A format with
 * another spelling adds one that copies the text in it.
 */
function textConfig(config: InputConfig, format: Format): InputConfig {
  const works = (handler: KeyHandler) => handler.inTextModes === true;
  const added = format.otherSpelling
    ? [copyOtherSpelling(format.otherSpelling.name)]
    : [];
  return {
    ...config,
    keyHandlers: [...config.keyHandlers.filter(works), ...added],
    shorthands: [],
    overlays: [],
    helpOrder: {
      keyHandlers: [...config.helpOrder.keyHandlers.filter(works), ...added],
      shorthands: [],
    },
  };
}

/** Each of the modes' formats, and what it's used for, to check its writers. */
export function formatUses(
  config: InputConfig,
  modes: readonly EditingMode[],
): FormatUse[] {
  return [
    ...clipboardUse(config),
    ...modes.flatMap((mode) =>
      mode.kind === "text"
        ? [
            {
              format: formatOfMode(mode, config),
              use: `edited in the mode "${mode.name}"`,
            },
          ]
        : [],
    ),
  ];
}

const extended = new WeakMap<
  TextMode,
  { pieces: InputConfig["formatPieces"]; format: Format }
>();

/** A text mode's format, with the pieces the input's plugins bring for it. */
export function formatOfMode(
  mode: TextMode,
  { formatPieces }: Pick<InputConfig, "formatPieces">,
): Format {
  const known = extended.get(mode);
  if (known && known.pieces === formatPieces) return known.format;
  const format = mode.format.with(formatPieces ?? []);
  extended.set(mode, { pieces: formatPieces, format });
  return format;
}

/**
 * The input author's choices for the user preferences, with the input's modes
 * as the values of `editingMode`, starting at the first unless they chose
 * another.
 */
export function withModes(
  options: PreferenceOptions,
  modes: readonly EditingMode[],
): PreferenceOptions {
  const own: PreferenceOption<string> = options.editingMode ?? {};
  const allowed = own.allowed ?? modes.map(({ name }) => name);
  return {
    ...options,
    editingMode: { start: allowed[0]!, ...own, allowed },
  };
}

/**
 * Throws if the input author's choices for `editingMode` name a mode the input
 * doesn't have.
 */
export function checkModeNames(
  { editingMode: own = {} }: PreferenceOptions,
  modes: readonly EditingMode[],
): void {
  const names = modes.map(({ name }) => name);
  for (const name of [
    ...(own.allowed ?? []),
    ...(own.start === undefined ? [] : [own.start]),
  ]) {
    if (!names.includes(name)) {
      throw new Error(
        `The editingMode preference names the mode "${name}", which the ` +
          `input doesn't have. Its modes are ` +
          `${names.map((known) => `"${known}"`).join(", ")}.`,
      );
    }
  }
}

/**
 * The input author's choices for `editingMode`, without any mode the input
 * doesn't have, for when its modes change before the choices do.
 */
export function onlyKnownModes(
  options: PreferenceOptions,
  modes: readonly EditingMode[],
): PreferenceOptions {
  const known = (name: string) => modes.some((mode) => mode.name === name);
  const { start, allowed, store } = options.editingMode ?? {};
  const kept = allowed?.filter(known);
  return {
    ...options,
    editingMode: {
      ...(start !== undefined && known(start) && { start }),
      ...(kept?.length && { allowed: kept }),
      ...(store && { store }),
    },
  };
}
