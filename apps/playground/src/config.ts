import {
  defaultKeyHandlers,
  defaultShorthands,
  defineInputConfig,
  type InputConfig,
  type InputOptions,
} from "@math-libraries/input";
import { beadTypes } from "./bead-types.js";

/** The playground's input config, with the given editing options. */
export function inputConfig(options?: InputOptions): InputConfig {
  return defineInputConfig({
    beadTypes,
    keyHandlers: defaultKeyHandlers,
    shorthands: defaultShorthands,
    options,
  });
}
