import { defaultBeadTypes } from "@math-libraries/input";
import { customBeadTypes } from "@math-libraries/input/fixtures";

/** The playground's bead types: the built-ins plus the fixtures' custom ones. */
export const beadTypes = [...defaultBeadTypes, ...customBeadTypes];
