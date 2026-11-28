import { mkdir, cp, copyFile } from "node:fs/promises";
const out = new URL("../dist/pages/", import.meta.url);
await mkdir(new URL("src/", out), { recursive: true });
await cp("dist/src", new URL("dist/src/", out), {
  recursive: true,
  filter: (p) => !p.endsWith(".d.ts"),
});
await cp("dist/site", new URL("dist/site/", out), {
  recursive: true,
  filter: (p) => !p.endsWith(".d.ts"),
});
await copyFile("src/controls.css", new URL("src/controls.css", out));
await copyFile("site/index.html", new URL("index.html", out));
