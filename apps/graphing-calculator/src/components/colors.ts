// How rows' colors look in dark mode. A row keeps the color it was given, which
// images of the graph are drawn in, since they're on white.
import { graphColors } from "@bamboo-math/graph";

type Name = (typeof graphColors)[number]["name"];

/** The graph's colors, light enough to see on the dark graph. */
const onDark: Record<Name, { name: string; value: string }> = {
  Red: { name: "Red", value: "#e8655f" },
  Blue: { name: "Blue", value: "#5a9fe0" },
  Green: { name: "Green", value: "#56b368" },
  Purple: { name: "Purple", value: "#9f84e4" },
  Orange: { name: "Orange", value: "#fa8f35" },
  Black: { name: "White", value: "#f0f0f0" },
};

/** The colors to choose from: what each is, and how it's shown and named. */
export const choices = (dark: boolean) =>
  graphColors.map(({ name, value }) => ({
    value,
    name: dark ? onDark[name].name : name,
    shown: dark ? onDark[name].value : value,
  }));

/** A row's color as it's shown. One the user made up is shown as it is. */
export const shownColor = (color: string, dark: boolean): string =>
  choices(dark).find(({ value }) => value === color)?.shown ?? color;
