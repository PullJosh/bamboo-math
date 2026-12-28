import type { APIContext } from "astro";
import { expect, test } from "vitest";
import { GET } from "../pages/v1/graph.[format]";

const get = async (address: string) => {
  const url = new URL(address, "https://example.com/v1/");
  const format = /graph\.(\w+)$/.exec(url.pathname)?.[1];
  return (await GET({ params: { format }, url } as unknown as APIContext))!;
};

test.each([
  ["graph.png", "image/png", "PNG"],
  ["graph.svg", "image/svg+xml", "<svg xmlns"],
  ["graph.txt", "text/plain; charset=utf-8", "Graph on a coordinate plane"],
])("%s is served to any site", async (name, type, start) => {
  const response = await get(`${name}?eq=y=x`);
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe(type);
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  const bytes = new Uint8Array(await response.arrayBuffer());
  expect(new TextDecoder("latin1").decode(bytes.subarray(0, 60))).toContain(
    start,
  );
});

test.each([
  ["graph.png?eq=y=b x", 400, /b isn't defined/],
  ["graph.gif?eq=y=x", 404, /graph\.png, graph\.svg or graph\.txt/],
  [`graph.png?eq=${"x".repeat(20_000)}`, 414, /too long/],
])("a bad address says why: %.30s", async (address, status, message) => {
  const response = await get(address);
  expect(response.status).toBe(status);
  expect(await response.text()).toMatch(message);
  expect(response.headers.get("Cache-Control")).toBe("public, max-age=60");
});
