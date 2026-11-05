import {
  checkKnownBeadTypes,
  type BeadType,
  type StructsParselet,
} from "@math-libraries/beads";
import type { Context } from "@math-libraries/structs";
import type { PreferenceName, Preferences } from "./preferences.js";
import type { KeyHandler } from "./key-handler.js";
import type { BeadReaders, RunReader } from "./reading.js";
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
   * What the input reads aloud with. With it, a transaction that announces
   * nothing gets a default announcement, worked out from the states before
   * and after it, at the current verbosity. Without it, there's no default
   * announcement.
   */
  reading?: InputReading;
  /**
   * What symbols mean for the input's parselets, such as which name
   * functions, so `f(x)` is a call in one question and a product in another.
   * It changes from question to question, so it goes here, beside the
   * config. Without it, the empty context. Only used when the config has
   * parselets.
   */
  structsContext?: Context;
}

/**
 * The bead readers and run readers an input reads aloud with (ADR 0016).
 * Both are named explicitly, with no implicit defaults (ADR 0010): spread in
 * `defaultReaders` and `defaultRunReaders` to use the built-ins.
 */
export interface InputReading {
  /** A bead reader for every bead type in the config, keyed by its name. */
  readers: BeadReaders;
  /** Run readers, in priority order. */
  runReaders: readonly RunReader[];
}

/** The values an input allows for each user preference. */
export type AllowedPreferences = {
  [K in PreferenceName]?: readonly Preferences[K][];
};

/**
 * Everything in an input: its bead types, key handlers and shorthands. The
 * three lists are required, with no implicit
 * defaults (ADR 0010): spread in `defaultBeadTypes`, `defaultKeyHandlers`
 * and `defaultShorthands` to use the built-ins. Only `createInput` fills in
 * any left out (ADR 0023).
 */
export interface InputConfig {
  /** The input's bead types. Beads refer to them by name. */
  beadTypes: readonly BeadType[];
  /**
   * The input's key handlers, in order: the first that doesn't ignore a key
   * press handles it.
   */
  keyHandlers: readonly KeyHandler[];
  /** The input's shorthands. */
  shorthands: readonly Shorthand[];
  /**
   * The parselets the input's contents are parsed with, in the order they're
   * tried: spread in `defaultParselets` for the built-ins. Left out, the
   * contents are never parsed. That's a deliberate exception to having no
   * implicit defaults (ADR 0010), like leaving out reading: an input that
   * parses nothing works as it would without parsing. The contents are
   * parsed only when something asks for the result, at most once each.
   */
  parselets?: readonly StructsParselet[];
  /**
   * The run readers the input reads aloud with, in priority order. Left out,
   * the ones in `InputContext.reading`, or none.
   */
  runReaders?: readonly RunReader[];
  /**
   * The key handlers and shorthands in the order the help screen lists
   * them, when that isn't their priority order: for a config from plugins,
   * plugin order (ADR 0030). Left out, the order of `keyHandlers` and
   * `shorthands`.
   */
  helpOrder?: {
    keyHandlers: readonly KeyHandler[];
    shorthands: readonly Shorthand[];
  };
  /**
   * For a config from plugins, the custom property each plugin's stylesheet
   * defines, with the plugin's name (see `PluginContents.stylesheet`). In
   * development, `createInput` warns about any that isn't set on the input.
   */
  stylesheets?: readonly { plugin: string; property: string }[];
}

/**
 * What reading the contents and moving the selection need from a config: the
 * bead types.
 */
export type NavigationConfig = Pick<InputConfig, "beadTypes">;

const checked = new WeakSet<InputConfig>();

/**
 * Checks a config and gives it back, so that a mistake in it throws where the
 * config is built rather than at the first key press. `handleKeyPress` checks
 * every config too, but each config object is only checked once. Throws if
 * two bead types share a name, if the same key handler or shorthand is listed
 * twice, if one string or bead-list shorthand is a prefix of another, or if
 * one would replace its match with a bead whose bead type isn't in the
 * config. Key handlers and shorthands that match with a function can only be
 * checked for that as they make their edits (ADR 0011).
 */
export function defineInputConfig<C extends InputConfig>(config: C): C {
  checkConfig(config);
  return config;
}

/** Throws if the config is invalid (see `defineInputConfig`). */
export function checkConfig(config: InputConfig): void {
  if (checked.has(config)) return;
  const names = new Set<string>();
  for (const { name } of config.beadTypes) {
    if (names.has(name)) throw new Error(`Two bead types are named "${name}".`);
    names.add(name);
  }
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
