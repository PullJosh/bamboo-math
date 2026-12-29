import { expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { choose, graph, settled, write } from "./calculator";
import { redIn } from "./pictures";

const middle = () => ({ x: graph.clientWidth / 2, y: graph.clientHeight / 2 });
const label = () => document.querySelector("main .label")?.textContent;
const notes = () => document.querySelector(".list")!.textContent;

test.each([
  ["that can't be solved is a dot", "cos(x)=x", 60, 400],
  ["that can't be solved is a line", "sin(x)>0", 1000, 5000],
  ["dense with numbers is a lighter line", "(-1)^x{ArrowRight}>0", 0, 5000],
])("a condition %s", async (_, text, least, most) => {
  await write(text);
  await choose("1D");
  const red = redIn(await settled());
  expect(red).toBeGreaterThan(least);
  expect(red).toBeLessThan(most);
  expect(document.querySelector(".warning")).toBeNull();
});

test("clicking a number shows and hides what it is", async () => {
  await write("2^x{ArrowRight}=8");
  await choose("1D");
  await settled();
  const position = { ...middle(), x: middle().x + 150 };
  await userEvent.click(graph, { position });
  await expect.poll(label).toContain("3");
  await userEvent.click(graph, { position });
  await expect.poll(label).toBeUndefined();
});

test.each(["1D", "2D"])("a row says when it's out of view in %s", async (d) => {
  await write("x=30");
  await choose(d);
  await settled();
  expect(notes()).toContain("None of this is in view.");
  for (let i = 0; i < 5; i++) {
    await userEvent.click(page.getByRole("button", { name: "Zoom out" }));
  }
  await settled();
  expect(notes()).not.toContain("None of this is in view.");
});
