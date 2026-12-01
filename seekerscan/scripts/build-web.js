// Bundles the web UI into web-dist/ (and copies it into the Android app's assets).
import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
const pkg = JSON.parse(fs.readFileSync("package.json"));
const out = "web-dist";
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(`${out}/fonts`, { recursive: true });
await esbuild.build({
  entryPoints: ["web/main.js"],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["chrome100"],
  outfile: `${out}/app.js`,
  define: { "globalThis.SEEKERSCAN_VERSION": JSON.stringify(pkg.version), "process.env.NODE_DEBUG": "false", global: "globalThis" },
  logLevel: "warning",
});
for (const f of ["index.html", "app.css", "logo.jpg"]) fs.copyFileSync(`web/${f}`, `${out}/${f}`);
const fonts = [
  ["@fontsource/syne/files/syne-latin-800-normal.woff2"],
  ["@fontsource/outfit/files/outfit-latin-400-normal.woff2"],
  ["@fontsource/outfit/files/outfit-latin-500-normal.woff2"],
  ["@fontsource/outfit/files/outfit-latin-600-normal.woff2"],
  ["@fontsource/outfit/files/outfit-latin-700-normal.woff2"],
  ["@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2"],
  ["@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2"],
];
for (const [f] of fonts) fs.copyFileSync(`node_modules/${f}`, `${out}/fonts/${path.basename(f)}`);
const assets = "android/app/src/main/assets/www";
if (fs.existsSync("android/app")) {
  fs.rmSync(assets, { recursive: true, force: true });
  fs.cpSync(out, assets, { recursive: true });
}
console.log("built", out, (fs.statSync(`${out}/app.js`).size / 1024).toFixed(0) + " KB");
