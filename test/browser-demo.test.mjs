// Checks that the browser demo engine is the repo's real engine and that the demo scripts parse.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const strip = (s) => s.replace(/^\/\/ Browser build generated.*\n/, "");

test("docs/engine-rules.js is generated from src/rules.mjs", () => {
  assert.equal(strip(fs.readFileSync(path.join(root, "docs/engine-rules.js"), "utf8")), fs.readFileSync(path.join(root, "src/rules.mjs"), "utf8"));
});

test("browser demo finds the same lines as the CLI engine on every fixture", async () => {
  const node = await import("../src/rules.mjs");
  const demo = await import("../docs/demo.js");
  const dir = path.join(root, "test/fixtures");
  const files = fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, f)).filter(f => fs.statSync(f).isFile());
  let total = 0;
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    const fam = node.familyOf(ext);
    if (!fam) continue;
    const text = fs.readFileSync(f, "utf8");
    const a = node.scanText(text, f, fam);
    const b = demo.scan(text, ext).findings.map(x => ({ ...x, file: f }));
    assert.deepEqual(b, a, f);
    total += a.length;
  }
  assert.ok(total > 0);
  const sample = demo.scan(demo.SAMPLE.code, demo.SAMPLE.lang).findings;
  assert.ok(sample.length >= 4, "broken sample should produce several findings");
});

test("demo scripts have no syntax errors and the page wires them up", () => {
  for (const f of ["docs/demo.js", "docs/demo-core.js", "docs/engine-rules.js"]) execFileSync(process.execPath, ["--check", path.join(root, f)]);
  const html = fs.readFileSync(path.join(root, "docs/index.html"), "utf8");
  for (const id of ['id="try-live"', 'id="qx-load"', 'id="qx-run"', 'id="qx-code"', 'src="./demo.js"']) assert.ok(html.includes(id), id);
  for (const f of ["docs/demo.js", "docs/demo-core.js", "docs/engine-rules.js"]) assert.doesNotMatch(fs.readFileSync(path.join(root, f), "utf8"), /\bfetch\s*\(|XMLHttpRequest|sendBeacon|node:/);
});
