import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright-core";

export async function launch(name) {
  const options = { headless: true };
  if (name === "chrome" || name === "edge") {
    options.channel = name === "edge" ? "msedge" : "chrome";
    options.executablePath =
      process.env[name === "edge" ? "EDGE_EXECUTABLE" : "CHROME_EXECUTABLE"];
  }
  const engine = { chrome: chromium, edge: chromium, firefox, webkit }[name];
  assert(engine, "Unknown browser " + name);
  return engine.launch(options);
}
export async function openFixture(page) {
  // Serve only the public build and this test fixture through Playwright.
  await page.route("http://127.0.0.1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = path === "/" ? "/tests/fixture.html" : path;
    if (
      file !== "/tests/fixture.html" &&
      file !== "/src/controls.css" &&
      !/^\/dist\/src\/[a-z-]+\.js$/.test(file)
    )
      return route.abort();
    await route.fulfill({
      body: await readFile(new URL(".." + file, import.meta.url)),
      contentType: file.endsWith(".html")
        ? "text/html"
        : file.endsWith(".css")
          ? "text/css"
          : "application/javascript",
    });
  });
  await page.goto("http://127.0.0.1/");
}
