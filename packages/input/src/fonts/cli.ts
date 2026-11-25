// The `math-font` bin's entry point (see command.ts).
import { mathFont } from "./command.js";

try {
  console.log(mathFont(process.argv.slice(2)));
} catch (error) {
  console.error(`math-font: ${(error as Error).message}`);
  process.exitCode = 1;
}
