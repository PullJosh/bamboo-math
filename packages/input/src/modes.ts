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
   * The mode's name, unique among the input's modes. It's the value of the
   * `editingMode` preference while the mode is on.
   */
  readonly name: string;
  /**
   * What the user sees and hears the mode called, on the help screen and when
   * it's switched to.
   */
  readonly label: string;
}

/** An editing mode in which the user edits the drawn math. */
export interface RichMode extends ModeBase {
  readonly kind: "rich";
  /** The plugins the mode adds to the input's own. */
  readonly plugins: PluginList;
}

/**
 * An editing mode in which the user edits the text of one format, such as
 * LaTeX, in a text field, and the contents are read from that text.
 */
export interface TextMode extends ModeBase {
  readonly kind: "text";
  /** The format whose text the user edits. */
  readonly format: Format;
  /** Whether the drawn math shows below the field while it has focus. */
  readonly preview: boolean;
}

/**
 * One of the ways a user can edit an input. Make one with {@link richMode} or
 * {@link textMode}.
 */
export type EditingMode = RichMode | TextMode;

/** The options {@link richMode} takes, all of them optional. */
export interface RichModeOptions {
  /** What the user sees and hears the mode called. Defaults to its name. */
  label?: string;
  /**
   * Plugins the mode adds to the input's own. Their key handlers, shorthands
   * and overlays work only in this mode, but their bead types are known, drawn
   * and read aloud in every mode. Defaults to none.
   */
  plugins?: PluginList;
}

/**
 * Makes an editing mode in which the user edits the drawn math.
 *
 * @example
 * ```ts
 * import { greek, richMode } from "@bamboo-math/input";
 *
 * const modes = [
 *   richMode("math"),
 *   richMode("physics", { label: "Physics", plugins: [greek()] }),
 * ];
 * ```
 */
export function richMode(
  name: string,
  { label = name, plugins = [] }: RichModeOptions = {},
): RichMode {
  return { kind: "rich", name, label, plugins };
}

/** The options {@link textMode} takes. */
export interface TextModeOptions {
  /** The format whose text the user edits, such as `latex()`. */
  format: Format;
  /** What the user sees and hears the mode called. Defaults to its name. */
  label?: string;
  /**
   * Whether the drawn math shows below the field while it has focus and isn't
   * empty. It's hidden from screen readers. Defaults to `true`.
   */
  preview?: boolean;
}

/**
 * Makes an editing mode in which the user edits the text of a format, in a
 * text field. The contents are what the text reads as, and are still beads.
 * Text that can't be read is kept in the contents as `unread` beads.
 *
 * @example
 * ```ts
 * import { richMode, textMode } from "@bamboo-math/input";
 * import { createInput } from "@bamboo-math/input/dom";
 * import { latex } from "@bamboo-math/latex";
 *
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
 * The editing modes an input has when its author chooses none, in order: the
 * drawn math, named `"math"`, then the text of `"plain-text"`, `"latex"`,
 * `"nemeth"` and `"ueb"`.
 *
 * To add a mode of your own, give an input these and yours. To offer only the
 * drawn math, give it `[richMode("math")]`.
 *
 * @example
 * ```ts
 * import { defaultModes, greek, richMode } from "@bamboo-math/input";
 *
 * const modes = [
 *   ...defaultModes,
 *   richMode("physics", { label: "Physics", plugins: [greek()] }),
 * ];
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
