// "Edit me!", in round handwriting, with an arrow up to the input above it.
// It goes in an `ml-home-demo` with the input (home.css). It's drawn as
// strokes, so no font is loaded for it. Screen readers skip it: the input's
// own label says what it's for.

export function EditMe() {
  return (
    <svg
      aria-hidden="true"
      className="ml-home-edit-me"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.5"
      viewBox="0 0 172 56"
    >
      <path d="M42 41C26 43 14 32 13 9M5 17Q10 13 13 7Q17 12 23 15" />
      <g transform="rotate(-4 100 38)">
        {/* E, d, i, t */}
        <path d="M63 26.5C59 27.5 55 27.5 52 27C51.5 34 51.5 41 52 48C56 48.5 60 48 64 47M52 37.5C55 38 58 37.5 61 37" />
        <path d="M82 42C82 46 79 48.5 75.5 48.5C71.5 48.5 69 45.5 69 42C69 38.5 71.5 35.5 75.5 35.5C79 35.5 82 38 82 42M82.5 24C82 32 82 40 82.5 48.5" />
        <path d="M90 36V48M90 28v.1" />
        <path d="M99 27V44C99 47.5 101 48.5 104 47.5M94.5 35.5H104" />
        {/* m, e, !, moved over to leave a space between the words */}
        <g transform="translate(8 0)">
          <path d="M113 36V48.5M113 41C114 37 116.5 35.5 118.5 35.5C121.5 35.5 122.5 38 122.5 41V48.5M122.5 41C123.5 37 126 35.5 128 35.5C131 35.5 132 38 132 41V48.5" />
          <path d="M138.5 42H151C151 38 148.5 35.5 145 35.5C141 35.5 138.5 38.5 138.5 42C138.5 46 141 48.5 145 48.5C147.5 48.5 149.5 47.5 151 45.5" />
          <path d="M159 25V40M159 48v.1" />
        </g>
      </g>
    </svg>
  );
}
