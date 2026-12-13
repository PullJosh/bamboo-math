/**
 * JSON with short arrays and objects kept on one line, so trees stay compact.
 * Bigints, which JSON can't hold, are written as `123n` strings.
 */
export function formatJson(input: unknown, width = 72): string {
  const replacer = (_key: string, v: unknown) =>
    typeof v === "bigint" ? `${v}n` : v;
  const plain = (v: unknown) => JSON.stringify(v, replacer) ?? "undefined";
  const format = (v: unknown, indent: string): string => {
    const inline = plain(v);
    if (
      v === null ||
      typeof v !== "object" ||
      indent.length + inline.length <= width
    ) {
      return inline;
    }
    const inner = indent + "  ";
    const parts = Array.isArray(v)
      ? v.map((item) => inner + format(item, inner))
      : Object.entries(v)
          .filter(([, item]) => item !== undefined)
          .map(
            ([key, item]) =>
              `${inner}${JSON.stringify(key)}: ${format(item, inner)}`,
          );
    const [open, close] = Array.isArray(v) ? ["[", "]"] : ["{", "}"];
    return `${open}\n${parts.join(",\n")}\n${indent}${close}`;
  };
  return format(JSON.parse(JSON.stringify(input, replacer)), "");
}
