import {
  checkKnownBeadTypes,
  type BeadType,
  type Grammar,
} from "@math-libraries/strands";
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

/**
 * The platform key presses come from: a Mac (or an iPhone or iPad), Windows,
 * or anything else. Windows screen readers speak typed characters
 * themselves, so the input doesn't announce them there (ADR 0015).
 */
export type Platform = "mac" | "windows" | "other";

/**
 * What key presses and `act` need beside the config: where key presses come
 * from and the current user preferences, as plain data. Whatever owns the DOM
 * detects the platform and reads the preference stores (ADR 0018); tests pass
 * them explicitly.
 */
export interface InputContext {
  /**
   * The platform key presses come from, which decides what `Mod` means in a
   * key handler's keys: Meta (Cmd) on `"mac"` and Ctrl elsewhere.
   */
  platform: Platform;
  /**
   * The value the input uses for each user preference. One left out is its
   * built-in default (see `defaultPreferences`).
   */
  preferences?: Partial<Preferences>;
  /**
   * The values the input allows for each user preference. One left out
   * allows them all.
   */
  allowedPreferences?: AllowedPreferences;
  /**
   * Whether the input reads aloud. If it does, a transaction that announces
   * nothing gets a default announcement, worked out from the states before
   * and after it, at the current verbosity, and the review commands read.
   * What it reads with, the bead types' readings and the run readers, comes
   * with the config (ADR 0029).
   */
  reading?: boolean;
  /**
   * What symbols mean for the input's grammar, such as which name
   * functions, so `f(x)` is a call in one question and a product in another.
   * It changes from question to question, so it goes here, beside the
   * config. Without it, the empty context. Only used when the config has a
   * grammar.
   */
  structsContext?: Context;
}

/** The values an input allows for each user preference. */
export type AllowedPreferences = {
  [K in PreferenceName]?: readonly Preferences[K][];
};

/**
 * Everything in an input, as one config: what its plugins combine into
 * (ADR 0029), and the grammar its contents are parsed with (ADR 0031). Make
 * one with `resolvePlugins`, and add a grammar made with `resolveGrammar`.
 */
export interface InputConfig {
  /**
   * The input's bead types, each with how it's drawn and read aloud. Beads
   * refer to them by name.
   */
  beadTypes: readonly AnyBeadDefinition[];
  /**
   * The input's key handlers, in priority order (ADR 0030): the first that
   * doesn't ignore a key press handles it.
   */
  keyHandlers: readonly KeyHandler[];
  /** The input's shorthands. */
  shorthands: readonly Shorthand[];
  /**
   * The grammar the input's contents are parsed with, apart from its
   * plugins (ADR 0031): run readers find names with its `names`, so they're
   * read aloud and moved past as they're parsed. Left out, the contents are
   * never parsed: an input that parses nothing works as it would without
   * parsing. The contents are parsed only when something asks for the
   * result, at most once each.
   */
  grammar?: Grammar;
  /** The run readers the input reads aloud with, in priority order. */
  runReaders: readonly RunReader[];
  /**
   * The plugins' overlays (ADR 0032), in plugin order: a later plugin's are
   * drawn on top. Left out, there are none.
   */
  overlays?: readonly OverlaySource[];
  /**
   * The plugins' stylers (ADR 0035), in plugin order: a later plugin's value
   * wins on the same bead and attribute. Left out, there are none.
   */
  semanticStyles?: readonly SemanticStyleSource[];
  /**
   * The key handlers and shorthands in the order the help screen lists
   * them: plugin order, which isn't their priority order (ADR 0030).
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
 * The platform this page runs on, detected from `navigator`, or `"other"`
 * where there's none.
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
