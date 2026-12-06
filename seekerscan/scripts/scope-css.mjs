// Turns seekerscan/web/app.css into app/components/seekerscan/seekerscan.css, scoped under .ss so it
// can live inside skr.site next to the existing pages without touching their styles.
// Run: node seekerscan/scripts/scope-css.mjs
import fs from "node:fs";
import postcss from "postcss";
const src = fs.readFileSync(new URL("../web/app.css", import.meta.url), "utf8");
const root = postcss.parse(src);
root.walkAtRules("font-face", (r) => r.remove()); // fonts already load site-wide from /fonts
root.walkRules((rule) => {
  if (rule.parent?.type === "atrule" && /keyframes/.test(rule.parent.name)) return;
  rule.selectors = rule.selectors.map((s) => {
    s = s.trim();
    if (s === ":root" || s === "html" || s === "body") return ".ss";
    if (s === "*") return ".ss, .ss *";
    if (s.startsWith(":focus")) return `.ss ${s}`;
    return `.ss ${s}`;
  });
});
const out = "/* Generated from seekerscan/web/app.css by seekerscan/scripts/scope-css.mjs. Edit the source. */\n" + root.toString();
fs.writeFileSync(new URL("../../app/components/seekerscan/seekerscan.css", import.meta.url), out);
console.log("scoped", root.nodes.length, "nodes");
