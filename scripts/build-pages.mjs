import { mkdir, cp, copyFile, readFile, writeFile } from "node:fs/promises";
const out = new URL("../dist/pages/", import.meta.url);
// Keep the entry point and all relative module imports on the same deployment.
const prefix = process.env.GITHUB_SHA ? `build-${process.env.GITHUB_SHA}/` : "";
const build = new URL(prefix, out);
await mkdir(new URL("src/", build), { recursive: true });
await cp("dist/src", new URL("dist/src/", build), {
  recursive: true,
  filter: (p) => !p.endsWith(".d.ts"),
});
await cp("dist/site", new URL("dist/site/", build), {
  recursive: true,
  filter: (p) => !p.endsWith(".d.ts"),
});
await copyFile("src/controls.css", new URL("src/controls.css", build));
const html = await readFile("site/index.html", "utf8");
await writeFile(new URL("index.html", out), html
  .replace('href="./src/controls.css"', `href="./${prefix}src/controls.css"`)
  .replace('src="./dist/site/playground.js"', `src="./${prefix}dist/site/playground.js"`));
