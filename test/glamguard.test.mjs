import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanText, stripComments, RULES, GAS_TABLE } from "../src/rules.mjs";
import { scanPaths, formatSarif, shouldFail } from "../src/scanner.mjs";
let simulateScenarios, simulateCustom, SCENARIOS, simAvailable = true;
try { ({ simulateScenarios, simulateCustom, SCENARIOS } = await import("../src/simulate.mjs")); await import("@ethereumjs/vm"); } catch { simAvailable = false; }
const simTest = (name, fn) => test(name, { skip: simAvailable ? false : "simulator needs @ethereumjs/* 10.x (Node.js 22+)" }, fn);

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const bin = path.join(root, "bin", "glamguard-preflight.mjs");
const cli = (...args) => spawnSync(process.execPath, [bin, ...args], { cwd: root, encoding: "utf8" });
const ids = (fs_) => fs_.map(f => f.ruleId);

test("risky Solidity fixture: transfer/send, fixed forwarded gas, gasleft delta, unchecked create", () => {
  const r = scanPaths([path.join(root, "test/fixtures/risky/Payout.sol")]);
  const got = ids(r.findings);
  assert.equal(got.filter(x => x === "GG002").length, 2);
  assert.ok(got.includes("GG005"));
  assert.ok(got.includes("GG004"));
  assert.equal(got.filter(x => x === "GG006").length, 2);
  assert.ok(!r.findings.some(f => f.line === 41), "checked create must not be flagged");
});

test("risky TS/py fixtures: hardcoded 21,000 in gas contexts, estimateGas note, 7702 note", () => {
  const r = scanPaths([path.join(root, "test/fixtures/risky")]);
  assert.equal(r.summary.error, 4);
  assert.ok(r.findings.some(f => f.ruleId === "GG001" && /TRANSFER_GAS/.test(f.snippet)));
  assert.equal(r.findings.filter(f => f.ruleId === "GG008").length, 2);
  assert.ok(r.findings.some(f => f.ruleId === "GG009"));
  assert.ok(r.findings.some(f => f.ruleId === "GG007"));
});

test("clean fixtures produce no findings (token transfer, comments, non-gas 21000, ignore comment)", () => {
  const r = scanPaths([path.join(root, "test/fixtures/clean")]);
  assert.deepEqual(r.findings, []);
  assert.equal(r.filesScanned, 2);
});

test("findings carry invariant IDs, severity, line and fix text", () => {
  const f = scanText("uint256 gasLimit = 21000;\n", "a.sol", "sol")[0];
  assert.equal(f.ruleId, "GG001"); assert.equal(f.invariant, "INV-4"); assert.equal(f.severity, "error");
  assert.equal(f.line, 1); assert.ok(f.fix.length > 10);
});

test("glamguard-ignore and glamguard-ignore-file suppress findings", () => {
  assert.equal(scanText("gasLimit: 21000 // glamguard-ignore\n", "a.ts", "js").length, 0);
  assert.equal(scanText("// glamguard-ignore-file\ngasLimit: 21000\n", "a.ts", "js").length, 0);
});

test("comment stripping keeps line numbers and ignores // and /* */ and # comments", () => {
  const s = stripComments("a\n// gas 21000\n/* x\ngas 21000 */\nb", "js");
  assert.equal(s.split("\n").length, 5);
  assert.ok(!s.includes("21000"));
  assert.equal(scanText("# gasLimit = 21000\n", "a.py", "py").length, 0);
});

test("2,300 stipend constant flagged only in a gas/stipend context", () => {
  assert.equal(scanText("uint256 stipend = 2300;\n", "a.sol", "sol")[0].ruleId, "GG003");
  assert.equal(scanText("uint256 price = 2300;\n", "a.sol", "sol").length, 0);
});

test("ERC-20 transfer(to, amount) and transferFrom are not treated as ETH transfer()", () => {
  assert.equal(scanText("token.transfer(to, amount);\ntoken.transferFrom(a, b, c);\n", "a.sol", "sol").length, 0);
  assert.equal(scanText("payable(to).transfer(amount);\n", "a.sol", "sol")[0].ruleId, "GG002");
});

test("SARIF output is valid 2.1.0 with one result per finding", () => {
  const r = scanPaths([path.join(root, "test/fixtures/risky")]);
  const s = formatSarif(r);
  assert.equal(s.version, "2.1.0");
  assert.equal(s.runs[0].results.length, r.findings.length);
  assert.equal(s.runs[0].tool.driver.rules.length, RULES.length);
});

test("shouldFail respects --fail-on levels", () => {
  const warn = [{ severity: "warning" }];
  assert.equal(shouldFail(warn, "error"), false);
  assert.equal(shouldFail(warn, "warning"), true);
  assert.equal(shouldFail([{ severity: "error" }], "none"), false);
});

