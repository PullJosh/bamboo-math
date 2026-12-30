"use client";

// The home page's live demo: a math input, which starts with the quadratic
// formula, and further down the page, the JSON of what's in it. `Demo` goes
// around both, and holds what they share. The input's stylesheets are
// imported in src/pages/_root.css.

import type { Node } from "@bamboo-math/structs";

import { MathInput } from "@bamboo-math/input-react";
import { plainText } from "@bamboo-math/plain-text";
import { parseStructs, type Strand } from "@bamboo-math/strands";
import { createContext, type ReactNode, type Ref, use, useState } from "react";

import { formatJson } from "../components/example-values.ts";
import {
  ExpandButton,
  ExpandedCard,
  useExpanding,
} from "../components/Expandable.tsx";
import { JsonView } from "../components/JsonView.tsx";
import { TabCard } from "../components/TabCard.tsx";
import { EditMe } from "./EditMe.tsx";
import { grammar } from "./grammar.ts";

interface Contents {
  strand: Strand;
  /**
   * The struct it parses to. While it doesn't parse, as when it's half
   * typed, this is the last one that did.
   */
  struct: Node | undefined;
  /** Whether the struct is of an earlier strand. */
  stale: boolean;
}

function contentsOf(strand: Strand, last?: Contents): Contents {
  const { result } = parseStructs(strand, grammar.parselets, {});
  if (result) return { stale: false, strand, struct: result };
  // An emptied input starts over, with nothing to show.
  if (strand.length === 0) return { stale: false, strand, struct: undefined };
  return { stale: true, strand, struct: last?.struct };
}

const quadraticFormula = contentsOf(
  plainText().read("x = (-b +- sqrt(b^2 - 4a c))/(2a)").result ?? [],
);

const DemoContext = createContext<{
  contents: Contents;
  write(strand: Strand): void;
}>({ contents: quadraticFormula, write() {} });

export function Demo({ children }: { children: ReactNode }) {
  const [contents, setContents] = useState(quadraticFormula);
  const write = (strand: Strand) =>
    setContents((last) => contentsOf(strand, last));
  return <DemoContext value={{ contents, write }}>{children}</DemoContext>;
}

/** The input itself. The page's and the expanded card's hold the same math. */
function DemoMath({ className }: { className: string }) {
  const { contents, write } = use(DemoContext);
  return (
    <MathInput
      aria-label="Try typing math"
      className={className}
      element="div"
      font="stix-two"
      onChange={(state) => write(state.root)}
      value={contents.strand}
    />
  );
}

export function DemoInput() {
  return (
    <div className="ml-home-demo">
      <DemoMath className="ml-home-input" />
      <EditMe />
    </div>
  );
}

/**
 * What's in the input, as JSON: as it was typed, and as it was parsed. It
 * expands into a dialog with an input of its own above the JSON, to type in
 * while watching it.
 */
export function DemoJson() {
  const [tab, setTab] = useState<Tab>("struct");
  const expanding = useExpanding();
  return (
    <>
      <JsonCard
        className="ml-home-json"
        onChoose={setTab}
        ref={expanding.card}
        tab={tab}
        tools={
          <ExpandButton
            expanding={expanding}
            label="Expand the math input and its JSON"
          />
        }
      />
      <ExpandedCard expanding={expanding} title="Math input">
        <div className="ml-expanded-figure ml-home-expanded-figure">
          <DemoMath className="ml-home-input" />
        </div>
        <JsonCard
          className="ml-home-expanded-json"
          onChoose={setTab}
          tab={tab}
        />
      </ExpandedCard>
    </>
  );
}

type Tab = "strand" | "struct";

function JsonCard(props: {
  className: string;
  onChoose(tab: Tab): void;
  ref?: Ref<HTMLElement>;
  tab: Tab;
  tools?: ReactNode;
}) {
  const { stale, strand, struct } = use(DemoContext).contents;
  const old = stale && props.tab === "struct";
  return (
    <TabCard
      className={props.className}
      data-stale={old || undefined}
      label="What’s in the math input"
      onChoose={props.onChoose}
      ref={props.ref}
      tab={props.tab}
      tabs={[
        {
          className: "ml-home-json-panel",
          key: "strand",
          label: "Typed",
          panel: <JsonView text={formatJson(strand)} />,
        },
        {
          className: "ml-home-json-panel",
          key: "struct",
          label: "Parsed",
          panel: struct ? (
            <JsonView text={formatJson(struct)} />
          ) : (
            <p className="ml-tab-card-empty">
              {stale ? "This doesn’t parse yet." : "Type some math above."}
            </p>
          ),
        },
      ]}
      tools={
        <>
          {old && struct ? (
            <span className="ml-tab-card-status">Doesn’t parse yet</span>
          ) : null}
          {props.tools}
        </>
      }
    />
  );
}
