import fs from "node:fs";
import path from "node:path";
import { familyOf, scanText, RULES, GAS_TABLE, MAINNET_ACTIVATION } from "./rules.mjs";

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "out", "cache", "artifacts", "coverage", "target", ".next", "venv", ".venv", "__pycache__", "lib/forge-std", "typechain", "typechain-types"]);
const MAX_BYTES = 2 * 1024 * 1024;

export function collectFiles(inputs) {
  const files = [];
  const visit = (p) => {
    let st; try { st = fs.statSync(p); } catch { return; }
    if (st.isDirectory()) {
      if (SKIP_DIRS.has(path.basename(p))) return;
      for (const e of fs.readdirSync(p).sort()) visit(path.join(p, e));
    } else if (st.isFile() && st.size <= MAX_BYTES) {
      const ext = path.extname(p).toLowerCase();
      if (familyOf(ext) || path.basename(p) === ".env") files.push(p);
    }
  };
  for (const i of inputs) visit(i);
  return files;
}

export function scanPaths(inputs, opts = {}) {
  const files = collectFiles(inputs);
  const findings = [];
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    const family = familyOf(ext) || "cfg";
    let text; try { text = fs.readFileSync(f, "utf8"); } catch { continue; }
    if (text.includes("\u0000")) continue;
    const rel = opts.absolute ? f : path.relative(process.cwd(), f) || f;
    findings.push(...scanText(text, rel.split(path.sep).join("/"), family));
  }
  return { filesScanned: files.length, findings, summary: summarize(findings) };
}

export function summarize(findings) {
  const s = { error: 0, warning: 0, note: 0, total: findings.length, byRule: {} };
  for (const f of findings) { s[f.severity]++; s.byRule[f.ruleId] = (s.byRule[f.ruleId] || 0) + 1; }
  return s;
}

const SEV_RANK = { error: 3, warning: 2, note: 1 };
export function shouldFail(findings, failOn) {
  if (failOn === "none") return false;
  const min = SEV_RANK[failOn] ?? 3;
  return findings.some(f => (SEV_RANK[f.severity] || 0) >= min);
}

export function formatText(result, color = false) {
  const c = (code, s) => (color ? "\x1b[" + code + "m" + s + "\x1b[0m" : s);
  const col = { error: "31", warning: "33", note: "36" };
  const lines = [];
  lines.push("GlamGuard preflight: Ethereum Glamsterdam (EIP-8037 / EIP-8038 / EIP-2780 / EIP-7976) gas-repricing readiness");
  lines.push("Mainnet activation: " + MAINNET_ACTIVATION.utc + " (epoch " + MAINNET_ACTIVATION.epoch + ")");
  lines.push("");
  let lastFile = null;
  for (const f of result.findings) {
    if (f.file !== lastFile) { lines.push(c("1", f.file)); lastFile = f.file; }
    lines.push("  " + String(f.line).padStart(5) + ":" + String(f.column).padEnd(4) + " " + c(col[f.severity], f.severity.padEnd(7)) + " " + f.ruleId + " [" + f.invariant + "] " + f.message);
    lines.push("         " + c("2", "> " + f.snippet));
    lines.push("         " + c("2", "fix: " + f.fix));
  }
  if (result.findings.length) lines.push("");
  const s = result.summary;
  lines.push("Scanned " + result.filesScanned + " file(s): " + s.error + " error(s), " + s.warning + " warning(s), " + s.note + " note(s).");
  return lines.join("\n");
}

export function formatSarif(result) {
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{
      tool: { driver: {
        name: "glamguard-preflight",
        informationUri: "https://github.com/QuiXilver777/glamguard-preflight",
        version: "1.0.0",
        rules: RULES.map(r => ({ id: r.id, name: r.title.replace(/[^A-Za-z0-9]/g, ""), shortDescription: { text: r.title }, fullDescription: { text: r.message }, help: { text: r.fix }, defaultConfiguration: { level: r.severity === "error" ? "error" : r.severity === "warning" ? "warning" : "note" }, properties: { invariant: r.invariant, tags: ["glamsterdam", "gas", r.invariant] } })),
      } },
      results: result.findings.map(f => ({
        ruleId: f.ruleId,
        level: f.severity === "error" ? "error" : f.severity === "warning" ? "warning" : "note",
        message: { text: f.message + " Fix: " + f.fix },
        locations: [{ physicalLocation: { artifactLocation: { uri: f.file }, region: { startLine: f.line, startColumn: f.column } } }],
      })),
    }],
  };
}

export { GAS_TABLE };
