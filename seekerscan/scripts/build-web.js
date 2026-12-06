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
  ["@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"],
  ["@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2"],
];
for (const [f] of fonts) fs.copyFileSync(`node_modules/${f}`, `${out}/fonts/${path.basename(f)}`);
fs.writeFileSync(
  `${out}/fonts/LICENSES.txt`,
  "Inter (c) The Inter Project Authors and JetBrains Mono (c) The JetBrains Mono Project Authors.\nBoth are licensed under the SIL Open Font License 1.1: https://openfontlicense.org\n",
);
const assets = "android/app/src/main/assets/www";
if (fs.existsSync("android/app")) {
  fs.rmSync(assets, { recursive: true, force: true });
  fs.cpSync(out, assets, { recursive: true });
}
console.log("built", out, (fs.statSync(`${out}/app.js`).size / 1024).toFixed(0) + " KB");
