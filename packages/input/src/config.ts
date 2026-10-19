import type { BeadType } from "./bead-type.js";
import type { KeyHandler } from "./key-handler.js";
import { checkKnownBeadTypes } from "./known-bead-types.js";
import {
  checkShorthandPrefixes,
  exactBeads,
  type Shorthand,
} from "./shorthand.js";

/**
 * Editing options chosen by the input author. They apply to every bead type
 * in the input.
 */
export interface InputOptions {
  /**
   * What Left and Right follow (ADR 0014). With `"layout"`, the default,
   * they follow rows: past the edge of a slot they go to the next present
   * slot along the row that holds it, or else out beside the bead, and they
   * enter a column at its first present child. With `"reading-order"`, they
   * walk every position in reading order: past the edge of a slot they go to
   * the next present slot in reading order, and they enter a bead at its
   * first slot in reading order, or its last from the right. Shift+Left and
   * Shift+Right follow reading order out of the anchor's slot, then go along
   * rows while the head is in another slot of the bead (ADR 0006). Up and
   * Down are spatial either way, and either way Left and Right collapse a
   * slot range to its first or last slot in reading order.
   */
  arrowMovementStyle?: "layout" | "reading-order";
  /**
   * Whether Up and Down that no column takes move to the start and end of
   * the root strand. Otherwise, they leave the head where it is. Off by
   * default.
   */
  upDownToEdges?: boolean;
  /**
   * The platform key presses come from, which decides what `Mod` means in a
   * key handler's keys: Meta (Cmd) on `"mac"` and Ctrl on `"other"`. By
   * default, it's detected from `navigator` where there is one, and is
   * `"other"` where there isn't.
   */
  platform?: "mac" | "other";
  /**
   * What Backspace and Delete do beside a bead and at the edge of a slot.
   * With `"move"`, the default, they move the caret: into the bead's nearest
   * slot, to the neighbouring slot, or out beside the bead. With `"delete"`,
   * they delete the bead beside the caret, and unwrap the bead from the edge
   * of any of its slots, keeping its slots' contents in reading order. Either
   * way, they delete a bead whose slots are all empty, and remove an empty
   * optional slot or slot-array item.
   */
  backspaceAndDelete?: "move" | "delete";
}

/**
 * Everything in an input: its bead types, key handlers and shorthands, and
 * its editing options. The three lists are required, with no implicit
 * defaults (ADR 0010): spread in `defaultBeadTypes`, `defaultKeyHandlers`
 * and `defaultShorthands` to use the built-ins.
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
  options?: InputOptions;
}

/**
 * What reading the contents and moving the selection need from a config:
 * the bead types and editing options.
 */
export type NavigationConfig = Pick<InputConfig, "beadTypes" | "options">;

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

/** Whether key presses come from a Mac, by the option or else detected. */
export function isMac(config: InputConfig): boolean {
  const platform = config.options?.platform;
  if (platform) return platform === "mac";
  const nav = (
    globalThis as {
      navigator?: { platform?: string; userAgentData?: { platform?: string } };
    }
  ).navigator;
  const name = nav?.userAgentData?.platform ?? nav?.platform ?? "";
  return /mac|iphone|ipad|ipod/i.test(name);
}
