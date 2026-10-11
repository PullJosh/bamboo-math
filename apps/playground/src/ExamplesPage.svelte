<script lang="ts" generics="Example extends { title: string }">
  // A package's Examples tab: an index of sections beside their cards, with a
  // filter, kept in sync with the URL's fragment as the page scrolls.
  import { onMount, tick, type Snippet } from "svelte";

  interface Section {
    id: string;
    title: string;
    intro: string;
    examples: Example[];
  }

  let {
    sections,
    card,
  }: {
    sections: Section[];
    card: Snippet<[Example]>;
  } = $props();

  /** The section the URL's fragment names, if any. */
  const sectionOfHash = () => location.hash.replace(/^#/, "") || null;

  let shownSection: string | null = $state(sectionOfHash());

  /**
   * Names a section in the URL in place, adding no history entry and firing
   * no `hashchange`, for when the page itself moved (say, by scrolling).
   */
  function replaceSection(id: string | null): void {
    shownSection = id;
    history.replaceState(null, "", id ? `#${id}` : location.pathname);
  }

  let filter = $state("");

  function text(example: Example): string {
    return Object.values(example)
      .map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
      .join(" ")
      .toLowerCase();
  }

  const visible = $derived.by(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return sections
      .map((section) => ({
        ...section,
        examples: section.examples.filter((example) => {
          const haystack = `${section.title} ${text(example)}`.toLowerCase();
          return words.every((word) => haystack.includes(word));
        }),
      }))
      .filter((section) => section.examples.length > 0);
  });

  const total = $derived(sections.reduce((n, s) => n + s.examples.length, 0));
  const shown = $derived(visible.reduce((n, s) => n + s.examples.length, 0));

  let main: HTMLElement | undefined = $state();

  // Wide screens scroll the examples pane alone; narrow ones scroll the page.
  const paneScrolls = (pane: HTMLElement) =>
    pane.scrollHeight > pane.clientHeight;

  /** The top of the scrolling area, in viewport coordinates. */
  const viewTop = (pane: HTMLElement) =>
    paneScrolls(pane) ? pane.getBoundingClientRect().top : 0;

  // Scroll to the section the URL names, on load and when a link is followed.
  // scrollIntoView would scroll both the pane and the page.
  async function scrollToSection(): Promise<void> {
    const id = shownSection;
    if (!id || !main) return;
    await tick();
    const target = document.getElementById(`section-${id}`);
    if (!target) return;
    const offset = target.getBoundingClientRect().top - viewTop(main);
    if (Math.abs(offset) < 1) return;
    // The section asked for stays current even if it can't reach the top.
    skipNextScroll = true;
    if (paneScrolls(main)) main.scrollTop += offset;
    else window.scrollBy(0, offset);
  }

  let skipNextScroll = false;
  let nav: HTMLElement | undefined = $state();

  /** Keeps the current link visible when the index scrolls on its own. */
  function revealLink(id: string): void {
    const link = nav?.querySelector<HTMLElement>(`a[data-section="${id}"]`);
    if (!nav || !link || nav.scrollHeight <= nav.clientHeight) return;
    const box = link.getBoundingClientRect();
    const view = nav.getBoundingClientRect();
    if (box.top < view.top || box.bottom > view.bottom) {
      nav.scrollTop += box.top - view.top - nav.clientHeight / 3;
    }
  }

  // While scrolling, the section at the top of the view goes in the URL.
  // Replacing it doesn't fire hashchange, so this doesn't scroll back.
  let frame = 0;
  function onscroll(): void {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (skipNextScroll) {
        skipNextScroll = false;
        return;
      }
      if (!main) return;
      const top = viewTop(main) + 16;
      const atBottom = paneScrolls(main)
        ? main.scrollTop + main.clientHeight >= main.scrollHeight - 2
        : window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 2;
      const elements = [...main.querySelectorAll("section")];
      let current: HTMLElement | undefined = elements[0];
      for (const element of elements) {
        if (element.getBoundingClientRect().top <= top) current = element;
      }
      // Short sections at the end may never reach the top.
      if (atBottom) current = elements.at(-1);
      const id = current?.id.replace(/^section-/, "") ?? null;
      if (id === shownSection) return;
      replaceSection(id);
      if (id) revealLink(id);
    });
  }

  onMount(() => {
    void scrollToSection();
    const onhashchange = () => {
      shownSection = sectionOfHash();
      void scrollToSection();
    };
    window.addEventListener("hashchange", onhashchange);
    window.addEventListener("scroll", onscroll, { passive: true });
    return () => {
      window.removeEventListener("hashchange", onhashchange);
      window.removeEventListener("scroll", onscroll);
      cancelAnimationFrame(frame);
    };
  });
</script>

<div class="structs">
  <nav class="structs-index" aria-label="Sections" bind:this={nav}>
    <input
      class="structs-filter"
      type="search"
      placeholder="Filter examples"
      bind:value={filter}
    />
    <div class="structs-count">
      {filter ? `${shown} of ${total}` : `${total}`} examples
    </div>
    <ul>
      {#each sections as section (section.id)}
        {@const match = visible.find((s) => s.id === section.id)}
        <li>
          <a
            href="#{section.id}"
            data-section={section.id}
            class:current={shownSection === section.id}
            class:empty={!match}
            aria-current={shownSection === section.id ? "location" : undefined}
          >
            {section.title}
            <span>{match?.examples.length ?? 0}</span>
          </a>
        </li>
      {/each}
    </ul>
  </nav>

  <main class="structs-main" bind:this={main} {onscroll}>
    {#each visible as section (section.id)}
      <section id="section-{section.id}">
        <h2>{section.title}</h2>
        <p class="intro">{section.intro}</p>
        <div class="cards">
          {#each section.examples as example (example.title)}
            {@render card(example)}
          {/each}
        </div>
      </section>
    {:else}
      <p class="intro">No examples match “{filter}”.</p>
    {/each}
  </main>
</div>
