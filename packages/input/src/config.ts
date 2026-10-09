import type { BeadType } from "./bead-type.js";
import type { KeyHandler } from "./key-handler.js";
import { checkShorthandPrefixes, type Shorthand } from "./shorthand.js";

/**
 * Editing options chosen by the input author. They apply to every bead type
 * in the input.
 */
export interface InputOptions {
  /**
   * Whether Left and Right move through the children of columns: Right past
   * the end of a child moves to the next present child below, and Left past
   * the start to the next present child above. Otherwise, Left and Right past
   * either edge of a column's child leave the column. Off by default.
   */
  leftRightThroughColumns?: boolean;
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
 * two bead types, two key handlers or two shorthands share a name, if a key
 * handler or shorthand declares a bead type that isn't in the config, or if
 * one string or bead-list shorthand is a prefix of another.
 */
export function defineInputConfig<C extends InputConfig>(config: C): C {
  checkConfig(config);
  return config;
}

/** Throws if the config is invalid (see `defineInputConfig`). */
export function checkConfig(config: InputConfig): void {
  if (checked.has(config)) return;
  checkUniqueNames("bead types", config.beadTypes);
  checkUniqueNames("key handlers", config.keyHandlers);
  checkUniqueNames("shorthands", config.shorthands);
  const makers = [
    ...config.keyHandlers.map((m) => ["key handler", m] as const),
    ...config.shorthands.map((m) => ["shorthand", m] as const),
  ];
  for (const [kind, maker] of makers) {
    for (const type of maker.beadTypes) {
      if (!config.beadTypes.includes(type)) {
        throw new Error(
          `The ${kind} "${maker.name}" declares the bead type "${type.name}", which isn't in the config's bead types.`,
        );
      }
    }
  }
  checkShorthandPrefixes(config.shorthands);
  checked.add(config);
}

function checkUniqueNames(
  kind: string,
  list: readonly { name: string }[],
): void {
  const names = new Set<string>();
  for (const { name } of list) {
    if (names.has(name)) throw new Error(`Two ${kind} are named "${name}".`);
    names.add(name);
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
