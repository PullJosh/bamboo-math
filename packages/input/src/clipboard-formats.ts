import { latex } from "@bamboo-math/latex";
import { plainText } from "@bamboo-math/plain-text";
import {
  unread,
  type Format,
  type FormatOptions,
  type Strand,
} from "@bamboo-math/strands";
import { functionsOf, type Context } from "@bamboo-math/structs";
import type { InputConfig } from "./config.js";

// Which formats the clipboard holds, with the pieces plugins bring for them
// (root ADR 0006).

/** The MIME type LaTeX is copied as, bare, with no `$` around it, as Desmos and MathLive do. */
export const latexMimeType = "application/x-latex";

/**
 * Chooses which text formats math is copied as and pasted from, for exchanging
 * it with other apps. Pass it to {@link createInput} as `clipboard`. By
 * default, an input uses plain text and LaTeX.
 *
 * Each key is a MIME type, the clipboard's name for a kind of content. Each
 * value is a format, such as `latex()` from `@bamboo-math/latex`. Most apps
 * paste `text/plain`, so that's the one to change if you want people to get
 * LaTeX when they paste into a text editor.
 *
 * Math copied between two Bamboo inputs always keeps its exact structure,
 * whichever formats you choose. An empty object, `{}`, leaves only that.
 *
 * @example
 * ```ts
 * import { createInput } from "@bamboo-math/input/dom";
 * import { latex } from "@bamboo-math/latex";
 *
 * // Copies math as LaTeX, for pasting into any text.
 * createInput("#answer", { clipboard: { "text/plain": latex() } });
 * ```
 */
export type ClipboardFormats = Readonly<Record<string, Format>>;

/** The clipboard of an input that's given none. */
const defaultClipboard: ClipboardFormats = {
  "text/plain": plainText(),
  [latexMimeType]: latex(),
};

/** What decides an input's clipboard formats. */
type ClipboardConfig = Pick<InputConfig, "clipboard" | "formatPieces">;

const resolved = new WeakMap<ClipboardConfig, ClipboardFormats>();

/** The config's clipboard formats, each with the pieces its plugins bring. */
export function clipboardFormatsOf(config: ClipboardConfig): ClipboardFormats {
  let formats = resolved.get(config);
  if (!formats) {
    formats = Object.fromEntries(
      Object.entries(config.clipboard ?? defaultClipboard).map(
        ([type, format]) => [type, format.with(config.formatPieces ?? [])],
      ),
    );
    resolved.set(config, formats);
  }
  return formats;
}

/** The names formats find in runs of letters: the ones the grammar would. */
export function formatOptionsOf(
  config: Pick<InputConfig, "grammar">,
  structsContext?: Context,
): FormatOptions {
  if (!config.grammar) return {};
  return {
    names: {
      functions: functionsOf(structsContext).map(({ name }) => name),
      symbols: config.grammar.names.symbols,
    },
  };
}

/** The plain text a strand is copied as from static math. */
export function plainTextOf(
  strand: Strand,
  config: InputConfig,
  structsContext?: Context,
): string {
  const format = defaultClipboard["text/plain"]!.with(
    config.formatPieces ?? [],
  );
  return format.write(strand, formatOptionsOf(config, structsContext)).result;
}

/** A format an input writes its contents in, and what for. */
export interface FormatUse {
  readonly format: Format;
  /** What it's for, as in "copied as text/plain". */
  readonly use: string;
}

/** The config's clipboard formats, and the MIME type each is copied as. */
export const clipboardUse = (config: ClipboardConfig): FormatUse[] =>
  Object.entries(clipboardFormatsOf(config)).map(([type, format]) => ({
    format,
    use: `copied as ${type}`,
  }));

/**
 * A warning for each of the config's bead types that some format it's written
 * in can't write. `pluginOf` says which plugin a bead type is from.
 */
export function missingWriters(
  config: InputConfig,
  uses: readonly FormatUse[],
  pluginOf: (beadType: string) => string | undefined,
): string[] {
  return config.beadTypes.flatMap(({ name }) => {
    // Each format writes its own unread beads, and leaves out the rest.
    if (name === unread.name) return [];
    const missing = uses.filter(
      ({ format }) => !format.beadTypes.includes(name),
    );
    if (missing.length === 0) return [];
    const formats = new Set(missing.map(({ format }) => `"${format.name}"`));
    const plugin = pluginOf(name);
    return [
      `The bead type "${name}"` +
        (plugin === undefined ? "" : ` from the plugin "${plugin}"`) +
        ` has no writer for ${list([...formats], "or")}, so only the ` +
        `contents of its beads are left when they're ` +
        `${list(
          missing.map(({ use }) => use),
          "or",
        )}. For each of those ` +
        `formats, add a piece with a writer for "${name}" to the plugin's ` +
        `formatPieces.`,
    ];
  });
}

/** Items as a sentence lists them: `a, b or c`. */
const list = (items: readonly string[], conjunction: string): string =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} ${conjunction} ${items.at(-1)!}`;
