# Graph images by address

An address gives a finished image of a graph. There's no key and no sign-up, and any site can use one.

```
https://bamboocalc.com/v1/graph.png?eq=y=x^2-4x+3&eq=y<2&x=-3,7&y=-3,7
```

- `graph.png` is a PNG, which works everywhere.
- `graph.svg` is an SVG, which is sharp at any size.
- `graph.txt` is the image's alt text: what it shows, in words. Put it in `alt` wherever you use the image.

The camera button at [bamboocalc.com](https://bamboocalc.com) makes these addresses for you.

An address always gives the same image, so you can leave it in a document. If something has to change that would break one, it'll be at `/v2/`.

## Parameters

Only `eq` is needed.

| Parameter         | What it is                                                                                                                   | If left out                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `eq`              | What to graph: `y=x^2`, `y<2x+1`, `(1,2)`, or a value others use, such as `a=2`. Repeat it for more, up to 20.               |                                  |
| `x`, `y`          | Where each axis starts and ends. Math works: `x=-2pi,2pi`.                                                                   | `-10,10`                         |
| `xstep`, `ystep`  | The space between grid lines. One with `pi` or a fraction, such as `pi/2`, is numbered so too.                               | Chosen to suit                   |
| `width`, `height` | The size in pixels, from 120 to 2000.                                                                                        | 480, and a height to suit        |
| `scale`           | For a PNG, how many pixels to draw for each of those, from 1 to 4. It's the same size on the page, but sharper.              | 2                                |
| `grid`            | `0` for no grid lines.                                                                                                       | 1                                |
| `numbers`         | `0` for no numbers on the axes.                                                                                              | 1                                |
| `names`           | The axes' names, as in `names=t,h`, or `0` for none.                                                                         | `x,y`                            |
| `color`           | `0` for black and white.                                                                                                     | 1                                |
| `colors`          | A color for each `eq`: `red`, `blue`, `green`, `purple`, `orange`, `black`, or six digits without the `#`, such as `2d70b3`. | Those, in turn                   |
| `labels`          | A name to write beside each `eq`, as in `labels=f,g`. `1` to choose them, `0` for none.                                      | 1 for several in black and white |
| `equations`       | `1` to put the equations in the alt text. It leaves them out so as not to give an answer away.                               | 0                                |
| `dimension`       | `1` for a number line, which shows the solutions of an inequality in x.                                                      | 2                                |

## Writing math in an address

Math is written as you'd type it: `x^2`, `sqrt(x)`, `sin(x)`, `(x+1)/2`, `<=`.

Some characters mean something else in an address. Write `&` as `%26` and `#` as `%23`. A `+` you type is a plus. In code, encode each value and all of this is done for you:

```js
const query = new URLSearchParams([
  ["eq", "y = x^2 + 1"],
  ["x", "-5,5"],
]);
const address = `https://bamboocalc.com/v1/graph.png?${query}`;
```

## When something's wrong

If anything can't be graphed, there's no image, rather than one that's partly wrong. The reply has status 400 and says why in plain text. Open the address in a browser to read it. A graph that takes more than a few seconds to work out has status 422.

## Running it yourself

It's all open source. Build the calculator and run it, and the same addresses work on your own server:

```sh
pnpm install
pnpm turbo run build --filter=graphing-calculator
pnpm --filter graphing-calculator preview
```

To make images in your own code, with no server at all, use [`@bamboo-math/graph`](../../../packages/graph/README.md).
