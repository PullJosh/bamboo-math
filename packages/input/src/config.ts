import {
  type BeadType,
  type FormatPiece,
  type Grammar,
} from "@bamboo-math/strands";
import type { ClipboardFormats } from "./clipboard-formats.js";
import { checkKnownBeadTypes } from "./strand-helpers.js";
import type { OverlaySource } from "./overlay.js";
import type { SemanticStyleSource } from "./semantic-style.js";
import type { Context } from "@bamboo-math/structs";
import type { PreferenceName, Preferences } from "./preferences.js";
import type { KeyHandler } from "./key-handler.js";
import type { AnyBeadDefinition, MountSource } from "./plugin.js";
import { checkReadings, type RunReader } from "./reading.js";
import {
  checkShorthandPrefixes,
  exactBeads,
  type Shorthand,
} from "./shorthand.js";

// ADR 0015.
/**
 * Says what kind of device someone is using a math input on. `"mac"` includes
 * iPhones and iPads. Inputs detect this from the browser, so you only set it to
 * try out another platform, or when you call {@link handleKeyPress} or
 * {@link act} yourself.
 *
 * It decides which key `Mod` stands for in a keyboard shortcut: Cmd on `"mac"`,
 * and Ctrl elsewhere. On `"windows"`, an input also doesn't announce each
 * character as it's typed, because Windows screen readers already say them.
 */
export type Platform = "mac" | "windows" | "other";

// The DOM layer detects the platform and reads the preference stores
// (ADR 0018); tests pass these values directly.
/**
 * What affects editing besides an input's features: the user's device and
 * preferences, and what the names in the math stand for. Unlike the
 * {@link InputConfig}, these can change while someone is using the input.
 */
export interface InputContext {
  /**
   * The kind of device the user is on, which decides whether shortcuts use Cmd
   * or Ctrl. Pass `"other"` if it doesn't matter.
   */
  platform: Platform;
  /**
   * The user's current preferences, such as how the arrow keys move. Any you
   * leave out have their default values.
   */
  preferences?: Partial<Preferences>;
  /**
   * The values the user can choose from, for each preference. Any you leave out
   * allow every value. A preference with only one value can't be changed by the
   * user.
   */
  allowedPreferences?: {
    [K in PreferenceName]?: readonly Preferences[K][];
  };
  // The readings themselves come with the config (ADR 0029).
  /**
   * Whether to work out what a screen reader should say about each edit. When
   * it's `true`, the result has an `announcement` that describes what changed,
   * and the keys that read the math aloud work. Defaults to `false`.
   */
  reading?: boolean;
  /**
   * What the names in the math stand for, such as whether `f` is a function, so
   * that `f(x)` means calling `f` instead of multiplying. Defaults to an empty
   * context, in which only well-known functions such as `sin` are functions.
   * Without a grammar in the config, it isn't used.
   */
  structsContext?: Context;
}

// ADR 0029 (plugins combine into the config) and ADR 0031 (the grammar).
/**
 * An `InputConfig` holds all the features of a math input, combined into one
 * object: what can be typed, how it's drawn and spoken, which keys do what, and
 * how the math is understood.
 *
 * You don't need one to put an input on a page. {@link createInput} makes its
 * own from the options you give it, and you can see it as {@link Input.config}.
 * You need one to call {@link handleKeyPress} or {@link act} yourself, which
 * run Bamboo's editing without a page.
 *
 * Make it with {@link resolvePlugins}, and add a grammar if you need to know
 * what the math means. Don't change it afterward; make a new one instead.
 *
 * @example
 * ```ts
 * import {
 *   defaults,
 *   resolvePlugins,
 *   type InputConfig,
 * } from "@bamboo-math/input";
 * import { defaultGrammar, resolveGrammar } from "@bamboo-math/strands";
 *
 * const config: InputConfig = {
 *   ...resolvePlugins([defaults()]),
 *   grammar: resolveGrammar([defaultGrammar()]),
 * };
 * ```
 */
export interface InputConfig {
  /**
   * The kinds of item the math can hold, such as characters and fractions, each
   * with how it's drawn and spoken. See {@link defineBead}.
   */
  beadTypes: readonly AnyBeadDefinition[];
  // ADR 0030.
  /**
   * What each key does, in the order they're tried. The first
   * {@link KeyHandler} that acts on a key press handles it.
   */
  keyHandlers: readonly KeyHandler[];
  /**
   * The words that turn into math when they're typed, such as `sqrt` for a
   * square root. See {@link defineShorthand}.
   */
  shorthands: readonly Shorthand[];
  // ADR 0031.
  /**
   * The rules for turning what's typed into its meaning, made with
   * {@link resolveGrammar}. Without one, the math has no meaning worked out,
   * and names such as `sin` are read aloud and moved past letter by letter.
   */
  grammar?: Grammar;
  /**
   * How sequences of items are spoken as one phrase, such as the digits of a
   * number, in the order they're tried. See {@link RunReader}.
   */
  runReaders: readonly RunReader[];
  // ADR 0032.
  /**
   * What the plugins draw over the math, such as handles for resizing a matrix.
   * Later plugins' are drawn on top. Defaults to none. See {@link Overlay}.
   */
  overlays?: readonly OverlaySource[];
  // ADR 0035.
  /**
   * How the plugins style math by its meaning, such as drawing function names
   * upright. When two set the same attribute on the same item, the later
   * plugin's wins. Defaults to none. See {@link SemanticStyle}.
   */
  semanticStyles?: readonly SemanticStyleSource[];
  // ADR 0044.
  /**
   * What the plugins set up on the page around an input, such as a menu.
   * They're used only by an actual input. Defaults to none. See
   * {@link PluginMount}.
   */
  mounts?: readonly MountSource[];
  // Root ADR 0006.
  /**
   * The text formats that math is copied as and pasted from, as you'd give them
   * to {@link createInput}. Defaults to plain text and LaTeX.
   */
  clipboard?: ClipboardFormats;
  /**
   * How to write and read the plugins' structures in text formats such as
   * LaTeX. When two are for the same thing, the later plugin's is used.
   * Defaults to none.
   */
  formatPieces?: readonly FormatPiece[];
  // ADR 0030.
  /**
   * The same key handlers and shorthands, but in the order the help screen
   * lists them, which follows the order of the plugins.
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
 * Detects the {@link Platform} the page is running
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
