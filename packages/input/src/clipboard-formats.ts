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
 * The formats an input copies and pastes, keyed by the MIME type each is on
 * the clipboard as. Beads are always copied too, so math pastes back into an
 * input without loss, and `{}` leaves only those.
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
  /** What happens to only the contents of a bead it can't write. */
  readonly loss: string;
}

/** The config's clipboard formats, and the MIME type each is copied as. */
export const clipboardUse = (config: ClipboardConfig): FormatUse[] =>
  Object.entries(clipboardFormatsOf(config)).map(([type, format]) => ({
    format,
    use: `copied as ${type}`,
    loss: "copied",
  }));

/**
 * A warning for each of the config's bead types that one of the formats it's
 * written in can't write. `pluginOf` says which plugin a bead type is from.
 */
export function missingWriters(
  config: InputConfig,
  uses: readonly FormatUse[],
  pluginOf: (beadType: string) => string | undefined,
): string[] {
  return uses.flatMap(({ format, use, loss }) => {
    const written = new Set(format.beadTypes);
    return (
      config.beadTypes
        // Each format writes its own unread beads, and leaves out the rest.
        .filter(({ name }) => name !== unread.name && !written.has(name))
        .map(({ name }) => {
          const plugin = pluginOf(name);
          return (
            `The "${format.name}" format, ${use}, can't write the ` +
            `bead type "${name}"` +
            (plugin === undefined ? "" : ` from the plugin "${plugin}"`) +
            `, so its beads are ${loss} as only their contents. Add a piece ` +
            `of that format with a writer for "${name}" to the plugin's ` +
            `formatPieces.`
          );
        })
    );
  });
}
