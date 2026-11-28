import { type BeadType, type Grammar } from "@math-libraries/strands";
import { checkKnownBeadTypes } from "./strand-helpers.js";
import type { OverlaySource } from "./overlay.js";
import type { SemanticStyleSource } from "./semantic-style.js";
import type { Context } from "@math-libraries/structs";
import type { PreferenceName, Preferences } from "./preferences.js";
import type { KeyHandler } from "./key-handler.js";
import type { AnyBeadDefinition } from "./plugin.js";
import { checkReadings, type RunReader } from "./reading.js";
import {
  checkShorthandPrefixes,
  exactBeads,
  type Shorthand,
} from "./shorthand.js";

// ADR 0015.
/**
 * AI-GENERATED DESCRIPTION: The kind of device key presses come from. `"mac"`
 * covers iPhones and iPads too.
 *
 * It decides what `Mod` means in a key entry, Cmd on `"mac"` and Ctrl
 * elsewhere. On `"windows"` the input doesn't announce typed characters,
 * because Windows screen readers already speak them.
 */
export type Platform = "mac" | "windows" | "other";

// The DOM layer detects the platform and reads the preference stores
// (ADR 0018); tests pass these values directly.
/**
 * AI-GENERATED DESCRIPTION: The facts about an input's surroundings that
 * {@link handleKeyPress} and {@link act} need beside its {@link InputConfig},
 * as plain data.
 *
 * Unlike the config, these can change while the input is in use: the user
 * changes a preference, or the page moves on to a question whose symbols mean
 * something else.
 */
export interface InputContext {
  /**
   * AI-GENERATED DESCRIPTION: The kind of device key presses come from.
   */
  platform: Platform;
  /**
   * AI-GENERATED DESCRIPTION: The current value of each user preference. A
   * preference left out has its value from {@link defaultPreferences}.
   */
  preferences?: Partial<Preferences>;
  /**
   * AI-GENERATED DESCRIPTION: The values the user may choose from for each
   * user preference. A preference left out allows all of its values.
   */
  allowedPreferences?: AllowedPreferences;
  // The readings themselves come with the config (ADR 0029).
  /**
   * AI-GENERATED DESCRIPTION: Whether the input speaks to a screen reader.
   * When `true`, a transaction that announces nothing gets a default
   * announcement worked out from what changed, and the review commands read
   * aloud. Defaults to `false`.
   */
  reading?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: What the symbols mean to the input's grammar,
   * such as which names are functions, so `f(x)` can parse as a call in one
   * question and a product in another. Ignored when the config has no
   * grammar. Defaults to the empty context.
   */
  structsContext?: Context;
}

/**
 * AI-GENERATED DESCRIPTION: For each user preference, the values the user may
 * choose from. With a single value, the user can't change that preference.
 */
export type AllowedPreferences = {
  [K in PreferenceName]?: readonly Preferences[K][];
};

// ADR 0029 (plugins combine into the config) and ADR 0031 (the grammar).
/**
 * AI-GENERATED DESCRIPTION: Everything that makes up an input, combined from
 * its plugins, plus the grammar its contents are parsed with.
 *
 * Make one with {@link resolvePlugins} and add a grammar from
 * {@link resolveGrammar}. Treat it as fixed for the life of an input; what can
 * change goes in an {@link InputContext}.
 */
