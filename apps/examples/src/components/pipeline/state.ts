// What the pipeline keeps between visits: which levels are on, what was
// typed at each, and the parse settings.
import type { CodeData } from "../shared/code";
import {
  defaultLatexSettings,
  defaultStructsSettings,
  type LatexSettings,
  type StructsSettings,
} from "../shared/conversions";

export const levels = ["latex", "strand", "struct"] as const;
export type Level = (typeof levels)[number];

export const levelTitles: Record<Level, string> = {
  latex: "LaTeX",
  strand: "Strand",
  struct: "Struct",
};

export interface PipelineState {
  /** The levels that are on, first to last: always a run of them. */
  readonly start: number;
  readonly end: number;
  readonly latex: string;
  readonly strandEditor: CodeData;
  readonly structEditor: CodeData;
  readonly latexSettings: LatexSettings;
  readonly structsSettings: StructsSettings;
}

export const initialState: PipelineState = {
  start: 0,
  end: 2,
  latex: "x^2",
  strandEditor: {
    code: '[\n  bead(char, { value: "x" }),\n  bead(char, { value: "+" }),\n  bead(char, { value: "1" }),\n]',
  },
  structEditor: { code: 'add(multiply(2, "x"), 1)' },
  latexSettings: defaultLatexSettings,
  structsSettings: defaultStructsSettings,
};

const storageKey = "math-libraries:pipeline";

export function loadState(): PipelineState {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return initialState;
    const state = JSON.parse(saved) as Partial<PipelineState>;
    return {
      ...initialState,
      ...state,
      // Settings added since they were saved start at their defaults.
      latexSettings: { ...defaultLatexSettings, ...state.latexSettings },
      structsSettings: {
        ...defaultStructsSettings,
        ...state.structsSettings,
        pieces: {
          ...defaultStructsSettings.pieces,
          ...state.structsSettings?.pieces,
        },
      },
    };
  } catch {
    return initialState;
  }
}

export function saveState(state: PipelineState): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Without storage the page still works; it just isn't kept.
  }
}
