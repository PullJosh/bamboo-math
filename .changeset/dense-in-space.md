---
"@bamboo-math/compute": patch
---

Add `compileDenseSurface` and `compileDenseSolid`, which sample the parts of 3D graphs that are only dense with points, such as `x^x = yz` and `y < x^x` where `x < 0`. A dense surface comes with the exponent at each vertex, which is constant along the whole curves it's made of, and a dense solid as some of its whole sheets, each at an exponent that really gives points. `compileSurface` and `compileSolid` now leave those parts out, even when the grid falls on whole numbers.
