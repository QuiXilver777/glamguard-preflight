// Builds the browser copies of the scanner engines from the repo's real source files.
import fs from "node:fs";
import path from "node:path";
const tool = process.argv[2];
const root = process.cwd();
const out = path.join(root, "docs");
const banner = (src) => `// Browser build generated from ${src} by scripts/build-browser.mjs. Do not edit by hand.\n`;
const stripNodeImports = (s) => s.replace(/^import\s+(?:[^;]*?\s+from\s+)?["']node:[^"']+["'];?\s*$/gm, "");
if (tool === "glamguard") {
  fs.writeFileSync(path.join(out, "engine-rules.js"), banner("src/rules.mjs") + fs.readFileSync(path.join(root, "src/rules.mjs"), "utf8"));
} else if (tool === "shield") {
  fs.writeFileSync(path.join(out, "engine-scanner.js"), banner("src/scanner.mjs") + stripNodeImports(fs.readFileSync(path.join(root, "src/scanner.mjs"), "utf8")));
} else if (tool === "agave") {
  const shim = `// Minimal path shim so the engine's filename-based language detection runs in the browser.\nconst path = {
  extname(p) { const b = String(p).split(/[\\\\/]/).pop(); const i = b.lastIndexOf("."); return i > 0 ? b.slice(i) : ""; },
  basename(p) { return String(p).split(/[\\\\/]/).pop(); },
};\n`;
  fs.writeFileSync(path.join(out, "engine-rules.js"), banner("src/rules.mjs") + fs.readFileSync(path.join(root, "src/rules.mjs"), "utf8"));
  let s = stripNodeImports(fs.readFileSync(path.join(root, "src/scanner.mjs"), "utf8")).replace(/from "\.\/rules\.mjs"/, 'from "./engine-rules.js"');
  fs.writeFileSync(path.join(out, "engine-scanner.js"), banner("src/scanner.mjs") + shim + s);
} else { console.error("usage: build-browser.mjs glamguard|agave|shield"); process.exit(2); }
console.log("browser engine built for", tool);
