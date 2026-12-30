// The colors of everything on the graph that isn't a row's own.
import type { Vec3 } from "./camera";

export interface Theme {
  /** What the graph is drawn on, and open circles are filled with. */
  readonly paper: string;
  /** The axes. */
  readonly ink: string;
  /** The axes' numbers and their names. */
  readonly numbers: string;
  readonly names: string;
  /** Asymptotes. */
  readonly asymptote: string;
  /** Key points, and those whose coordinates show. */
  readonly keyPoint: string;
  readonly keyPointShown: string;
  /** How opaque a key point is until its coordinates show. */
  readonly keyPointOpacity: number;
  /** How much lighter than the paper the grid's lines are, or darker, under 0. */
  readonly minorGrid: number;
  readonly majorGrid: number;
  /** The lines of the grid that goes on until the fog. */
  readonly endlessGrid: Vec3;
  /** The fog, toward the horizon and overhead. */
  readonly horizon: Vec3;
  readonly overhead: Vec3;
}

export const light: Theme = {
  paper: "#ffffff",
  ink: "#333333",
  numbers: "#555555",
  names: "#222222",
  asymptote: "#bbbbbb",
  keyPoint: "#505050",
  keyPointShown: "#3c3c3c",
  keyPointOpacity: 0.3,
  minorGrid: -0.06,
  majorGrid: -0.15,
  endlessGrid: [0.2, 0.25, 0.32],
  horizon: [0.95, 0.95, 0.95],
  overhead: [0.8, 0.8, 0.8],
};

export const dark: Theme = {
  paper: "#121212",
  ink: "#e4e4e4",
  numbers: "#d8d8d8",
  names: "#ffffff",
  asymptote: "#909090",
  keyPoint: "#ffffff",
  keyPointShown: "#ffffff",
  keyPointOpacity: 0.5,
  minorGrid: 0.1,
  majorGrid: 0.25,
  endlessGrid: [0.94, 0.96, 1],
  horizon: [0.2, 0.2, 0.2],
  overhead: [0.05, 0.05, 0.05],
};