test("CLI: exit 1 on risky fixtures, exit 0 on clean, exit 2 on missing path", () => {
  assert.equal(cli("scan", "test/fixtures/risky", "--no-color").status, 1);
  assert.equal(cli("test/fixtures/clean", "--no-color").status, 0);
  assert.equal(cli("scan", "does/not/exist").status, 2);
  assert.equal(cli("scan", "test/fixtures/risky", "--fail-on", "none", "--no-color").status, 0);
});

test("CLI: --format json and --sarif produce parseable output", () => {
  const j = JSON.parse(cli("scan", "test/fixtures", "--json", "--fail-on", "none").stdout);
  assert.equal(j.tool, "glamguard-preflight");
  assert.equal(j.activation.epoch, 505600);
  const s = JSON.parse(cli("scan", "test/fixtures", "--sarif", "--fail-on", "none").stdout);
  assert.equal(s.version, "2.1.0");
});

test("CLI: rules, table, help and version", () => {
  assert.match(cli("rules").stdout, /GG001/);
  assert.match(cli("table").stdout, /204600/);
  assert.match(cli("--help").stdout, /simulate/);
  assert.equal(cli("--version").stdout.trim(), "1.0.0");
});

test("gas table matches the official EIP-8037/8038 figures", () => {
  const row = (s) => GAS_TABLE.find(r => r.op.startsWith(s));
  assert.equal(row("ETH transfer to a fresh").amsterdam, 204600);
  assert.equal(row("SSTORE zero").amsterdam, 110020);
  assert.equal(row("CREATE / CREATE2").amsterdam, 195600);
});

simTest("simulate: fresh-address ETH transfer costs 21,000 on Osaka and 204,600 on Amsterdam", async () => {
  const [r] = await simulateScenarios(["eth-transfer-fresh"]);
  assert.equal(r.osaka.gasUsed, "21000");
  assert.equal(r.amsterdam.gasUsed, "204600");
  assert.equal(r.amsterdam.stateGas, "183600");
});

simTest("simulate: fresh-address transfer with a 21,000 gas limit succeeds on Osaka and runs out of gas on Amsterdam", async () => {
  const [r] = await simulateScenarios(["eth-transfer-fresh-21k"]);
  assert.equal(r.osaka.status, "success");
  assert.equal(r.amsterdam.status, "failed");
  assert.match(r.amsterdam.error, /out of gas/);
  assert.equal(r.breaks, true);
});

simTest("simulate: existing EOA transfer unchanged at 21,000", async () => {
  const [r] = await simulateScenarios(["eth-transfer-existing"]);
  assert.equal(r.osaka.gasUsed, "21000");
  assert.equal(r.amsterdam.gasUsed, "21000");
});

simTest("simulate: new storage slot costs 97,920 state gas on Amsterdam; ERC-20 first credit too", async () => {
  const [a] = await simulateScenarios(["sstore-new-slot"]);
  assert.equal(a.amsterdam.stateGas, "97920");
  assert.ok(BigInt(a.amsterdam.gasUsed) - BigInt(a.osaka.gasUsed) > 80000n);
  const [b] = await simulateScenarios(["erc20-transfer-fresh"]);
  assert.equal(b.amsterdam.stateGas, "97920");
});

simTest("simulate: deployments pay 183,600 state gas plus 1,530/byte code deposit", async () => {
  const [e] = await simulateScenarios(["deploy-empty"]);
  assert.equal(e.amsterdam.stateGas, "183600");
  const [k] = await simulateScenarios(["deploy-1kb"]);
  assert.equal(k.amsterdam.stateGas, String(183600 + 1024 * 1530));
});

simTest("simulate: all built-in scenarios run and custom spec with accounts works", async () => {
  const rows = await simulateScenarios(["all"]);
  assert.equal(rows.length, Object.keys(SCENARIOS).length);
  const c = await simulateCustom({ to: "0x" + "55".repeat(20), value: "1" });
  assert.equal(c.amsterdam.gasUsed, "204600");
});

simTest("CLI simulate: exit 1 when a scenario breaks, JSON output available", () => {
  const r = cli("simulate", "eth-transfer-fresh-21k");
  assert.equal(r.status, 1);
  const j = JSON.parse(cli("simulate", "eth-transfer-fresh", "--json").stdout);
  assert.equal(j[0].amsterdam.gasUsed, "204600");
  assert.equal(cli("simulate", "nope").status, 2);
});

test("package contains no paid files", () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === "node_modules" || e.name === ".git" ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const all = walk(root).map(f => path.relative(root, f));
  assert.ok(!all.some(f => /(^|\/)paid(\/|$)|remediation-pack|glamguard-pro/i.test(f)), all.join(","));
});
