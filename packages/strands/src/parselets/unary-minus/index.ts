import { definePrefixParselet } from "@math-libraries/parse";
import {
  decimal,
  integer,
  mixed,
  negate,
  type Node,
} from "@math-libraries/structs";
import {
  isChar,
  isDigit,
  minusChars,
  unaryMinusBindingPower,
  type StructsParselet,
} from "../shared.js";

/**
 * `−` or `-` where an operand starts is unary minus, which takes scripts but
 * not products: `-x` negates x, `-2²` negates 2², and `-2x` is the product of
 * −2 and x. A minus directly on a number written in digits gives a negative
 * number, as in `-2` and `3 − −2`; on anything else, such as `--2` or a
 * fraction bead, it's a negation. Right after an operand a minus is
 * subtraction, never the start of a factor, so this declines there.
 */
export const unaryMinusParselet: StructsParselet = definePrefixParselet({
  bindingPower: unaryMinusBindingPower,
  parse(reader) {
    if (reader.juxtaposed) return undefined;
    if (reader.consume(isChar(...minusChars)) === undefined) return undefined;
    const next = reader.peek();
    const onDigits = next !== undefined && (isDigit(next) || isChar(".")(next));
    const operand = reader.parseRight();
    if (operand === undefined) return reader.decline("missingOperand");
    return (onDigits && negative(operand)) || negate(operand);
  },
});

/**
 * The negative of a number written in digits with no brackets, or nothing
 * for anything else.
 */
function negative(node: Node): Node | undefined {
  if (node.kind !== "rational" || node.style?.grouped !== undefined) {
    return undefined;
  }
  switch (node.style?.notation) {
    case "integer":
      return integer(`-${node.numerator}`);
    case "decimal":
      return decimal(`-${node.style.digits}`);
    case "mixed": {
      const { whole, numerator, denominator } = node.style;
      return mixed(`-${whole}`, numerator, denominator);
    }
    default:
      return undefined;
  }
}
