#!/usr/bin/env node
import fs from "node:fs";
import { scanPaths, formatText, formatSarif, shouldFail } from "../src/scanner.mjs";
import { RULES, GAS_TABLE, MAINNET_ACTIVATION } from "../src/rules.mjs";

const VERSION = "1.0.0";

const HELP = [
  "glamguard-preflight " + VERSION,
  "Check smart contracts and off-chain code for gas assumptions broken by Ethereum's Glamsterdam upgrade",
  "(EIP-8037 state-creation gas, EIP-8038 state-access gas, EIP-2780 intrinsic gas, EIP-7976 calldata floor).",
  "Mainnet activation: " + MAINNET_ACTIVATION.utc + " (epoch " + MAINNET_ACTIVATION.epoch + ").",
  "",
  "Usage:",
  "  glamguard-preflight [scan] [paths...] [options]   Static scan (default: current directory)",
  "  glamguard-preflight simulate [scenario...|all]    Run built-in scenarios under osaka vs amsterdam (@ethereumjs/vm)",
  "  glamguard-preflight simulate --tx <file.json>     Run your own tx spec {to?, data?, value?, gasLimit?, accounts?}",
  "  glamguard-preflight table                         Print the verified Osaka -> Amsterdam gas table",
  "  glamguard-preflight rules                         List rules",
  "",
  "Scan options:",
  "  --format text|json     Output format (default text)",
  "  --sarif                Emit SARIF 2.1.0 (for github/codeql-action/upload-sarif)",
  "  --output <file>        Write output to a file instead of stdout",
  "  --fail-on <level>      error (default), warning, note, or none",
  "  --no-color             Disable ANSI colors",
  "  --json                 Alias for --format json",
  "",
  "Simulate options:",
  "  --json                 JSON output",
  "  --list                 List built-in scenarios",
  "",
  "Exit codes: 0 ok, 1 findings at or above --fail-on (or a simulated tx that breaks), 2 usage/runtime error.",
  "Suppress a finding with a \"glamguard-ignore\" comment on the same line, or \"glamguard-ignore-file\" in the file.",
  "",
].join("\n");

function parseArgs(argv) {
  const o = { _: [], format: "text", failOn: "error", color: !!process.stdout.isTTY, sarif: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--format") o.format = argv[++i];
    else if (a === "--json") o.format = "json";
    else if (a === "--sarif") o.sarif = true;
    else if (a === "--output" || a === "-o") o.output = argv[++i];
    else if (a === "--fail-on") o.failOn = argv[++i];
    else if (a === "--no-color") o.color = false;
    else if (a === "--tx") o.tx = argv[++i];
    else if (a === "--list") o.list = true;
    else if (a === "-h" || a === "--help") o.help = true;
    else if (a === "-v" || a === "--version") o.version = true;
    else if (a.startsWith("--")) { console.error("Unknown option " + a); process.exit(2); }
    else o._.push(a);
  }
  return o;
}

function emit(o, s) { if (o.output) fs.writeFileSync(o.output, s.endsWith("\n") ? s : s + "\n"); else process.stdout.write(s.endsWith("\n") ? s : s + "\n"); }

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { process.stdout.write(HELP); return 0; }
  if (o.version) { console.log(VERSION); return 0; }
  let cmd = "scan";
  if (["scan", "simulate", "table", "rules"].includes(o._[0])) cmd = o._.shift();

  if (cmd === "rules") {
    emit(o, o.format === "json" ? JSON.stringify(RULES, null, 2) : RULES.map(r => r.id + "  " + r.severity.padEnd(7) + " [" + r.invariant + "] " + r.title).join("\n"));
    return 0;
  }
  if (cmd === "table") {
    if (o.format === "json") { emit(o, JSON.stringify({ activation: MAINNET_ACTIVATION, table: GAS_TABLE }, null, 2)); return 0; }
    const lines = ["Operation".padEnd(52) + "Osaka".padStart(16) + "Amsterdam".padStart(16) + "  Notes"];
    for (const r of GAS_TABLE) lines.push(r.op.padEnd(52) + String(r.osaka).padStart(16) + String(r.amsterdam).padStart(16) + "  " + r.note);
    lines.push("", "Mainnet activation: " + MAINNET_ACTIVATION.utc + " (epoch " + MAINNET_ACTIVATION.epoch + "), per " + MAINNET_ACTIVATION.source);
    emit(o, lines.join("\n"));
    return 0;
  }
  if (cmd === "simulate") {
    const sim = await import("../src/simulate.mjs");
    if (o.list) { emit(o, Object.entries(sim.SCENARIOS).map(([k, v]) => k.padEnd(22) + " " + v).join("\n")); return 0; }
    let rows;
    try {
      if (o.tx) rows = [{ scenario: "custom", ...(await sim.simulateCustom(JSON.parse(fs.readFileSync(o.tx, "utf8")))) }];
      else rows = await sim.simulateScenarios(o._);
    } catch (e) { console.error(e.message); return 2; }
    emit(o, o.format === "json" ? JSON.stringify(rows, null, 2) : sim.formatSimText(rows));
    return rows.some(r => r.breaks) && o.failOn !== "none" ? 1 : 0;
  }

  const paths = o._.length ? o._ : ["."];
  for (const p of paths) if (!fs.existsSync(p)) { console.error("Path not found: " + p); return 2; }
  if (!["error", "warning", "note", "none"].includes(o.failOn)) { console.error("--fail-on must be error, warning, note or none"); return 2; }
  const result = scanPaths(paths);
  const out = o.sarif ? JSON.stringify(formatSarif(result), null, 2) : o.format === "json" ? JSON.stringify({ tool: "glamguard-preflight", version: VERSION, activation: MAINNET_ACTIVATION, ...result }, null, 2) : formatText(result, o.color && !o.output);
  emit(o, out);
  return shouldFail(result.findings, o.failOn) ? 1 : 0;
}

main().then(c => { process.exitCode = c; }, e => { console.error(e && e.stack || e); process.exitCode = 2; });
