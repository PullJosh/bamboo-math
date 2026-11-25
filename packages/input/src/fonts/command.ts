// The `math-font` command: writes a font's folder, with its font stylesheet
// and an unchanged copy of the font, and returns the report to print.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { formatReport, generateFontStylesheet } from "./generate.js";

export const usage = `Usage: math-font <font> --name <name> [--out <dir>] [--web-font <file>]

Fits a math font (OTF or TTF with a MATH table) to the math input. Writes
<dir>/<name>/<name>.css and an unchanged copy of the font beside it, and
prints what it could and couldn't fit.

  --name      The font's name in the input, as in createInput({ font: name })
  --out       The folder to write <name>/ in (default: the current folder)
  --web-font  A file for the stylesheet to load instead of the copy, such as
              a WOFF2 of the same font`;

/** A mistake in the command's arguments, shown with the usage. */
export class UsageError extends Error {
  override name = "UsageError";
}

/**
 * Runs `math-font` with its arguments (without `node` and the script), and
 * returns what it prints. Throws a `UsageError` for bad arguments and a
 * `MathFontError` for a font that can't be fitted.
 */
export function mathFont(args: string[]): string {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: {
        name: { type: "string" },
        out: { type: "string", default: "." },
        "web-font": { type: "string" },
      },
    });
  } catch (error) {
    throw new UsageError(`${(error as Error).message}\n\n${usage}`);
  }
  const { positionals, values } = parsed;
  if (positionals.length !== 1 || !values.name) {
    throw new UsageError(usage);
  }
  const [fontPath] = positionals;
  const { name, out } = values;
  const webFont = values["web-font"];

  const folder = resolve(out, name);
  const bytes = readFileSync(fontPath);
  const fontUrl = webFont
    ? relative(folder, resolve(webFont)).split(sep).join("/")
    : basename(fontPath);
  const { stylesheet, report } = generateFontStylesheet(bytes, {
    name,
    fontUrl,
  });

  mkdirSync(folder, { recursive: true });
  const stylesheetPath = join(folder, `${name}.css`);
  writeFileSync(stylesheetPath, stylesheet);
  const written = [stylesheetPath];
  if (!webFont) {
    const copy = join(folder, basename(fontPath));
    if (resolve(fontPath) !== copy) copyFileSync(fontPath, copy);
    written.push(copy);
  }
  const kilobytes = (Buffer.byteLength(stylesheet) / 1024).toFixed(0);
  return [
    `Wrote ${written.join(" and ")} (stylesheet ${kilobytes} KB).`,
    "",
    formatReport(report),
  ].join("\n");
}
