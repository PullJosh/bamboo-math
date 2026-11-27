<script lang="ts">
  // Ways the strand and struct previews could look, side by side, for one
  // piece of math, to compare. Change the LaTeX to try others.
  import { parseStrand, readLatex } from "../shared/conversions";
  import StrandView from "../shared/StrandView.svelte";
  import StructView from "../shared/StructView.svelte";
  import Diagram from "./Diagram.svelte";
  import GlyphStrand from "./GlyphStrand.svelte";
  import InspectArea from "../shared/InspectArea.svelte";
  import LightNest from "./LightNest.svelte";
  import LightStrand from "./LightStrand.svelte";
  import MathShaped from "./MathShaped.svelte";
  import { strandTree, structTree } from "./model";
  import Outline from "./Outline.svelte";
  import Ribbon from "./Ribbon.svelte";
  import SExpression from "./SExpression.svelte";

  let latex = $state("y=ax^2+bx+c");
  /** The code design B's popovers show, as a code tab would choose it. */
  let format = $state<"typescript" | "json">("typescript");

  const strand = $derived(readLatex(latex).value);
  const struct = $derived(strand && parseStrand(strand).value);
  const beads = $derived(strand && strandTree(strand));
  const tree = $derived(struct && structTree(struct));
  /** The strand as one node, for designs that draw a single tree. */
  const strandRoot = $derived(
    strand &&
      beads && {
        tone: "item" as const,
        type: "strand",
        label: "strand",
        literal: false,
        details: [],
        groups: [
          { name: "beads", implicit: true, absent: false, children: beads },
        ],
        target: { kind: "strand" as const, value: strand },
      },
  );

  const options = [
    {
      id: "current",
      title: "A · Current",
      text: "Every node an outlined box with its type, every property and every slot or field by name.",
    },
    {
      id: "light",
      title: "B · Light nesting",
      text: "Light boxes with depth shaded. The label leads (+ rather than apply), and a group is named only when the name tells you something. Every bead, chars included, has a thin box, and every strand a dotted one. Hover any box for its code; click to pin it.",
    },
    {
      id: "outline",
      title: "C · Outline",
      text: "One node per row, indented under guide lines, like a file tree. Reads top to bottom; nothing wraps.",
    },
    {
      id: "diagram",
      title: "D · Tree diagram",
      text: "The node-link tree from textbooks, top down. Shape first; types on hover.",
    },
    {
      id: "sexpr",
      title: "E · S-expression",
      text: "One line of text. Brackets tinted by depth; hover a node to light up everything in it.",
    },
    {
      id: "glyphs",
      title: "F · Glyph tiles (strands)",
      text: "Chars are just their characters. Only beads with slots get a container, and each strand is underlined so its ends are visible.",
    },
    {
      id: "shaped",
      title: "G · Math-shaped (strands)",
      text: "Beads placed as the math is: fractions stacked, scripts raised. Slots are dashed outlines; hover a bead for its type.",
    },
    {
      id: "ribbon",
      title: "H · Ribbon (strands)",
      text: "One line like text, with each bead that has slots as type⟨slot …⟩.",
    },
  ] as const;
</script>

