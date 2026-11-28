import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
const root = resolve("dist/pages");
const server = http
  .createServer(async (req, res) => {
    try {
      const path = resolve(
        root,
        "." +
          new URL(req.url, "http://localhost").pathname.replace(
            /^\/$/,
            "/index.html",
          ),
      );
      if (!path.startsWith(root + sep)) throw Error();
      const body = await readFile(path);
      res
        .writeHead(200, {
          "Content-Type":
            {
              ".js": "text/javascript",
              ".html": "text/html",
              ".css": "text/css",
              ".jpg": "image/jpeg",
              ".png": "image/png",
            }[extname(path)] || "application/octet-stream",
          "Cache-Control": "no-store",
        })
        .end(body);
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(Number(process.env.PORT ?? 4174), "127.0.0.1", () =>
    console.log("Local playground http://127.0.0.1:" + server.address().port),
  );
