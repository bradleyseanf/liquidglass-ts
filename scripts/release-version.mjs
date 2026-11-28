// A declared major/minor bump wins; subsequent pushes automatically advance patch.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const tags = (...args) =>
  execFileSync("git", ["tag", ...args], { encoding: "utf8" })
    .split(/\s+/)
    .filter((t) => /^v\d+\.\d+\.\d+$/.test(t));
const declared = JSON.parse(readFileSync("package.json", "utf8")).version;
const existing = tags("--points-at", "HEAD")[0];
const latest = tags("--merged", "HEAD", "--sort=-version:refname")[0]?.slice(1);
const parts = (v) => v.split(".").map(Number);
function compare(a, b) {
  const x = parts(a),
    y = parts(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}
let version = declared;
if (existing) version = existing.slice(1);
else if (latest && compare(latest, declared) >= 0) {
  const [a, b, c] = parts(latest);
  version = [a, b, c + 1].join(".");
}
console.log(version);
