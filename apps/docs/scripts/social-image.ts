// Makes the images shown when a link to the docs is shared: `pnpm social-image`
// with the docs' dev server running. Run it again when the home page's
// headline or math input changes.
//
// They're made of the home page's own parts, moved into place at 1200 × 630:
//
// - public/social.png, the home page's.
// - src/social/background.png, which src/pages/_api/api/og.tsx writes the
//   other pages' titles on.

import { chromium } from "playwright";

const css = `
  body > * {
    visibility: hidden;
  }
  .social {
    position: fixed;
    inset: 0;
    z-index: 9999;
    visibility: visible;
    background: var(--vocs-background-color-primary);
  }
  .social > * {
    position: absolute;
    left: 72px;
    margin: 0;
  }
  .social .logo {
    top: 60px;
    height: 44px;
  }
  .social h1 {
    top: 146px;
    width: 780px;
    font: 600 66px / 1.06 "STIX Two Text";
    letter-spacing: -0.025em;
    text-wrap: balance;
    color: #000;
  }
  .social .ml-home-demo {
    top: 330px;
    width: 780px;
  }
  /* Both shadows fall straight down, in soft layers: the input's is close to
     the page, and the cursor's is from higher up. */
  .social .ml-home-input {
    min-height: 240px;
    padding: 0;
    border: 1px solid #16291a1a;
    border-radius: 24px;
    font-size: 68px;
    box-shadow:
      0 1px 2px #16291a0a,
      0 3px 6px -1px #16291a08,
      0 10px 20px -6px #16291a0d,
      0 24px 40px -16px #16291a12;
  }
  .social .ml-home-edit-me {
    display: none;
  }
  .social .cursor {
    top: 470px;
    left: 716px;
    width: 118px;
    overflow: visible;
    filter: drop-shadow(0 1px 1px #16291a33) drop-shadow(0 5px 5px #16291a1f)
      drop-shadow(0 16px 16px #16291a24);
  }
  .social .bamboo {
    inset: auto -14px 0 auto !important;
    width: 460px !important;
  }
`;

// A big cursor, pointing at the math. The arrow is turned inside the SVG, so
// its shadow isn't turned with it.
const cursor = `
  <svg class="cursor" viewBox="0 0 100 100">
    <path
      d="M50 6 L90 92 L50 73 L10 92 Z"
      transform="rotate(-60 50 50)"
      fill="#4f844b"
      stroke="#fff"
      stroke-width="7"
      stroke-linejoin="round"
      paint-order="stroke"
    />
  </svg>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    colorScheme: "light",
    // Keeps the bamboo still.
    reducedMotion: "reduce",
    // Wide enough for the page to show its bamboo.
    viewport: { width: 1600, height: 630 },
    deviceScaleFactor: 2,
  });
  await page.goto("http://localhost:5173/");
  await page.locator(".bamboo").waitFor();
  await page.addStyleTag({ content: css });
  await page.evaluate(async (cursorSvg) => {
    const social = document.createElement("div");
    social.className = "social";
    const logo = new Image();
    logo.className = "logo";
    logo.src = "/bamboo-wordmark-light.svg";
    const headline = document.createElement("h1");
    headline.textContent =
      document.querySelector(".ml-home-hero h1")!.textContent;
    // The corner's bamboo (cornerStand in bamboo-stands.ts), thinned out so
    // that no stalks cross: the two that lean the most are the third, which is
    // stood up between the two tall ones, and the sixth, which is left out.
    const bamboo = document
      .querySelector(".bamboo")!
      .cloneNode(true) as Element;
    const third = bamboo.children[2]!;
    third.setAttribute("transform", "translate(356 742)");
    third.firstElementChild!.setAttribute("transform", "rotate(-9)");
    bamboo.children[5]!.remove();
    social.append(
      bamboo,
      logo,
      headline,
      document.querySelector(".ml-home-demo")!.cloneNode(true),
    );
    social.insertAdjacentHTML("beforeend", cursorSvg);
    document.body.append(social);
    await Promise.all([logo.decode(), document.fonts.ready]);
  }, cursor);
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.screenshot({ path: "public/social.png" });

  await page.addStyleTag({
    content: ".social :is(h1, .ml-home-demo, .cursor) { display: none; }",
  });
  await page.screenshot({ path: "src/social/background.png", scale: "css" });
} finally {
  await browser.close();
}
