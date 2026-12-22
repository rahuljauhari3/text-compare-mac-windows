const fs = require("node:fs");
const pkg = require("./package.json");
fs.mkdirSync("dist/app/dist", { recursive: true });
for (const file of [
  "main.js",
  "menubar.js",
  "preload.js",
  "index.html",
  "style.css",
  "dist/renderer.js",
  "dist/worker.js",
]) {
  fs.copyFileSync(file, "dist/app/" + file);
}
const { name, version, license, main, description } = pkg;
fs.writeFileSync(
  "dist/app/package.json",
  JSON.stringify({ name, version, license, main, description }),
);
