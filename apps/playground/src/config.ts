import {
  defaultKeyHandlers,
  defaultShorthands,
  defineInputConfig,
  type InputConfig,
} from "@math-libraries/input";
import { beadTypes } from "./bead-types.js";

/** The playground's input config. */
export function inputConfig(): InputConfig {
  return defineInputConfig({
    beadTypes,
    keyHandlers: defaultKeyHandlers,
    shorthands: defaultShorthands,
  });
}
