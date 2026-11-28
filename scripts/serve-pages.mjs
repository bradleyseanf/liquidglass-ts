import http from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { extname, join, sep } from "node:path";

const root = await realpath(new URL("../dist/pages/", import.meta.url));
const contentTypes = {
  ".css": "text/css",
  ".html": "text/html",
  ".jpg": "image/jpeg",
  ".js": "text/javascript",
  ".png": "image/png",
};

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://localhost");
    const file = pathname === "/" ? "index.html" : decodeURIComponent(pathname);
    const path = await realpath(join(root, file));
    if (!path.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    const body = await readFile(path);
    res.writeHead(200, {
      "Content-Type": contentTypes[extname(path)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});

server.listen(Number(process.env.PORT ?? 4174), "127.0.0.1", () => {
  console.log("Local playground http://127.0.0.1:" + server.address().port);
});
