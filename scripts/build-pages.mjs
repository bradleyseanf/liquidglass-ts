import { copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const out = new URL("dist/pages/", root);
// Keep the entry point and all relative module imports on the same deployment.
const prefix = process.env.GITHUB_SHA ? `build-${process.env.GITHUB_SHA}/` : "";
const build = new URL(prefix, out);
await mkdir(new URL("src/", build), { recursive: true });
for (const dir of ["dist/src/", "dist/site/"]) {
  await cp(new URL(dir, root), new URL(dir, build), {
    recursive: true,
    filter: (path) => !path.endsWith(".d.ts"),
  });
}
await copyFile(
  new URL("src/controls.css", root),
  new URL("src/controls.css", build),
);
const html = await readFile(new URL("site/index.html", root), "utf8");
const entry = html
  .replace('href="./src/controls.css"', `href="./${prefix}src/controls.css"`)
  .replace(
    'src="./dist/site/playground.js"',
    `src="./${prefix}dist/site/playground.js"`,
  );
await writeFile(new URL("index.html", out), entry);