<main class="designs">
  <label class="input">
    <span>LaTeX</span>
    <input bind:value={latex} spellcheck="false" />
  </label>

  {#if !strand}
    <p class="problem">The LaTeX doesn't read into a strand.</p>
  {/if}

  {#each options as option (option.id)}
    <section class="option">
      <header>
        <h2>{option.title}</h2>
        <p>{option.text}</p>
        {#if option.id === "light"}
          <div class="format" role="group" aria-label="Popover code">
            <span>Hover or click a box for its code, as</span>
            <button
              type="button"
              class:active={format === "typescript"}
              onclick={() => (format = "typescript")}>TypeScript</button
            >
            <button
              type="button"
              class:active={format === "json"}
              onclick={() => (format = "json")}>JSON</button
            >
          </div>
        {/if}
      </header>
      <div class="sides">
        <div class="side">
          <h3>Strand</h3>
          {#if strand && beads}
            <div class="render">
              {#if option.id === "current"}
                <StrandView {strand} />
              {:else if option.id === "light"}
                <InspectArea {format}>
                  <LightStrand {strand} {beads} />
                </InspectArea>
              {:else if option.id === "outline"}
                <Outline nodes={beads} />
              {:else if option.id === "diagram" && strandRoot}
                <Diagram node={strandRoot} />
              {:else if option.id === "sexpr"}
                <span class="row">
                  {#each beads as bead, i (i)}<SExpression node={bead} />{/each}
                </span>
              {:else if option.id === "glyphs"}
                <GlyphStrand {strand} />
              {:else if option.id === "shaped"}
                <span class="shaped"><MathShaped {strand} /></span>
              {:else if option.id === "ribbon"}
                <span class="ribbon"><Ribbon nodes={beads} /></span>
              {/if}
            </div>
          {/if}
        </div>
        <div class="side">
          <h3>Struct</h3>
          {#if !struct || !tree}
            <p class="none">{strand ? "The strand doesn't parse." : "—"}</p>
          {:else if option.id === "current"}
            <div class="render"><StructView node={struct} /></div>
          {:else if option.id === "light"}
            <div class="render">
              <InspectArea {format}><LightNest node={tree} /></InspectArea>
            </div>
          {:else if option.id === "outline"}
            <div class="render"><Outline nodes={[tree]} /></div>
          {:else if option.id === "diagram"}
            <div class="render"><Diagram node={tree} /></div>
          {:else if option.id === "sexpr"}
            <div class="render"><SExpression node={tree} /></div>
          {:else}
            <p class="none">A strand design: no struct version.</p>
          {/if}
        </div>
      </div>
    </section>
  {/each}
</main>

<style>
  .designs {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 72rem;
    margin: 0 auto;
    padding: 1.5rem 1rem 4rem;
  }
  .input {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
    color: #777;
  }
  .input input {
    flex: 1;
    max-width: 24rem;
    padding: 6px 10px;
    border: 1px solid #d9dde2;
    border-radius: 8px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
  }
  .input input:focus {
    border-color: #2d70b3;
    outline: none;
    box-shadow: 0 0 0 3px rgb(45 112 179 / 0.15);
  }
  .option {
    border: 1px solid #e3e3e3;
    border-radius: 10px;
    background: #fff;
  }
  header {
    padding: 12px 16px 10px;
    border-bottom: 1px solid #eef0f2;
  }
  h2 {
    margin: 0 0 2px;
    font-size: 14px;
  }
  header p {
    margin: 0;
    font-size: 12.5px;
    color: #777;
  }
  .format {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 8px;
    font-size: 11.5px;
    color: #777;
  }
  .format span {
    margin-right: 4px;
  }
  .format button {
    padding: 2px 8px;
    border: 1px solid #d9dde2;
    border-radius: 6px;
    background: #fff;
    font-size: 11.5px;
    color: #555;
    cursor: pointer;
  }
  .format button.active {
    border-color: #2d70b3;
    background: #eaf2fb;
    color: #2d70b3;
  }
  .sides {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .side {
    min-width: 0;
    padding: 12px 16px 16px;
  }
  .side + .side {
    border-left: 1px solid #eef0f2;
  }
  h3 {
    margin: 0 0 10px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #999;
  }
  .render {
    overflow-x: auto;
    padding-bottom: 4px;
  }
  .row {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 4px;
  }
  .shaped,
  .ribbon {
    display: inline-block;
    padding: 6px 0;
    line-height: 2;
  }
  .none,
  .problem {
    margin: 0;
    font-size: 12px;
    color: #999;
    font-style: italic;
  }
  .problem {
    color: #c0392b;
  }
  @media (max-width: 760px) {
    .format {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-top: 8px;
      font-size: 11.5px;
      color: #777;
    }
    .format span {
      margin-right: 4px;
    }
    .format button {
      padding: 2px 8px;
      border: 1px solid #d9dde2;
      border-radius: 6px;
      background: #fff;
      font-size: 11.5px;
      color: #555;
      cursor: pointer;
    }
    .format button.active {
      border-color: #2d70b3;
      background: #eaf2fb;
      color: #2d70b3;
    }
    .sides {
      grid-template-columns: minmax(0, 1fr);
    }
    .side + .side {
      border-left: none;
      border-top: 1px solid #eef0f2;
    }
  }
</style>
