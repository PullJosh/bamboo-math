#!/usr/bin/env node
// The `math-font` command, from the built package. A file of its own, so
// that installing the workspace can link the bin before it's built.
import "../dist/fonts/cli.js";
