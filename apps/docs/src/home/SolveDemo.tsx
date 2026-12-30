"use client";

// The home page's second demo: an equation, and below it, the equation
// solved for x.

import { solveFor, type SolveProblem } from "@bamboo-math/compute";
import { MathInput } from "@bamboo-math/input-react";
import { plainText } from "@bamboo-math/plain-text";
import { parseStructs, type Strand, writeStrand } from "@bamboo-math/strands";
import { Fragment, useState } from "react";

import { MathView } from "../components/MathView.tsx";
import { EditMe } from "./EditMe.tsx";
import { grammar } from "./grammar.ts";

interface Answer {
  /**
   * The solved equation and the conditions it's right under, or why there
   * isn't one.
   */
  shown: { solved: Strand; where: Strand[] } | { message: string };
  /** Whether it's for an earlier equation, as this one doesn't parse yet. */
  stale: boolean;
}

const cantSolve = "Bamboo can’t solve this one for x.";

const problems: Partial<Record<SolveProblem["kind"], string>> = {
  notEquation: "Type an equation to solve it.",
  noVariable: "There’s no x to solve for.",
};

function answerTo(equation: Strand, last?: Answer): Answer {
  const { result } = parseStructs(equation, grammar.parselets, {});
  if (!result) {
    return last && equation.length > 0
      ? { ...last, stale: true }
      : { shown: { message: problems.notEquation! }, stale: false };
  }
  const { problem, solved, where } = solveFor(result, "x");
  if (!solved) {
    const message = (problem && problems[problem.kind]) ?? cantSolve;
    return { shown: { message }, stale: false };
  }
  const written = writeStrand(solved, grammar.writers, {});
  const conditions = where.map((condition) =>
    writeStrand(condition, grammar.writers, {}),
  );
  // An answer is never shown without a condition it needs.
  const unwritten = [written, ...conditions].some(
    ({ issues }) => issues.length > 0,
  );
  return {
    shown: unwritten
      ? { message: cantSolve }
      : {
          solved: written.result,
          where: conditions.map((condition) => condition.result),
        },
    stale: false,
  };
}

const firstEquation = plainText().read("2x + 6y = 8").result ?? [];
const firstAnswer = answerTo(firstEquation);

export function SolveDemo() {
  const [answer, setAnswer] = useState(firstAnswer);
  const { shown, stale } = answer;
  return (
    <div className="ml-home-solve">
      <div className="ml-home-demo">
        <MathInput
          aria-label="Equation to solve for x"
          className="ml-home-input ml-home-input-small"
          defaultValue={firstEquation}
          element="div"
          font="stix-two"
          onChange={(state) => setAnswer((last) => answerTo(state.root, last))}
        />
        <EditMe />
      </div>
      <div className="ml-home-solve-arrow">
        <svg aria-hidden="true" height="14" width="15">
          <path d="M7.5 0V14" />
        </svg>
        <span>
          Solve for <i>x</i>
        </span>
        <svg aria-hidden="true" height="20" width="15">
          <path d="M7.5 0V19.5M2.5 10.5Q5 16 7.5 19.5Q10 16 12.5 10.5" />
        </svg>
      </div>
      {"solved" in shown ? (
        <>
          <MathInput
            aria-label="Solved for x"
            className="ml-home-input ml-home-input-small"
            data-stale={stale || undefined}
            element="div"
            font="stix-two"
            readOnly
            value={shown.solved}
          />
          {shown.where.length > 0 ? (
            <p className="ml-home-solve-where" data-stale={stale || undefined}>
              where{" "}
              {shown.where.map((condition, i) => (
                <Fragment key={i}>
                  {i > 0 ? " and " : null}
                  <MathView strand={condition} />
                </Fragment>
              ))}
            </p>
          ) : null}
        </>
      ) : (
        <p className="ml-home-solve-message" data-stale={stale || undefined}>
          {shown.message}
        </p>
      )}
    </div>
  );
}
