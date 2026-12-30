// The home page's carousel of sites built with Bamboo. It scrolls sideways
// once there are more cards than fit: see "Built with Bamboo" in home.css.

const sites = [
  {
    name: "Bamboo Calc",
    url: "https://bamboocalc.com/",
    // bamboocalc.com in a 720 × 450 window at 2x, with its sidebar dragged
    // narrower. A small window, so its text can be read at a card's size.
    images: {
      light: "/built-with/bamboo-calc.webp",
      dark: "/built-with/bamboo-calc-dark.webp",
    },
    alt: "Bamboo Calc, with the equation x² + y² + z² = 4 in its list of expressions and, beside it, the equation’s graph in 3D: a red sphere.",
  },
];

export function BuiltWith() {
  return (
    <ul className="ml-home-sites">
      {sites.map(({ name, url, images, alt }) => (
        <li key={url}>
          <a className="ml-home-site" href={url}>
            {/* The one for the other theme is hidden, so it isn't loaded. */}
            {(["light", "dark"] as const).map((theme) => (
              <img
                key={theme}
                className={`ml-home-site-${theme}`}
                src={images[theme]}
                alt={alt}
                width={1440}
                height={900}
                loading="lazy"
              />
            ))}
            <span className="ml-home-site-name">{name}</span>
            <span className="ml-home-site-host">{new URL(url).host}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
