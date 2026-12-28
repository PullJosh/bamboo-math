import "@bamboo-math/input/dom/defaults.css";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import GraphingCalculator from "../src/components/GraphingCalculator.svelte";

let calculator: ReturnType<typeof mount>;
/** What has been copied, latest last. */
let copied: ClipboardItem[] = [];

beforeEach(() => {
  localStorage.clear();
  copied = [];
  // The real clipboard belongs to whoever is using the computer.
  vi.spyOn(navigator.clipboard, "write").mockImplementation(async (items) => {
    await Promise.all(items.map((item) => item.getType(item.types[0]!)));
    copied.push(...items);
  });
  const target = document.createElement("div");
  target.style.height = "100vh";
  document.body.append(target);
  calculator = mount(GraphingCalculator, { target });
  flushSync();
});

afterEach(async () => {
  await unmount(calculator);
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
const dialog = page.getByRole("dialog", { name: "Make an image" });
const preview = dialog.getByRole("img");
const altText = dialog.getByRole("textbox", { name: "Alt text" });
const xEnd = dialog
  .getByRole("group", { name: "x-axis" })
  .getByRole("textbox", { name: "To" });

const written = () => (altText.element() as HTMLTextAreaElement).value;

/** Writes rows, and opens the editor on them. */
async function open(...rows: string[]) {
  await userEvent.click(document.querySelector("[data-bamboo]")!);
  await userEvent.keyboard(rows.join("{Enter}"));
  await userEvent.click(button("Make an image"));
  await expect.element(preview).toBeVisible();
}
const copiedText = async () =>
  (await copied.at(-1)!.getType("text/plain")).text();

test("the graph is previewed, with its alt text", async () => {
  await open("y=2x+1");
  await expect
    .element(altText)
    .toHaveValue(expect.stringMatching(/^Graph on a .*the line rises/));
  await expect.element(preview).toHaveAttribute("alt", written());
  expect(written()).not.toContain("2 x");
  await userEvent.click(dialog.getByLabelText("Include the equations"));
  await expect
    .element(altText)
    .toHaveValue(expect.stringContaining("y equals 2 x plus 1"));
});

test("the image is copied as a PNG", async () => {
  await open("y=x");
  await userEvent.click(button("Copy image"));
  await expect.element(dialog.getByText("Copied the image.")).toBeVisible();
  const { width } = await createImageBitmap(
    await copied[0]!.getType("image/png"),
  );
  // Medium is 360 pixels wide, with two of a PNG's to each.
  expect(width).toBe(720);
});

test("a link is of the image just asked for, even before it's drawn", async () => {
  await open("y=x+a", "a=1");
  await userEvent.fill(xEnd, "4");
  await userEvent.click(button("Copy link"));
  await expect.poll(() => copied.length).toBe(1);
  expect(await copiedText()).toMatch(
    /\/v1\/graph\.png\?eq=y=x%2Ba&eq=a=1&x=-\d+,4&y=.*&width=360$/,
  );
});

test("the HTML has alt text of one's own, safely written", async () => {
  await open("y=x");
  await userEvent.fill(altText, 'Sam\'s "line"');
  await userEvent.click(button("Copy HTML"));
  await expect.poll(() => copied.length).toBe(1);
  const html = await copiedText();
  const image = new DOMParser()
    .parseFromString(html, "text/html")
    .querySelector("img")!;
  expect(image.alt).toBe('Sam\'s "line"');
  expect(image.getAttribute("src")).toContain("/v1/graph.png?eq=y=x&x=");
  await userEvent.click(button("Undo my changes"));
  await expect
    .element(altText)
    .toHaveValue(expect.stringMatching(/^Graph on a/));
});

test("the Markdown has alt text of one's own, safely written", async () => {
  await open("y=x");
  await userEvent.fill(altText, "From [0, 1] *up*\n\nto a_1 \\ $5");
  await userEvent.click(button("Copy Markdown"));
  await expect.poll(() => copied.length).toBe(1);
  const [, alt, address] = /^!\[(.*)\]\((.*)\)$/.exec(await copiedText())!;
  expect(alt).toBe(String.raw`From \[0, 1\] \*up\* to a\_1 \\ \$5`);
  expect(address).toMatch(/\/v1\/graph\.svg\?eq=y=x&x=[^\s()]*&width=360$/);
});

test("a mistake is shown where it is, and nothing can be taken", async () => {
  await open("y=x");
  await userEvent.fill(xEnd, "-99");
  await expect.element(xEnd).toHaveAccessibleDescription(/must be after/);
  await expect.element(xEnd).toHaveAttribute("aria-invalid", "true");
  await expect.element(button("Copy image")).toBeDisabled();
  await userEvent.fill(xEnd, "3");
  await expect.element(button("Copy image")).toBeEnabled();
  await expect.element(xEnd).toHaveAttribute("aria-invalid", "false");
});

test("what isn't in the image is said", async () => {
  await open("y=x", "y=bx", "y=");
  await expect
    .element(dialog.getByText("Expression 2: b isn't defined."))
    .toBeVisible();
  await expect
    .element(dialog.getByText("Expression 3 isn't finished."))
    .toBeVisible();
  // A link refuses a graph that isn't all there.
  await expect.element(button("Copy link")).toBeDisabled();
});

test("how images look is remembered, and what's in one isn't", async () => {
  await open("y=x");
  await userEvent.click(dialog.getByLabelText("Black and white"));
  await userEvent.click(dialog.getByLabelText("Grid lines"));
  await userEvent.fill(xEnd, "3");
  await userEvent.click(button("Close"));
  await expect.element(dialog).not.toBeInTheDocument();
  expect(document.activeElement).toBe(button("Make an image").element());
  await userEvent.click(button("Make an image"));
  await expect.element(dialog.getByLabelText("Black and white")).toBeChecked();
  await expect.element(dialog.getByLabelText("Grid lines")).not.toBeChecked();
  await expect.element(xEnd).not.toHaveValue("3");
});

test("a number line has only an x-axis, and 3D has no images yet", async () => {
  const dimension = (name: string) =>
    userEvent.click(
      page.getByRole("radio", { name }).element().closest("label")!,
    );
  await dimension("1D");
  await open("x>2");
  await expect
    .element(altText)
    .toHaveValue(expect.stringMatching(/^Number line/));
  expect(dialog.getByRole("group", { name: "y-axis" }).query()).toBeNull();
  await userEvent.keyboard("{Escape}");
  await dimension("3D");
  await expect.element(button("Make an image")).toBeDisabled();
});
