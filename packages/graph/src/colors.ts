/**
 * Lists the colors a graph uses: red, blue, green, purple, orange and black.
 * {@link graphImage} gives the first row the first color, the second row the
 * second, and so on, starting over when they run out.
 *
 * Use a color's name, such as `"blue"`, as a row's `color`. The list is also
 * useful for a color picker, or for matching the graph in the rest of your
 * page. Each entry has a `name` to show and a `value` for CSS, such as
 * `"#2d70b3"`. The colors are easy to tell apart, and dark enough to see on
 * white.
 */
export const graphColors = [
  { name: "Red", value: "#c74440" },
  { name: "Blue", value: "#2d70b3" },
  { name: "Green", value: "#388c46" },
  { name: "Purple", value: "#6042a6" },
  { name: "Orange", value: "#fa7e19" },
  { name: "Black", value: "#000000" },
] as const;

/** A color as `#rrggbb`, from one written so or a name in `graphColors`. */
export function colorValue(given: string): string {
  const named = graphColors.find(
    ({ name }) => name.toLowerCase() === given.toLowerCase(),
  );
  if (named) return named.value;
  if (/^#[0-9a-f]{6}$/i.test(given)) return given.toLowerCase();
  const names = graphColors.map(({ name }) => name.toLowerCase()).join(", ");
  throw new RangeError(`“${given}” isn't #rrggbb or one of ${names}.`);
}

/** The name of a color in `graphColors`, in lowercase. */
export const colorName = (value: string) =>
  graphColors.find((color) => color.value === value)?.name.toLowerCase();