export interface InputConfig {
  /**
   * AI-GENERATED DESCRIPTION: The bead types the input knows, each with how
   * it's drawn and read aloud. Beads name their bead type.
   */
  beadTypes: readonly AnyBeadDefinition[];
  // ADR 0030.
  /**
   * AI-GENERATED DESCRIPTION: The key handlers in priority order. The first
   * one that doesn't ignore a key press handles it.
   */
  keyHandlers: readonly KeyHandler[];
  /** AI-GENERATED DESCRIPTION: The input's shorthands. */
  shorthands: readonly Shorthand[];
  // ADR 0031.
  /**
   * AI-GENERATED DESCRIPTION: The grammar the contents are parsed with. Run
   * readers use its names, so a name is read aloud and moved past as it
   * parses. Left out, the contents are never parsed. The contents are parsed
   * lazily, at most once for each version.
   */
  grammar?: Grammar;
  /**
   * AI-GENERATED DESCRIPTION: The run readers, in priority order.
   */
  runReaders: readonly RunReader[];
  // ADR 0032.
  /**
   * AI-GENERATED DESCRIPTION: The overlays, in plugin order, so a later
   * plugin's overlays are drawn on top. Defaults to none.
   */
  overlays?: readonly OverlaySource[];
  // ADR 0035.
  /**
   * AI-GENERATED DESCRIPTION: The stylers, in plugin order. When two set the
   * same attribute on the same bead, the later one wins. Defaults to none.
   */
  semanticStyles?: readonly SemanticStyleSource[];
  // ADR 0030.
  /**
   * AI-GENERATED DESCRIPTION: The key handlers and shorthands in the order the
   * help screen lists them, which is plugin order rather than priority order.
   */
  helpOrder: {
    keyHandlers: readonly KeyHandler[];
    shorthands: readonly Shorthand[];
  };
}

/**
 * What moving the selection needs from a config: the bead types, which
 * needn't say how they're drawn or read.
 */
export interface NavigationConfig {
  beadTypes: readonly BeadType[];
}

/**
 * What reading aloud needs from a config: the bead types, with how each is
 * read, the run readers, and the grammar they find names with.
 */
export type ReadingConfig = Pick<
  InputConfig,
  "beadTypes" | "runReaders" | "grammar"
>;

const checked = new WeakSet<InputConfig>();

/**
 * Throws if the config is invalid: if two bead types share a name, if a
 * bead type's reading leaves out the name of a slot or slot array, if the
 * same key handler or shorthand is listed twice, if one string or bead-list
 * shorthand is a prefix of another, or if one would replace its match with
 * a bead whose bead type isn't in the config. Key handlers and shorthands
 * that match with a function can only be checked for that as they make
 * their edits (ADR 0011). `resolvePlugins` checks the config it makes, so a
 * mistake throws where the plugins are combined, and `handleKeyPress` every
 * config it's given, but each config object is only checked once.
 */
export function checkConfig(config: InputConfig): void {
  if (checked.has(config)) return;
  const names = new Set<string>();
  for (const { name } of config.beadTypes) {
    if (names.has(name)) throw new Error(`Two bead types are named "${name}".`);
    names.add(name);
  }
  checkReadings(config.beadTypes);
  checkListedOnce("key handler", config.keyHandlers);
  checkListedOnce("shorthand", config.shorthands);
  checkShorthandPrefixes(config.shorthands);
  for (const shorthand of config.shorthands) {
    // A string or bead-list shorthand's details are always `true`.
    if (exactBeads(shorthand)) {
      checkKnownBeadTypes(shorthand.replace(true), config.beadTypes);
    }
  }
  checked.add(config);
}

function checkListedOnce(kind: string, list: readonly object[]): void {
  if (new Set(list).size !== list.length) {
    throw new Error(`The same ${kind} is listed twice.`);
  }
}

/**
 * AI-GENERATED DESCRIPTION: Detects the {@link Platform} the page is running
 * on from `navigator`. Returns `"other"` when there's no `navigator`, as on a
 * server.
 */
export function detectPlatform(): Platform {
  const nav = (
    globalThis as {
      navigator?: { platform?: string; userAgentData?: { platform?: string } };
    }
  ).navigator;
  const name = nav?.userAgentData?.platform ?? nav?.platform ?? "";
  if (/mac|iphone|ipad|ipod/i.test(name)) return "mac";
  if (/^win/i.test(name)) return "windows";
  return "other";
}
